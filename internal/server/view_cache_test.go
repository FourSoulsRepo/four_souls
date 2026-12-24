package server

import (
	"bytes"
	"path/filepath"
	"testing"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/record"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// viewRoom starts a recorded two-player game with rollback on; nothing
// runs the room.
func viewRoom(t *testing.T) *Room {
	t.Helper()
	opts := protocol.Options{Rollback: protocol.RollbackGod}
	if err := checkOptions(engine.NewGame, &opts, []string{"b2"}, 2); err != nil {
		t.Fatal(err)
	}
	r, err := NewRoom(engineSetup(5, 2, []string{"b2"}, opts), opts, []roomSeat{{name: "Ann", token: "a"}, {name: "Bo", token: "b"}})
	if err != nil {
		t.Fatal(err)
	}
	dir := t.TempDir()
	r.rc.records, r.path = dir, filepath.Join(dir, "g1"+record.Ext)
	r.recInfo = recordInfo{game: "g1", sets: []string{"b2"}}
	r.play([]engine.CardRef{"isaac", "cain"})
	t.Cleanup(func() { r.closeRecord(false) })
	if r.game == nil || !r.hist.On() || r.rec == nil {
		t.Fatal("no recorded game with a rollback base")
	}
	return r
}

// stepAny applies the first allowed intent of a player asked now.
func stepAny(t *testing.T, r *Room) []engine.Event {
	t.Helper()
	for _, p := range r.game.Prompt().Who() {
		if in := r.game.Allowed(p); len(in) > 0 {
			ev, err := r.apply(in[0])
			if err != nil {
				t.Fatal(err)
			}
			return ev
		}
	}
	t.Fatal("no player has a move")
	return nil
}

// sameAsFresh checks the cached base gives the view a fresh build gives.
func sameAsFresh(t *testing.T, r *Room, when string) {
	t.Helper()
	for _, v := range []engine.Viewer{{Kind: engine.ViewJudge}, {Kind: engine.ViewSpectator}, {Kind: engine.ViewPlayer, Player: 0}, {Kind: engine.ViewPlayer, Player: 1}} {
		got := protocol.ViewJSON(r.game.ViewFor(r.viewBase(), v))
		want := protocol.ViewJSON(r.game.View(v))
		if !bytes.Equal(got, want) {
			t.Errorf("%s: viewer %+v: the cached view differs from a fresh one", when, v)
		}
	}
}

// TestViewBaseOncePerState: the record, the broadcast and every other
// read of one game state share one ViewBase; a step and a rollback
// give a fresh one (EV-41).
func TestViewBaseOncePerState(t *testing.T) {
	t.Parallel()
	r := viewRoom(t)
	r.viewBase()
	n := r.viewBuilds
	r.viewBase()
	r.broadcast(nil)
	r.public()
	if r.viewBuilds != n {
		t.Fatalf("reads without a step built %d more bases, want 0", r.viewBuilds-n)
	}
	sameAsFresh(t, r, "before a step")

	// One step: the record builds the base, the broadcast reuses it.
	ev := stepAny(t, r)
	r.broadcast(ev)
	if r.viewBuilds != n+1 {
		t.Fatalf("a step and its broadcast built %d bases, want 1", r.viewBuilds-n)
	}
	sameAsFresh(t, r, "after a step")

	for range 3 {
		stepAny(t, r)
	}
	n = r.viewBuilds
	if err := r.rollBackTo(0, 1); err != nil {
		t.Fatal(err)
	}
	r.viewBase()
	if r.viewBuilds != n+1 {
		t.Fatalf("a rollback built %d bases, want 1", r.viewBuilds-n)
	}
	sameAsFresh(t, r, "after a rollback")

	// A change without a step must drop the cache by hand.
	r.dropView()
	n = r.viewBuilds
	r.viewBase()
	if r.viewBuilds != n+1 {
		t.Fatal("dropView kept the base")
	}
}
