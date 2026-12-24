package bot

import (
	"slices"

	engine "github.com/FourSoulsRepo/rules_engine"
)

// Forced is the minimal answer for waiting player p, when the player
// is out of time, kicked, or their bot has no move: pass or end the
// turn; a discard takes the first cards; a choice takes the first
// option; an order keeps the cards as they are; a throw throws
// (15.59). A player who owes an attack can neither pass nor end the
// turn (R-ATK-03, R-KRAMPUS-13, R-TURN-09): they attack, and the
// target question then takes its first option too (19.255). The
// server and the bot arena both use it (GR-64).
func Forced(g *engine.Game, p engine.PlayerID) (engine.Intent, bool) {
	w := g.PromptFor(p)
	allowed := g.Allowed(p)
	if len(allowed) == 0 {
		return engine.Intent{}, false
	}
	switch w.Kind {
	case engine.PromptPriority:
		for _, kind := range []engine.IntentKind{engine.IntentPass, engine.IntentEndTurn, engine.IntentAttack} {
			if i := slices.IndexFunc(allowed, func(x engine.Intent) bool { return x.Kind == kind }); i >= 0 {
				return allowed[i], true
			}
		}
		return engine.Intent{}, false
	case engine.PromptDiscard:
		in := allowed[0]
		in.Objects = slices.Clone(in.Objects[:w.Count])
		return in, true
	case engine.PromptChoose, engine.PromptOrder, engine.PromptThrow:
		return allowed[0], true
	case engine.PromptNone, engine.PromptGameOver:
		return engine.Intent{}, false
	}
	return engine.Intent{}, false
}

// Fallbacks are a bot's moves, in order, when its own is missing or
// refused: first Forced, then each allowed intent. Forced completes a
// discard; the other allowed intents are complete as they are. A bot
// never offers ¢ (ADR 041, item 5.1).
func Fallbacks(g *engine.Game, p engine.PlayerID) []engine.Intent {
	var out []engine.Intent
	if in, ok := Forced(g, p); ok {
		out = append(out, in)
	}
	if g.PromptFor(p).Kind != engine.PromptDiscard {
		for _, in := range g.Allowed(p) {
			if in.Kind != engine.IntentGive {
				out = append(out, in)
			}
		}
	}
	return out
}
