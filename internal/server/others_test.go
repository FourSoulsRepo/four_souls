package server

import (
	"context"
	"testing"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
)

// TestOthersPlaying: closing the app asks first only while someone
// besides the app's own player is in an unfinished game (owner answer
// 13, 35.15). The app's own player is one client on this computer.
func TestOthersPlaying(t *testing.T) {
	t.Parallel()
	running, over := &Room{}, &Room{}
	over.over.Store(true)
	client := func(local bool, r *Room) *Client {
		c := &Client{local: local}
		if r != nil {
			c.room.Store(r)
		}
		return c
	}
	cases := []struct {
		name    string
		clients []*Client
		want    bool
	}{
		{"nobody", nil, false},
		{"the host alone in a game", []*Client{client(true, running)}, false},
		{"a friend in a game", []*Client{client(true, running), client(false, running)}, true},
		{"a friend, the host in the lobby", []*Client{client(true, nil), client(false, running)}, true},
		{"a second copy on this computer", []*Client{client(true, running), client(true, running)}, true},
		{"a friend in the lobby", []*Client{client(true, running), client(false, nil)}, false},
		{"a finished game", []*Client{client(true, over), client(false, over)}, false},
	}
	for _, c := range cases {
		h := &Hub{clients: c.clients}
		if got := h.othersPlaying(); got != c.want {
			t.Errorf("%s: %v, want %v", c.name, got, c.want)
		}
	}
}

// TestServerOthersPlaying: over the network, two players in a game on
// this computer count as one other player; a table not yet.
func TestServerOthersPlaying(t *testing.T) {
	t.Parallel()
	srv := startKeeping(t, t.TempDir())
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if got, err := srv.OthersPlaying(ctx); got || err != nil {
		t.Fatalf("empty server: %v, %v", got, err)
	}
	bots := seatTwo(t, "ws://"+srv.Addr()+"/ws", nil)
	if got, err := srv.OthersPlaying(ctx); got || err != nil {
		t.Fatalf("a table, no game yet: %v, %v", got, err)
	}
	for _, b := range bots {
		b.send(protocol.TypeReady, protocol.Ready{Ready: true})
	}
	bots[0].expect(protocol.TypeUpdate, nil)
	if got, err := srv.OthersPlaying(ctx); !got || err != nil {
		t.Fatalf("a game of two: %v, %v", got, err)
	}
}
