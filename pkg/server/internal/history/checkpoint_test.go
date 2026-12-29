package history

import (
	"bytes"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"

	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/server/internal/store"
	"github.com/FourSoulsRepo/server/protocol"
)

// TestRollbackAcrossCheckpoint: a rollback that replays from a
// checkpoint rebuilds the very state the game had then: the same Save
// bytes (EV-47). Targets sit before, on and after checkpoints.
func TestRollbackAcrossCheckpoint(t *testing.T) {
	const steps = 3*CheckpointEvery + 40
	x := longGame(t, protocol.RollbackGod, 0)
	saves := map[int][]byte{} // live index → the game's Save before that step
	sums := map[int]uint64{}
	x.playOn(steps, func() {
		i := len(x.h.live)
		sum, err := x.g.Checksum()
		if err != nil {
			t.Fatal(err)
		}
		sums[i] = sum
		if i%CheckpointEvery < 3 || i%CheckpointEvery > CheckpointEvery-3 || i%37 == 0 {
			if !x.g.NestedAsk() { // a nested ask saves its replay, not the state
				s, serr := x.g.Save()
				if serr != nil {
					t.Fatal(serr)
				}
				saves[i] = s
			}
		}
	})
	if len(x.h.checks) < steps/CheckpointEvery-1 {
		t.Fatalf("%d checkpoints in %d steps", len(x.h.checks), steps)
	}
	for i, want := range saves {
		state, plan, err := x.h.plan(i)
		if err != nil {
			t.Fatal(err)
		}
		g, err := engine.ReplayFrom(state, plan, x.setup.Sets...)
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
		g, err := x.h.Rebuild(i, x.setup.Sets...)
		if err != nil {
			t.Fatalf("live step %d: %v", i, err)
		}
		if got, err := g.Checksum(); err != nil || got != want {
			t.Errorf("before live step %d: checksum %x, want %x", i, got, want)
		}
	}
}

// TestRollbackReplaysAtMostK: in a game of more than two checkpoints'
// worth of steps, any rollback replays at most CheckpointEvery steps
// (EV-47), where it used to replay from the base.
func TestRollbackReplaysAtMostK(t *testing.T) {
	x := longGame(t, protocol.RollbackGod, 2*CheckpointEvery+CheckpointEvery/2)
	worst := 0
	for i := range x.h.live {
		_, plan, err := x.h.plan(i)
		if err != nil {
			t.Fatal(err)
		}
		worst = max(worst, len(plan))
	}
	if worst > CheckpointEvery {
		t.Fatalf("a rollback replays %d steps, more than %d", worst, CheckpointEvery)
	}
	t.Logf("%d live steps, %d checkpoints, longest replay %d steps", len(x.h.live), len(x.h.checks), worst)
}

// TestRollbackDropsUndoneCheckpoints: a rollback drops the checkpoints
// after its target; the next comes CheckpointEvery steps after the last
// one kept.
func TestRollbackDropsUndoneCheckpoints(t *testing.T) {
	x := longGame(t, protocol.RollbackGod, 2*CheckpointEvery+20)
	if len(x.h.checks) < 2 {
		t.Fatalf("%d checkpoints", len(x.h.checks))
	}
	keep := x.h.checks[0].at
	i := slices.IndexFunc(x.h.live, func(s Step) bool { return s.N == keep+10 })
	if err := x.rollBackTo(i); err != nil {
		t.Fatal(err)
	}
	if len(x.h.checks) != 1 || x.h.checks[0].at != keep {
		t.Fatalf("checkpoints after the rollback: %+v", ats(x.h.checks))
	}
	if want := len(x.h.live) - slices.IndexFunc(x.h.live, func(s Step) bool { return s.N > keep }); x.h.sinceCheck != want {
		t.Fatalf("since the checkpoint: %d live steps, want %d", x.h.sinceCheck, want)
	}
	x.playOn(x.steps+CheckpointEvery, nil)
	if len(x.h.checks) < 2 || x.h.checks[1].at <= x.h.live[i-1].N {
		t.Fatalf("no new checkpoint after the rollback: %v", ats(x.h.checks))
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
// last barrier, so it keeps at most about CheckpointEvery steps it can
// never roll back to, not the whole game (EV-68); a rollback still
// rebuilds the state.
func TestSoftKeepsOnlyReachableSteps(t *testing.T) {
	x := longGame(t, protocol.RollbackSoft, 4000)
	from := x.h.From()
	if dead := from - 1 - x.h.baseStep; dead > 2*CheckpointEvery {
		t.Fatalf("Soft keeps %d steps behind its barrier", dead)
	}
	if len(x.h.live) > 2*CheckpointEvery {
		t.Fatalf("Soft keeps %d live steps after 4,000", len(x.h.live))
	}
	for _, s := range x.h.live {
		if s.N <= x.h.baseStep {
			t.Fatalf("live step %d is not after the base %d", s.N, x.h.baseStep)
		}
	}
	for i, s := range x.h.live {
		if s.N < from {
			continue
		}
		if _, err := x.h.Rebuild(i, x.setup.Sets...); err != nil {
			t.Fatalf("live step %d: %v", s.N, err)
		}
	}
}

// TestFullCatchesSilentDifference: a base that differs only in the order
// of cards deep in a deck replays every step's chain sum the same: only
// the whole-state sum on the last replayed step catches it (EV-15).
func TestFullCatchesSilentDifference(t *testing.T) {
	x := longGame(t, protocol.RollbackGod, 60) // before the first anchor (100)
	i := -1
	for j := len(x.h.live) - 1; j > 0; j-- {
		if x.h.live[j-1].Rec.Full != 0 && x.h.IsTarget(x.h.live[j]) {
			i = j
			break
		}
	}
	if i < 0 {
		t.Fatal("no target with a whole-state sum before it")
	}
	g, err := engine.Load(x.h.base, x.setup.Sets...)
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
	if x.h.base, err = g.Save(); err != nil {
		t.Fatal(err)
	}
	if _, err := x.h.Rebuild(i, x.setup.Sets...); !errors.Is(err, engine.ErrMismatch) {
		t.Fatalf("a changed base replays with: %v, want ErrMismatch", err)
	}
	for j := range x.h.live {
		x.h.live[j].Rec.Full = 0
	}
	if _, err := x.h.Rebuild(i, x.setup.Sets...); err != nil {
		t.Fatalf("without the whole-state sum the chain alone should miss it: %v", err)
	}
}

// TestRestartRebuildsCheckpoints: a game kept over a restart gets its
// checkpoints and whole-state sums back from the replay (EV-47, EV-15).
func TestRestartRebuildsCheckpoints(t *testing.T) {
	a := longGame(t, protocol.RollbackGod, 2*CheckpointEvery+30)
	state, err := a.g.Save()
	if err != nil {
		t.Fatal(err)
	}
	f := &store.Restart{Meaning: engine.StateMeaning}
	f.State = state
	if err = a.h.Export(f); err != nil {
		t.Fatal(err)
	}
	g, err := engine.Load(state, a.setup.Sets...)
	if err != nil {
		t.Fatal(err)
	}
	var b History
	b.SetBase(protocol.RollbackGod, "g1", g, a.steps)
	if err := b.Import(f, a.setup.Sets...); err != nil || len(b.live) != len(a.h.live) {
		t.Fatalf("the history was cut: %v, %d live steps of %d", err, len(b.live), len(a.h.live))
	}
	if got, want := ats(b.checks), ats(a.h.checks); !slices.Equal(got, want) {
		t.Fatalf("checkpoints after the restart %v, before %v", got, want)
	}
	if b.sinceCheck != a.h.sinceCheck {
		t.Fatalf("since the checkpoint %d, before %d", b.sinceCheck, a.h.sinceCheck)
	}
	for i := range a.h.live {
		if a.h.live[i].Rec.Full != b.live[i].Rec.Full {
			t.Fatalf("live step %d: whole-state sum %x, before %x", a.h.live[i].N, b.live[i].Rec.Full, a.h.live[i].Rec.Full)
		}
	}
}

// TestRollbackMemory measures what the rollback keeps per room at 2,000
// and 4,000 steps (EV-68): the heap freed when it goes. Before 34.18 it
// was the base and every live step: on the M4 about 400 / 700 KB in
// either mode. Since 35.12 Godmode keeps about GodDepth steps (GR-49).
// The checks below are on sizes; the heap is logged.
func TestRollbackMemory(t *testing.T) {
	if testing.Short() {
		t.Skip("plays long games")
	}
	for _, mode := range []string{protocol.RollbackGod, protocol.RollbackSoft} {
		for _, n := range []int{2000, 4000} {
			x := longGame(t, mode, n)
			packed := 0
			for _, c := range x.h.checks {
				packed += len(c.state)
			}
			var a, b runtime.MemStats
			for range 3 { // the flate pool empties over two cycles
				runtime.GC()
			}
			runtime.ReadMemStats(&a)
			live, checks := len(x.h.live), len(x.h.checks)
			x.h.base, x.h.live, x.h.checks = nil, nil, nil
			runtime.GC()
			runtime.ReadMemStats(&b)
			t.Logf("%s, %d steps: %d live steps, %d checkpoints (%d KB packed); rollback heap %.0f KB",
				mode, n, live, checks, packed/1024, (float64(a.HeapAlloc)-float64(b.HeapAlloc))/1024)
			switch mode {
			case protocol.RollbackSoft:
				if live > 2*CheckpointEvery || checks > 2 {
					t.Errorf("Soft keeps %d live steps and %d checkpoints", live, checks)
				}
			default:
				// Godmode reaches GodDepth steps back, and drops older
				// ones at a checkpoint (owner answer 11, GR-49).
				if live < min(n, GodDepth) || live > GodDepth+CheckpointEvery || checks < min(n, GodDepth)/CheckpointEvery-1 {
					t.Errorf("Godmode keeps %d live steps and %d checkpoints", live, checks)
				}
				if packed > checks*16*1024 {
					t.Errorf("checkpoints take %d KB, over 16 KB each", packed/1024)
				}
			}
			runtime.KeepAlive(x)
		}
	}
}

// engineDir is the folder of the engine this module builds with: the
// module cache, or a local folder (ADR 055, Decision 4).
func engineDir(t *testing.T) string {
	t.Helper()
	out, err := exec.CommandContext(t.Context(), "go", "list", "-m", "-f", "{{.Dir}}", "github.com/FourSoulsRepo/rules_engine").Output()
	if err != nil {
		t.Fatalf("go list: %v", err)
	}
	dir := strings.TrimSpace(string(out))
	if dir == "" {
		t.Fatal("go list names no folder of the rules engine")
	}
	return dir
}

// TestSoftBarrierKinds: each event kind the engine calls a barrier
// moves the first Soft target past its step; every other kind leaves
// it (ADR 020, item 4). A lone pass or throw is never a target, and a
// private event is a barrier, but for a hand card put on the loot deck
// (item 4.22).
func TestSoftBarrierKinds(t *testing.T) {
	data, err := os.ReadFile(filepath.Join(engineDir(t), "testdata", "event_kinds.txt")) //nolint:gosec // the engine's own file
	if err != nil {
		t.Fatal(err)
	}
	attack := engine.Intent{Player: 1, Kind: engine.IntentAttack}
	history := func(events ...engine.Event) *History {
		h := &History{mode: protocol.RollbackSoft, base: []byte("{}")}
		for i, ev := range [][]engine.Event{nil, events} {
			h.Keep(i+1, engine.StepRecord{Intent: attack, Events: ev}, nil)
		}
		return h
	}
	barriers := 0
	for _, k := range strings.Fields(string(data)) {
		h := history(engine.Event{Kind: engine.EventKind(k)})
		from, want := h.From(), 1
		if engine.Barrier(engine.Event{Kind: engine.EventKind(k)}) {
			want = 3
			barriers++
		}
		if from != want || len(targets(h)) != 3-want {
			t.Errorf("%s: from %d, targets %v", k, from, targets(h))
		}
	}
	if barriers == 0 {
		t.Error("no event kind is a barrier")
	}
	if h := history(engine.Event{Kind: engine.EvLooted, Private: true}); h.From() != 3 {
		t.Error("a private event is no barrier")
	}
	if h := history(engine.Event{Kind: engine.EvMovedToDeck, Private: true}); h.From() != 1 {
		t.Error("a hand card put on the loot deck is a barrier")
	}
	for _, k := range []engine.IntentKind{engine.IntentPass, engine.IntentThrow} {
		h := history()
		h.live[1].Rec.Intent.Kind = k
		if got := targets(h); !slices.Equal(got, []int{1}) || h.live[0].Rec.Intent.Player != 1 {
			t.Errorf("intent %d: targets %v", k, got)
		}
	}
}

// targets lists the steps of every target now, oldest first.
func targets(h *History) []int {
	var out []int
	for _, s := range h.live {
		if h.IsTarget(s) {
			out = append(out, s.N)
		}
	}
	return out
}
