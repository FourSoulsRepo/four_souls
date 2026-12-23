package main

import (
	"os"
	"testing"

	carddb "github.com/FourSoulsRepo/card_db"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards"
)

// TestMagicMarkerIsDealt: Magic Marker is back in games (step 32, ADR 046
// item 10; it was banned in 19.96). A game with fixed decks holds every
// copy card_db prints; a game with deck ratios may deal it.
func TestMagicMarkerIsDealt(t *testing.T) {
	db, err := carddb.Load(os.DirFS("../../pkg/card_db"))
	if err != nil {
		t.Fatal(err)
	}
	ref, err := carddb.ParseRef("magic_marker")
	if err != nil {
		t.Fatal(err)
	}
	c, ok := db.Get(ref)
	if !ok {
		t.Fatal("card_db has no magic_marker")
	}
	want := 0 // the copies of every set that prints it (ADR 010)
	for _, p := range c.Prints {
		want += p.Copies
	}
	count := func(s engine.Setup) int {
		t.Helper()
		g, _, err := engine.NewGame(s)
		if err != nil {
			t.Fatal(err)
		}
		n := 0
		for _, o := range g.Objects {
			if o.Card == "magic_marker" {
				n++
			}
		}
		return n
	}
	if n := count(engine.Setup{Players: 2, Sets: cards.Sets(), BonusSouls: true}); n != want {
		t.Errorf("fixed decks: %d magic_marker objects, card_db prints %d", n, want)
	}
	for seed := range uint64(100) {
		s := engine.Setup{Seed: seed, Players: 2, Sets: cards.Sets(), DeckRatios: true}
		if n := count(s); n > want {
			t.Fatalf("seed %d: %d magic_marker objects, card_db prints %d", seed, n, want)
		} else if n > 0 {
			return
		}
	}
	t.Error("deck ratios: no seed of 100 deals magic_marker")
}
