package bot

import (
	"context"
	"testing"

	engine "github.com/FourSoulsRepo/rules_engine"
)

// TestScripted: the scripted level plays its script's move when the
// game allows it; else it passes or ends the turn, never a move of its
// own choice (ADR 043, Decision 4.2 – 4.3).
func TestScripted(t *testing.T) {
	g := newGame(t, 3, 2)
	for range 50 {
		if g.Turn.Number == 1 && g.Turn.Step == engine.StepAction && len(g.Stack) == 0 && g.Prompt().Kind == engine.PromptPriority && g.Prompt().Player == g.Turn.Active {
			break
		}
		p := g.Prompt().Who()[0]
		in, err := Choose(context.Background(), input(t, g, p, Scripted, 1))
		if err != nil {
			t.Fatal(err)
		}
		in.Player = p
		if _, err := g.Apply(in); err != nil {
			t.Fatal(err)
		}
	}
	p := g.Turn.Active
	if g.Turn.Step != engine.StepAction || g.Turn.Number != 1 {
		t.Fatalf("turn %d step %v, want the first action phase", g.Turn.Number, g.Turn.Step)
	}
	var attack engine.Intent
	found := false
	for _, a := range g.Allowed(p) {
		if a.Kind == engine.IntentAttack {
			attack, found = a, true
		}
	}
	if !found {
		t.Fatal("no attack allowed in the action phase (R-TURN-07)")
	}
	in := input(t, g, p, Scripted, 1)
	in.Script = func(*engine.Game, engine.PlayerID) (engine.Intent, bool) { return attack, true }
	if got, err := Choose(context.Background(), in); err != nil || got.Kind != engine.IntentAttack {
		t.Fatalf("the script's attack: got %+v, %v", got, err)
	}
	in.Script = func(*engine.Game, engine.PlayerID) (engine.Intent, bool) {
		return engine.Intent{Kind: engine.IntentChoose, Choice: 99}, true
	}
	got, err := Choose(context.Background(), in)
	if err != nil || (got.Kind != engine.IntentPass && got.Kind != engine.IntentEndTurn) {
		t.Fatalf("a move the game refuses: got %+v, %v; want a pass or the end of the turn", got, err)
	}
	in.Script = nil
	if got, err := Choose(context.Background(), in); err != nil || (got.Kind != engine.IntentPass && got.Kind != engine.IntentEndTurn) {
		t.Fatalf("no script: got %+v, %v; want a pass or the end of the turn", got, err)
	}
}
