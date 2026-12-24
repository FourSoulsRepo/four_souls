package history

import (
	"bytes"
	"encoding/json"
	"reflect"
	"slices"
	"testing"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/server/store"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// TestDropFront: the first n go, all for n < 0; the slots behind the
// slice are cleared, so dropped steps are not kept alive (EV-68).
func TestDropFront(t *testing.T) {
	for _, c := range []struct {
		n    int
		want []int
	}{{0, []int{1, 2, 3}}, {1, []int{2, 3}}, {3, nil}, {-1, nil}} {
		s := []*int{ptr(1), ptr(2), ptr(3)}
		got := dropFront(s, c.n)
		var vals []int
		for _, p := range got {
			vals = append(vals, *p)
		}
		if !slices.Equal(vals, c.want) {
			t.Errorf("dropFront(%d) = %v, want %v", c.n, vals, c.want)
		}
		for i := len(got); i < len(s); i++ {
			if s[i] != nil {
				t.Errorf("dropFront(%d): slot %d still holds %d", c.n, i, *s[i])
			}
		}
	}
}

func ptr(n int) *int { return &n }

// TestMayTarget: a lone pass or throw makes no target (item 3.2), and
// neither does an answer to what the play before it asks (17.7).
func TestMayTarget(t *testing.T) {
	attack := engine.Intent{Kind: engine.IntentAttack}
	if !mayTarget(nil, attack) {
		t.Error("the first step may not be a target")
	}
	for _, k := range []engine.IntentKind{engine.IntentPass, engine.IntentThrow} {
		if mayTarget(nil, engine.Intent{Kind: k}) {
			t.Errorf("intent %d may be a target", k)
		}
	}
	if mayTarget([]Step{{N: 1, Asks: true}}, attack) {
		t.Error("an answer to the play before may be a target")
	}
	if !mayTarget([]Step{{N: 1}}, attack) {
		t.Error("a step after a plain one may not be a target")
	}
}

// TestNextLive: a step keeps its intent and checksum, never its events;
// it is a barrier if told so or if an event is one (item 4); it answers
// the play before it if that one asks (17.7).
func TestNextLive(t *testing.T) {
	in := engine.Intent{Player: 2, Kind: engine.IntentAttack}
	st := engine.StepRecord{Intent: in, Checksum: 7, Full: 9, Events: []engine.Event{{Kind: engine.EvLooted, Private: true}}}
	s := nextLive(nil, 5, st, nil, false)
	if s.N != 5 || !reflect.DeepEqual(s.Rec.Intent, in) || s.Rec.Checksum != 7 || s.Rec.Full != 0 || s.Rec.Events != nil {
		t.Errorf("step %+v", s)
	}
	if !s.Barrier || s.Answer || s.Asks {
		t.Errorf("a private loot: barrier %v, answer %v, asks %v; want a barrier only", s.Barrier, s.Answer, s.Asks)
	}
	plain := engine.StepRecord{Intent: in}
	if s := nextLive(nil, 1, plain, nil, true); !s.Barrier {
		t.Error("a kept barrier is lost")
	}
	if s := nextLive([]Step{{N: 1, Asks: true}}, 2, plain, nil, false); !s.Answer || s.Barrier {
		t.Errorf("after a play that asks: %+v, want an answer", s)
	}
}

// TestDeflate: a checkpoint unpacks to the very bytes it packed, and
// packs smaller (EV-47); a cut one does not unpack.
func TestDeflate(t *testing.T) {
	state := bytes.Repeat([]byte(`{"deck":[1,2,3],"hand":[4,5]}`), 500)
	packed, err := deflate(state)
	if err != nil {
		t.Fatal(err)
	}
	if len(packed) >= len(state)/4 {
		t.Errorf("%d bytes packed to %d", len(state), len(packed))
	}
	got, err := inflate(packed)
	if err != nil || !bytes.Equal(got, state) {
		t.Fatalf("inflate: %v, equal %v", err, bytes.Equal(got, state))
	}
	if _, cerr := inflate(packed[:len(packed)/2]); cerr == nil {
		t.Error("a cut checkpoint unpacks")
	}
	// The pooled writer starts over for each state.
	again, err := deflate([]byte("x"))
	if err != nil {
		t.Fatal(err)
	}
	if got, err := inflate(again); err != nil || string(got) != "x" {
		t.Errorf("a second state unpacks to %q, %v", got, err)
	}
}

// TestCheckpointAt: a checkpoint holds the game's Save after its step,
// and loads as that game.
func TestCheckpointAt(t *testing.T) {
	x := longGame(t, protocol.RollbackGod, 20)
	if x.g.NestedAsk() {
		t.Skip("the game waits in a nested ask")
	}
	c, ok := checkpointAt(x.g, 20)
	if !ok || c.at != 20 {
		t.Fatalf("checkpoint %v at %d", ok, c.at)
	}
	state, err := inflate(c.state)
	if err != nil {
		t.Fatal(err)
	}
	want, err := x.g.Save()
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(state, want) {
		t.Error("the checkpoint is not the game's Save")
	}
}

// TestSetBase: no mode or no game keeps no base; a rollback mode keeps
// the game's Save at its step. A new base forgets the old history.
func TestSetBase(t *testing.T) {
	x := longGame(t, protocol.RollbackGod, 10)
	var h History
	h.SetBase("", "g1", x.g, 10)
	if h.On() || h.Shown() || h.From() != 11 {
		t.Errorf("no mode: on %v, shown %v, from %d", h.On(), h.Shown(), h.From())
	}
	h.SetBase(protocol.RollbackGod, "g1", nil, 10)
	if h.On() {
		t.Error("no game keeps a base")
	}
	if len(x.h.live) != 10 {
		t.Fatalf("%d live steps after 10", len(x.h.live))
	}
	x.h.SetBase(protocol.RollbackSoft, "g1", x.g, 10)
	base, step := x.h.Base()
	want, err := x.g.Save()
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(base, want) || step != 10 || x.h.live != nil || x.h.From() != 11 {
		t.Errorf("a new base: step %d, %d live steps, from %d", step, len(x.h.live), x.h.From())
	}
}

// TestKeepNumbersAndAnswers: each kept step has the number it was given;
// AnswerEnd names the last answer of a play (17.8).
func TestKeepNumbersAndAnswers(t *testing.T) {
	h := &History{mode: protocol.RollbackGod, base: []byte("{}")}
	a := engine.StepRecord{Intent: engine.Intent{Kind: engine.IntentAttack}}
	h.live = []Step{{N: 1, Rec: a}, {N: 2, Rec: a, Asks: true}, {N: 3, Rec: a, Answer: true, Asks: true}, {N: 4, Rec: a, Answer: true}, {N: 6, Rec: a}}
	if got := h.AnswerEnd(1); got != 4 {
		t.Errorf("AnswerEnd(1) = %d, want 4", got)
	}
	if got := h.AnswerEnd(0); got != 0 {
		t.Errorf("AnswerEnd(0) = %d, want none", got)
	}
	if got := targets(h); !slices.Equal(got, []int{1, 2, 6}) {
		t.Errorf("targets %v, want 1, 2, 6: answers are no targets", got)
	}
	h.Keep(9, a, nil)
	if last := h.live[len(h.live)-1]; last.N != 9 {
		t.Errorf("kept as step %d, want 9", last.N)
	}
	var off History
	off.Keep(1, engine.StepRecord{}, nil)
	if off.live != nil {
		t.Error("a history without a base keeps steps")
	}
}

// TestRebaseBounds: Godmode reaches GodDepth live steps back and its
// first target only moves forward (GR-49); the base moves up to the
// latest checkpoint before it, and the history stays within GodDepth +
// CheckpointEvery steps.
func TestRebaseBounds(t *testing.T) {
	if testing.Short() {
		t.Skip("plays a long game")
	}
	x := longGame(t, protocol.RollbackGod, GodDepth+3*CheckpointEvery)
	from := x.h.From()
	if want := x.h.live[len(x.h.live)-GodDepth].N; from != want {
		t.Fatalf("from %d, want the GodDepth-th step back, %d", from, want)
	}
	if len(x.h.live) < GodDepth || len(x.h.live) > GodDepth+CheckpointEvery {
		t.Errorf("%d live steps, want %d to %d", len(x.h.live), GodDepth, GodDepth+CheckpointEvery)
	}
	if x.h.baseStep >= from {
		t.Errorf("the base %d is past the first target %d", x.h.baseStep, from)
	}
	for _, c := range x.h.checks {
		if c.at <= x.h.baseStep {
			t.Errorf("a checkpoint at %d, not after the base %d", c.at, x.h.baseStep)
		}
	}
	if x.h.live[0].N != x.h.baseStep+1 {
		t.Errorf("the first live step %d does not follow the base %d", x.h.live[0].N, x.h.baseStep)
	}
	// Undoing steps brings no older one back within reach.
	if err := x.rollBackTo(len(x.h.live) - 10); err != nil {
		t.Fatal(err)
	}
	if got := x.h.From(); got != from {
		t.Errorf("after a rollback from %d, want still %d", got, from)
	}
}

// TestFree: a finished game's history goes; From answers as before and
// updates still name the mode (GR-48).
func TestFree(t *testing.T) {
	for _, mode := range []string{protocol.RollbackGod, protocol.RollbackSoft} {
		x := longGame(t, mode, 300)
		from := x.h.From()
		x.h.Free()
		if x.h.On() || !x.h.Shown() || x.h.live != nil || x.h.checks != nil || x.h.base != nil {
			t.Errorf("%s: kept on %v, shown %v, %d live, %d checkpoints", mode, x.h.On(), x.h.Shown(), len(x.h.live), len(x.h.checks))
		}
		if got := x.h.From(); got != from {
			t.Errorf("%s: from %d after Free, want %d", mode, got, from)
		}
	}
	var none History
	none.Free()
	if none.Shown() {
		t.Error("a game without a base is shown after Free")
	}
}

// TestExportImport: a restart file keeps the base and the live steps;
// a history that does not replay to the kept state leaves the history
// as SetBase made it (item 10.6).
func TestExportImport(t *testing.T) {
	x := longGame(t, protocol.RollbackGod, 50)
	f := &store.Restart{Meaning: engine.StateMeaning}
	var err error
	if f.State, err = x.g.Save(); err != nil {
		t.Fatal(err)
	}
	if err := x.h.Export(f); err != nil {
		t.Fatal(err)
	}
	if len(f.Live) != len(x.h.live) || f.BaseStep != x.h.baseStep || !bytes.Equal(f.Base, x.h.base) {
		t.Fatalf("exported %d live steps, base %d", len(f.Live), f.BaseStep)
	}
	for i, k := range f.Live {
		var in engine.Intent
		if err := json.Unmarshal(k.Intent, &in); err != nil || !reflect.DeepEqual(in, x.h.live[i].Rec.Intent) || k.N != x.h.live[i].N || k.Checksum != x.h.live[i].Rec.Checksum {
			t.Fatalf("live step %d: %+v", i, k)
		}
	}
	var none History
	g := &store.Restart{}
	if err := none.Export(g); err != nil || g.Base != nil || g.Live != nil {
		t.Errorf("no base exports %v, %d live steps", err, len(g.Live))
	}

	bad := *f
	bad.Live = slices.Clone(f.Live[:len(f.Live)-1]) // one step short of the kept state
	var b History
	b.SetBase(protocol.RollbackGod, "g1", x.g, x.steps)
	before, _ := b.Base()
	if err := b.Import(&bad, x.setup.Sets...); err == nil {
		t.Fatal("a history that replays to another state imports")
	}
	if after, step := b.Base(); !bytes.Equal(after, before) || step != x.steps || b.live != nil {
		t.Errorf("a failed import changed the history: base step %d, %d live steps", step, len(b.live))
	}
	if err := b.Import(f, x.setup.Sets...); err != nil || len(b.live) != len(x.h.live) {
		t.Errorf("import: %v, %d live steps of %d", err, len(b.live), len(x.h.live))
	}
}
