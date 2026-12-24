package server

import (
	"context"
	"errors"
	"fmt"
	"log"
	"math/rand/v2"
	"runtime"
	"runtime/debug"
	"slices"
	"sync"
	"sync/atomic"
	"time"

	botai "github.com/FourSoulsRepo/four_souls/internal/bot"
	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/tutorial"
	"github.com/FourSoulsRepo/four_souls/internal/world"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// The bot driver (ADR 033, Decisions 11 – 14): after every broadcast it
// notes each bot seat the game waits for, and Run starts one thinker
// for it under the room's context once the request is handled. A thinker
// runs bot.Choose on its own goroutine, on worlds the room copied for
// it; its answer comes back as a room request with the step it was
// for. Any newer step, a pause, a vote or the game end drops it.

// The pace of a bot (Decision 13), in the room's seconds.
const (
	// botAnswerPace: a pass or an answer to a prompt, after the prompt came.
	botAnswerPace = 0.7
	// botActionPace: an action in the bot's own turn, plus up to one more.
	botActionPace = 1.0
)

// botTurnActs caps a bot seat's moves that are not passes in one turn
// (Decision 12.14; 19.210): past it the seat gives only forced answers
// until the turn ends, so a looping bot stops within its turn instead
// of playing every 0.7 – 2 s until the game's hour limit. It is about
// three times the arena's largest count of one seat in one turn
// (standard and hard, after 19.199; measured with 19.210), so a long
// honest turn passes. The arena's own MaxTurnIntents (1000, all seats,
// passes too) is half an hour of bot pace here.
const botTurnActs = 150

// botPanicLimit is how many panics one bot seat may have in a game
// (Decision 12.12.5; 19.211): from then on the seat plays forced answers
// only and nothing of the bot runs for it.
const botPanicLimit = 5

// errBotOff: the seat plays forced answers only, its bot switched off
// for the game or for the turn (19.210, 19.211).
var errBotOff = errors.New("server: the bot plays forced answers only")

// botSeats is a room's bot state (ADR 033, Decisions 11 – 14, 19):
// the open thinker of each seat, the seats Run starts thinkers for, the
// last thinker's number, the bots' random source, each hard seat's
// memory (nil for the others), the guard, and the bots' work.
type botSeats struct {
	thinkers []*thinker
	due      []int // bot seats to think, for Run to start (startThinkers)
	n        int   // the last thinker's number
	rand     *rand.Rand
	memory   []*world.Memory
	// guard counts each bot seat's panics this game and its moves this
	// turn; a seat past either limit plays forced answers only (19.210,
	// 19.211). Room goroutine only.
	guard botGuard
	// panicLogged: a bot panic of this room already logged its stack;
	// later ones log one line (19.211). Any goroutine.
	panicLogged atomic.Bool
	// work is the longest time the driver held the room, in
	// nanoseconds.
	work atomic.Int64
	// thinking counts the open thinker goroutines; the room's end waits
	// for them (GR-18).
	thinking sync.WaitGroup
}

// botGuard holds what switches a bot seat to forced answers: its panics
// this game and its moves this turn (19.210, 19.211).
type botGuard struct {
	panics []int // per seat, this game
	off    []bool
	turn   int   // the game turn acts counts
	acts   []int // per seat, moves that are not passes in turn
}

// grow sizes the guard for n seats.
func (g *botGuard) grow(n int) {
	if len(g.panics) != n {
		g.panics, g.off, g.acts = make([]int, n), make([]bool, n), make([]int, n)
	}
}

// hardThink is the hard bot's time budget per move (Decision 9.8), the
// default of the flag -bot_think (Decision 17.2.1): the bot's own.
const hardThink = botai.DefaultThink

// thinkLimit is how many hard bots may think at once in the whole hub
// (Decision 17.2): half the cores Go uses, at least one. The rest wait.
func thinkLimit() int {
	return max(1, runtime.GOMAXPROCS(0)/2)
}

// thinkSlot takes a hard thinker's slot of share for room (Decision
// 17.2; GR-08) and returns the input to choose with and the slot's
// release. Rooms take turns at the slots (thinkShare). A slot not free
// within wait (the think budget) makes this move a standard one, which
// needs no slot: so a waiting bot still answers in about twice its
// budget, far before any response timer (Decision 17.3). ok is false
// when ctx ended first. Any other level, or a nil share, goes at once.
func thinkSlot(ctx context.Context, share *thinkShare, room any, in botai.Input, wait time.Duration) (botai.Input, func(), bool) {
	none := func() {}
	if in.Level != botai.Hard || share == nil {
		return in, none, true
	}
	if share.take(ctx, room, wait) {
		return in, share.give, true
	}
	if ctx.Err() != nil {
		return in, none, false
	}
	in.Level, in.Budget = botai.Standard, botai.Budget{}
	return in, none, true
}

// thinker is one open bot move.
type thinker struct {
	id     int // unique in the room: an answer names it
	step   int // the room's step it thinks about
	done   <-chan struct{}
	cancel context.CancelFunc
}

// botAnswer is a thinker's move, sent back to the room.
type botAnswer struct {
	seat, id, step int
	intent         engine.Intent
	err            error // no move: the room sends the forced answer
	panicked       bool  // Choose panicked: the room counts it (19.211)
}

// botLevel is the bot package's level for a seat's protocol level: the
// server seats standard and hard (Decision 1.2), and a tutorial its
// scripted seats (ADR 043, Decision 4); random, policy and flat are for
// tests and the arena, and never reach a seat.
func botLevel(level string) (botai.Level, error) {
	switch level {
	case protocol.BotStandard:
		return botai.Standard, nil
	case protocol.BotHard:
		return botai.Hard, nil
	case protocol.BotScript:
		return botai.Scripted, nil
	default:
		return "", fmt.Errorf("server: no bot level %q", level)
	}
}

// botBudget is the search budget of a level: hard thinks for the room's
// botThink, and at most botPlayouts playouts when a test sets them;
// standard needs none (Decision 8.10).
func (r *Room) botBudget(level string) botai.Budget {
	if level == protocol.BotHard {
		return botai.Budget{Time: r.rc.botThink, Playouts: r.rc.botPlayouts}
	}
	return botai.Budget{}
}

// hasBots reports whether a bot sits at the table.
func (r *Room) hasBots() bool {
	return slices.ContainsFunc(r.seats, func(s roomSeat) bool { return s.bot != "" })
}

// botRng is the room's source of the bots' seeds; room goroutine only.
func (r *Room) botRng() *rand.Rand {
	if r.bots.rand == nil {
		r.bots.rand = rand.New(rand.NewPCG(r.setup.Seed, r.setup.Seed^0xb075)) //nolint:gosec // bot play, not security
	}
	return r.bots.rand
}

// botSecond is a part of the room's second.
func (r *Room) botSecond(f float64) time.Duration {
	return time.Duration(f * float64(r.rc.second))
}

// resetMemory starts each hard seat's memory over from the game as it
// is now (ADR 033, Decision 19): at the game start, and after a load, a
// server restart or a rollback, whose steps in between no memory saw
// (Decision 19.12). Standard and the other seats get none (19.1).
func (r *Room) resetMemory() {
	r.bots.memory = nil
	if r.game == nil {
		return
	}
	for i, s := range r.seats {
		if s.bot != protocol.BotHard {
			continue
		}
		if r.bots.memory == nil {
			r.bots.memory = make([]*world.Memory, len(r.seats))
		}
		r.bots.memory[i] = world.NewMemory(engine.PlayerID(i))
	}
	r.remember(nil) // the first Observe takes the view as it is
}

// remember feeds each hard seat's memory one applied step as its
// client would get it: the seat's view after the step and the step's
// events filtered for the seat (Decision 19.3, 19.17). apply calls it
// after every step, the server's own passes and forced answers among
// them, so no step goes unseen.
func (r *Room) remember(events []engine.Event) {
	if r.bots.memory == nil {
		return
	}
	base := r.viewBase()
	for i, m := range r.bots.memory {
		if m == nil {
			continue
		}
		if i < len(r.bots.guard.off) && r.bots.guard.off[i] {
			continue // switched off for its panics: nothing of the bot runs
		}
		r.observe(i, m, base, events)
	}
}

// observe feeds seat i's memory one step. A panic there would end the
// room and the server with it: it is logged with what replays it, the
// seat's memory starts over, and the game goes on (19.209).
func (r *Room) observe(i int, m *world.Memory, base engine.ViewBase, events []engine.Event) {
	defer func() {
		if v := recover(); v != nil {
			logBotPanic(&r.bots.panicLogged, r.recInfo.game, r.setup.Seed, 0, r.step, i, v)
			if m != nil {
				m.Reset()
			}
			r.notePanic(i)
		}
	}()
	v := engine.Viewer{Kind: engine.ViewPlayer, Player: engine.PlayerID(i)}
	m.Observe(r.game.ViewFor(base, v), engine.FilterEvents(events, v))
}

// known is what bot seat i remembers now: its memory's Known for a hard
// seat, nothing for the others.
func (r *Room) known(i int) engine.Known {
	if i < len(r.bots.memory) && r.bots.memory[i] != nil {
		return r.bots.memory[i].Known()
	}
	return engine.Known{}
}

// drive drops the thinkers a broadcast made stale and notes the bot
// seats that must think now (Decision 12). Run starts their thinkers
// (startThinkers) with its context, once the request is handled.
func (r *Room) drive() {
	r.bots.due = r.bots.due[:0]
	if r.game == nil || !r.hasBots() {
		return
	}
	start := time.Now()
	defer r.noteBotWork(start)
	if len(r.bots.thinkers) != len(r.seats) {
		r.bots.thinkers = make([]*thinker, len(r.seats))
	}
	if r.game.Over || r.paused() || r.rbVote != nil {
		r.stopThinkers()
		return
	}
	for i := range r.seats {
		wanted := r.wantsMove(i)
		if t := r.bots.thinkers[i]; t != nil && (!wanted || t.step != r.step) {
			t.cancel()
			r.bots.thinkers[i] = nil
		}
		if wanted && r.bots.thinkers[i] == nil {
			r.bots.due = append(r.bots.due, i)
		}
	}
}

// wantsMove reports whether the game waits for bot seat i now.
func (r *Room) wantsMove(i int) bool {
	g := r.game
	if g == nil || g.Over || r.paused() || r.rbVote != nil || r.seats[i].bot == "" {
		return false
	}
	p := engine.PlayerID(i)
	return slices.Contains(g.Prompt().Who(), p) && len(g.Allowed(p)) > 0
}

// startThinkers starts a thinker for each seat drive noted, under the
// room's context: the room's end ends them all.
func (r *Room) startThinkers(ctx context.Context) {
	if len(r.bots.due) == 0 {
		return
	}
	start := time.Now()
	defer r.noteBotWork(start)
	for _, i := range r.bots.due {
		if r.bots.thinkers[i] == nil && r.wantsMove(i) {
			r.think(ctx, i)
		}
	}
	r.bots.due = r.bots.due[:0]
}

// stopThinkers cancels every open thinker.
func (r *Room) stopThinkers() {
	for i, t := range r.bots.thinkers {
		if t != nil {
			t.cancel()
			r.bots.thinkers[i] = nil
		}
	}
}

// think starts a thinker for bot seat i. The room copies the game here,
// on its own goroutine (world.For); the thinker gets only the worlds.
// Its context comes from the room's: the room's steps cancel it alone,
// and the room's end stops every thinker.
func (r *Room) think(ctx context.Context, i int) {
	s := r.seats[i]
	p := engine.PlayerID(i)
	rng := r.botRng()
	seed, own := rng.Uint64(), r.game.PromptFor(p).Kind == engine.PromptPriority && r.game.Turn.Active == p
	answerPace, actionPace := r.botSecond(botAnswerPace), r.botSecond(botActionPace+rng.Float64())
	level, err := botLevel(s.bot)
	if err == nil && r.botHeld(i) {
		err = errBotOff
	}
	var worlds world.Func
	if err == nil {
		worlds, err = r.botWorlds(i, seed)
	}
	ctx, cancel := context.WithCancel(ctx)
	r.bots.n++
	t := &thinker{id: r.bots.n, step: r.step, done: ctx.Done(), cancel: cancel}
	r.bots.thinkers[i] = t
	in := botai.Input{
		Seat: p, Level: level, Rand: rand.New(rand.NewPCG(seed, rng.Uint64())), //nolint:gosec // bot play, not security
		Budget: r.botBudget(s.bot), World: botai.World(worlds),
	}
	if tut, ok := tutorial.Find(r.opts.Tutorial); ok {
		in.Script = tut.Script // the tutorial's own moves (ADR 043, Decision 4.4)
	}
	game, gameSeed, slots, wait := r.recInfo.game, r.setup.Seed, r.rc.thinkSlots, r.rc.botThink
	r.bots.thinking.Add(1)
	go func() {
		defer r.bots.thinking.Done()
		// The thinker's context ends with its goroutine: else each move's
		// context stays a child of the room's until the room ends (19.204).
		// botMove checks the answer's id and step, never its context.
		defer cancel()
		begin := time.Now()
		a := &botAnswer{seat: i, id: t.id, step: t.step, err: err}
		if err == nil {
			use, release, ok := thinkSlot(ctx, slots, r, in, wait)
			if ok {
				botChoose(ctx, use, a, func(v any) { logBotPanic(&r.bots.panicLogged, game, gameSeed, seed, t.step, i, v) })
			}
			release()
		}
		pace := answerPace
		if own && a.err == nil && a.intent.Kind != engine.IntentPass {
			pace = actionPace
		}
		wait := time.NewTimer(pace - time.Since(begin)) // thinking counts inside the pace
		defer wait.Stop()
		select {
		case <-ctx.Done():
			return
		case <-wait.C:
		}
		if ctx.Err() == nil {
			r.send(botReq(a))
		}
	}()
}

// botWorlds copies the game for bot seat i (world.For) on the room's
// goroutine. A panic there would end the room and the server with it:
// it is logged and becomes an error, so the bot's fallback move goes
// (Decision 12.12).
func (r *Room) botWorlds(i int, seed uint64) (worlds world.Func, err error) {
	defer func() {
		if v := recover(); v != nil {
			logBotPanic(&r.bots.panicLogged, r.recInfo.game, r.setup.Seed, seed, r.step, i, v)
			r.notePanic(i)
			worlds, err = nil, fmt.Errorf("server: bot panic: %v", v)
		}
	}()
	worldFor := r.rc.worldFor
	if worldFor == nil {
		worldFor = world.For
	}
	return worldFor(r.game, engine.PlayerID(i), r.known(i), seed)
}

// botChoose fills a with bot.Choose's move, on the thinker's goroutine.
// Choose and the worlds it imagines run on states the real game never
// reached; a panic there is handed to onPanic and becomes a's error, so
// the room makes the bot's fallback move and the server goes on
// (Decision 12.12).
func botChoose(ctx context.Context, in botai.Input, a *botAnswer, onPanic func(v any)) {
	defer func() {
		if v := recover(); v != nil {
			onPanic(v)
			a.intent, a.err, a.panicked = engine.Intent{}, fmt.Errorf("server: bot panic: %v", v), true
		}
	}()
	a.intent, a.err = botai.Choose(ctx, in)
}

// logBotPanic logs a bot's panic with what replays it: the room's game,
// its seed, the bot's seed, the step and the seat. The room's first
// panic logs the stack too; later ones one line, so a bot that panics
// every move does not flood the log (19.211).
func logBotPanic(logged *atomic.Bool, game string, gameSeed, botSeed uint64, step, seat int, v any) {
	if logged.CompareAndSwap(false, true) {
		log.Printf("server: game %s: bot panic: seed %d, bot seed %d, step %d, seat %d: %v\n%s", game, gameSeed, botSeed, step, seat, v, debug.Stack())
		return
	}
	log.Printf("server: game %s: bot panic: seed %d, bot seed %d, step %d, seat %d: %v", game, gameSeed, botSeed, step, seat, v)
}

// notePanic counts a panic of bot seat i; at botPanicLimit the seat
// plays forced answers only for the rest of the game, said in one line
// (19.211). Room goroutine only.
func (r *Room) notePanic(i int) {
	r.bots.guard.grow(len(r.seats))
	r.bots.guard.panics[i]++
	if r.bots.guard.panics[i] == botPanicLimit && !r.bots.guard.off[i] {
		r.bots.guard.off[i] = true
		log.Printf("server: game %s: %s panicked %d times: forced answers only for the rest of the game", r.recInfo.game, r.seats[i].name, botPanicLimit)
	}
}

// botHeld reports whether bot seat i gives only forced answers now:
// switched off by its panics, or past botTurnActs this turn.
func (r *Room) botHeld(i int) bool {
	g := &r.bots.guard
	g.grow(len(r.seats))
	if g.off[i] {
		return true
	}
	return r.game != nil && g.turn == r.game.Turn.Number && g.acts[i] >= botTurnActs
}

// noteAct counts bot seat i's applied move in; at botTurnActs the seat
// gives only forced answers until the turn ends, said in one line
// (19.210). A rollback inside the turn keeps the count; a load or a
// restart, a new room, starts over.
func (r *Room) noteAct(i int, in engine.Intent) {
	if in.Kind == engine.IntentPass || r.game == nil {
		return
	}
	g := &r.bots.guard
	g.grow(len(r.seats))
	if n := r.game.Turn.Number; g.turn != n {
		g.turn = n
		clear(g.acts)
	}
	g.acts[i]++
	if g.acts[i] == botTurnActs {
		log.Printf("server: game %s: seed %d, step %d: %s made %d moves in turn %d: forced answers only until the turn ends", r.recInfo.game, r.setup.Seed, r.step, r.seats[i].name, botTurnActs, g.turn)
	}
}

// botMove applies a thinker's answer like a client's intent: record,
// rollback history, automatic passes (Decision 12.7). An answer for an
// older step, or one that comes while the game is over, paused or
// voting, is dropped. An error or a refused intent gives the bot's
// fallback move, and is logged (Decision 12.10): the response timer may
// be off, so a bot never waits for it.
func (r *Room) botMove(a *botAnswer) {
	if a.seat < 0 || a.seat >= len(r.bots.thinkers) {
		return
	}
	t := r.bots.thinkers[a.seat]
	if t == nil || t.id != a.id {
		return // dropped already
	}
	r.bots.thinkers[a.seat] = nil
	if r.game == nil || r.game.Over || r.paused() || r.rbVote != nil || a.step != r.step {
		r.drive()
		return
	}
	p := engine.PlayerID(a.seat)
	name := r.seats[a.seat].name
	if a.panicked {
		r.notePanic(a.seat)
	}
	switch {
	case a.err == nil:
		in := a.intent
		in.Player = p
		turn := r.game.Turn.Number
		events, err := r.apply(in)
		if err == nil {
			if r.game.Turn.Number == turn {
				r.noteAct(a.seat, in)
			}
			r.after(events, true)
			return
		}
		if r.broken {
			return // the game ends (endBroken)
		}
		log.Printf("server: game %s: %s: the engine refused %+v: %v; the fallback move goes", r.recInfo.game, name, in, err)
	case errors.Is(a.err, errBotOff):
		// Logged once when it was switched off.
	default:
		log.Printf("server: game %s: %s has no move: %v; the fallback move goes", r.recInfo.game, name, a.err)
	}
	for _, in := range r.botFallbacks(p) {
		in.Player = p
		events, err := r.apply(in)
		if err == nil {
			r.after(events, true)
			return
		}
		if r.broken {
			return // the game ends (endBroken)
		}
		// Allowed gave what the engine refuses: an engine bug.
		log.Printf("server: game %s: engine bug: seed %d, step %d: %s's allowed %+v was refused: %v", r.recInfo.game, r.setup.Seed, r.step, name, in, err)
	}
	r.drive() // nothing went: the bot thinks again
}

// botFallbacks are a bot's moves when its own is missing or refused:
// first the forced answer of the response timer, then each allowed
// intent. forcedIntent completes a discard; the other allowed intents
// are complete as they are. Priority's forced answer is a pass, the
// end of the turn, or an owed attack (19.255). A bot never offers ¢
// (ADR 041, item 5.1).
func (r *Room) botFallbacks(p engine.PlayerID) []engine.Intent {
	var out []engine.Intent
	if in, ok := r.forcedIntent(p); ok {
		out = append(out, in)
	}
	if r.game.PromptFor(p).Kind != engine.PromptDiscard {
		for _, in := range r.game.Allowed(p) {
			if in.Kind != engine.IntentGive {
				out = append(out, in)
			}
		}
	}
	return out
}

// noteBotWork keeps the longest time the driver held the room: the
// work only bots cost it, the copies for the thinkers among it (23.8).
// A bot's move then costs the room what a player's intent does; Run
// logs a slow one as "a bot's move".
func (r *Room) noteBotWork(start time.Time) {
	d := time.Since(start)
	if int64(d) > r.bots.work.Load() {
		r.bots.work.Store(int64(d))
	}
}

// botBanTurn schedules a bot's ban on its ban turn (Decision 14.1).
func (r *Room) botBanTurn() bool {
	m := r.match
	if r.seats[m.order[m.turn]].bot == "" {
		return false
	}
	gen := m.gen
	m.timer = time.AfterFunc(r.botSecond(botAnswerPace), func() { r.send(request{what: "a bot's move", run: func(r *Room) { r.botBan(gen) }}) })
	return true
}

// botBan bans one random character of the pool for the bot whose ban
// turn it is (Decision 14.1).
func (r *Room) botBan(gen int) {
	m := r.match
	if m == nil || m.phase != protocol.PhaseBan || m.gen != gen || len(m.pool) == 0 {
		return
	}
	seat := m.order[m.turn]
	if r.seats[seat].bot == "" {
		return
	}
	r.banCard(seat, r.botRng().IntN(len(m.pool)))
}

// botPicks picks one random character of each bot's draft offer
// (Decision 14.2).
func (r *Room) botPicks() {
	m := r.match
	for i, s := range r.seats {
		if s.bot != "" && len(m.offers[i]) > 0 {
			m.picks[i] = m.offers[i][r.botRng().IntN(len(m.offers[i]))]
		}
	}
}
