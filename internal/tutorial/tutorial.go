// Package tutorial holds the app's tutorial games (ADR 043, Decision 2):
// one Go file per tutorial, each a fixed start for the engine and the
// moves of its scripted seat.
package tutorial

import (
	"slices"

	"github.com/FourSoulsRepo/four_souls/internal/bot"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards"
)

// Tutorial is one tutorial game: seat 0 is the player, the other seats
// are scripted bots (bot.Scripted).
type Tutorial struct {
	// ID is the create option's value, e.g. "controls".
	ID string
	// Sets are the card set codes, e.g. "b2".
	Sets []string
	// Characters are the seats' characters, seat 0 first.
	Characters []engine.CardRef
	// Tops are the cards on top of the decks (engine.Setup.Tops).
	Tops map[string][]engine.CardRef
	// Rolls are the dice, in order (engine.Setup.Rolls).
	Rolls []int
	// Script makes the scripted seats' own moves; the rest of the time
	// they pass, throw and answer option 0.
	Script bot.Script
}

// all lists every tutorial, in menu order.
var all = []Tutorial{controls}

// Find returns the tutorial with the given ID.
func Find(id string) (Tutorial, bool) {
	i := slices.IndexFunc(all, func(t Tutorial) bool { return t.ID == id })
	if i < 0 {
		return Tutorial{}, false
	}
	return all[i], true
}

// Seats is the number of players.
func (t Tutorial) Seats() int { return len(t.Characters) }

// Setup is the engine setup of the tutorial with seed (ADR 043,
// Decision 2.3 – 2.4): its sets, characters, deck tops and dice; whole
// decks, no bonus souls, no rooms, no giving ¢. The seed orders only
// the cards the tutorial never reaches.
func (t Tutorial) Setup(seed uint64) engine.Setup {
	s := engine.Setup{
		Seed: seed, Players: t.Seats(),
		Characters: slices.Clone(t.Characters), Tops: map[string][]engine.CardRef{}, Rolls: slices.Clone(t.Rolls),
	}
	for _, code := range t.Sets {
		if set, ok := cards.Find(code); ok {
			s.Sets = append(s.Sets, set)
		}
	}
	for d, refs := range t.Tops {
		s.Tops[d] = slices.Clone(refs)
	}
	return s
}

// scriptMove is one move of a scripted seat: in turn Turn's action
// phase, on an empty stack, it plays loot card Card from its hand, at
// player Target when the card asks for a target.
type scriptMove struct {
	Turn   int
	Card   engine.CardRef
	Target engine.PlayerID
}

// script makes a bot.Script of moves.
func script(moves ...scriptMove) bot.Script {
	return func(w *engine.Game, p engine.PlayerID) (engine.Intent, bool) {
		for _, m := range moves {
			if in, ok := m.next(w, p); ok {
				return in, true
			}
		}
		return engine.Intent{}, false
	}
}

// next is the intent of move m for seat p on w now, if it is m's time:
// the play of the card, then its target.
func (m scriptMove) next(w *engine.Game, p engine.PlayerID) (engine.Intent, bool) {
	if w.Turn.Active != p || w.Turn.Number != m.Turn {
		return engine.Intent{}, false
	}
	if c := w.Choice; c != nil && c.Purpose == engine.ChooseTarget && c.Player == p &&
		w.Activating != nil && w.Activating.Loot && w.Object(w.Activating.Source).Card == m.Card {
		for i, tg := range c.Targets {
			if tg.Kind == engine.TargetPlayer && tg.Player == m.Target {
				return engine.Intent{Player: p, Kind: engine.IntentChoose, Choice: i}, true
			}
		}
		return engine.Intent{}, false
	}
	pr := w.PromptFor(p)
	if w.Turn.Step != engine.StepAction || len(w.Stack) > 0 || pr.Kind != engine.PromptPriority || pr.Player != p {
		return engine.Intent{}, false
	}
	for _, id := range w.Players[p].Hand {
		if w.Object(id).Card == m.Card {
			return engine.Intent{Player: p, Kind: engine.IntentPlayLoot, Objects: []engine.ObjectID{id}}, true
		}
	}
	return engine.Intent{}, false
}
