package bot

import (
	"slices"

	engine "github.com/FourSoulsRepo/rules_engine"
)

// scriptedPick is the scripted level's move for in.Seat on world w
// (ADR 043, Decision 4): the script's move when it has one that is
// allowed; else, in this order, a pass, a throw, option 0 of a choice,
// the end of the turn, or the first allowed intent, completed.
func scriptedPick(w *engine.Game, in Input, allowed []engine.Intent) engine.Intent {
	if in.Script != nil {
		if m, ok := in.Script(w, in.Seat); ok && slices.ContainsFunc(allowed, func(a engine.Intent) bool { return sameIntent(a, m) }) {
			return m
		}
	}
	for _, want := range []func(engine.Intent) bool{
		func(a engine.Intent) bool { return a.Kind == engine.IntentPass },
		func(a engine.Intent) bool { return a.Kind == engine.IntentThrow },
		func(a engine.Intent) bool { return a.Kind == engine.IntentChoose && a.Choice == 0 },
		func(a engine.Intent) bool { return a.Kind == engine.IntentEndTurn },
	} {
		if i := slices.IndexFunc(allowed, want); i >= 0 {
			return allowed[i]
		}
	}
	return complete(w, in.Seat, allowed[0], in.Rand)
}

// sameIntent: a and b are the same move of one kind, object and choice.
func sameIntent(a, b engine.Intent) bool {
	return a.Kind == b.Kind && a.Choice == b.Choice && slices.Equal(a.Objects, b.Objects)
}
