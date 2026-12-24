package server

import (
	"testing"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
)

// TestQueuedAfterRejoin: a hello that takes a running game's seat back,
// and a create sent at once after it, before the hub read the hello.
// The client sits in its game only: the create goes to the game, which
// refuses it, and opens no lobby table (19.313; one place a client
// sits, ADR 053).
func TestQueuedAfterRejoin(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	ann, w := arrive(t, h, "Ann", "")
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 2})
	ann.next(protocol.TypeTable, nil)
	ann.seatBot(1, protocol.BotStandard)
	ann.say(protocol.TypeReady, protocol.Ready{Ready: true})
	ann.next(protocol.TypeUpdate, nil)
	ann.c.Leave()

	// Hold the hub, so both messages wait in its queue.
	release := make(chan struct{})
	h.send(hubRequest{run: func(*Hub) { <-release }})
	back := &player{t: t, conn: newMemConn()}
	back.c = h.Connect(back.conn)
	back.say(protocol.TypeHello, protocol.Hello{Protocol: protocol.Version, Name: "Ann", Role: protocol.RolePlayer, Sets: []string{"b2"}, Token: w.Token})
	back.say(protocol.TypeCreate, protocol.Create{Seats: 2})
	close(release)

	back.next(protocol.TypeWelcome, nil)
	if code := back.failure(); code == "" {
		t.Fatal("the create got no error")
	}
	tables := make(chan int, 1)
	h.send(hubRequest{run: func(h *Hub) { tables <- len(h.tables) }})
	select {
	case n := <-tables:
		if n != 0 {
			t.Errorf("%d lobby tables: the create opened one for a client in a game", n)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("the hub did not answer")
	}
	if back.c.room.Load() == nil {
		t.Error("the client is not in its game")
	}
}
