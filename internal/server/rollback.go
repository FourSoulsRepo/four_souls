package server

import (
	"bytes"
	"compress/flate"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"slices"
	"sync"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// A game with a rollback mode keeps one base state and the live steps
// since it; a rollback rebuilds an old state by replay (ADR 020, items
// 7 and 8). Godmode rolls back at once; Soft stops at barriers and asks
// the other players (items 3 to 5). A server restart keeps the base
// and the live steps if they replay to the kept state (item 10).

// liveStep is one applied step since the base. Its events are not kept:
// a replay needs only the intent and the checksum.
type liveStep struct {
	n   int // the step number; numbers never repeat
	rec engine.StepRecord
	// barrier: the step had a barrier event; Soft stops here (item 4).
	barrier bool
	// asks: the game waits for the step's author to answer what their
	// play asks first; answer: the step is such an answer. A play and
	// its answers are one move, undone by one press (17.7).
	asks, answer bool
}

// asksFirst: the game waits for p to answer a question its play asks
// before the card goes on the stack: a mode, a target, or the ability
// a loot card copies. Only a loot play or an activation starts one.
func asksFirst(g *engine.Game, p engine.PlayerID) bool {
	w := g.Prompt()
	return w.Kind == engine.PromptChoose && w.Player == p && (g.Activating != nil || w.Purpose == engine.ChooseCopyAbility)
}

// checkpointEvery is how many live steps pass between checkpoints: a
// rollback replays at most this many (EV-47). On the M4 a rollback at
// step 4,000 took under 2 ms, where a replay from the start took 16.
const checkpointEvery = 256

// godDepth is how many live steps back a Godmode rollback reaches
// (owner answer 11, GR-49): the history of a long game stays bounded.
// The older steps drop at a checkpoint, as Soft's do (rebase), so the
// room keeps at most about godDepth + checkpointEvery of them.
const godDepth = 2000

// checkpoint is the game's state after live step at, kept so a
// rollback replays from it, not from the base (EV-47). It is taken at a
// clean state only (no nested ask), so it loads without a replay of
// its own. state is the Save, deflated: about 61 KB at step 4,000 goes
// to about 9.5 KB.
type checkpoint struct {
	at    int
	state []byte
}

// mayTarget: the intent may make a rollback target: not a lone pass or
// throw, and no answer to what the play before it asks (isTarget).
func mayTarget(live []liveStep, in engine.Intent) bool {
	if in.Kind == engine.IntentPass || in.Kind == engine.IntentThrow {
		return false
	}
	return len(live) == 0 || !live[len(live)-1].asks
}

// noteFull keeps the whole state's checksum on the latest live step
// when the next intent in may be a target: a rollback to before that
// target ends its replay there, and the replay checks the whole state
// (EV-15). g is the game before in. About 36 µs a sum on the M4 at
// step 4,000; only about one step in eight comes before a target, so
// most steps pay nothing.
func noteFull(live []liveStep, g *engine.Game, in engine.Intent) {
	if len(live) == 0 || !mayTarget(live, in) {
		return
	}
	full, err := g.Checksum()
	if err != nil {
		return // the replay then checks the chain only, as before
	}
	live[len(live)-1].rec.Full = full
}

// beforeStep runs before the room applies in: see noteFull.
func (r *Room) beforeStep(in engine.Intent) {
	if r.base != nil {
		noteFull(r.live, r.game, in)
	}
}

// deflaters reuse flate writers: a new one allocates about 800 KB.
var deflaters = sync.Pool{New: func() any {
	w, _ := flate.NewWriter(nil, flate.BestSpeed) //nolint:errcheck // BestSpeed is a valid level
	return w
}}

// deflate packs a checkpoint's state; inflate unpacks it.
func deflate(state []byte) ([]byte, error) {
	var buf bytes.Buffer
	w, ok := deflaters.Get().(*flate.Writer)
	if !ok {
		return nil, errors.New("checkpoint: no flate writer")
	}
	defer deflaters.Put(w)
	w.Reset(&buf)
	if _, err := w.Write(state); err != nil {
		return nil, fmt.Errorf("checkpoint: %w", err)
	}
	if err := w.Close(); err != nil {
		return nil, fmt.Errorf("checkpoint: %w", err)
	}
	return bytes.Clone(buf.Bytes()), nil // no spare room is kept
}

func inflate(packed []byte) ([]byte, error) {
	state, err := io.ReadAll(flate.NewReader(bytes.NewReader(packed)))
	if err != nil {
		return nil, fmt.Errorf("checkpoint: %w", err)
	}
	return state, nil
}

// checkpointAt keeps g's state as a checkpoint after live step at, if g
// is at a clean state; false: not now, try the next step.
func checkpointAt(g *engine.Game, at int) (checkpoint, bool) {
	if g.NestedAsk() {
		return checkpoint{}, false
	}
	state, err := g.Save()
	if err == nil {
		state, err = deflate(state)
	}
	if err != nil {
		log.Printf("server: rollback checkpoint at step %d: %v", at, err)
		return checkpoint{}, false
	}
	return checkpoint{at: at, state: state}, true
}

// nextLive is the live step st makes after the live steps so far; g is
// the game after it.
func nextLive(live []liveStep, n int, st engine.StepRecord, g *engine.Game, barrier bool) liveStep {
	s := liveStep{
		n: n, rec: engine.StepRecord{Intent: st.Intent, Checksum: st.Checksum},
		barrier: barrier || slices.ContainsFunc(st.Events, engine.Barrier),
	}
	if len(live) > 0 {
		s.answer = live[len(live)-1].asks
	}
	s.asks = g != nil && asksFirst(g, st.Intent.Player)
	return s
}

// setBase makes the game as it is now the base: the start, a loaded
// save, or a game kept over a restart. Nothing before it can be rolled
// back. A game without a rollback mode keeps no base.
func (r *Room) setBase() {
	r.base, r.baseStep, r.live, r.godFrom = nil, r.step, nil, 0
	r.checks, r.sinceCheck = nil, 0
	if r.opts.Rollback == "" || r.game == nil {
		return
	}
	state, err := r.game.Save()
	if err != nil {
		log.Printf("server: rollback base of %s: %v; no rollback", r.recInfo.game, err)
		return
	}
	r.base = state
}

// keepLive adds an applied step to the live steps. Its number is r.steps:
// a rollback takes a number too, so the server's step numbers and the
// record's stay the same.
//
// Every checkpointEvery steps it keeps a checkpoint (EV-47); the base
// then moves up to what a rollback can still reach: Soft's barriers
// (EV-68), Godmode's godDepth (GR-49).
func (r *Room) keepLive(st engine.StepRecord) {
	if r.base == nil {
		return
	}
	r.live = append(r.live, nextLive(r.live, r.steps, st, r.game, false))
	r.moveGodFrom()
	r.sinceCheck++
	if r.sinceCheck >= checkpointEvery {
		if c, ok := checkpointAt(r.game, r.steps); ok {
			r.checks, r.sinceCheck = append(r.checks, c), 0
		}
	}
	r.rebase()
}

// moveGodFrom moves Godmode's first target up to the godDepth-th live
// step back (GR-49). It only moves forward: undone steps do not bring
// older ones back within reach.
func (r *Room) moveGodFrom() {
	if r.opts.Rollback == protocol.RollbackGod && len(r.live) > godDepth {
		r.godFrom = max(r.godFrom, r.live[len(r.live)-godDepth].n)
	}
}

// rebase moves the base up to the latest checkpoint before the first
// step a rollback may still target (rollbackFrom). The live steps up to
// it, and the older checkpoints, can never be reached again: in Soft a
// barrier blocks them (item 3.1, EV-68), in Godmode they are more than
// godDepth back (GR-49). A game so keeps at most about checkpointEvery
// steps it cannot undo, not the whole game.
func (r *Room) rebase() {
	from := r.rollbackFrom()
	k := -1
	for j, c := range r.checks {
		if c.at < from {
			k = j
		}
	}
	if k < 0 {
		return
	}
	state, err := inflate(r.checks[k].state)
	if err != nil {
		log.Printf("server: rollback base of %s: %v", r.recInfo.game, err)
		return
	}
	at := r.checks[k].at
	r.base, r.baseStep = bytes.Clone(state), at // no spare room is kept
	r.live = dropFront(r.live, slices.IndexFunc(r.live, func(s liveStep) bool { return s.n > at }))
	r.checks = dropFront(r.checks, k+1)
}

// dropFront drops the first n items (all when n < 0) in place, so
// the dropped ones are not kept alive behind the slice.
func dropFront[T any](s []T, n int) []T {
	if n < 0 {
		n = len(s)
	}
	m := copy(s, s[n:])
	clear(s[m:])
	return s[:m]
}

// keepHistory puts the base and the live steps into a restart file
// (item 10.1). A game without a base keeps none: Disabled has nothing.
func (r *Room) keepHistory(f *restartFile) error {
	if r.base == nil {
		return nil
	}
	f.Base, f.BaseStep, f.Live = r.base, r.baseStep, make([]keptStep, len(r.live))
	for i, s := range r.live {
		in, err := json.Marshal(s.rec.Intent)
		if err != nil {
			return fmt.Errorf("live step %d: %w", s.n, err)
		}
		f.Live[i] = keptStep{N: s.n, Intent: in, Checksum: s.rec.Checksum, Barrier: s.barrier}
	}
	return nil
}

// restoreHistory takes back the rollback history of a game kept over a
// restart (items 10.2 to 10.6). If it does not check out, the kept
// state is the new base: the restart is a barrier, and every update
// says where it cut the history (rollback_cut).
func (r *Room) restoreHistory(f *restartFile) {
	r.setBase()
	if r.base == nil {
		return // no rollback mode
	}
	if len(f.Base) == 0 {
		r.cut = r.step // a file without the history (before 17.5)
		return
	}
	live, checks, err := r.replayKept(f)
	if err != nil {
		log.Printf("server: rollback history of %s ends at the restart: %v", f.Game, err)
		r.cut = r.step
		return
	}
	r.base, r.baseStep, r.live, r.checks = f.Base, f.BaseStep, live, checks
	r.sinceCheck = r.stepsSinceCheck()
	r.moveGodFrom()
	r.rebase()
}

// stepsSinceCheck counts the live steps after the latest checkpoint, or
// after the base when there is none.
func (r *Room) stepsSinceCheck() int {
	at := r.baseStep
	if len(r.checks) > 0 {
		at = r.checks[len(r.checks)-1].at
	}
	n := 0
	for i := len(r.live) - 1; i >= 0 && r.live[i].n > at; i-- {
		n++
	}
	return n
}

// replayKept resumes the kept base on this engine and applies the kept
// live steps; the result must save to the kept state's bytes. The old
// checksums are not compared: a new engine may sum otherwise, and the
// final bytes decide. The live steps take this engine's checksums, so
// a later rollback checks against them. A step stays a barrier if it
// was one, or is one now. Which steps answer a play is found again.
//
// The replay also takes the whole-state sums and the checkpoints the
// game had (EV-15, EV-47); none of them is kept in the file.
func (r *Room) replayKept(f *restartFile) ([]liveStep, []checkpoint, error) {
	g, err := engine.Resume(f.Base, f.Meaning, r.setup.Sets...)
	if err != nil {
		return nil, nil, fmt.Errorf("the base: %w", err)
	}
	live := make([]liveStep, len(f.Live))
	var checks []checkpoint
	since := 0
	for i, k := range f.Live {
		var in engine.Intent
		if jerr := json.Unmarshal(k.Intent, &in); jerr != nil {
			return nil, nil, fmt.Errorf("live step %d: %w", k.N, jerr)
		}
		noteFull(live[:i], g, in)
		st, serr := g.Step(in)
		if serr != nil {
			return nil, nil, fmt.Errorf("live step %d: %w", k.N, serr)
		}
		live[i] = nextLive(live[:i], k.N, st, g, k.Barrier)
		if since++; since >= checkpointEvery {
			if c, ok := checkpointAt(g, k.N); ok {
				checks, since = append(checks, c), 0
			}
		}
	}
	state, err := g.Save()
	if err != nil {
		return nil, nil, err
	}
	if !bytes.Equal(state, f.State) {
		return nil, nil, errors.New("the live steps replay to another state")
	}
	return live, checks, nil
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

// rollbackFrom is the first step a rollback may target: the first
// since the base; in Soft, the first after the last barrier (item 3.1);
// in Godmode, at most godDepth live steps back (GR-49).
func (r *Room) rollbackFrom() int {
	switch r.opts.Rollback {
	case protocol.RollbackSoft:
		for i := len(r.live) - 1; i >= 0; i-- {
			if r.live[i].barrier {
				return r.live[i].n + 1
			}
		}
	case protocol.RollbackGod:
		return max(r.baseStep+1, r.godFrom)
	}
	return r.baseStep + 1
}

// isTarget: a rollback may target the live step: from rollbackFrom on
// (in Soft, after the last barrier), never a lone pass or throw (item
// 3.2), and never an answer to what a play asks first: the play is the
// move (17.7). Soft refuses any other step; Godmode takes any.
func (r *Room) isTarget(s liveStep) bool {
	k := s.rec.Intent.Kind
	return s.n >= r.rollbackFrom() && k != engine.IntentPass && k != engine.IntentThrow && !s.answer
}

// lastTarget is the latest step a rollback may target now, with its
// author, for the app's Undo button: the latest move (17.7). Nil: none.
func (r *Room) lastTarget() *protocol.RollbackStep {
	for i := len(r.live) - 1; i >= 0; i-- {
		if r.isTarget(r.live[i]) {
			t := r.targetAt(i)
			return &t
		}
	}
	return nil
}

// targetAt is the target at live step i. A play's answers follow it;
// Last is the last of them, so the app can name the move (17.8).
func (r *Room) targetAt(i int) protocol.RollbackStep {
	t := protocol.RollbackStep{Step: r.live[i].n, Seat: int(r.live[i].rec.Intent.Player)}
	t.Last = r.answerEnd(i)
	return t
}

// answerEnd is the step of the last answer after live step i, or 0.
func (r *Room) answerEnd(i int) int {
	last := 0
	for _, a := range r.live[i+1:] {
		if !a.answer {
			break
		}
		last = a.n
	}
	return last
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
		c.fail(env.ID, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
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
	case r.base == nil:
		c.fail(env.ID, protocol.ErrRollback, errRollbackNone.Msg())
		return
	case r.paused():
		c.fail(env.ID, protocol.ErrPaused, errPaused.Msg())
		return
	case r.rbVote != nil:
		c.fail(env.ID, protocol.ErrRollback, errRollbackVoteOpen.Msg())
		return
	}
	i := slices.IndexFunc(r.live, func(s liveStep) bool { return s.n == m.Step })
	if i < 0 || r.opts.Rollback == protocol.RollbackGod && m.Step < r.rollbackFrom() { // past godDepth (GR-49)
		c.fail(env.ID, protocol.ErrRollback, errRollbackStep.Msg(engine.N("n", m.Step)))
		return
	}
	if r.opts.Rollback == protocol.RollbackGod {
		if err := r.rollBackTo(c.seat, i); err != nil {
			c.fail(env.ID, protocol.ErrRollback, errBadMessage.Msg(engine.Str("error", err.Error())))
		}
		return
	}
	author := int(r.live[i].rec.Intent.Player)
	switch {
	case !r.isTarget(r.live[i]):
		c.fail(env.ID, protocol.ErrRollback, errRollbackSoftStep.Msg(engine.N("n", m.Step)))
		return
	case c.seat == author && !m.Ask:
		c.fail(env.ID, protocol.ErrRollback, errRollbackAskOthers.Msg())
		return
	case len(r.voters(author)) == 0:
		c.fail(env.ID, protocol.ErrRollback, errRollbackNoVoters.Msg())
		return
	}
	v := &softVote{step: m.Step, last: r.answerEnd(i), seat: c.seat, author: author, undo: len(r.live) - i}
	if c.seat != author {
		v.votes = []protocol.RollbackBallot{{Seat: c.seat, Yes: true}} // item 5.3
	}
	r.rbVote = v
	r.restartTimer() // the game waits: no response timer
	if r.opts.ResponseTimer > 0 {
		d := time.Duration(r.opts.ResponseTimer) * r.second
		r.voteGen++
		v.gen, v.deadline = r.voteGen, time.Now().Add(d)
		gen := v.gen
		v.timer = time.AfterFunc(d, func() { r.send(request{voteUp: gen}) })
	}
	r.tally()
}

// rollbackVote records a voter's yes or no; a voter may change it.
func (r *Room) rollbackVote(c *Client, env protocol.Envelope) {
	var m protocol.RollbackVoteAnswer
	if err := env.Unpack(&m); err != nil {
		c.fail(env.ID, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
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
		i := slices.IndexFunc(r.live, func(s liveStep) bool { return s.n == v.step })
		if err := r.rollBackTo(v.seat, i); err != nil {
			r.tellEnd(v, protocol.VoteFailed)
		}
	case len(voters)-no < n:
		r.endVote(protocol.VoteDeclined)
	default:
		r.broadcast(nil)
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
// come now, and the response timer starts again.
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
	r.after(nil, false)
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
	target := r.live[i].n
	g, err := r.rebuild(i)
	if err != nil {
		// A replay that differs leaves the game as it is (item 7.4).
		log.Printf("server: rollback of %s to before step %d: %v", r.recInfo.game, target, err)
		return errors.New("the rollback failed; the game goes on")
	}
	undid := len(r.live) - i
	r.game, r.live = g, r.live[:i]
	// The checkpoints after undone steps go with them.
	r.checks = slices.DeleteFunc(r.checks, func(c checkpoint) bool { return c.at >= target })
	r.sinceCheck = r.stepsSinceCheck()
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

// replayPlan is how rollBackTo rebuilds the game before live step i:
// the state to load, the latest checkpoint before the target or else
// the base, and the live steps from it to the target (EV-47). Only the
// last step with a whole-state sum keeps it: the replay checks the
// state it ends in, not one sum per step (EV-15).
func (r *Room) replayPlan(i int) ([]byte, []engine.StepRecord, error) {
	target := r.live[i].n
	state, at := r.base, r.baseStep
	for j := len(r.checks) - 1; j >= 0; j-- {
		if r.checks[j].at < target {
			s, err := inflate(r.checks[j].state)
			if err != nil {
				return nil, nil, err
			}
			state, at = s, r.checks[j].at
			break
		}
	}
	from := slices.IndexFunc(r.live[:i], func(s liveStep) bool { return s.n > at })
	if from < 0 {
		from = i
	}
	steps := make([]engine.StepRecord, i-from)
	full := false
	for j := len(steps) - 1; j >= 0; j-- {
		steps[j] = r.live[from+j].rec
		if steps[j].Full != 0 && !full {
			full = true
			continue
		}
		steps[j].Full = 0
	}
	return state, steps, nil
}

// rebuild replays the game to before live step i (item 7.3).
func (r *Room) rebuild(i int) (*engine.Game, error) {
	state, steps, err := r.replayPlan(i)
	if err != nil {
		return nil, err
	}
	g, err := engine.ReplayFrom(state, steps, r.setup.Sets...)
	if err != nil {
		return nil, fmt.Errorf("replay: %w", err)
	}
	return g, nil
}

// freeOver lets go of what a finished game can no longer use (GR-48):
// its rollback history and checkpoints, since a rollback is refused
// once the game is over, and the hard bots' memory. The final update
// went out first; later ones name the same mode and first step. The
// game itself, its view and the closed record stay for the end screen
// and the download.
func (r *Room) freeOver() {
	if r.base != nil {
		r.baseStep = r.rollbackFrom() - 1 // rollbackFrom answers as before
		r.base, r.live, r.checks, r.sinceCheck = nil, nil, nil, 0
		r.overFreed = true
	}
	r.memory = nil
}
