package history

import (
	"bytes"
	"compress/flate"
	"errors"
	"fmt"
	"io"
	"log"
	"sync"

	engine "github.com/FourSoulsRepo/rules_engine"
)

// checkpoint is the game's state after live step at, kept so a
// rollback replays from it, not from the base (EV-47). It is taken at a
// clean state only (no nested ask), so it loads without a replay of
// its own. state is the Save, deflated: about 61 KB at step 4,000 goes
// to about 9.5 KB.
type checkpoint struct {
	at    int
	state []byte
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
