package carddb

import (
	"maps"
	"slices"
)

// Kind is what a printed card type is in the game: cardgen makes the
// engine's CardKind of it, and the app sends its Pile to the client.
type Kind string

// The kinds. KindChallenge is a challenge's rule card, in no deck.
const (
	KindCharacter Kind = "character"
	KindTreasure  Kind = "treasure"
	KindLoot      Kind = "loot"
	KindMonster   Kind = "monster"
	KindEvent     Kind = "event"
	KindSoul      Kind = "soul"
	KindRoom      Kind = "room"
	KindChallenge Kind = "challenge"
)

// kinds is the one table of the printed card types (FR-74).
var kinds = map[string]Kind{
	"Character Card": KindCharacter,

	"Passive Treasure Card":      KindTreasure,
	"Active Treasure Card":       KindTreasure,
	"Paid Treasure Card":         KindTreasure,
	"One-Use Treasure Card":      KindTreasure,
	"Eternal Treasure Card":      KindTreasure,
	"Soul Treasure Card":         KindTreasure,
	"Wildcard Card":              KindLoot,
	"Trinket Card":               KindLoot,
	"Pill/Rune Card":             KindLoot,
	"Nickel Card":                KindLoot,
	"Bomb Card":                  KindLoot,
	"Battery Card":               KindLoot,
	"Butter Bean Card":           KindLoot,
	"Lost Soul Card":             KindLoot,
	"1 Cent Card":                KindLoot,
	"2 Cent Card":                KindLoot,
	"3 Cent Card":                KindLoot,
	"4 Cent Card":                KindLoot,
	"Dice Shard/Soul Heart Card": KindLoot,

	"Basic Monster Card":        KindMonster,
	"Cursed Monster Card":       KindMonster,
	"Holy/Charmed Monster Card": KindMonster,
	"Boss Card":                 KindMonster,
	"Epic Boss Card":            KindMonster,
	"Good Event Card":           KindEvent,
	"Bad Event Card":            KindEvent,
	"Curse Card":                KindEvent,
	"Outside Card":              KindMonster, // The Harbingers; the card sets Outside

	"Bonus Soul Card": KindSoul,
	"Room Card":       KindRoom,

	// A challenge's cards (ADR 028): the boss is never in a deck.
	"Challenge Boss Card": KindMonster,
	"Challenge Card":      KindChallenge,
}

// KindOf is the kind of a printed card type; false for a type the table
// lacks.
func KindOf(typ string) (Kind, bool) {
	k, ok := kinds[typ]
	return k, ok
}

// Types lists every printed card type the table has, sorted.
func Types() []string {
	return slices.Sorted(maps.Keys(kinds))
}

// Pile is the family of cards a client draws the kind with: its back,
// its color, its deck and discard. An event is a card of the monster
// deck. "" for a rule card and an unknown kind: no pile takes them.
func (k Kind) Pile() string {
	switch k {
	case KindEvent:
		return string(KindMonster)
	case KindChallenge:
		return ""
	default:
		return string(k)
	}
}
