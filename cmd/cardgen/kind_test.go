package main

import (
	"os"
	"testing"

	carddb "github.com/FourSoulsRepo/card_db"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards"
	"github.com/FourSoulsRepo/rules_engine/cards/challenge"
)

// The kind the app sends a card with is the engine's (FR-74): the one
// table in card_db, checked against every card of the engine by the pile
// its kind belongs to.
func TestKindsMatchTheEngine(t *testing.T) {
	piles := map[engine.CardKind]string{
		engine.CharacterCard: "character", engine.TreasureCard: "treasure", engine.LootCard: "loot",
		engine.MonsterCard: "monster", engine.EventCard: "monster", engine.BonusSoulCard: "soul",
		engine.RoomCard: "room", engine.ChallengeCard: "",
	}
	db, err := carddb.Load(os.DirFS("../../pkg/card_db"))
	if err != nil {
		t.Fatal(err)
	}
	checked := 0
	for _, set := range append(cards.Sets(), challenge.Set) {
		for _, def := range set.Cards {
			ref, err := carddb.ParseRef(string(def.Ref))
			if err != nil {
				t.Fatal(err)
			}
			c, ok := db.Get(ref)
			if !ok {
				t.Errorf("%s has no card data", def.Ref)
				continue
			}
			checked++
			if k, _ := carddb.KindOf(c.Type); k.Pile() != piles[def.Kind] {
				t.Errorf("%s (%s): sent as %q, the engine's kind is %d", def.Ref, c.Type, k.Pile(), def.Kind)
			}
		}
	}
	if checked < 500 {
		t.Errorf("only %d cards checked", checked)
	}
}
