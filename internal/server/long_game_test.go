package server

import (
	"math/rand/v2"
	"testing"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// longRoom is a bare room of a random four-player game in the given
// rollback mode, played steps steps through apply as the server plays
// them (the load tool's bans, as realUpdates).
func longRoom(t testing.TB, mode string, steps int) *Room {
	t.Helper()
	setup := engine.Setup{
		Seed: 11, Players: 4, Sets: setsOf([]string{"b2"}), BonusSouls: true,
		Banned: []engine.CardRef{"blue_baby", "smelter", "portable_slot_machine"},
	}
	g, _, err := engine.NewGame(setup)
	if err != nil {
		t.Fatal(err)
	}
	r := &Room{game: g, setup: setup, opts: protocol.Options{Rollback: mode}, seats: make([]roomSeat, setup.Players)}
	r.setBase()
	playOn(t, r, steps, nil)
	return r
}

// playOn plays random steps until the room has applied steps in all.
// before, if set, sees the game before each step.
func playOn(t testing.TB, r *Room, steps int, before func()) {
	t.Helper()
	rng := rand.New(rand.NewPCG(uint64(r.steps), 11)) //nolint:gosec // a test, not a secret
	for r.steps < steps {
		if r.game.Over {
			t.Fatalf("the game ended at step %d, before %d", r.steps, steps)
		}
		in, ok := randomIntent(r.game, rng)
		if !ok {
			t.Fatalf("nobody may act at step %d", r.steps)
		}
		if before != nil {
			before()
		}
		if _, err := r.apply(in); err != nil {
			t.Fatal(err)
		}
		r.step++
	}
}

// randomIntent is a random allowed intent of the first seat with one.
func randomIntent(g *engine.Game, rng *rand.Rand) (engine.Intent, bool) {
	for seat := range g.Players {
		allowed := g.Allowed(engine.PlayerID(seat))
		if len(allowed) > 0 {
			return allowed[rng.IntN(len(allowed))], true
		}
	}
	return engine.Intent{}, false
}

// baseOf is the room's rollback base state.
func baseOf(r *Room) []byte {
	base, _ := r.hist.Base()
	return base
}
