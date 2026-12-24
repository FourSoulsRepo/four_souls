package history

import (
	"math/rand/v2"
	"testing"

	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards"
)

// game is a random four-player game with its history, played as the
// room plays it: the sum before a step, the step, then Keep with the
// next step number.
type game struct {
	t     testing.TB
	h     History
	g     *engine.Game
	setup engine.Setup
	steps int // applied steps and rollbacks, as the room's r.steps
}

// longGame starts a game in the given rollback mode and plays steps
// steps (the load tool's bans, as the server's longRoom).
func longGame(t testing.TB, mode string, steps int) *game {
	t.Helper()
	b2, ok := cards.Find("b2")
	if !ok {
		t.Fatal("no b2 set")
	}
	setup := engine.Setup{
		Seed: 11, Players: 4, Sets: []engine.CardSet{b2}, BonusSouls: true,
		Banned: []engine.CardRef{"blue_baby", "smelter", "portable_slot_machine"},
	}
	g, _, err := engine.NewGame(setup)
	if err != nil {
		t.Fatal(err)
	}
	x := &game{t: t, g: g, setup: setup}
	x.h.SetBase(mode, "g1", g, 0)
	x.playOn(steps, nil)
	return x
}

// playOn plays random steps until steps are applied in all. before, if
// set, sees the game before each step.
func (x *game) playOn(steps int, before func()) {
	x.t.Helper()
	rng := rand.New(rand.NewPCG(uint64(x.steps), 11)) //nolint:gosec // a test, not a secret
	for x.steps < steps {
		if x.g.Over {
			x.t.Fatalf("the game ended at step %d, before %d", x.steps, steps)
		}
		in, ok := randomIntent(x.g, rng)
		if !ok {
			x.t.Fatalf("nobody may act at step %d", x.steps)
		}
		if before != nil {
			before()
		}
		x.h.BeforeStep(x.g, in)
		st, err := x.g.Step(in)
		if err != nil {
			x.t.Fatal(err)
		}
		x.steps++
		x.h.Keep(x.steps, st, x.g)
	}
}

// rollBackTo rolls the game back to before live step i, as the room
// does: Rebuild, then Undo; the rollback takes a step number.
func (x *game) rollBackTo(i int) error {
	g, err := x.h.Rebuild(i, x.setup.Sets...)
	if err != nil {
		return err
	}
	x.g = g
	x.h.Undo(i)
	x.steps++
	return nil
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
