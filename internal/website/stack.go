package website

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"slices"

	engine "github.com/FourSoulsRepo/rules_engine"
)

// StackData is the <data> of a step-by-step stack link (ADR 039, 1): a
// situation payload and the moves made on it so far.
type StackData struct {
	Payload json.RawMessage `json:"payload"`
	Moves   []engine.Move   `json:"moves"`
}

// StackAnswer is what stack(data) answers: each move's result and the
// table after the last one (ADR 039, 4).
type StackAnswer struct {
	Moves []StackMove `json:"moves"`
	State StackState  `json:"state"`
}

// StackMove is one move's result. A refusal links its own rule; each
// event the rule of its kind (EventRule).
type StackMove struct {
	Allowed bool         `json:"allowed"`
	Rule    string       `json:"rule,omitempty"`
	Reason  string       `json:"reason,omitempty"`
	Say     engine.Msg   `json:"say,omitzero"`
	Events  []StackEvent `json:"events,omitempty"`
}

// StackEvent is one event of a move, with the rule of its kind.
type StackEvent struct {
	Kind   engine.EventKind `json:"kind"`
	Player engine.PlayerID  `json:"player"`
	Card   engine.CardRef   `json:"card,omitempty"`
	Amount int              `json:"amount,omitempty"`
	Label  engine.Msg       `json:"label,omitzero"`
	// Item names a resolved stack item's kind (stack_resolved).
	Item string `json:"item,omitempty"`
	Rule string `json:"rule,omitempty"`
}

// StackState is the table as the judge sees it, cut to what the page
// shows.
type StackState struct {
	// Stack is top first.
	Stack []StackItem `json:"stack"`
	// Priority is the seat that holds priority, or none.
	Priority *engine.PlayerID `json:"priority,omitempty"`
	Question *StackQuestion   `json:"question,omitempty"`
	// Throw is the seat whose roll waits to be thrown, or none.
	Throw   *engine.PlayerID  `json:"throw,omitempty"`
	Active  engine.PlayerID   `json:"active"`
	Phase   string            `json:"phase"`
	Over    bool              `json:"over,omitempty"`
	Winners []engine.PlayerID `json:"winners,omitempty"`
	Players []StackPlayer     `json:"players"`
}

// StackItem is one item on the stack: its kind (loot, ability,
// trigger, roll, attack_roll, damage, death, death_penalty,
// death_step), its card, its owner, a roll's value, the words of the
// ability it uses, and what it aims at.
type StackItem struct {
	Kind  string          `json:"kind"`
	Card  engine.CardRef  `json:"card,omitempty"`
	Owner engine.PlayerID `json:"owner"`
	Roll  int             `json:"roll,omitempty"`
	Label engine.Msg      `json:"label,omitzero"`
	Text  string          `json:"text,omitempty"`
	Aims  []StackAim      `json:"aims,omitempty"`
}

// StackAim is what an item aims at: a player, a card in play, or
// another item on the stack (its kind, and its card if any).
type StackAim struct {
	Player *engine.PlayerID `json:"player,omitempty"`
	Card   engine.CardRef   `json:"card,omitempty"`
	Item   string           `json:"item,omitempty"`
}

// StackQuestion is the open question: who answers, its words, and its
// options, each by the label a choose move names and its words.
type StackQuestion struct {
	Player  engine.PlayerID `json:"player"`
	Text    engine.Msg      `json:"text,omitzero"`
	Options []StackOption   `json:"options"`
}

// StackOption is one option of the open question.
type StackOption struct {
	Label string     `json:"label"`
	Say   engine.Msg `json:"say"`
}

// StackPlayer is one seat. The judge sees every hand; the page's
// response editor offers the priority holder's cards.
type StackPlayer struct {
	Character engine.CardRef   `json:"character"`
	Cents     int              `json:"cents"`
	HP        int              `json:"hp"`
	Damage    int              `json:"damage"`
	Dead      bool             `json:"dead,omitempty"`
	Items     []engine.CardRef `json:"items,omitempty"`
	Souls     []engine.CardRef `json:"souls,omitempty"`
	Hand      []engine.CardRef `json:"hand,omitempty"`
}

// Stack answers a step-by-step stack link's data (ADR 039, 4): the
// payload's table after each move, with the site's card sets.
func Stack(data string) string {
	sets, err := siteSets()
	if err != nil {
		return failure(err)
	}
	var d StackData
	dec := json.NewDecoder(bytes.NewReader([]byte(data)))
	dec.DisallowUnknownFields()
	if err = dec.Decode(&d); err != nil {
		return failure(fmt.Errorf("stack: %w", err))
	}
	if len(d.Payload) == 0 {
		return failure(errors.New("stack: needs a payload"))
	}
	x, err := engine.Explore(d.Payload, d.Moves, sets...)
	if err != nil {
		return failure(err)
	}
	out := StackAnswer{Moves: make([]StackMove, len(x.Moves)), State: stackState(x)}
	for i, m := range x.Moves {
		sm := StackMove{Allowed: m.Allowed, Rule: m.Rule, Reason: m.Reason, Say: m.Say}
		for _, e := range m.Events {
			se := StackEvent{Kind: e.Kind, Player: e.Player, Card: e.Card, Amount: e.Amount, Label: e.Label, Rule: EventRule(e.Kind)}
			if e.Kind == engine.EvStackResolved && e.Item != nil {
				se.Item = itemKind(*e.Item)
			}
			sm.Events = append(sm.Events, se)
		}
		out.Moves[i] = sm
	}
	return encode(out)
}

// stackState cuts the judge's view to what the page shows.
func stackState(x engine.Exploration) StackState {
	v := x.View
	st := StackState{Stack: []StackItem{}, Active: v.Turn.Active, Phase: phaseName(v.Turn.Step), Over: v.Over, Winners: v.Winners}
	cards := cardsInView(v)
	for _, it := range slices.Backward(v.Stack) {
		si := StackItem{Kind: itemKind(it), Card: it.Card, Owner: it.Controller, Label: it.Label, Text: it.Text, Aims: aimsOf(v, it, cards)}
		if it.Kind == engine.StackRoll {
			si.Roll = it.Roll
		}
		st.Stack = append(st.Stack, si)
	}
	w := v.Waiting
	switch w.Kind {
	case engine.PromptPriority:
		p := w.Player
		st.Priority = &p
	case engine.PromptThrow:
		p := w.Player
		st.Throw = &p
	case engine.PromptChoose, engine.PromptOrder:
		q := &StackQuestion{Player: w.Player, Text: w.Text, Options: []StackOption{}}
		for i, label := range x.Options {
			if i < len(w.Options) {
				q.Options = append(q.Options, StackOption{Label: label, Say: w.Options[i]})
			}
		}
		st.Question = q
	case engine.PromptNone, engine.PromptDiscard, engine.PromptGameOver:
		// Nothing to show: Over says the game ended; a discard is
		// the hand size step, after every stack (R-TURN-11).
	}
	for i, p := range v.Players {
		sp := StackPlayer{Character: p.Character.Card, Cents: p.Cents, HP: p.HP, Dead: p.Dead}
		if i < len(x.Damage) {
			sp.Damage = x.Damage[i]
		}
		for _, c := range p.InPlay {
			if c.Role == engine.RoleSoul {
				sp.Souls = append(sp.Souls, c.Card)
			} else {
				sp.Items = append(sp.Items, c.Card)
			}
		}
		for _, c := range p.Hand {
			sp.Hand = append(sp.Hand, c.Card)
		}
		st.Players = append(st.Players, sp)
	}
	return st
}

// aimsOf is what an item aims at: a damage's or death's target, or the
// targets chosen as it went on the stack (R-ABIL-04); costs paid with a
// choice are left out.
func aimsOf(v engine.GameView, it engine.StackItem, cards map[engine.ObjectID]engine.CardRef) []StackAim {
	var out []StackAim
	switch {
	case it.Target.IsPlayer:
		p := it.Target.Player
		out = append(out, StackAim{Player: &p})
	case it.Target.Object != 0:
		out = append(out, StackAim{Card: cards[it.Target.Object]})
	}
	for _, c := range it.Targets {
		switch {
		case c.Spent:
		case c.StackID != 0:
			i := slices.IndexFunc(v.Stack, func(x engine.StackItem) bool { return x.ID == c.StackID })
			if i >= 0 {
				out = append(out, StackAim{Item: itemKind(v.Stack[i]), Card: v.Stack[i].Card})
			}
		case c.Object != 0:
			out = append(out, StackAim{Card: cards[c.Object]})
		default:
			p := c.Player
			out = append(out, StackAim{Player: &p})
		}
	}
	return out
}

// cardsInView maps the objects the view shows to their cards: what
// players have in play, the slots' cards and the bonus souls.
func cardsInView(v engine.GameView) map[engine.ObjectID]engine.CardRef {
	out := map[engine.ObjectID]engine.CardRef{}
	add := func(c engine.CardView) { out[c.ID] = c.Card }
	for _, p := range v.Players {
		add(p.Character)
		for _, c := range p.InPlay {
			add(c)
		}
		for _, c := range p.Hand {
			add(c)
		}
	}
	for _, slots := range [][]engine.SlotView{v.Monsters, v.Shop, v.Rooms, v.Bosses, v.Minions} {
		for _, s := range slots {
			if s.Top != nil {
				add(*s.Top)
			}
		}
	}
	for _, c := range v.BonusSouls {
		add(c)
	}
	return out
}

// itemKind names a stack item's kind for the page.
func itemKind(it engine.StackItem) string {
	switch it.Kind {
	case engine.StackLoot:
		return "loot"
	case engine.StackAbility:
		return "ability"
	case engine.StackTrigger:
		return "trigger"
	case engine.StackRoll:
		if it.Attack {
			return "attack_roll"
		}
		return "roll"
	case engine.StackDamage:
		return "damage"
	case engine.StackDeath:
		return "death"
	case engine.StackPenalty:
		return "death_penalty"
	case engine.StackDeathStep:
		return "death_step"
	}
	return ""
}

// phaseName names the turn's phase as a payload's setup.phase does.
func phaseName(s engine.Step) string {
	switch s {
	case engine.StepRecharge, engine.StepStartTriggers:
		return "start"
	case engine.StepLoot, engine.StepLootWindow:
		return "loot"
	case engine.StepAction:
		return "action"
	case engine.StepEndTriggers, engine.StepHandSize, engine.StepCleanup, engine.StepRoom:
		return "end"
	}
	return "end"
}

// eventRules maps an event kind to the rule it usually follows (ADR
// 039, 5): the one place the page's "why" comes from. A kind with no
// rule here shows no link. A test checks every ID is in the rules text.
var eventRules = map[engine.EventKind]string{
	engine.EvStackAdded:       "R-STACK-01",
	engine.EvStackResolved:    "R-STACK-03",
	engine.EvPassed:           "R-PRIO-05",
	engine.EvLootPlayed:       "R-CARD-07",
	engine.EvActivated:        "R-MECH-01",
	engine.EvDeactivated:      "R-MECH-22",
	engine.EvRecharged:        "R-MECH-22",
	engine.EvCancelled:        "R-MECH-07",
	engine.EvAbilityFizzle:    "R-ABIL-06",
	engine.EvDiceRolled:       "R-DICE-02",
	engine.EvRollChanged:      "R-DICE-04",
	engine.EvRollWouldResolve: "R-DICE-05",
	engine.EvRollResolved:     "R-DICE-06",
	engine.EvDamagePending:    "R-MECH-15",
	engine.EvDamaged:          "R-MECH-15",
	engine.EvPrevented:        "R-MECH-46",
	engine.EvHealed:           "R-MECH-40",
	engine.EvDeathPending:     "R-DEATH-01",
	engine.EvDied:             "R-DEATH-02",
	engine.EvPenaltyPaid:      "R-DEATH-14",
	engine.EvRewardsGained:    "R-DEATH-06",
	engine.EvGainedSoul:       "R-DEATH-08",
	engine.EvDestroyed:        "R-MECH-23",
	engine.EvLooted:           "R-CARD-06",
	engine.EvDiscarded:        "R-MECH-25",
	engine.EvGainedCents:      "R-MECH-36",
	engine.EvLostCents:        "R-MECH-42",
	engine.EvPaid:             "R-MECH-44",
	engine.EvStole:            "R-MECH-38",
	engine.EvGaveCents:        "R-MECH-37",
	engine.EvGiftOffered:      "R-BARTER-05",
	engine.EvGiftDeclined:     "R-BARTER-07",
	engine.EvGaveCard:         "R-MECH-37",
	engine.EvGainedTreasure:   "R-CARD-02",
	engine.EvCounters:         "R-MECH-12",
	engine.EvCursed:           "R-ABIL-20",
	engine.EvExpanded:         "R-MECH-31",
	engine.EvAttackDeclared:   "R-ATK-01",
	engine.EvAttackTarget:     "R-ATK-02",
	engine.EvAttackEnded:      "R-ATK-14",
	engine.EvPurchaseDeclared: "R-SHOP-01",
	engine.EvPurchased:        "R-SHOP-04",
	engine.EvPurchaseFailed:   "R-SHOP-04",
	engine.EvStartOfTurn:      "R-TURN-03",
	engine.EvEndOfTurn:        "R-TURN-10",
	engine.EvTurnEnded:        "R-TURN-13",
	engine.EvGameWon:          "R-WIN-01",
}

// EventRule is the rule an event kind usually follows, or "".
func EventRule(k engine.EventKind) string { return eventRules[k] }
