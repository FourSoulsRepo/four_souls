package protocol

import (
	"encoding/json"
	"testing"

	engine "github.com/FourSoulsRepo/rules_engine"
)

// samplePlayers covers the optional fields of a player view and the nil
// and empty lists, which encode differently (18.17).
func samplePlayers() []engine.PlayerView {
	top := engine.CardView{ID: 9, Card: "a_dime", Charged: true}
	return []engine.PlayerView{
		{
			ID: 0, Character: engine.CardView{ID: 1, Card: "isaac"}, HP: 2, ATK: 1, Cents: 3, Souls: 1,
			InPlay: []engine.CardView{{ID: 2, Card: "the_d6"}}, HandSize: 2, Hand: []engine.CardView{{ID: 3, Card: "x"}},
			LootPlays: 1, Attacks: 1, Purchases: 1, TreasureTop: &top, PrintedHP: 2, PrintedATK: 1,
			Sources:  []engine.StatSourceView{{Stat: "hp", Amount: 1}},
			Counters: []engine.Counter{{Name: "fear", Count: 3}},
		},
		{ID: 1, Dead: true, InPlay: nil, HandSize: 0, Hand: []engine.CardView{}},
		{ID: 2, InPlay: []engine.CardView{}},
	}
}

// TestAppendPlayerMatchesJSON: each player view, and each slot, encodes to
// the bytes encoding/json writes for it.
func TestAppendPlayerMatchesJSON(t *testing.T) {
	for _, p := range samplePlayers() {
		want, err := json.Marshal(p)
		if err != nil {
			t.Fatal(err)
		}
		if got := appendPlayer(nil, p); string(got) != string(want) {
			t.Errorf("player %d:\n got %s\nwant %s", p.ID, got, want)
		}
	}
	slots := []engine.SlotView{
		{},
		{Top: &engine.CardView{ID: 4, Card: "dagaz"}},
		{Covered: []engine.CardView{{ID: 5, Card: "y"}}},
		{Top: &engine.CardView{ID: 6, Card: "z"}, Covered: []engine.CardView{{ID: 7, Card: "w"}, {ID: 8, Card: "v"}}},
	}
	for _, s := range slots {
		want, err := json.Marshal(s)
		if err != nil {
			t.Fatal(err)
		}
		if got := appendSlot(nil, s); string(got) != string(want) {
			t.Errorf("slot:\n got %s\nwant %s", got, want)
		}
	}
}

// TestAppendOwedMatchesJSON: the owed attack encodes to the bytes
// encoding/json writes for it, whatever field comes first (37.26).
func TestAppendOwedMatchesJSON(t *testing.T) {
	for _, o := range []engine.OwedView{
		{},
		{Targets: []engine.ObjectID{9, 11}},
		{Deck: true, Left: 2},
		{Left: 1},
		{Random: true},
		{Targets: []engine.ObjectID{9}, Deck: true, Left: 1, Random: true},
	} {
		want, err := json.Marshal(o)
		if err != nil {
			t.Fatal(err)
		}
		if got := appendOwed(nil, o); string(got) != string(want) {
			t.Errorf("owed:\n got %s\nwant %s", got, want)
		}
	}
}

// BenchmarkViewJSON writes a whole view with one owed attack, as a turn
// with a forced attack sends it.
func BenchmarkViewJSON(b *testing.B) {
	v := fullUpdate().View
	v.Owed = &engine.OwedView{Targets: []engine.ObjectID{9}, Left: 1}
	b.ReportAllocs()
	for b.Loop() {
		ViewJSON(v)
	}
}

// BenchmarkAppendPlayer and BenchmarkMarshalPlayer compare one player view.
func BenchmarkAppendPlayer(b *testing.B) {
	p := samplePlayers()[0]
	var buf []byte
	b.ReportAllocs()
	for b.Loop() {
		buf = appendPlayer(buf[:0], p)
	}
}

func BenchmarkMarshalPlayer(b *testing.B) {
	p := samplePlayers()[0]
	b.ReportAllocs()
	for b.Loop() {
		if _, err := json.Marshal(p); err != nil {
			b.Fatal(err)
		}
	}
}

// TestAppendPromptMatchesJSON: a prompt encodes to the bytes
// encoding/json writes for it, with and without a deck look (20.18)
// and a roller (19.301).
func TestAppendPromptMatchesJSON(t *testing.T) {
	seat0, seat2 := engine.PlayerID(0), engine.PlayerID(2)
	for _, p := range []engine.Prompt{
		{Kind: engine.PromptChoose, Player: 1, Roller: &seat0},
		{Kind: engine.PromptChoose, Player: 0, Roller: &seat2},
		{Kind: engine.PromptPriority, Player: 1},
		{Kind: engine.PromptOrder, Player: 0, Count: 5, Purpose: engine.ChooseOrder, Look: &engine.DeckLook{Deck: engine.MonsterDeck, Count: 5}},
		{Kind: engine.PromptChoose, Player: 2, Look: &engine.DeckLook{Deck: engine.TreasureDeck, Count: 1}},
	} {
		want, err := json.Marshal(p)
		if err != nil {
			t.Fatal(err)
		}
		if got := appendPrompt(nil, p); string(got) != string(want) {
			t.Errorf("prompt:\n got %s\nwant %s", got, want)
		}
	}
}

// TestAppendTurnMatchesJSON: a turn encodes to the bytes encoding/json
// writes for it, bare and with every optional field set (19.241: the
// bosses' cards Boss Rush! owes an attack on, and random_attack_made;
// 19.298: the later duties).
func TestAppendTurnMatchesJSON(t *testing.T) {
	full := engine.Turn{
		Active: 1, Number: 7, Step: engine.StepAction, LootPlays: 1, Attacks: 2, Purchases: 1, AttackRolls: 3,
		BonusLootUsed: 1, BonusAttacksUsed: 1, BonusPurchasesUsed: 1,
		MustAttack: 9, MustAttackMore: []engine.ObjectID{10}, ManualAttack: 11, ManualMore: []engine.ObjectID{12},
		MustAttacks: 1, MustAttackDeck: 1, MustAttackOneOfCards: []engine.CardRef{"monstro", "widow"},
		MustAttackMoreOf: [][]engine.CardRef{{"gaper"}, {"isaac"}},
		RandomAttackMade: true, DeckAttacks: 1, ShopBought: 1, FreeShopItem: true, EndDeclared: true, DeathEnd: true,
		NextHelpers: []engine.PlayerID{2}, NextShare: []engine.PlayerID{2},
		MonsterDied: true, RoomReplaced: true, LateRooms: []engine.ObjectID{13}, Entered: true,
	}
	for _, turn := range []engine.Turn{{}, full} {
		want, err := json.Marshal(turn)
		if err != nil {
			t.Fatal(err)
		}
		if got := appendTurn(nil, turn); string(got) != string(want) {
			t.Errorf("turn:\n got %s\nwant %s", got, want)
		}
	}
}
