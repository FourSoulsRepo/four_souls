package server

import (
	"encoding/json"
	"testing"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
)

// startWithBot starts a game of Ann and a standard bot; it returns Ann
// and her first update.
func startWithBot(t *testing.T) (*player, protocol.Update) {
	t.Helper()
	h := startHub(t)
	ann, _ := arrive(t, h, "Ann", "")
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 2})
	ann.next(protocol.TypeTable, nil)
	ann.seatBot(1, protocol.BotStandard)
	ann.say(protocol.TypeReady, protocol.Ready{Ready: true})
	var u protocol.Update
	ann.next(protocol.TypeUpdate, &u)
	return ann, u
}

// TestExplainAnswers: a click on a card gets its reasons; an object
// that is no card, or a usable one, gets an empty list, never null,
// which the client would fail on (15.29, 19.248; GR-74).
func TestExplainAnswers(t *testing.T) {
	t.Parallel()
	ann, u := startWithBot(t)
	for _, object := range []int{int(u.View.Players[u.You].Character.ID), -5, 1 << 30} {
		ann.say(protocol.TypeExplain, protocol.Explain{Object: object})
		e := ann.next(protocol.TypeExplained, nil)
		var raw struct {
			Object  int             `json:"object"`
			Blocked json.RawMessage `json:"blocked"`
		}
		if err := json.Unmarshal(e.Data, &raw); err != nil {
			t.Fatal(err)
		}
		if raw.Object != object || string(raw.Blocked) == "null" || len(raw.Blocked) == 0 || e.ID != ann.id {
			t.Errorf("explain %d: answer %s (id %d, asked %d)", object, e.Data, e.ID, ann.id)
		}
	}
	ann.say(protocol.TypeExplain, json.RawMessage(`{"object":"x"}`))
	if code := ann.failure(); code != protocol.ErrBadMessage {
		t.Errorf("a bad explain: %q, want %q", code, protocol.ErrBadMessage)
	}
}

// TestWaitTurnMessage: "wait for my turn" is taken in a game, and a bad
// one is refused (N-16; GR-74).
func TestWaitTurnMessage(t *testing.T) {
	t.Parallel()
	ann, _ := startWithBot(t)
	ann.say(protocol.TypeWaitTurn, json.RawMessage(`{"on":"yes"}`))
	if code := ann.failure(); code != protocol.ErrBadMessage {
		t.Errorf("a bad wait_turn: %q, want %q", code, protocol.ErrBadMessage)
	}
	ann.say(protocol.TypeWaitTurn, protocol.WaitTurn{On: true})
	ann.next(protocol.TypeUpdate, nil) // the room goes on, with the wait set
	ann.say(protocol.TypeWaitTurn, protocol.WaitTurn{On: false})
	ann.next(protocol.TypeUpdate, nil)
}
