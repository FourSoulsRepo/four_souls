// Package server runs games for networked clients (ADR 006): a lobby
// hub, one room per running game, whatever the transport.
package server

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	mrand "math/rand/v2"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/world"
	"github.com/FourSoulsRepo/record"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// roomSeat is one place at the table. Its token lets a player come back.
type roomSeat struct {
	name   string
	token  string
	client *Client
	wait   bool // "wait for my turn": pass until the turn before ends (N-16)
	// waitSeq is the last stack ID when the wait began; a newer item
	// that targets the player ends it (15.84).
	waitSeq int
	kicked  bool    // empty for good after a vote (N-08)
	dice    string  // the dice look (V-19); kept while the player is away
	sample  sampler // presence messages (15.35, 20.13)
	// bot is the level of a bot's seat, "" for a player's; botN its
	// number. A bot seat has no client and no token, and is never away
	// (ADR 033, Decision 11).
	bot  string
	botN int
	// awaySince is when the player left (drop); zero while connected,
	// or for a seat away since the room began (GR-11).
	awaySince time.Time
}

type request struct {
	client  *Client
	msg     []byte
	leave   bool
	attach  string // the token of a client coming back
	dice    string // the returning client's dice look (V-19)
	timeout int    // a ban turn's timer ran out (its turn number)
	respond int    // the response timer ran out (its number)
	voteUp  int    // a Soft vote's time ran out (its number)
	// presence: a seat's waiting presence may go (seat + 1, 20.13).
	presence int
	bot      *botAnswer // a bot's move (ADR 033, Decision 12.6)
	botBan   int        // a bot's ban turn is due (its turn number)
}

// Room runs one game. Only its goroutine (Run) touches the game. It
// starts with the ban and pick phase, if the setup has one (6.6).
type Room struct {
	in      chan request
	done    chan struct{}
	setup   engine.Setup
	opts    protocol.Options
	match   *matchSetup  // the ban and pick phase; nil once playing
	game    *engine.Game // nil until the characters are chosen
	step    int
	seats   []roomSeat
	clients []*Client
	tokens  []string // read by the hub; fixed when the room is made

	// mail holds the hub's requests, attaches and leaves: the hub never
	// blocks on a room (post; GR-16). shut closes it and done, once.
	mail     mailbox[request]
	shutOnce sync.Once

	// second is one second of the ban and response timers; tests shorten it.
	second time.Duration
	votes  []protocol.Vote // while paused (N-08)

	// The match record (6.9). path is fixed when the room is made; over
	// is read by the hub for downloads and hellos (19.32).
	recDir  string
	recInfo recordInfo
	steps   int // applied steps, for the record of a saved game
	saves   string
	loaded  *saveFile // the save this room continues, until it starts (GR-47)
	stopped bool      // saved: the room ends, its players go back to the lobby
	// handedBack: backToLobby ran. A save or an end hands the players
	// back before they hear of it, so their next message reaches the
	// lobby, never this room (19.198).
	handedBack bool
	hub        *Hub
	rec        *record.Writer
	path       string
	over       atomic.Bool
	timer      *time.Timer // the response timer (N-07)
	timerGen   int
	deadline   time.Time

	// pub is the public table presence checks against, for pubStep of
	// pubGame (15.35).
	pub     *publicTable
	pubGame *engine.Game
	pubStep int
	// view is the shared part of the game's view, built once per game
	// state for the record, the bots' memory and every client (EV-41).
	view viewCache
	// viewBuilds counts the view bases built, for tests.
	viewBuilds int
	// presenceOn relays presence; the server's operator may turn it off.
	presenceOn bool

	// Kept over a server restart (N-20).
	n         int          // the game's number on the server
	host      string       // the nickname that opened the table
	born      time.Time    // when the game left the lobby
	kept      *restartFile // the restart file this room continues, until it starts (GR-47)
	setupWait bool         // kept bans and picks start over once all are back
	notice    string       // told to each returning player once (N-20)
	noticed   []bool       // by seat
	grace     time.Time    // no kick vote before it: players come back
	// kickAway is how long every away seat must be away before a kick
	// vote opens (GR-11); 0: at once. From the hub.
	kickAway time.Duration

	// Idle limits (N-20): the hub's, with its clock.
	emptyLimit time.Duration
	gameLimit  time.Duration
	emptySince time.Time // when the last player left
	now        func() time.Time
	limitTick  time.Duration

	// Rollback (ADR 020, item 7): the base state, its step number, and
	// the live steps since; only when the game's mode allows rollback.
	base     []byte
	baseStep int
	live     []liveStep
	rolled   *protocol.Rollback // the rollback the next broadcast tells
	// cut is the step where a server restart cut the history (item 10.6).
	cut int
	// godFrom is Godmode's first target once a game passed godDepth
	// live steps; it only moves forward (GR-49). 0: the base's next.
	godFrom int
	// overFreed: the game is over and freeOver let go of its history;
	// updates still name the rollback mode (GR-48).
	overFreed bool

	// checks are the checkpoints after the base, oldest first; sinceCheck
	// counts the live steps since the latest (EV-47).
	checks     []checkpoint
	sinceCheck int

	// The open Soft vote (item 5), its timer's number, and the end of
	// a vote the next broadcast tells.
	rbVote  *softVote
	voteGen int
	voteEnd *protocol.RollbackEnd

	// Bots (ADR 033, Decisions 11 – 14): the open thinker of each seat,
	// the last thinker's number, the bots' random source, each hard
	// seat's memory (nil for the others; Decision 19), the hard bot's
	// time budget,
	// and the longest time the driver held the room, in nanoseconds.
	// worldFor stands in for world.For when set: a test's bot panic, or
	// a test that checks where the bots think (19.282).
	thinkers []*thinker
	due      []int // bot seats to think, for Run to start (startThinkers)
	thinkN   int
	botRand  *mrand.Rand
	memory   []*world.Memory
	botThink time.Duration
	// botPlayouts caps a hard move's playouts (0: none); tests set it,
	// with a long botThink, so a seeded bot game repeats under any load.
	botPlayouts int
	// botGuard counts each bot seat's panics this game and its moves this
	// turn; a seat past either limit plays forced answers only (19.210,
	// 19.211). Room goroutine only.
	botGuard botGuard
	// panicLogged: a bot panic of this room already logged its stack;
	// later ones log one line (19.211). Any goroutine.
	panicLogged atomic.Bool
	// stackLogged: a panic on the room's goroutine, or one the engine
	// recovered, already logged its stack (logPanic). broken: an engine
	// bug broke the game; it ends after the request (endBroken).
	stackLogged bool
	broken      bool
	// thinkSlots is the hub's share of hard thinkers; nil: no limit.
	thinkSlots *thinkShare
	botWork    atomic.Int64
	worldFor   func(*engine.Game, engine.PlayerID, engine.Known, uint64) (world.Func, error)

	// thinking counts the open thinker goroutines; the room's end waits
	// for them (GR-18).
	thinking sync.WaitGroup
	// The crash checkpoint (GR-27): the restart file is written every
	// crashKeepEvery while the game changes; 0: none (no restart
	// files). crashKept and crashKeepKey say what the last write
	// held.
	crashKeepEvery time.Duration
	crashKept      bool
	crashKeepKey   crashKeepKey
}

// NewRoom prepares a game for seated players; it starts in Run. The
// options must have passed checkOptions.
func NewRoom(setup engine.Setup, opts protocol.Options, seats []roomSeat) (*Room, error) {
	if setup.Players != len(seats) {
		return nil, fmt.Errorf("server: %d seats for %d players", len(seats), setup.Players)
	}
	if len(seats) > 0 && seats[0].bot != "" {
		// Seat 0 is the host's; a bot is never the host (ADR 033,
		// Decision 10.12; 19.205). Every way a room is made checks here.
		return nil, errors.New("server: a bot on seat 0, the host's")
	}
	r := &Room{in: make(chan request, 64), done: make(chan struct{}), setup: setup, opts: opts, seats: seats, second: time.Second, now: time.Now, limitTick: time.Minute, botThink: hardThink}
	for i, s := range seats {
		r.tokens = append(r.tokens, s.token)
		if s.client != nil {
			s.client.seat = i
			r.clients = append(r.clients, s.client)
		}
	}
	return r, nil
}

// hasToken reports whether a seat belongs to the token. Safe from any
// goroutine: tokens never change. A bot's seat has the empty token, so
// the empty token belongs to no seat: no token ever gets a bot's seat.
func (r *Room) hasToken(token string) bool { return r.seatOf(token) >= 0 }

// seatOf is the seat a token belongs to, or -1; never a bot's.
func (r *Room) seatOf(token string) int {
	if token == "" {
		return -1
	}
	return slices.Index(r.tokens, token)
}

// send passes a request to the room unless it has stopped. It reports
// whether the room was still running.
func (r *Room) send(req request) bool {
	select {
	case r.in <- req:
		return true
	case <-r.done:
		return false
	}
}

// isShut reports whether the room has stopped taking requests.
func (r *Room) isShut() bool {
	select {
	case <-r.done:
		return true
	default:
		return false
	}
}

// post queues a request from the hub's goroutine. It never blocks, so
// the hub never waits on a full room queue while the room waits on it
// (GR-16). The hub's requests keep their order: an attach, then a leave
// of the same client. It reports false once the room has stopped.
func (r *Room) post(req request) bool {
	return r.mail.put(req)
}

// shut stops the room taking requests, once: done closes, the mailbox
// too. A client whose attach still waited there gets its connection
// closed: the app reconnects and finds the lobby. No client of the room
// keeps a resync waiting at it, or the room stays in memory (GR-22).
// Room goroutine only.
func (r *Room) shut() {
	r.shutOnce.Do(func() {
		close(r.done)
		for _, req := range r.mail.close() {
			if req.attach != "" {
				req.client.room.CompareAndSwap(r, nil)
				req.client.resyncAt.CompareAndSwap(r, nil)
				req.client.conn.Close()
			}
		}
		for _, c := range r.clients {
			c.resyncAt.CompareAndSwap(r, nil)
		}
	})
}

// died cleans up after a panic the room's last guard caught (GR-17):
// the room stops taking requests, leaves the game list, and its players
// hear the game broke and go back to the lobby. Room goroutine only, as
// the room's own Run is over.
func (r *Room) died() {
	r.safely(nil, "the cleanup", func() {
		r.shut()
		if r.handedBack {
			return // the hub has its request already
		}
		n := protocol.Notice{Kind: protocol.NoticeBroken, Game: r.recInfo.game}
		r.backToLobby()
		for _, c := range r.clients {
			c.send(protocol.TypeNotice, 0, n)
		}
	})
}

// Run starts the setup or the game, then handles requests until ctx
// ends; then it closes every connection.
func (r *Room) Run(ctx context.Context) {
	defer func() {
		r.stopThinkers()
		r.closeRecord(false)
		r.shut()
		// After done: a thinker that sends its move now gives up (GR-18).
		r.thinking.Wait()
		if r.stopped {
			r.dropCrashKeep() // a clean end: nothing to bring back (GR-27)
			r.backToLobby()
			return
		}
		if r.match != nil && r.match.timer != nil {
			r.match.timer.Stop()
		}
		if r.timer != nil {
			r.timer.Stop()
		}
		r.closeVote()
		for _, c := range r.clients {
			c.conn.Close()
		}
	}()
	// Each piece of work runs safely: a panic costs it, not the room or
	// the server (ADR 048, Decision 4).
	r.safely(nil, "the start", func() {
		switch {
		case r.kept != nil:
			r.resumeKept()
		case r.loaded != nil:
			r.resumeLoaded()
		default:
			r.beginSetup()
		}
	})
	r.endBroken()
	tick := time.NewTicker(r.limitTick)
	defer tick.Stop()
	var crashTick <-chan time.Time // nil: no crash checkpoints
	if r.crashKeepEvery > 0 {
		t := time.NewTicker(r.crashKeepEvery)
		defer t.Stop()
		crashTick = t.C
	}
	for !r.stopped {
		r.safely(nil, "the bots' start", func() { r.startThinkers(ctx) })
		select {
		case <-ctx.Done():
			r.safely(nil, "the keep", r.keep)
			return
		case req := <-r.in:
			start := time.Now()
			what := "a request"
			if req.bot != nil || req.botBan > 0 {
				what = "a bot's move"
			}
			r.safely(req.client, what, func() { r.handle(req) })
			r.endBroken()
			r.logStall(what, start)
		case <-r.mail.wait():
			start := time.Now()
			for _, req := range r.mail.take() {
				r.safely(req.client, "a lobby request", func() { r.handle(req) })
				r.endBroken()
			}
			r.logStall("a lobby request", start)
		case <-tick.C:
			start := time.Now()
			r.safely(nil, "the limit check", r.checkLimits)
			r.endBroken()
			r.logStall("the limit check", start)
		case <-crashTick:
			start := time.Now()
			r.safely(nil, "the checkpoint", func() { r.crashKeep(false) })
			r.logStall("the checkpoint", start)
		}
	}
}

// stallLimit is how long one request may hold the room before the server
// logs it, so a slow game step shows in the log (18.17).
const stallLimit = 100 * time.Millisecond

// logStall logs what held the room since start, when it took too long.
func (r *Room) logStall(what string, start time.Time) {
	if d := time.Since(start); d > stallLimit {
		log.Printf("server: game %s: %s took %v", r.recInfo.game, what, d.Round(time.Millisecond))
	}
}

func (r *Room) handle(req request) {
	c := req.client
	switch {
	case req.leave:
		r.drop(c)
		return
	case req.attach != "":
		r.attach(c, req.attach, req.dice)
		return
	case req.timeout > 0:
		r.banTimeout(req.timeout)
		return
	case req.respond > 0:
		r.timeUp(req.respond)
		return
	case req.voteUp > 0:
		r.voteTimeUp(req.voteUp)
		return
	case req.presence > 0:
		r.flushPresence(req.presence - 1)
		return
	case req.bot != nil:
		r.botMove(req.bot)
		return
	case req.botBan > 0:
		r.botBan(req.botBan)
		return
	}
	env, err := protocol.Decode(req.msg)
	if err != nil {
		c.fail(0, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
		return
	}
	switch env.Type {
	case protocol.TypeIntent:
		r.intent(c, env)
	case protocol.TypeResync:
		c.resyncAt.CompareAndSwap(r, nil) // a new one may wait again
		r.update(c, nil, r.viewBase())
	case protocol.TypeBan:
		r.ban(c, env)
	case protocol.TypePick:
		r.pick(c, env)
	case protocol.TypeWaitTurn:
		r.waitTurn(c, env)
	case protocol.TypeExplain:
		r.explain(c, env)
	case protocol.TypeVote:
		r.vote(c, env)
	case protocol.TypeSave:
		r.save(c, env)
	case protocol.TypeEnd:
		r.end(c, env)
	case protocol.TypePresence:
		r.presence(c, env)
	case protocol.TypeRollback:
		r.rollback(c, env)
	case protocol.TypeRollbackVote:
		r.rollbackVote(c, env)
	case protocol.TypeRollbackCancel:
		r.rollbackCancel(c, env)
	default:
		c.fail(env.ID, protocol.ErrBadMessage, errNotDuringGame.Msg(engine.Str("type", env.Type)))
	}
}

// attach gives a returning player their seat back (N-08).
func (r *Room) attach(c *Client, token, dice string) {
	i := r.seatOf(token)
	if i < 0 || r.seats[i].kicked {
		c.fail(0, protocol.ErrNotSeated, errNoSeat.Msg())
		c.conn.Close()
		return
	}
	if old := r.seats[i].client; old != nil && old != c {
		old.seat = -1
		old.conn.Close()
	}
	r.seats[i].client, r.seats[i].dice = c, dice
	c.seat = i
	r.clients = append(r.clients, c)
	r.tellEngine(c) // only a game kept over a restart has a notice
	if r.setupWait && r.everyoneBack() {
		r.setupWait = false
		r.beginSetup()
		return
	}
	if r.match != nil {
		r.broadcastSetup()
		return
	}
	r.resume()
}

// intent applies a seated player's intent and updates everyone.
func (r *Room) intent(c *Client, env protocol.Envelope) {
	if c.seat < 0 {
		c.fail(env.ID, protocol.ErrNotSeated, errSeatedActs.Msg())
		return
	}
	if r.game == nil {
		c.fail(env.ID, protocol.ErrBadMessage, errNotStarted.Msg())
		return
	}
	if r.paused() {
		c.fail(env.ID, protocol.ErrPaused, errPaused.Msg())
		return
	}
	if r.rbVote != nil {
		c.fail(env.ID, protocol.ErrRollback, errRollbackVoteWait.Msg())
		return
	}
	var m protocol.Intent
	if err := env.Unpack(&m); err != nil {
		c.fail(env.ID, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
		return
	}
	in := m.Intent
	in.Player = engine.PlayerID(c.seat) // a client acts only for its own seat
	events, err := r.apply(in)
	var re *engine.RuleError
	switch {
	case errors.As(err, &re):
		say := re.Msg()
		c.send(protocol.TypeError, env.ID, protocol.Error{Code: protocol.ErrRefused, Message: re.Reason, Rule: re.Rule, Text: &say})
		return
	case err != nil:
		// An engine bug, logged by apply; the player reads no panic and
		// no stack (ADR 048, Decision 4.3).
		c.fail(env.ID, protocol.ErrInternal, errInternal.Msg())
		return
	}
	r.after(events, true)
}

// broadcast sends every client its update; during the setup phase,
// the setup.
func (r *Room) broadcast(events []engine.Event) {
	if r.game == nil {
		for _, c := range r.clients {
			r.update(c, events, engine.ViewBase{})
		}
		return
	}
	// The shared part of the view is built once for every client (18.17)
	// and shared with the record of the same step (EV-41).
	base := r.viewBase()
	// Every spectator sees the same view and may do nothing: one update
	// is built and encoded for all of them (GR-42). A seat's update has
	// its hand and its intents, so it is never shared.
	var spect []byte
	for _, c := range r.clients {
		if c.seat >= 0 {
			r.update(c, events, base)
			continue
		}
		if spect == nil {
			spect = r.updateMsg(c, events, base)
		}
		c.sendMsg(spect)
	}
	// Bots think (ADR 033, Decision 12.1); a hard seat's memory saw
	// each step already (apply).
	if r.hasBots() {
		r.drive()
	}
}

// seatViews lists the seats' nicknames and connections.
func (r *Room) seatViews() []protocol.Seat {
	seats := make([]protocol.Seat, len(r.seats))
	for i, s := range r.seats {
		seats[i] = protocol.Seat{Seat: i, Name: s.name, Connected: s.client != nil, Kicked: s.kicked, Dice: s.dice, Bot: s.bot, BotN: s.botN}
	}
	return seats
}

// viewCache holds a ViewBase with the game state it was built from.
// A step moves Applied and Chain on; a rollback, a load or a new game
// brings another *Game. The cache keeps the old game alive, so a new
// game never takes its address.
type viewCache struct {
	game    *engine.Game
	applied int
	chain   uint64
	base    engine.ViewBase
	ok      bool
}

// viewBase is the shared view of the game now, or nothing before it
// starts. It is built once per game state (EV-41); the engine forbids
// reusing a ViewBase after the game changed, and the key says when.
func (r *Room) viewBase() engine.ViewBase {
	if r.game == nil {
		return engine.ViewBase{}
	}
	c := &r.view
	if c.ok && c.game == r.game && c.applied == r.game.Applied && c.chain == r.game.Chain {
		return c.base
	}
	r.viewBuilds++
	*c = viewCache{game: r.game, applied: r.game.Applied, chain: r.game.Chain, base: r.game.ViewBase(), ok: true}
	return c.base
}

// dropView forgets the cached view base: the game changed without a
// step, so its key did not move.
func (r *Room) dropView() {
	r.view = viewCache{}
}

// update sends one client its view, events and allowed intents.
func (r *Room) update(c *Client, events []engine.Event, base engine.ViewBase) {
	if r.game == nil {
		if r.match != nil {
			r.sendSetup(c)
		}
		return
	}
	c.sendMsg(r.updateMsg(c, events, base))
}

// updateMsg is the encoded update for c; the game has started.
func (r *Room) updateMsg(c *Client, events []engine.Event, base engine.ViewBase) []byte {
	v := engine.Viewer{Kind: engine.ViewSpectator}
	var allowed []engine.Intent
	var blocked []engine.Block
	if c.seat >= 0 {
		v = engine.Viewer{Kind: engine.ViewPlayer, Player: engine.PlayerID(c.seat)}
		allowed = r.game.Allowed(engine.PlayerID(c.seat))
		blocked = r.game.BlockedTurn(engine.PlayerID(c.seat))
	}
	u := protocol.Update{
		Step: r.step, Events: engine.FilterEvents(events, v), View: r.game.ViewFor(base, v), Allowed: allowed, Seats: r.seatViews(),
		Aims: r.game.Aims(allowed), Blocked: blocked, You: c.seat,
	}
	if !r.deadline.IsZero() {
		u.Deadline = r.deadline.UnixMilli()
	}
	if c.seat >= 0 {
		u.WaitTurn = r.seats[c.seat].wait
	}
	if r.paused() {
		u.Pause = &protocol.Pause{Away: r.away(), Votes: slices.Clone(r.votes)}
		if time.Now().Before(r.grace) {
			u.Pause.Grace = r.grace.UnixMilli()
		}
	}
	if r.base != nil || r.overFreed {
		u.RollbackMode, u.RollbackFrom, u.Rollback, u.RollbackCut = r.opts.Rollback, r.rollbackFrom(), r.rolled, r.cut
		if !r.game.Over {
			u.RollbackLast = r.lastTarget()
		}
		if r.opts.Rollback == protocol.RollbackSoft && !r.game.Over {
			u.RollbackVote, u.RollbackEnd = r.voteView(), r.voteEnd
		}
	}
	return encode(protocol.TypeUpdate, 0, u)
}

// drop forgets a connection; its seat stays for its token. During a
// game this pauses it for everyone (N-08).
func (r *Room) drop(c *Client) {
	r.clients = slices.DeleteFunc(r.clients, func(x *Client) bool { return x == c })
	if c.seat >= 0 && r.seats[c.seat].client == c {
		r.seats[c.seat].client = nil
		r.seats[c.seat].wait = false
		r.seats[c.seat].awaySince = r.now()
		r.dropPresence(c.seat)
		r.relayPresence(c, protocol.Presence{Seat: c.seat}) // its arrow goes
		if r.rbVote != nil && r.paused() {
			// The pause ends the vote; it may be asked again (ADR 020).
			r.endVote(protocol.VoteLeft)
			c.seat = -1
			return
		}
		if r.paused() {
			r.restartTimer() // stops it while paused
		}
		r.broadcast(nil)
	}
	c.seat = -1
}

// validToken: 32 lowercase hex digits, as newToken makes them.
func validToken(s string) bool {
	if len(s) != 32 {
		return false
	}
	_, err := hex.DecodeString(s)
	return err == nil && strings.ToLower(s) == s
}

// newToken returns 128 random bits as hex (ADR 006).
func newToken() string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		panic(err) // crypto/rand does not fail on supported systems
	}
	return hex.EncodeToString(b)
}

// backToLobby hands the room's players back to the lobby after a save.
func (r *Room) backToLobby() {
	if r.handedBack {
		return
	}
	r.handedBack = true
	for _, c := range r.clients {
		c.room.Store(nil)
	}
	if r.hub == nil {
		return
	}
	r.hub.post(hubRequest{run: func(h *Hub) {
		h.games = slices.DeleteFunc(h.games, func(g started) bool { return g.room == r })
		h.lobbyChanged()
	}})
}
