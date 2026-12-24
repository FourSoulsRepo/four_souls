// Package history is a game's rollback history (ADR 020, items 7 to
// 10): one base state and the live steps since it, with checkpoints so
// a rollback replays only a few steps (EV-47). A rollback rebuilds an
// old state by replay. Godmode reaches back GodDepth live steps; Soft
// stops at barriers (items 3 and 4). A server restart keeps the base
// and the live steps if they replay to the kept state (item 10).
//
// A History belongs to one room and is used from its goroutine only.
// The Soft vote and what a rollback tells the players stay in the room.
package history

import (
	"bytes"
	"fmt"
	"log"
	"slices"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// CheckpointEvery is how many live steps pass between checkpoints: a
// rollback replays at most this many (EV-47). On the M4 a rollback at
// step 4,000 took under 2 ms, where a replay from the start took 16.
const CheckpointEvery = 256

// GodDepth is how many live steps back a Godmode rollback reaches
// (owner answer 11, GR-49): the history of a long game stays bounded.
// The older steps drop at a checkpoint, as Soft's do (rebase), so the
// room keeps at most about GodDepth + CheckpointEvery of them.
const GodDepth = 2000

// Step is one applied step since the base. Its events are not kept: a
// replay needs only the intent and the checksum.
type Step struct {
	N   int // the step number; numbers never repeat
	Rec engine.StepRecord
	// Barrier: the step had a barrier event; Soft stops here (item 4).
	Barrier bool
	// Asks: the game waits for the step's author to answer what their
	// play asks first; Answer: the step is such an answer. A play and
	// its answers are one move, undone by one press (17.7).
	Asks, Answer bool
}

// History is the rollback history of one game. The zero History has no
// base: nothing can roll back.
type History struct {
	mode     string // the game's rollback mode (protocol.Rollback*)
	name     string // the game's id, for the log
	base     []byte
	baseStep int
	live     []Step
	// godFrom is Godmode's first target once a game passed GodDepth
	// live steps; it only moves forward (GR-49). 0: the base's next.
	godFrom int
	// checks are the checkpoints after the base, oldest first; sinceCheck
	// counts the live steps since the latest (EV-47).
	checks     []checkpoint
	sinceCheck int
	// freed: the game is over and Free let go of the history; updates
	// still name the rollback mode (GR-48).
	freed bool
}

// SetBase makes g as it is now, at step, the base: the start, a loaded
// save, or a game kept over a restart. Nothing before it can be rolled
// back. A game without a rollback mode (mode "") keeps no base. name is
// the game's id, for the log.
func (h *History) SetBase(mode, name string, g *engine.Game, step int) {
	*h = History{mode: mode, name: name, baseStep: step}
	if mode == "" || g == nil {
		return
	}
	state, err := g.Save()
	if err != nil {
		log.Printf("server: rollback base of %s: %v; no rollback", name, err)
		return
	}
	h.base = state
}

// On reports whether the game has a base: a rollback may be asked.
func (h *History) On() bool { return h.base != nil }

// Shown reports whether updates name the rollback mode: while there is
// a base, and after Free (GR-48).
func (h *History) Shown() bool { return h.base != nil || h.freed }

// Base is the base state and its step number.
func (h *History) Base() ([]byte, int) { return h.base, h.baseStep }

// Live is the live steps since the base, oldest first. The caller must
// not change them.
func (h *History) Live() []Step { return h.live }

// Checkpoints is how many checkpoints the history keeps.
func (h *History) Checkpoints() int { return len(h.checks) }

// mayTarget: the intent may make a rollback target: not a lone pass or
// throw, and no answer to what the play before it asks (IsTarget).
func mayTarget(live []Step, in engine.Intent) bool {
	if in.Kind == engine.IntentPass || in.Kind == engine.IntentThrow {
		return false
	}
	return len(live) == 0 || !live[len(live)-1].Asks
}

// noteFull keeps the whole state's checksum on the latest live step
// when the next intent in may be a target: a rollback to before that
// target ends its replay there, and the replay checks the whole state
// (EV-15). g is the game before in. About 36 µs a sum on the M4 at
// step 4,000; only about one step in eight comes before a target, so
// most steps pay nothing.
func noteFull(live []Step, g *engine.Game, in engine.Intent) {
	if len(live) == 0 || !mayTarget(live, in) {
		return
	}
	full, err := g.Checksum()
	if err != nil {
		return // the replay then checks the chain only, as before
	}
	live[len(live)-1].Rec.Full = full
}

// BeforeStep runs before the game g applies in: see noteFull.
func (h *History) BeforeStep(g *engine.Game, in engine.Intent) {
	if h.base != nil {
		noteFull(h.live, g, in)
	}
}

// asksFirst: the game waits for p to answer a question its play asks
// before the card goes on the stack: a mode, a target, or the ability
// a loot card copies. Only a loot play or an activation starts one.
func asksFirst(g *engine.Game, p engine.PlayerID) bool {
	w := g.Prompt()
	return w.Kind == engine.PromptChoose && w.Player == p && (g.Activating != nil || w.Purpose == engine.ChooseCopyAbility)
}

// nextLive is the live step st makes after the live steps so far; g is
// the game after it.
func nextLive(live []Step, n int, st engine.StepRecord, g *engine.Game, barrier bool) Step {
	s := Step{
		N: n, Rec: engine.StepRecord{Intent: st.Intent, Checksum: st.Checksum},
		Barrier: barrier || slices.ContainsFunc(st.Events, engine.Barrier),
	}
	if len(live) > 0 {
		s.Answer = live[len(live)-1].Asks
	}
	s.Asks = g != nil && asksFirst(g, st.Intent.Player)
	return s
}

// Keep adds an applied step to the live steps; g is the game after it.
// Its number n is the room's step count: a rollback takes a number too,
// so the server's step numbers and the record's stay the same.
//
// Every CheckpointEvery steps it keeps a checkpoint (EV-47); the base
// then moves up to what a rollback can still reach: Soft's barriers
// (EV-68), Godmode's GodDepth (GR-49).
func (h *History) Keep(n int, st engine.StepRecord, g *engine.Game) {
	if h.base == nil {
		return
	}
	h.live = append(h.live, nextLive(h.live, n, st, g, false))
	h.moveGodFrom()
	h.sinceCheck++
	if h.sinceCheck >= CheckpointEvery {
		if c, ok := checkpointAt(g, n); ok {
			h.checks, h.sinceCheck = append(h.checks, c), 0
		}
	}
	h.rebase()
}

// moveGodFrom moves Godmode's first target up to the GodDepth-th live
// step back (GR-49). It only moves forward: undone steps do not bring
// older ones back within reach.
func (h *History) moveGodFrom() {
	if h.mode == protocol.RollbackGod && len(h.live) > GodDepth {
		h.godFrom = max(h.godFrom, h.live[len(h.live)-GodDepth].N)
	}
}

// rebase moves the base up to the latest checkpoint before the first
// step a rollback may still target (From). The live steps up to it,
// and the older checkpoints, can never be reached again: in Soft a
// barrier blocks them (item 3.1, EV-68), in Godmode they are more than
// GodDepth back (GR-49). A game so keeps at most about CheckpointEvery
// steps it cannot undo, not the whole game.
func (h *History) rebase() {
	from := h.From()
	k := -1
	for j, c := range h.checks {
		if c.at < from {
			k = j
		}
	}
	if k < 0 {
		return
	}
	state, err := inflate(h.checks[k].state)
	if err != nil {
		log.Printf("server: rollback base of %s: %v", h.name, err)
		return
	}
	at := h.checks[k].at
	h.base, h.baseStep = bytes.Clone(state), at // no spare room is kept
	h.live = dropFront(h.live, slices.IndexFunc(h.live, func(s Step) bool { return s.N > at }))
	h.checks = dropFront(h.checks, k+1)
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

// stepsSinceCheck counts the live steps after the latest checkpoint, or
// after the base when there is none.
func (h *History) stepsSinceCheck() int {
	at := h.baseStep
	if len(h.checks) > 0 {
		at = h.checks[len(h.checks)-1].at
	}
	n := 0
	for i := len(h.live) - 1; i >= 0 && h.live[i].N > at; i-- {
		n++
	}
	return n
}

// From is the first step a rollback may target: the first since the
// base; in Soft, the first after the last barrier (item 3.1); in
// Godmode, at most GodDepth live steps back (GR-49).
func (h *History) From() int {
	switch h.mode {
	case protocol.RollbackSoft:
		for i := len(h.live) - 1; i >= 0; i-- {
			if h.live[i].Barrier {
				return h.live[i].N + 1
			}
		}
	case protocol.RollbackGod:
		return max(h.baseStep+1, h.godFrom)
	}
	return h.baseStep + 1
}

// IsTarget reports whether a rollback may target the live step: from
// From on (in Soft, after the last barrier), never a lone pass or throw
// (item 3.2), and never an answer to what a play asks first: the play
// is the move (17.7). Soft refuses any other step; Godmode takes any.
func (h *History) IsTarget(s Step) bool {
	k := s.Rec.Intent.Kind
	return s.N >= h.From() && k != engine.IntentPass && k != engine.IntentThrow && !s.Answer
}

// AnswerEnd is the step of the last answer after live step i, or 0: a
// play's answers follow it, and the app names the move by them (17.8).
func (h *History) AnswerEnd(i int) int {
	last := 0
	for _, a := range h.live[i+1:] {
		if !a.Answer {
			break
		}
		last = a.N
	}
	return last
}

// plan is how Rebuild rebuilds the game before live step i: the state
// to load, the latest checkpoint before the target or else the base,
// and the live steps from it to the target (EV-47). Only the last step
// with a whole-state sum keeps it: the replay checks the state it ends
// in, not one sum per step (EV-15).
func (h *History) plan(i int) ([]byte, []engine.StepRecord, error) {
	target := h.live[i].N
	state, at := h.base, h.baseStep
	for j := len(h.checks) - 1; j >= 0; j-- {
		if h.checks[j].at < target {
			s, err := inflate(h.checks[j].state)
			if err != nil {
				return nil, nil, err
			}
			state, at = s, h.checks[j].at
			break
		}
	}
	from := slices.IndexFunc(h.live[:i], func(s Step) bool { return s.N > at })
	if from < 0 {
		from = i
	}
	steps := make([]engine.StepRecord, i-from)
	full := false
	for j := len(steps) - 1; j >= 0; j-- {
		steps[j] = h.live[from+j].Rec
		if steps[j].Full != 0 && !full {
			full = true
			continue
		}
		steps[j].Full = 0
	}
	return state, steps, nil
}

// Rebuild replays the game to before live step i (item 7.3). The
// history does not change: Undo does that once the room takes the game.
func (h *History) Rebuild(i int, sets ...engine.CardSet) (*engine.Game, error) {
	state, steps, err := h.plan(i)
	if err != nil {
		return nil, err
	}
	g, err := engine.ReplayFrom(state, steps, sets...)
	if err != nil {
		return nil, fmt.Errorf("replay: %w", err)
	}
	return g, nil
}

// Undo drops live step i and every step after it, after a rollback to
// before it; the checkpoints after undone steps go with them.
func (h *History) Undo(i int) {
	target := h.live[i].N
	h.live = h.live[:i]
	h.checks = slices.DeleteFunc(h.checks, func(c checkpoint) bool { return c.at >= target })
	h.sinceCheck = h.stepsSinceCheck()
}

// Free lets go of the history of a finished game (GR-48): a rollback is
// refused once the game is over. From answers as before, and Shown
// stays true.
func (h *History) Free() {
	if h.base == nil {
		return
	}
	h.baseStep = h.From() - 1
	h.base, h.live, h.checks, h.sinceCheck = nil, nil, nil, 0
	h.freed = true
}
