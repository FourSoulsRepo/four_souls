package server

import (
	"errors"
	"log"
	"slices"
	"time"

	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/server/internal/history"
	"github.com/FourSoulsRepo/server/internal/store"
	"github.com/FourSoulsRepo/server/protocol"
)

// A game with a rollback mode keeps its rollback history (package
// history, ADR 020 items 7 to 10). Godmode rolls back at once; Soft
// stops at barriers and asks the other players (items 3 to 5). Here is
// the room's glue: when the history changes, the rollback request, and
// the Soft vote.

// beforeStep runs before the room applies in: a whole-state sum before
// a possible rollback target (EV-15).
func (r *Room) beforeStep(in engine.Intent) { r.hist.BeforeStep(r.game, in) }

// setBase makes the game as it is now the base: the start, a loaded
// save, or a game kept over a restart. Nothing before it can be rolled
// back. A game without a rollback mode keeps no base.
func (r *Room) setBase() { r.hist.SetBase(r.opts.Rollback, r.recInfo.game, r.game, r.step) }

// keepLive adds an applied step to the live steps. Its number is r.steps:
// a rollback takes a number too, so the server's step numbers and the
// record's stay the same.
func (r *Room) keepLive(st engine.StepRecord) { r.hist.Keep(r.steps, st, r.game) }

// restoreHistory takes back the rollback history of a game kept over a
// restart (items 10.2 to 10.6). If it does not check out, the kept
// state is the new base: the restart is a barrier, and every update
// says where it cut the history (rollback_cut).
func (r *Room) restoreHistory(f *store.Restart) {
	r.setBase()
	if !r.hist.On() {
		return // no rollback mode
	}
	if len(f.Base) == 0 {
		r.cut = r.step // a file without the history (before 17.5)
		return
	}
	if err := r.hist.Import(f, r.setup.Sets...); err != nil {
		log.Printf("server: rollback history of %s ends at the restart: %v", f.Game, err)
		r.cut = r.step
	}
}

// softVote is an open Soft vote (ADR 020, item 5). The game waits
// while it is open.
type softVote struct {
	step     int // the target
	last     int // the target's last answer, 0: none (17.8)
	seat     int // who opened it
	author   int // the target's author; never a voter
	undo     int // live steps it would undo
	votes    []protocol.RollbackBallot
	timer    *time.Timer // with the response timer only (item 5.10)
	gen      int
	deadline time.Time
}

// lastTarget is the latest step a rollback may target now, with its
// author, for the app's Undo button: the latest move (17.7). Nil: none.
func (r *Room) lastTarget() *protocol.RollbackStep {
	live := r.hist.Live()
	for i := len(live) - 1; i >= 0; i-- {
		if r.hist.IsTarget(live[i]) {
			t := r.targetAt(i)
			return &t
		}
	}
	return nil
}

// targetAt is the target at live step i. A play's answers follow it;
// Last is the last of them, so the app can name the move (17.8).
func (r *Room) targetAt(i int) protocol.RollbackStep {
	s := r.hist.Live()[i]
	return protocol.RollbackStep{Step: s.N, Seat: int(s.Rec.Intent.Player), Last: r.hist.AnswerEnd(i)}
}

// voters are the connected seats other than the author (item 5.4).
func (r *Room) voters(author int) []int {
	var out []int
	for i, s := range r.seats {
		if i != author && s.client != nil {
			out = append(out, i)
		}
	}
	return out
}

// rollback undoes a live step and every step after it, at a player's
// request (ADR 020, item 6). Godmode: any seated player, any live step,
// no vote; only the game end stops it. Soft: a target after the last
// barrier, and a vote of the others (items 3 and 5).
//
// The app sends the latest target (17.7); Godmode still takes any live
// step, as a step by step press would reach it too.
func (r *Room) rollback(c *Client, env protocol.Envelope) {
	var m protocol.RollbackTo
	if err := env.Unpack(&m); err != nil {
		c.failErr(env.ID, err)
		return
	}
	switch {
	case c.seat < 0:
		c.fail(env.ID, protocol.ErrNotSeated, errRollbackSeated.Msg())
		return
	case r.game == nil:
		c.fail(env.ID, protocol.ErrBadMessage, errNotStarted.Msg())
		return
	case r.opts.Rollback == "":
		c.fail(env.ID, protocol.ErrRollback, errRollbackNone.Msg())
		return
	case r.game.Over: // before the base: an ended game has none (GR-48)
		c.fail(env.ID, protocol.ErrRollback, errRollbackOver.Msg())
		return
	case !r.hist.On():
		c.fail(env.ID, protocol.ErrRollback, errRollbackNone.Msg())
		return
	case r.paused():
		c.fail(env.ID, protocol.ErrPaused, errPaused.Msg())
		return
	case r.rbVote != nil:
		c.fail(env.ID, protocol.ErrRollback, errRollbackVoteOpen.Msg())
		return
	}
	live := r.hist.Live()
	i := slices.IndexFunc(live, func(s history.Step) bool { return s.N == m.Step })
	if i < 0 || r.opts.Rollback == protocol.RollbackGod && m.Step < r.hist.From() { // past GodDepth (GR-49)
		c.fail(env.ID, protocol.ErrRollback, errRollbackStep.Msg(engine.N("n", m.Step)))
		return
	}
	if r.opts.Rollback == protocol.RollbackGod {
		if err := r.rollBackTo(c.seat, i); err != nil {
			c.fail(env.ID, protocol.ErrRollback, errMsg(err))
		}
		return
	}
	author := int(live[i].Rec.Intent.Player)
	switch {
	case !r.hist.IsTarget(live[i]):
		c.fail(env.ID, protocol.ErrRollback, errRollbackSoftStep.Msg(engine.N("n", m.Step)))
		return
	case c.seat == author && !m.Ask:
		c.fail(env.ID, protocol.ErrRollback, errRollbackAskOthers.Msg())
		return
	case len(r.voters(author)) == 0:
		c.fail(env.ID, protocol.ErrRollback, errRollbackNoVoters.Msg())
		return
	}
	v := &softVote{step: m.Step, last: r.hist.AnswerEnd(i), seat: c.seat, author: author, undo: len(live) - i}
	if c.seat != author {
		v.votes = []protocol.RollbackBallot{{Seat: c.seat, Yes: true}} // item 5.3
	}
	r.rbVote = v
	// The game waits, but the response timer keeps its deadline: if it
	// runs out during the vote, it answers when the vote ends. A vote
	// that restarted it would let its opener hold the game (GR-101).
	if r.opts.ResponseTimer > 0 {
		d := time.Duration(r.opts.ResponseTimer) * r.rc.second
		r.voteGen++
		v.gen, v.deadline = r.voteGen, time.Now().Add(d)
		gen := v.gen
		v.timer = time.AfterFunc(d, func() { r.send(request{run: func(r *Room) { r.voteTimeUp(gen) }}) })
	}
	r.tally()
}

// rollbackVote records a voter's yes or no; a voter may change it.
func (r *Room) rollbackVote(c *Client, env protocol.Envelope) {
	var m protocol.RollbackVoteAnswer
	if err := env.Unpack(&m); err != nil {
		c.failErr(env.ID, err)
		return
	}
	switch {
	case r.rbVote == nil:
		c.fail(env.ID, protocol.ErrRollback, errRollbackNoVote.Msg())
		return
	case c.seat < 0 || !slices.Contains(r.voters(r.rbVote.author), c.seat):
		c.fail(env.ID, protocol.ErrRollback, errRollbackAuthorVotes.Msg())
		return
	}
	v := r.rbVote
	v.votes = slices.DeleteFunc(v.votes, func(b protocol.RollbackBallot) bool { return b.Seat == c.seat })
	v.votes = append(v.votes, protocol.RollbackBallot{Seat: c.seat, Yes: m.Yes})
	r.tally()
}

// rollbackCancel ends the vote at its opener's request (item 5.13).
func (r *Room) rollbackCancel(c *Client, env protocol.Envelope) {
	if r.rbVote == nil || c.seat < 0 || c.seat != r.rbVote.seat {
		c.fail(env.ID, protocol.ErrRollback, errRollbackNotOpener.Msg())
		return
	}
	r.endVote(protocol.VoteCancelled)
}

// voteTimeUp declines a vote whose time ran out (item 5.11).
func (r *Room) voteTimeUp(gen int) {
	if r.rbVote != nil && r.rbVote.gen == gen {
		r.endVote(protocol.VoteTimeout)
	}
}

// need is how many voters must say yes: more than half (item 5.5).
func need(voters int) int { return voters/2 + 1 }

// tally ends the vote once the majority is reached or out of reach
// (item 5.12); else everyone sees the votes so far.
func (r *Room) tally() {
	v := r.rbVote
	voters := r.voters(v.author)
	yes, no := 0, 0
	for _, b := range v.votes {
		switch {
		case !slices.Contains(voters, b.Seat):
		case b.Yes:
			yes++
		default:
			no++
		}
	}
	n := need(len(voters))
	switch {
	case yes >= n:
		r.closeVote()
		i := slices.IndexFunc(r.hist.Live(), func(s history.Step) bool { return s.N == v.step })
		if err := r.rollBackTo(v.seat, i); err != nil {
			r.tellEnd(v, protocol.VoteFailed)
		}
	case len(voters)-no < n:
		r.endVote(protocol.VoteDeclined)
	default:
		r.broadcastSoon() // a ballot may change again and again (GR-89)
	}
}

// closeVote forgets the open vote and stops its timer.
func (r *Room) closeVote() {
	if r.rbVote == nil {
		return
	}
	if r.rbVote.timer != nil {
		r.rbVote.timer.Stop()
	}
	r.rbVote = nil
}

// endVote ends the vote with no rollback; a declined target may be
// asked again (item 5.14). The game goes on: the passes it held back
// come now. The response timer goes on to the deadline it had before
// the vote; only a pass made now starts it again (GR-101).
func (r *Room) endVote(why string) {
	v := r.rbVote
	if v == nil {
		return
	}
	r.closeVote()
	r.tellEnd(v, why)
}

// tellEnd sends everyone the table after a vote that ended with no
// rollback, and why.
func (r *Room) tellEnd(v *softVote, why string) {
	r.voteEnd = &protocol.RollbackEnd{Step: v.step, Seat: v.seat, Why: why}
	r.keepDeadline = true
	r.after(nil, false)
	r.keepDeadline = false
	r.voteEnd = nil
}

// voteView is the open vote as the clients see it.
func (r *Room) voteView() *protocol.RollbackVote {
	v := r.rbVote
	if v == nil {
		return nil
	}
	voters := r.voters(v.author)
	out := &protocol.RollbackVote{
		Step: v.step, Last: v.last, Seat: v.seat, Author: v.author, Undo: v.undo,
		Voters: voters, Votes: slices.Clone(v.votes), Need: need(len(voters)),
	}
	if !v.deadline.IsZero() {
		out.Deadline = v.deadline.UnixMilli()
	}
	return out
}

// rollBackTo rebuilds the game from before live step i: seat rolled it
// back, alone in Godmode or by a vote in Soft.
func (r *Room) rollBackTo(seat, i int) error {
	target := r.hist.Live()[i].N
	g, err := r.hist.Rebuild(i, r.setup.Sets...)
	if err != nil {
		// A replay that differs leaves the game as it is (item 7.4).
		log.Printf("server: rollback of %s to before step %d: %v", r.recInfo.game, target, err)
		return errors.New("the rollback failed; the game goes on")
	}
	undid := len(r.hist.Live()) - i
	r.game = g
	r.hist.Undo(i)  // the checkpoints after undone steps go with them
	r.resetMemory() // the undone steps stay in no memory (ADR 033, Decision 19.12)
	// The rollback takes the next number: no step number repeats, and
	// every client sees a new step (item 8.1).
	r.steps++
	r.step++
	if r.rec != nil {
		if err := r.rec.Rollback(target, seat, undid); err != nil {
			r.dropRecord(err)
		}
	}
	// "Wait for my turn" would pass the restored prompt away at once.
	for i := range r.seats {
		r.seats[i].wait = false
	}
	// The restored table goes out alone, with no events: the clients
	// jump to it (item 8.5). Passes the server makes for a player who
	// can only pass come after, as new steps.
	r.rolled = &protocol.Rollback{Seat: seat, To: target, Undid: undid}
	r.restartTimer()
	r.broadcast(nil)
	r.rolled = nil
	if _, ok := r.autoIntent(); ok {
		r.after(nil, false)
	}
	return nil
}

// freeOver lets go of what a finished game can no longer use (GR-48):
// its rollback history and checkpoints, since a rollback is refused
// once the game is over, and the hard bots' memory. The final update
// went out first; later ones name the same mode and first step. The
// game itself, its view and the closed record stay for the end screen
// and the download.
func (r *Room) freeOver() {
	r.hist.Free()
	r.bots.memory = nil
}
