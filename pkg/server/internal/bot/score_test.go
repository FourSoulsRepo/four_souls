package bot

import engine "github.com/FourSoulsRepo/rules_engine"

// Score is scoreAs with no level's options: the plain score of
// Decision 7, for tests (GR-69: no code outside the tests calls it).
func Score(g *engine.Game, p engine.PlayerID) float64 {
	return scoreAs(g, p, scoring{})
}
