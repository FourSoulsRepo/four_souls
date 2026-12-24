package bot

import (
	"slices"
	"testing"

	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards/b2"
)

// forcedTable is a two-player situation on Isaac's turn (seat 0).
func forcedTable(t *testing.T, s engine.SituationSetup) *engine.Game {
	t.Helper()
	if s.Players == nil {
		s.Players = []engine.SituationPlayer{{Character: "isaac", Cents: 10}, {Character: "cain", Cents: 10}}
	}
	g, err := engine.BuildTable(s, b2.Set)
	if err != nil {
		t.Fatal(err)
	}
	return g
}

// TestForced: the forced answer follows the server's rule (19.255,
// N-07, GR-64): at priority a pass, else the end of the turn, else an
// owed attack; never a ¢ offer (ADR 041, item 4.3); a discard takes
// the count it asks for.
func TestForced(t *testing.T) {
	t.Run("priority", func(t *testing.T) {
		one := 1
		g := forcedTable(t, engine.SituationSetup{
			Priority: &one, Phase: "end",
			Game: &engine.SituationGame{Type: engine.GameRegular, GiveCents: true},
		})
		allowed := g.Allowed(1)
		if !slices.ContainsFunc(allowed, func(in engine.Intent) bool { return in.Kind == engine.IntentGive }) {
			t.Fatalf("Cain may not offer ¢: %+v", allowed)
		}
		// N-07: a player out of time passes.
		in, ok := Forced(g, 1)
		if !ok || in.Kind != engine.IntentPass {
			t.Errorf("forced %+v, %v; want a pass", in, ok)
		}
		// ADR 041, item 5.1: a bot's fallbacks never offer ¢; the
		// forced answer goes first.
		fb := Fallbacks(g, 1)
		if len(fb) == 0 || fb[0].Kind != in.Kind {
			t.Errorf("fallbacks %+v; want the forced answer first", fb)
		}
		for _, x := range fb {
			if x.Kind == engine.IntentGive {
				t.Errorf("fallback %+v offers ¢", x)
			}
		}
	})
	t.Run("owed attack", func(t *testing.T) {
		// R-ATK-03: one more attack owed; no pass and no end of the
		// turn while it is owed, so the forced answer attacks (19.255).
		g := forcedTable(t, engine.SituationSetup{
			Players:  []engine.SituationPlayer{{Character: "isaac"}, {Character: "cain"}},
			Monsters: []engine.CardRef{"fly", "fatty"}, MustAttacks: 1,
		})
		for _, x := range g.Allowed(0) {
			if x.Kind == engine.IntentPass || x.Kind == engine.IntentEndTurn {
				t.Fatalf("Isaac may %v: no attack is owed", x.Kind)
			}
		}
		in, ok := Forced(g, 0)
		if !ok || in.Kind != engine.IntentAttack {
			t.Errorf("forced %+v, %v; want the owed attack", in, ok)
		}
	})
	t.Run("discard", func(t *testing.T) {
		// N-07: a discard takes the first cards, as many as asked.
		g := forcedTable(t, engine.SituationSetup{
			Players: []engine.SituationPlayer{
				{Character: "isaac", Hand: []engine.CardRef{"a_penny", "a_penny", "a_penny"}},
				{Character: "cain"},
			},
		})
		g.Waiting = engine.Prompt{Kind: engine.PromptDiscard, Player: 0, Count: 2}
		in, ok := Forced(g, 0)
		hand := g.Players[0].Hand
		if !ok || in.Kind != engine.IntentDiscard || !slices.Equal(in.Objects, hand[:2]) {
			t.Fatalf("forced %+v, %v; want the first 2 of %v", in, ok, hand)
		}
		if fb := Fallbacks(g, 0); len(fb) != 1 {
			t.Errorf("fallbacks %+v; want only the forced discard", fb)
		}
	})
	t.Run("none", func(t *testing.T) {
		// A question with no options: no forced answer.
		g := forcedTable(t, engine.SituationSetup{})
		g.Waiting = engine.Prompt{Kind: engine.PromptChoose, Player: 0}
		if in, ok := Forced(g, 0); ok {
			t.Errorf("forced %+v; want none", in)
		}
	})
}
