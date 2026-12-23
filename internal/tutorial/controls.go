package tutorial

import engine "github.com/FourSoulsRepo/rules_engine"

// The controls tutorial's seats (step 30, Script 30.1).
const (
	isaacSeat engine.PlayerID = 0 // the player
	judasSeat engine.PlayerID = 1 // the scripted bot
)

// controls is the controls tutorial (ADR 043; step 30, "Script
// (30.1)"): Base Game V2, Isaac for the player, Judas for the scripted
// bot. One turn of Isaac's shows every control; Judas then plays Bomb! on
// Isaac and he cancels it with Butter Bean!.
var controls = Tutorial{
	ID:         "controls",
	Sets:       []string{"b2"},
	Characters: []engine.CardRef{"isaac", "judas"},
	Tops: map[string][]engine.CardRef{
		// The shop's two items, then the refill after the buy.
		"treasure": {"breakfast", "synthoil", "dinner"},
		// The two monster slots, then the refill after the kill.
		"monster": {"little_horn", "pooter", "fly"},
		// The deal gives each seat 3 cards from the top, seat 0 first
		// (R-SETUP-10, NewGame); then Isaac's loot step (R-TURN-04),
		// Little Horn's 2 loot, and Judas's loot step.
		"loot": {
			"a_dime", "butter_bean", "two_cents", // Isaac's hand
			"bomb", "two_cents", "a_penny", // Judas's hand
			"a_penny",                   // Isaac's loot step
			"three_cents", "four_cents", // Little Horn's reward
			"a_nickel", // Judas's loot step
		},
	},
	// The first-player roll throws in seat order and the lowest goes
	// first (R-SETUP-11): Isaac 1, Judas 6. Then Isaac's attack on Little
	// Horn (DC 6, 2 HP): 6 hits, 6 hits and kills.
	Rolls: []int{1, 6, 6, 6},
	// Judas's first turn is turn 2: in its action phase, Bomb! on Isaac.
	Script: script(scriptMove{Turn: 2, Card: "bomb", Target: isaacSeat}),
}
