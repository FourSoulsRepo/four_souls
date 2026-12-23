package server

import (
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// TestSeedNotFromClock: a new game's seed is no clock reading (GR-01).
// The 35.1 probe found a clock seed from the player's own hand and the
// visible deck tops by trying every nanosecond of a ±1 ms window; a seed
// from crypto/rand is in a ±1 s window only once in about 10 billion.
func TestSeedNotFromClock(t *testing.T) {
	near := func(s uint64, from, to int64) bool {
		return int64(s) >= from-int64(time.Second) && int64(s) <= to+int64(time.Second) //nolint:gosec // a seed compared as a clock reading
	}
	from := time.Now().UnixNano()
	a, b := seed(), seed() // in the same clock tick, or nearly
	to := time.Now().UnixNano()
	if a == b {
		t.Errorf("two seeds in a row are both %d", a)
	}
	if near(a, from, to) || near(b, from, to) {
		t.Errorf("seeds %d and %d are within a second of the clock %d", a, b, from)
	}

	// The seeds of real games, as the room keeps them.
	h := startHub(t)
	gameSeed := func() uint64 {
		startTable(t, h, 2)[0].next(protocol.TypeUpdate, nil)
		got := make(chan uint64)
		h.send(hubRequest{run: func(h *Hub) { got <- h.games[len(h.games)-1].room.setup.Seed }})
		return <-got
	}
	from = time.Now().UnixNano()
	a, b = gameSeed(), gameSeed()
	to = time.Now().UnixNano()
	if a == b || near(a, from, to) || near(b, from, to) {
		t.Errorf("game seeds %d and %d, the clock %d to %d", a, b, from, to)
	}
}

// TestGameIDsAfterRestart: a new game takes no id of a save or a
// restart file of an earlier run (GR-23). In the 35.1 probe this run's
// first game was g1 again, and its save overwrote the earlier g1.
func TestGameIDsAfterRestart(t *testing.T) {
	dir := t.TempDir()
	saves := filepath.Join(dir, "saves")
	writeSave(t, saves, "g1", engine.Version)
	writeSave(t, saves, "g3", engine.Version)
	before, err := os.ReadFile(savePath(saves, "g1"))
	if err != nil {
		t.Fatal(err)
	}
	// A game that could not go on keeps its id in a lost restart file.
	restart := filepath.Join(dir, restartFolder) // keepingHubWithSaves keeps them there
	if err = os.MkdirAll(restart, 0o750); err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(restartPath(restart, "g7")+lostExt, []byte("{}"), 0o600); err != nil {
		t.Fatal(err)
	}
	h, _ := keepingHubWithSaves(t, dir, saves)
	players := startTableWith(t, h, protocol.Create{Seats: 2})
	players[0].next(protocol.TypeUpdate, nil)
	players[0].say(protocol.TypeSave, struct{}{})
	var saved protocol.Saved
	players[0].next(protocol.TypeSaved, &saved)
	if saved.Save != "g8" {
		t.Errorf("the new game is %s, want g8: after g1, g3 and the lost g7", saved.Save)
	}
	after, err := os.ReadFile(savePath(saves, "g1"))
	if err != nil || string(after) != string(before) {
		t.Errorf("the earlier save g1 changed: %v", err)
	}
}

// TestLoadedSaveKeepsItsOwnID: a save whose id a game here uses already
// does not load: one id is one game, for restart files, /record?game=
// and lost notices (GR-23). The file came in while the game ran, as an
// operator's copy.
func TestLoadedSaveKeepsItsOwnID(t *testing.T) {
	dir := t.TempDir()
	h := startHubWithSaves(t, dir)
	startTable(t, h, 2)[0].next(protocol.TypeUpdate, nil) // g1 runs
	ann, _ := writeSave(t, dir, "g1", engine.Version)
	p, _ := arrive(t, h, "Ann", ann)
	p.say(protocol.TypeLoad, protocol.Load{Save: "g1"})
	if code := p.failure(); code != protocol.ErrStarted {
		t.Errorf("a save of the running game's id: %s, want %s", code, protocol.ErrStarted)
	}
}

func TestGameN(t *testing.T) {
	for id, want := range map[string]int{"g1": 1, "g10": 10, "g120": 120} {
		if n, ok := gameN(id); !ok || n != want {
			t.Errorf("gameN(%q) = %d, %v; want %d", id, n, ok, want)
		}
	}
	for _, id := range []string{"", "g", "g0", "g01", "g+1", "g-1", "x1", "g1a", "G1"} {
		if n, ok := gameN(id); ok {
			t.Errorf("gameN(%q) = %d, want none", id, n)
		}
	}
}
