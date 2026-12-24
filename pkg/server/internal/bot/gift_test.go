package bot

import (
	"context"
	"math/rand/v2"
	"testing"

	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards"
)

// givingGame is a seeded game of 2 with giving ¢ on (ADR 041).
func givingGame(t *testing.T, seed uint64) *engine.Game {
	t.Helper()
	g, _, err := engine.NewGame(engine.Setup{Seed: seed, Players: 2, Sets: cards.Sets(), BonusSouls: true, GiveCents: true})
	if err != nil {
		t.Fatal(err)
	}
	return g
}

// TestBotNeverOffers: no level ever offers ¢ (ADR 041, item 5.1),
// though the game allows offers at each priority with ¢.
func TestBotNeverOffers(t *testing.T) {
	for _, level := range []Level{Random, Policy, Standard} {
		g := givingGame(t, 5)
		offered := false // the game allowed an offer at least once
		for step := range 300 {
			if g.Over {
				break
			}
			p := g.Prompt().Who()[0]
			for _, in := range g.Allowed(p) {
				offered = offered || in.Kind == engine.IntentGive
			}
			in, err := Choose(context.Background(), input(t, g, p, level, uint64(step))) //nolint:gosec // step is small
			if err != nil {
				t.Fatalf("%s step %d: %v", level, step, err)
			}
			if in.Kind == engine.IntentGive {
				t.Fatalf("%s step %d: the bot offered %+v", level, step, in)
			}
			if _, err := g.Apply(in); err != nil {
				t.Fatalf("%s step %d: %+v refused: %v", level, step, in, err)
			}
		}
		if !offered {
			t.Fatalf("%s: no offer was ever allowed; the test checks nothing", level)
		}
	}
}

// TestBotAcceptsOffer: a bot offered ¢ accepts, at every level (ADR
// 041, item 5.2), and the ¢ move (R-BARTER-07).
func TestBotAcceptsOffer(t *testing.T) {
	for _, level := range Levels() {
		g := givingGame(t, 9)
		giver := priorityWithCents(t, g)
		bot := 1 - giver
		before := [2]int{g.Players[giver].Cents, g.Players[bot].Cents}
		if _, err := g.Apply(engine.Intent{Player: giver, Kind: engine.IntentGive, Choice: int(bot), Amount: 2}); err != nil {
			t.Fatalf("%s: offer refused: %v", level, err)
		}
		if w := g.PromptFor(bot); w.Kind != engine.PromptChoose || w.Purpose != engine.ChooseGift {
			t.Fatalf("%s: the bot is asked %+v, want the offer", level, w)
		}
		in, err := Choose(context.Background(), input(t, g, bot, level, 3))
		if err != nil {
			t.Fatalf("%s: %v", level, err)
		}
		// ADR 041, item 3.3: option 1 accepts.
		if in.Kind != engine.IntentChoose || in.Choice != 1 {
			t.Fatalf("%s: the bot answered %+v, want the accept", level, in)
		}
		if _, err := g.Apply(in); err != nil {
			t.Fatalf("%s: accept refused: %v", level, err)
		}
		// R-BARTER-07: an accepted offer of 2¢ moves 2¢.
		if g.Players[giver].Cents != before[0]-2 || g.Players[bot].Cents != before[1]+2 {
			t.Fatalf("%s: cents %d and %d, want %d and %d", level, g.Players[giver].Cents, g.Players[bot].Cents, before[0]-2, before[1]+2)
		}
	}
}

// priorityWithCents plays the first allowed moves until a player holds
// priority with at least 2¢, and returns them.
func priorityWithCents(t *testing.T, g *engine.Game) engine.PlayerID {
	t.Helper()
	rng := rand.New(rand.NewPCG(1, 1)) //nolint:gosec // test moves
	for range 200 {
		w := g.Prompt()
		p := w.Who()[0]
		if w.Kind == engine.PromptPriority && g.Players[p].Cents >= 2 {
			return p
		}
		allowed := moves(g, p)
		if len(allowed) == 0 {
			t.Fatal("nothing allowed")
		}
		in := complete(g, p, allowed[0], rng)
		if _, err := g.Apply(in); err != nil {
			t.Fatalf("%+v refused: %v", in, err)
		}
	}
	t.Fatal("no priority with 2¢")
	return 0
}
