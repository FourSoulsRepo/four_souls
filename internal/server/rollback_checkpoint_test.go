package server

import (
	"bytes"
	"errors"
	"math/rand/v2"
	"runtime"
	"slices"
	"testing"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// longRoom is a bare room of a random four-player game in the given
// rollback mode, played steps steps through apply as the server plays
// them (the load tool's bans, as realUpdates).
func longRoom(t testing.TB, mode string, steps int) *Room {
	t.Helper()
	setup := engine.Setup{
		Seed: 11, Players: 4, Sets: setsOf([]string{"b2"}), BonusSouls: true,
		Banned: []engine.CardRef{"blue_baby", "smelter", "portable_slot_machine"},
	}
	g, _, err := engine.NewGame(setup)
	if err != nil {
		t.Fatal(err)
	}
	r := &Room{game: g, setup: setup, opts: protocol.Options{Rollback: mode}, seats: make([]roomSeat, setup.Players)}
	r.setBase()
	playOn(t, r, steps, nil)
	return r
}

// playOn plays random steps until the room has applied steps in all.
// before, if set, sees the game before each step.
func playOn(t testing.TB, r *Room, steps int, before func()) {
	t.Helper()
	rng := rand.New(rand.NewPCG(uint64(r.steps), 11)) //nolint:gosec // a test, not a secret
	for r.steps < steps {
		if r.game.Over {
			t.Fatalf("the game ended at step %d, before %d", r.steps, steps)
		}
		in, ok := randomIntent(r.game, rng)
		if !ok {
			t.Fatalf("nobody may act at step %d", r.steps)
		}
		if before != nil {
			before()
		}
		if _, err := r.apply(in); err != nil {
			t.Fatal(err)
		}
		r.step++
	}
}

// randomIntent is a random allowed intent of the first seat with one.
func randomIntent(g *engine.Game, rng *rand.Rand) (engine.Intent, bool) {
	for seat := range g.Players {
		allowed := g.Allowed(engine.PlayerID(seat))
		if len(allowed) > 0 {
			return allowed[rng.IntN(len(allowed))], true
		}
	}
	return engine.Intent{}, false
}

// TestRollbackAcrossCheckpoint: a rollback that replays from a
// checkpoint rebuilds the very state the game had then: the same Save
// bytes (EV-47). Targets sit before, on and after checkpoints.
func TestRollbackAcrossCheckpoint(t *testing.T) {
	const steps = 3*checkpointEvery + 40
	r := longRoom(t, protocol.RollbackGod, 0)
	saves := map[int][]byte{} // live index → the game's Save before that step
	sums := map[int]uint64{}
	playOn(t, r, steps, func() {
		i := len(r.live)
		sum, err := r.game.Checksum()
		if err != nil {
			t.Fatal(err)
		}
		sums[i] = sum
		if i%checkpointEvery < 3 || i%checkpointEvery > checkpointEvery-3 || i%37 == 0 {
			if !r.game.NestedAsk() { // a nested ask saves its replay, not the state
				s, serr := r.game.Save()
				if serr != nil {
					t.Fatal(serr)
				}
				saves[i] = s
			}
		}
	})
	if len(r.checks) < steps/checkpointEvery-1 {
		t.Fatalf("%d checkpoints in %d steps", len(r.checks), steps)
	}
	for i, want := range saves {
		state, plan, err := r.replayPlan(i)
		if err != nil {
			t.Fatal(err)
		}
		g, err := engine.ReplayFrom(state, plan, r.setup.Sets...)
		if err != nil {
			t.Fatalf("live step %d: %v", i, err)
		}
		got, err := g.Save()
		if err != nil {
			t.Fatal(err)
		}
		if !bytes.Equal(got, want) {
			t.Errorf("before live step %d (replayed %d): the state differs", i, len(plan))
		}
	}
	for i, want := range sums {
		g, err := r.rebuild(i)
		if err != nil {
			t.Fatalf("live step %d: %v", i, err)
		}
		if got, err := g.Checksum(); err != nil || got != want {
			t.Errorf("before live step %d: checksum %x, want %x", i, got, want)
		}
	}
}

// TestRollbackReplaysAtMostK: in a game of more than two checkpoints'
// worth of steps, any rollback replays at most checkpointEvery steps
// (EV-47), where it used to replay from the base.
func TestRollbackReplaysAtMostK(t *testing.T) {
	r := longRoom(t, protocol.RollbackGod, 2*checkpointEvery+checkpointEvery/2)
	worst := 0
	for i := range r.live {
		_, plan, err := r.replayPlan(i)
		if err != nil {
			t.Fatal(err)
		}
		worst = max(worst, len(plan))
	}
	if worst > checkpointEvery {
		t.Fatalf("a rollback replays %d steps, more than %d", worst, checkpointEvery)
	}
	t.Logf("%d live steps, %d checkpoints, longest replay %d steps", len(r.live), len(r.checks), worst)
}

// TestRollbackDropsUndoneCheckpoints: a rollback drops the checkpoints
// after its target; the next comes checkpointEvery steps after the last
// one kept.
func TestRollbackDropsUndoneCheckpoints(t *testing.T) {
	r := longRoom(t, protocol.RollbackGod, 2*checkpointEvery+20)
	if len(r.checks) < 2 {
		t.Fatalf("%d checkpoints", len(r.checks))
	}
	keep := r.checks[0].at
	i := slices.IndexFunc(r.live, func(s liveStep) bool { return s.n == keep+10 })
	if err := r.rollBackTo(0, i); err != nil {
		t.Fatal(err)
	}
	if len(r.checks) != 1 || r.checks[0].at != keep {
		t.Fatalf("checkpoints after the rollback: %+v", ats(r.checks))
	}
	// The server's own passes may follow the rollback at once.
	if want := len(r.live) - slices.IndexFunc(r.live, func(s liveStep) bool { return s.n > keep }); r.sinceCheck != want {
		t.Fatalf("since the checkpoint: %d live steps, want %d", r.sinceCheck, want)
	}
	playOn(t, r, r.steps+checkpointEvery, nil)
	if len(r.checks) < 2 || r.checks[1].at <= r.live[i-1].n {
		t.Fatalf("no new checkpoint after the rollback: %v", ats(r.checks))
	}
}

func ats(checks []checkpoint) []int {
	out := make([]int, len(checks))
	for i, c := range checks {
		out[i] = c.at
	}
	return out
}

// TestSoftKeepsOnlyReachableSteps: Soft moves its base up behind the
// last barrier, so it keeps at most about checkpointEvery steps it can
// never roll back to, not the whole game (EV-68); a rollback still
// rebuilds the state.
func TestSoftKeepsOnlyReachableSteps(t *testing.T) {
	r := longRoom(t, protocol.RollbackSoft, 4000)
	from := r.rollbackFrom()
	if dead := from - 1 - r.baseStep; dead > 2*checkpointEvery {
		t.Fatalf("Soft keeps %d steps behind its barrier", dead)
	}
	if len(r.live) > 2*checkpointEvery {
		t.Fatalf("Soft keeps %d live steps after 4,000", len(r.live))
	}
	for _, s := range r.live {
		if s.n <= r.baseStep {
			t.Fatalf("live step %d is not after the base %d", s.n, r.baseStep)
		}
	}
	for i, s := range r.live {
		if s.n < from {
			continue
		}
		if _, err := r.rebuild(i); err != nil {
			t.Fatalf("live step %d: %v", s.n, err)
		}
	}
}

// TestFullCatchesSilentDifference: a base that differs only in the order
// of cards deep in a deck replays every step's chain sum the same: only
// the whole-state sum on the last replayed step catches it (EV-15).
func TestFullCatchesSilentDifference(t *testing.T) {
	r := longRoom(t, protocol.RollbackGod, 60) // before the first anchor (100)
	i := -1
	for j := len(r.live) - 1; j > 0; j-- {
		if r.live[j-1].rec.Full != 0 && r.isTarget(r.live[j]) {
			i = j
			break
		}
	}
	if i < 0 {
		t.Fatal("no target with a whole-state sum before it")
	}
	g, err := engine.Load(r.base, r.setup.Sets...)
	if err != nil {
		t.Fatal(err)
	}
	deck := 0
	for d := range g.Decks {
		if len(g.Decks[d]) > len(g.Decks[deck]) {
			deck = d
		}
	}
	d := g.Decks[deck] // the last card is the top; 0 and 1 stay unseen
	d[0], d[1] = d[1], d[0]
	if r.base, err = g.Save(); err != nil {
		t.Fatal(err)
	}
	if _, err := r.rebuild(i); !errors.Is(err, engine.ErrMismatch) {
		t.Fatalf("a changed base replays with: %v, want ErrMismatch", err)
	}
	for j := range r.live {
		r.live[j].rec.Full = 0
	}
	if _, err := r.rebuild(i); err != nil {
		t.Fatalf("without the whole-state sum the chain alone should miss it: %v", err)
	}
}

// TestRestartRebuildsCheckpoints: a game kept over a restart gets its
// checkpoints and whole-state sums back from the replay (EV-47, EV-15).
func TestRestartRebuildsCheckpoints(t *testing.T) {
	a := longRoom(t, protocol.RollbackGod, 2*checkpointEvery+30)
	state, err := a.game.Save()
	if err != nil {
		t.Fatal(err)
	}
	f := &restartFile{Meaning: engine.StateMeaning}
	f.State = state
	if err = a.keepHistory(f); err != nil {
		t.Fatal(err)
	}
	g, err := engine.Load(state, a.setup.Sets...)
	if err != nil {
		t.Fatal(err)
	}
	b := &Room{game: g, setup: a.setup, opts: a.opts, step: a.step, steps: a.steps}
	b.restoreHistory(f)
	if b.cut != 0 || len(b.live) != len(a.live) {
		t.Fatalf("the history was cut: cut %d, %d live steps of %d", b.cut, len(b.live), len(a.live))
	}
	if got, want := ats(b.checks), ats(a.checks); !slices.Equal(got, want) {
		t.Fatalf("checkpoints after the restart %v, before %v", got, want)
	}
	if b.sinceCheck != a.sinceCheck {
		t.Fatalf("since the checkpoint %d, before %d", b.sinceCheck, a.sinceCheck)
	}
	for i := range a.live {
		if a.live[i].rec.Full != b.live[i].rec.Full {
			t.Fatalf("live step %d: whole-state sum %x, before %x", a.live[i].n, b.live[i].rec.Full, a.live[i].rec.Full)
		}
	}
}

// TestRollbackMemory measures what the rollback keeps per room at 2,000
// and 4,000 steps (EV-68): the heap freed when it goes. Before 34.18 it
// was the base and every live step: on the M4 about 400 / 700 KB in
// either mode. Since 35.12 Godmode keeps about godDepth steps (GR-49).
// The checks below are on sizes; the heap is logged.
func TestRollbackMemory(t *testing.T) {
	if testing.Short() {
		t.Skip("plays long games")
	}
	for _, mode := range []string{protocol.RollbackGod, protocol.RollbackSoft} {
		for _, n := range []int{2000, 4000} {
			r := longRoom(t, mode, n)
			r.dropView()
			packed := 0
			for _, c := range r.checks {
				packed += len(c.state)
			}
			var a, b runtime.MemStats
			for range 3 { // the flate pool empties over two cycles
				runtime.GC()
			}
			runtime.ReadMemStats(&a)
			live, checks := len(r.live), len(r.checks)
			r.base, r.live, r.checks = nil, nil, nil
			runtime.GC()
			runtime.ReadMemStats(&b)
			t.Logf("%s, %d steps: %d live steps, %d checkpoints (%d KB packed); rollback heap %.0f KB",
				mode, n, live, checks, packed/1024, (float64(a.HeapAlloc)-float64(b.HeapAlloc))/1024)
			switch mode {
			case protocol.RollbackSoft:
				if live > 2*checkpointEvery || checks > 2 {
					t.Errorf("Soft keeps %d live steps and %d checkpoints", live, checks)
				}
			default:
				// Godmode reaches godDepth steps back, and drops older
				// ones at a checkpoint (owner answer 11, GR-49).
				if live < min(n, godDepth) || live > godDepth+checkpointEvery || checks < min(n, godDepth)/checkpointEvery-1 {
					t.Errorf("Godmode keeps %d live steps and %d checkpoints", live, checks)
				}
				if packed > checks*16*1024 {
					t.Errorf("checkpoints take %d KB, over 16 KB each", packed/1024)
				}
			}
			runtime.KeepAlive(r)
		}
	}
}
