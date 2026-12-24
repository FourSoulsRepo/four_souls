package server

import (
	"slices"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/server/config"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// Response timer limits (N-07).
const (
	minResponseTimer = 60
	maxResponseTimer = 600
	// animationAllowance is added to the response timer so clients can
	// finish showing what happened.
	animationAllowance = 5
)

// maxAutoSteps bounds the automatic passes after one intent.
const maxAutoSteps = 1000

// after runs automatic passes, then sends everyone the result and
// restarts the response timer (6.7). applied: an intent changed the game.
func (r *Room) after(events []engine.Event, applied bool) {
	if applied {
		r.step++
	}
	for range maxAutoSteps {
		in, ok := r.autoIntent()
		if !ok {
			break
		}
		more, err := r.apply(in)
		if err != nil {
			break // the engine said no; wait for the player
		}
		events = append(events, more...)
		r.step++
	}
	r.restartTimer()
	r.broadcast(events)
	if r.game.Over {
		r.closeRecord(true)
		// A finished game is never brought back (GR-27).
		r.dropCrashKeep()
		// After the final update: nothing can roll back now (GR-48).
		r.freeOver()
		if !r.over.Swap(true) && r.hub != nil { // after the close: a download reads the whole record
			r.hub.post(hubRequest{run: (*Hub).lobbyChanged}) // the lobby drops it (19.166)
		}
	}
}

// autoIntent is a pass the server makes for the waiting player: one who
// can do nothing but pass (N-05, N-09), or one waiting for their turn
// (N-16).
func (r *Room) autoIntent() (engine.Intent, bool) {
	g := r.game
	r.endWaits()
	if g.Over || r.paused() || r.rbVote != nil {
		return engine.Intent{}, false
	}
	w := g.Prompt()
	for _, p := range w.Who() {
		if p >= 0 && int(p) < len(r.seats) && r.seats[p].kicked {
			return r.forcedIntent(p) // a kicked seat stays empty (N-08)
		}
	}
	if w.Kind != engine.PromptPriority {
		return engine.Intent{}, false
	}
	pass := engine.Intent{Player: w.Player, Kind: engine.IntentPass}
	if !g.CanAct(w.Player) || r.seats[w.Player].wait {
		return pass, true
	}
	return engine.Intent{}, false
}

// waitTurn turns "wait for my turn" on or off (N-16).
func (r *Room) waitTurn(c *Client, env protocol.Envelope) {
	var m protocol.WaitTurn
	if err := env.Unpack(&m); err != nil {
		c.fail(env.ID, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
		return
	}
	if c.seat < 0 || r.game == nil {
		c.fail(env.ID, protocol.ErrNotSeated, errNotSeated.Msg())
		return
	}
	r.seats[c.seat].wait = m.On
	r.seats[c.seat].waitSeq = r.game.StackSeq
	r.after(nil, false)
}

// explain answers a click on a card: why it can't be used now. The
// reasons come only when asked; every update carries the turn actions.
func (r *Room) explain(c *Client, env protocol.Envelope) {
	var m protocol.Explain
	if err := env.Unpack(&m); err != nil {
		c.fail(env.ID, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
		return
	}
	if c.seat < 0 || r.game == nil {
		c.fail(env.ID, protocol.ErrNotSeated, errNotSeated.Msg())
		return
	}
	c.send(protocol.TypeExplained, env.ID, explained(r.game, c.seat, m.Object))
}

// explained is why seat can't use the object now. The list is never
// nil: a usable card, or a game that is over, answers [] and not null,
// which the client would fail on (19.248).
func explained(g *engine.Game, seat, object int) protocol.Explained {
	blocked := g.BlockedCard(engine.PlayerID(seat), engine.ObjectID(object))
	if blocked == nil {
		blocked = []engine.Block{}
	}
	return protocol.Explained{Object: object, Blocked: blocked}
}

// endWaits stops "wait for my turn" once the turn before the player's
// own ends: the end window is their last chance to act (N-16). It also
// stops when another player targets them or their cards (15.84).
func (r *Room) endWaits() {
	for i := range r.seats {
		p := engine.PlayerID(i)
		if r.seats[i].wait && (r.waitOver(p) || r.targeted(p, r.seats[i].waitSeq)) {
			r.seats[i].wait = false
		}
	}
}

// waitOver: it is p's turn, or the player before p in seat order has
// declared the end of the turn, died, or reached its end phase.
func (r *Room) waitOver(p engine.PlayerID) bool {
	t := r.game.Turn
	if r.game.Over || t.Active == p {
		return true
	}
	before := (int(t.Active)+1)%len(r.game.Players) == int(p)
	return before && (t.EndDeclared || t.DeathEnd || t.Step >= engine.StepEndTriggers)
}

// targeted: a stack item newer than seq may hurt p (Game.Threatens:
// targets, damage, takes; 15.84 – 15.86).
func (r *Room) targeted(p engine.PlayerID, seq int) bool {
	for _, it := range r.game.Stack {
		if it.ID > seq && r.game.Threatens(it, p) {
			return true
		}
	}
	return false
}

// restartTimer starts the response timer for whoever must answer now.
func (r *Room) restartTimer() {
	if r.timer != nil {
		r.timer.Stop()
		r.timer = nil
	}
	r.timerGen++
	r.deadline = time.Time{}
	if r.opts.ResponseTimer == 0 || r.game.Over || r.paused() || r.rbVote != nil {
		return
	}
	d := time.Duration(r.opts.ResponseTimer+animationAllowance) * r.rc.second
	r.deadline = time.Now().Add(d)
	gen := r.timerGen
	r.timer = time.AfterFunc(d, func() { r.send(request{run: func(r *Room) { r.timeUp(gen) }}) })
}

// timeUp answers for a player whose response timer ran out (N-07): pass
// or end the turn; a discard takes the first cards; a choice takes the
// first option. Start-of-game choices open at once share the timer:
// each player still choosing gets the answer (20.22). When no answer
// goes, the timer starts again, so it never stays at zero (19.255).
func (r *Room) timeUp(gen int) {
	if gen != r.timerGen || r.game == nil || r.game.Over || r.paused() || r.rbVote != nil {
		return
	}
	answered := false
	for _, p := range r.game.Prompt().Who() {
		if r.game.Over || !slices.Contains(r.game.Prompt().Who(), p) {
			continue
		}
		in, ok := r.forcedIntent(p)
		if !ok {
			continue
		}
		events, err := r.apply(in)
		if err != nil {
			continue
		}
		r.after(events, true)
		answered = true
	}
	if !answered {
		r.after(nil, false)
	}
}

// paused: a running game waits for a seated player who left (N-08).
func (r *Room) paused() bool {
	return r.game != nil && !r.game.Over && len(r.away()) > 0
}

// away lists the seats whose player left and was not kicked. A bot's
// seat is never away (ADR 033, Decision 11.2).
func (r *Room) away() []int {
	var out []int
	for i, s := range r.seats {
		if s.client == nil && !s.kicked && s.bot == "" {
			out = append(out, i)
		}
	}
	return out
}

// resume continues a game once nobody is away any more.
func (r *Room) resume() {
	if r.game == nil {
		return
	}
	if !r.paused() {
		r.votes = nil
		r.after(nil, false)
		return
	}
	r.broadcast(nil)
}

// vote records a connected player's vote while the game is paused.
// When more than half of them vote to kick, every missing player is
// kicked; their seats stay empty (N-08).
func (r *Room) vote(c *Client, env protocol.Envelope) {
	var m protocol.Vote
	if err := env.Unpack(&m); err != nil {
		c.fail(env.ID, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
		return
	}
	if c.seat < 0 || !r.paused() {
		c.fail(env.ID, protocol.ErrBadMessage, errNoVote.Msg())
		return
	}
	if m.Kick && time.Now().Before(r.grace) {
		c.fail(env.ID, protocol.ErrBadMessage, errRestartWait.Msg())
		return
	}
	if d := r.kickWait(); m.Kick && d > 0 {
		c.fail(env.ID, protocol.ErrBadMessage, errKickWait.Msg(engine.N("s", seconds(d)), engine.N("n", seconds(r.rc.kickAway))))
		return
	}
	r.votes = slices.DeleteFunc(r.votes, func(v protocol.Vote) bool { return v.Seat == c.seat })
	r.votes = append(r.votes, protocol.Vote{Seat: c.seat, Kick: m.Kick})
	connected, kicks := 0, 0
	for _, s := range r.seats {
		if s.client != nil {
			connected++
		}
	}
	for _, v := range r.votes {
		if v.Kick {
			kicks++
		}
	}
	if kicks*2 <= connected {
		r.broadcast(nil)
		return
	}
	for _, i := range r.away() {
		r.seats[i].kicked = true
	}
	r.votes = nil
	r.after(nil, false)
}

// kickAwayDefault is how long a seat must be away before the others
// may vote to kick it (config.DefaultKickSeconds).
const kickAwayDefault = config.DefaultKickSeconds * time.Second

// kickWait is how long until a kick vote opens: every away seat must
// have been away kickAway, as a kick kicks them all. A seat away since
// the room began counts from the room's start.
func (r *Room) kickWait() time.Duration {
	if r.rc.kickAway <= 0 {
		return 0
	}
	now := r.rc.now()
	var wait time.Duration
	for _, i := range r.away() {
		since := r.seats[i].awaySince
		if since.IsZero() {
			since = r.born
		}
		if since.IsZero() {
			since = now
		}
		wait = max(wait, since.Add(r.rc.kickAway).Sub(now))
	}
	return wait
}

// forcedIntent is the minimal answer for waiting player p, when the
// player is out of time or kicked: pass or end the turn; a discard
// takes the first cards; a choice takes the first option; an order
// keeps the cards as they are; a throw throws (15.59). A player who
// owes an attack can neither pass nor end the turn (R-ATK-03,
// R-KRAMPUS-13, R-TURN-09): they attack, and the target question
// then takes its first option too (19.255).
func (r *Room) forcedIntent(p engine.PlayerID) (engine.Intent, bool) {
	w := r.game.PromptFor(p)
	allowed := r.game.Allowed(p)
	if len(allowed) == 0 {
		return engine.Intent{}, false
	}
	switch w.Kind {
	case engine.PromptPriority:
		for _, kind := range []engine.IntentKind{engine.IntentPass, engine.IntentEndTurn, engine.IntentAttack} {
			if i := slices.IndexFunc(allowed, func(x engine.Intent) bool { return x.Kind == kind }); i >= 0 {
				return allowed[i], true
			}
		}
		return engine.Intent{}, false
	case engine.PromptDiscard:
		in := allowed[0]
		in.Objects = in.Objects[:w.Count]
		return in, true
	case engine.PromptChoose, engine.PromptOrder, engine.PromptThrow:
		return allowed[0], true
	case engine.PromptNone, engine.PromptGameOver:
		return engine.Intent{}, false
	}
	return engine.Intent{}, false
}
