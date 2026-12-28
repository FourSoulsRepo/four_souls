package server

import (
	"bytes"
	"encoding/json"
	"testing"

	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/server/protocol"
)

// keepConn keeps every message it is sent.
type keepConn struct{ msgs [][]byte }

func (c *keepConn) Send(m []byte) bool { c.msgs = append(c.msgs, m); return true }
func (c *keepConn) Close()             {}
func (c *keepConn) Finish()            {}

// spectatedRoom is a started game of two with two spectators.
func spectatedRoom(t *testing.T) (*Room, []*keepConn, []*keepConn) {
	t.Helper()
	opts := protocol.Options{}
	if err := checkOptions(engine.NewGame, &opts, []string{"b2"}, 2); err != nil {
		t.Fatal(err)
	}
	var seats []roomSeat
	var players, watchers []*keepConn
	for _, name := range []string{"Ann", "Bo"} {
		kc := &keepConn{}
		players = append(players, kc)
		seats = append(seats, roomSeat{name: name, token: newToken(), client: &Client{conn: kc}})
	}
	r, err := NewRoom(engineSetup(5, 2, []string{"b2"}, opts), opts, seats)
	if err != nil {
		t.Fatal(err)
	}
	for range 2 {
		kc := &keepConn{}
		watchers = append(watchers, kc)
		r.clients = append(r.clients, &Client{conn: kc, seat: -1})
	}
	r.play([]engine.CardRef{"isaac", "cain"})
	if r.game == nil {
		t.Fatal("no game")
	}
	return r, players, watchers
}

// TestSpectatorsShareOneUpdate: a broadcast encodes one update for all
// spectators (GR-42). Each still gets what it would get alone: the view
// of a spectator, no intents, no hand, "you": -1 (N-04, ADR 006).
func TestSpectatorsShareOneUpdate(t *testing.T) {
	t.Parallel()
	r, players, watchers := spectatedRoom(t)
	for _, kc := range append(players, watchers...) {
		kc.msgs = nil
	}
	r.broadcast(nil)
	a, b := watchers[0].msgs, watchers[1].msgs
	if len(a) != 1 || len(b) != 1 {
		t.Fatalf("spectators got %d and %d messages, want 1 each", len(a), len(b))
	}
	if &a[0][0] != &b[0][0] {
		t.Error("each spectator's update was encoded again")
	}
	alone := r.updateMsg(&Client{conn: &keepConn{}, seat: -1}, nil, r.viewBase())
	if !bytes.Equal(a[0], alone) {
		t.Errorf("shared update differs from a spectator's own:\n got %s\nwant %s", a[0], alone)
	}
	var env struct {
		Data struct {
			Allowed []engine.Intent `json:"allowed"`
			You     int             `json:"you"`
		} `json:"data"`
	}
	if err := json.Unmarshal(a[0], &env); err != nil {
		t.Fatal(err)
	}
	if env.Data.You != -1 || env.Data.Allowed != nil {
		t.Errorf("spectator update: you %d, allowed %v; want -1 and none", env.Data.You, env.Data.Allowed)
	}
	// A seat's update holds its own hand and intents: never shared.
	p0, p1 := players[0].msgs, players[1].msgs
	if len(p0) != 1 || len(p1) != 1 || bytes.Equal(p0[0], p1[0]) || &p0[0][0] == &a[0][0] {
		t.Error("a seat got a shared update")
	}
}
