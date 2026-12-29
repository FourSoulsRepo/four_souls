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
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"github.com/FourSoulsRepo/record"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/server/internal/history"
	"github.com/FourSoulsRepo/server/internal/store"
	"github.com/FourSoulsRepo/server/internal/world"
	"github.com/FourSoulsRepo/server/protocol"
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

// request is one piece of work for the room's goroutine: a client's
// message, or run, which the hub, a timer or a bot sends (GR-65). As
// the hub's run, it runs with the room's state to itself.
type request struct {
	client *Client // the sender, if any: a panic tells it
	msg    []byte  // a client's message, when run is nil
	run    func(*Room)
	// what names run's work in the logs; "" is "a request".
	what string
	// attach: run gives client its seat back; a room that stops first
	// closes the client's connection (shut).
	attach bool
	// bot is the move a botReq runs, for tests to read.
	bot *botAnswer
}

// attachReq gives a returning client its seat by token (N-08), with
// its dice look (V-19).
func attachReq(c *Client, token, dice string) request {
	return request{client: c, attach: true, run: func(r *Room) { r.attach(c, token, dice) }}
}

// leaveReq drops a client whose connection is gone.
func leaveReq(c *Client) request {
	return request{client: c, run: func(r *Room) { r.drop(c) }}
}

// botReq is a bot's move (ADR 033, Decision 12.6).
func botReq(a *botAnswer) request {
	return request{what: "a bot's move", bot: a, run: func(r *Room) { r.botMove(a) }}
}

// roomConfig is the server's settings a room reads. The hub holds one,
// built once from the Config (Start), and gives every room a copy
// (setUpRoom); a room may change its own copy, e.g. a tutorial keeps no
// record (GR-66).
type roomConfig struct {
	// second is one second of the ban, response and bot timers; tests
	// shorten it.
	second time.Duration
	// records is the folder for match records, saves for saved games
	// (N-11); "": none.
	records string
	saves   string
	// cards is the text of every known card, for records (RP-10); name
	// the server's name (N-18).
	cards []record.Card
	name  string
	// presence relays live aiming and hover (15.35); off drops it.
	presence bool
	// botThink is the hard bot's time budget per move (Decision 9.8);
	// botPlayouts caps a hard move's playouts (0: none). Tests set them,
	// with a long botThink, so a seeded bot game repeats under any load.
	botThink    time.Duration
	botPlayouts int
	// thinkSlots is the hub's share of hard thinkers, across its rooms
	// (Decision 17.2; GR-08); nil: no limit.
	thinkSlots *thinkShare
	// worldFor stands in for world.For when set: a test's bot panic, or
	// a test that checks where the bots think (19.282).
	worldFor func(*engine.Game, engine.PlayerID, engine.Known, uint64) (world.Func, error)
	// kickAway is how long every away seat must be away before a kick
	// vote opens (GR-11); 0: at once.
	kickAway time.Duration
	// emptyLimit ends a game or table nobody is connected to for that
	// long; gameLimit a game that long after it started. 0: never (N-20).
	emptyLimit time.Duration
	gameLimit  time.Duration
	// now and limitTick drive the limits; tests use a fake clock.
	now       func() time.Time
	limitTick time.Duration
	// crashKeep is how often a room with restart files writes its own
	// while its game changes (GR-27); 0: never. Tests shorten it.
	crashKeep time.Duration
}

// baseRoomConfig is a room's settings when no hub gives it any.
func baseRoomConfig() roomConfig {
	return roomConfig{second: time.Second, now: time.Now, limitTick: time.Minute, botThink: hardThink}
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

	// rc is the server's settings, from the hub (GR-66).
	rc    roomConfig
	votes []protocol.Vote // while paused (N-08)

	// The match record (6.9), in rc.records. path is fixed when the
	// room is made; over is read by the hub for downloads and hellos
	// (19.32).
	recInfo recordInfo
	steps   int         // applied steps, for the record of a saved game
	loaded  *store.Save // the save this room continues, until it starts (GR-47)
	stopped bool        // saved: the room ends, its players go back to the lobby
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

	// Kept over a server restart (N-20).
	n         int            // the game's number on the server
	host      string         // the nickname that opened the table
	born      time.Time      // when the game left the lobby
	kept      *store.Restart // the restart file this room continues, until it starts (GR-47)
	setupWait bool           // kept bans and picks start over once all are back
	notice    string         // told to each returning player once (N-20)
	noticed   []bool         // by seat
	grace     time.Time      // no kick vote before it: players come back

	// emptySince is when the last player left, for rc.emptyLimit (N-20).
	emptySince time.Time

	// Rollback (ADR 020, item 7): the history, only when the game's mode
	// allows rollback, and the rollback the next broadcast tells.
	hist   history.History
	rolled *protocol.Rollback
	// cut is the step where a server restart cut the history (item 10.6).
	cut int

	// The open Soft vote (item 5), its timer's number, and the end of
	// a vote the next broadcast tells. keepDeadline: the vote's end
	// leaves the response timer's deadline as it was (GR-101).
	rbVote       *softVote
	voteGen      int
	voteEnd      *protocol.RollbackEnd
	keepDeadline bool
	// Each seat's response clock over a pause (GR-102, pauseclock.go):
	// when it stopped, and the time it stood still.
	clockStop  []time.Time
	clockExtra []time.Duration

	// bots is the bot seats' state (ADR 033, Decisions 11 – 14).
	bots botSeats
	// panics logs a panic on the room's goroutine, or one the engine
	// recovered (logPanic). broken: an engine bug broke the game; it
	// ends after the request (endBroken).
	panics panicLog
	broken bool

	// The crash checkpoint (GR-27): the restart file is written every
	// rc.crashKeep while the game changes; 0: none (no restart
	// files). crashKept and crashKeepKey say what the last write
	// held.
	crashKept    bool
	crashKeepKey crashKeepKey

	// cast paces the broadcasts of cheap messages: votes, picks (GR-89).
	cast pacer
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
	r := &Room{in: make(chan request, 64), done: make(chan struct{}), setup: setup, opts: opts, seats: seats, rc: baseRoomConfig()}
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
// whether the room was still running. A stopped room's queue may still
// have room, and select picks either ready case: done goes first
// (19.314).
func (r *Room) send(req request) bool {
	if r.isShut() {
		return false
	}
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
			if req.attach {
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
		r.bots.thinking.Wait()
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
		r.cast.stop()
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
	tick := time.NewTicker(r.rc.limitTick)
	defer tick.Stop()
	var crashTick <-chan time.Time // nil: no crash checkpoints
	if r.rc.crashKeep > 0 {
		t := time.NewTicker(r.rc.crashKeep)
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
			what := req.what
			if what == "" {
				what = "a request"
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

// handle does one request: its run, or a client's message.
func (r *Room) handle(req request) {
	if req.run != nil {
		req.run(r)
		return
	}
	c := req.client
	env, err := protocol.Decode(req.msg)
	if err != nil {
		c.failErr(0, err)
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
		c.conn.Finish()
		return
	}
	if old := r.seats[i].client; old != nil && old != c {
		old.seat = -1
		old.conn.Close()
	}
	r.seats[i].client, r.seats[i].dice = c, dice
	c.seat = i
	r.clients = append(r.clients, c)
	// Its clock stops if the pause goes on (GR-102).
	r.syncClocks()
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
		c.failErr(env.ID, err)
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
	r.cast.sent(time.Now())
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
	// A seat that must answer sees its own deadline, the others the
	// next one; a paused game shows none (GR-102).
	if !r.deadline.IsZero() && !r.paused() {
		d := r.nextDue()
		if c.seat >= 0 && r.answers(c.seat) {
			d = r.seatDeadline(c.seat)
		}
		u.Deadline = d.UnixMilli()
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
	if r.hist.Shown() {
		u.RollbackMode, u.RollbackFrom, u.Rollback, u.RollbackCut = r.opts.Rollback, r.hist.From(), r.rolled, r.cut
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
		r.seats[c.seat].awaySince = r.rc.now()
		r.dropPresence(c.seat)
		r.relayPresence(c, protocol.Presence{Seat: c.seat}) // its arrow goes
		// Its own clock runs; the others' stop (GR-102).
		r.syncClocks()
		if r.rbVote != nil && r.paused() {
			// The pause ends the vote; it may be asked again (ADR 020).
			r.endVote(protocol.VoteLeft)
			c.seat = -1
			return
		}
		if r.paused() {
			r.stopTimer() // the deadline stays (GR-102)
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
