package bot

import (
	"context"
	"testing"

	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards/b2"
)

// TestBotPicksACounterKind: with 3 counters and a gold one on Tech X, a
// bot that removes 3 is asked which kind each is (19.270, S-DCR #74);
// every level answers with a kind, never the cancel.
func TestBotPicksACounterKind(t *testing.T) {
	for _, level := range Levels() {
		g, err := engine.BuildTable(engine.SituationSetup{
			Players: []engine.SituationPlayer{
				{Character: "isaac", Items: []engine.CardRef{"tech_x"}, Counters: []engine.SituationCounter{
					{Card: "tech_x", Count: 3}, {Card: "tech_x", Name: "gold", Count: 1},
				}},
				{Character: "cain"},
			},
		}, b2.Set)
		if err != nil {
			t.Fatal(err)
		}
		tech := g.Players[0].InPlay[0]
		if _, err = g.Apply(engine.Intent{Player: 0, Kind: engine.IntentActivate, Objects: []engine.ObjectID{tech}, Choice: 1}); err != nil {
			t.Fatalf("%s: activate: %v", level, err)
		}
		if _, err = g.Apply(engine.Intent{Player: 0, Kind: engine.IntentChoose, Choice: 1}); err != nil {
			t.Fatalf("%s: target: %v", level, err)
		}
		w := g.PromptFor(0)
		if w.Kind != engine.PromptChoose || w.Purpose != engine.ChooseCounters || len(w.Options) != 3 {
			t.Fatalf("%s: the bot is asked %+v, want the counter kinds", level, w)
		}
		in, err := Choose(context.Background(), input(t, g, 0, level, 3))
		if err != nil {
			t.Fatalf("%s: %v", level, err)
		}
		if in.Kind != engine.IntentChoose || in.Choice < 0 || in.Choice > 1 {
			t.Fatalf("%s: the bot answered %+v, want a kind", level, in)
		}
	}
}
