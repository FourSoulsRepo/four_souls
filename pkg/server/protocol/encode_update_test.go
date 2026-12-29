package protocol

import (
	"encoding/json"
	"testing"

	engine "github.com/FourSoulsRepo/rules_engine"
)

// fullUpdate sets every optional field of an update and its view, so the
// hand-written encoder covers each omitempty rule (18.17).
func fullUpdate() Update {
	top := engine.CardView{ID: 1, Card: "isaac", Charged: true}
	return Update{
		Step: 7,
		Events: []engine.Event{
			{Kind: "looted", Player: 1, Amount: 2},
			{
				Kind: "stack_resolved", Player: 1, Object: 3, Card: "a_dime", Text: "x <y>", Label: engine.Msg{}, Private: true,
				SeenBy: []engine.PlayerID{0}, Prev: 4, Source: 5, StackID: 6, Dice: []int{1, 2}, By: 2, Item: &engine.StackItem{ID: 1},
				Deck: &engine.DeckPlace{Deck: engine.MonsterDeck, Depth: 2},
			},
		},
		View: engine.GameView{
			Players:    []engine.PlayerView{{ID: 1, Dead: true, Hand: []engine.CardView{top}}},
			Shop:       []engine.SlotView{{Top: &top}, {}},
			Monsters:   nil,
			Rooms:      []engine.SlotView{{Top: &top, Covered: []engine.CardView{top}}},
			Bosses:     []engine.SlotView{{Top: &top}},
			Minions:    []engine.SlotView{{Top: &top}, {Top: &top}},
			BonusSouls: []engine.CardView{top},
			DeckSizes:  [4]int{1, 2, 3, 4}, DiscardSizes: [4]int{0, 1, 0, 2},
			Discards:   [4]*engine.CardView{&top, nil, nil, &top},
			Waiting:    engine.Prompt{Kind: 1, Player: 1, Count: 2, Options: []engine.Msg{{}}, Purpose: 1},
			WinSouls:   10,
			Over:       true,
			Winners:    []engine.PlayerID{1},
			Teams:      []int{0, 1, 0, 1},
			Revealed:   &top,
			Subject:    &top,
			Ordering:   []engine.CardView{top},
			Modes:      []engine.ModeView{{Text: "a", Option: 1}},
			Passed:     []engine.PlayerID{0},
			Responding: []engine.PlayerID{1},
			Buying:     true,
			Owed:       &engine.OwedView{Targets: []engine.ObjectID{9}, Deck: true, Left: 2, Random: true},
			Options: []engine.OptionView{{Player: engine.NoPlayer, Outcome: &engine.OutcomeView{
				Offers: []engine.OfferView{{Player: 0, Take: engine.AskYes.Msg()}}, Declined: &engine.OutcomeView{Again: true},
			}}},
			FirstRoll: &engine.FirstRoll{Round: 1, Players: []engine.PlayerID{0, 1}, Rolls: []int{3}},
			Challenge: &engine.ChallengeView{
				ID: "krampus", Difficulty: "hard", Timer: 5, Card: top,
				Presents: []engine.PresentView{
					{Kind: "cents", Counters: 12, Player: engine.NoPlayer},
					{Kind: "loot", Destroyed: true, Card: "the_d6", Player: engine.NoPlayer},
					{Kind: "soul", Flipped: true, Card: "the_d20", Player: 1},
				},
				Lost: true, Reason: engine.ReasonTimer.Msg(),
			},
		},
		Allowed:      []engine.Intent{{Player: 1, Kind: engine.IntentPass}, {Player: 0, Kind: engine.IntentActivate, Objects: []engine.ObjectID{8, 9}, Choice: 2}, {Player: 1, Kind: engine.IntentGive, Choice: 0, Amount: 5}},
		Aims:         []engine.Aim{{Intent: 0}},
		Blocked:      []engine.Block{{Kind: engine.IntentEndTurn}},
		Seats:        []Seat{{Seat: 0, Name: "Ann", Connected: true, Ready: true, Kicked: true, Dice: "tear"}, {Seat: 1, Name: "Bot 1", Bot: BotHard, BotN: 1}},
		Deadline:     1760000000000,
		WaitTurn:     true,
		Pause:        &Pause{Away: []int{1}, Votes: []Vote{{Seat: 0}}, Grace: 5},
		RollbackMode: "soft",
		RollbackFrom: 3,
		Rollback:     &Rollback{Seat: 1, To: 2, Undid: 4},
		RollbackLast: &RollbackStep{Step: 6},
		RollbackVote: &RollbackVote{Step: 5},
		RollbackEnd:  &RollbackEnd{Step: 4},
		RollbackCut:  2,
	}
}

// TestEncodeFullUpdateMatchesJSON: an update with every optional field set
// encodes to the bytes encoding/json writes for it.
func TestEncodeFullUpdateMatchesJSON(t *testing.T) {
	u := fullUpdate()
	got := appendUpdate(nil, u)
	want, err := json.Marshal(u)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != string(want) {
		t.Errorf("full update:\n got %s\nwant %s", got, want)
	}
}

// TestEncodeEmptyUpdateMatchesJSON: the zero update, where the nil lists
// are null and the optional fields are left out.
func TestEncodeEmptyUpdateMatchesJSON(t *testing.T) {
	u := Update{}
	got := appendUpdate(nil, u)
	want, err := json.Marshal(u)
	if err != nil {
		t.Fatal(err)
	}
	if string(got) != string(want) {
		t.Errorf("empty update:\n got %s\nwant %s", got, want)
	}
}
