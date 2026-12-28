package carddb

import (
	"os"
	"testing"
)

// Every card's printed type has a kind (FR-74): a new type in a data
// file fails here, before a client draws its card as nothing.
func TestEveryTypeHasAKind(t *testing.T) {
	db, err := Load(os.DirFS("."))
	if err != nil {
		t.Fatal(err)
	}
	seen := map[string]bool{}
	for _, ref := range db.Refs() {
		c, _ := db.Get(ref)
		seen[c.Type] = true
		if _, ok := KindOf(c.Type); !ok {
			t.Errorf("%s: type %q has no kind; add it to kinds", ref, c.Type)
		}
	}
	for _, typ := range Types() {
		if !seen[typ] {
			t.Errorf("no card has the type %q; drop it from kinds", typ)
		}
	}
}

// The pile of each kind: events lie in the monster deck (R-SETUP-05), a
// challenge's rule card in none (ADR 028).
func TestPileOfAKind(t *testing.T) {
	for typ, want := range map[string]string{
		"Outside Card":        "monster", // The Harbingers, "as a monster card" (R-CARD-40)
		"Challenge Boss Card": "monster",
		"Curse Card":          "monster",
		"Good Event Card":     "monster",
		"Trinket Card":        "loot",
		"Bonus Soul Card":     "soul",
		"Challenge Card":      "",
		"No Such Card":        "",
	} {
		if k, _ := KindOf(typ); k.Pile() != want {
			t.Errorf("%s: pile %q, want %q", typ, k.Pile(), want)
		}
	}
}
