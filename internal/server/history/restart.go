package history

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/FourSoulsRepo/four_souls/internal/server/store"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// Export puts the base and the live steps into a restart file (item
// 10.1). A game without a base keeps none: Disabled has nothing.
func (h *History) Export(f *store.Restart) error {
	if h.base == nil {
		return nil
	}
	f.Base, f.BaseStep, f.Live = h.base, h.baseStep, make([]store.KeptStep, len(h.live))
	for i, s := range h.live {
		in, err := json.Marshal(s.Rec.Intent)
		if err != nil {
			return fmt.Errorf("live step %d: %w", s.N, err)
		}
		f.Live[i] = store.KeptStep{N: s.N, Intent: in, Checksum: s.Rec.Checksum, Barrier: s.Barrier}
	}
	return nil
}

// Import takes back the history of a game kept over a restart (items
// 10.2 to 10.5), after SetBase made the kept state the base. f must
// hold a history (Base). If it does not check out, Import changes
// nothing and the caller cuts the history at the restart (item 10.6).
func (h *History) Import(f *store.Restart, sets ...engine.CardSet) error {
	live, checks, err := replayKept(f, sets)
	if err != nil {
		return err
	}
	h.base, h.baseStep, h.live, h.checks = f.Base, f.BaseStep, live, checks
	h.sinceCheck = h.stepsSinceCheck()
	h.moveGodFrom()
	h.rebase()
	return nil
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
func replayKept(f *store.Restart, sets []engine.CardSet) ([]Step, []checkpoint, error) {
	g, err := engine.Resume(f.Base, f.Meaning, sets...)
	if err != nil {
		return nil, nil, fmt.Errorf("the base: %w", err)
	}
	live := make([]Step, len(f.Live))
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
		if since++; since >= CheckpointEvery {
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
