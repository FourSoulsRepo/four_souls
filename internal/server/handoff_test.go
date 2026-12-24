package server

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"runtime"
	"testing"
	"time"
	"weak"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// Hub and room handoff (35.4): a leave always reaches the room, neither
// owner blocks on the other, a room that died is cleaned up, and the
// HTTP and LAN askers give up on a stalled lobby.

// untilSeat reads p's setups and updates until seat i shows connected
// as want; it fails after 5 seconds.
func (p *player) untilSeat(i int, want bool) {
	p.t.Helper()
	deadline := time.After(5 * time.Second)
	for {
		select {
		case msg := <-p.conn.out:
			e, err := protocol.Decode(msg)
			if err != nil {
				p.t.Fatal(err)
			}
			var seats []protocol.Seat
			switch e.Type {
			case protocol.TypeSetup:
				var s protocol.Setup
				_ = e.Unpack(&s) //nolint:errcheck // a bad one fails the wait
				seats = s.Seats
			case protocol.TypeUpdate:
				var u protocol.Update
				_ = e.Unpack(&u) //nolint:errcheck // a bad one fails the wait
				seats = u.Seats
			}
			if i < len(seats) && seats[i].Connected == want {
				return
			}
		case <-deadline:
			p.t.Fatalf("seat %d never showed connected=%v", i, want)
		}
	}
}

// holdHub stops the hub until the returned func runs, so the requests
// sent meanwhile queue in order.
func holdHub(h *Hub) (release func()) {
	hold := make(chan struct{})
	h.send(hubRequest{run: func(*Hub) { <-hold }})
	return func() { close(hold) }
}

// TestLeaveDuringStart (GR-15): a client whose leave queues behind the
// request that starts its game read no room in Leave; the hub passes
// the leave on, so the room drops it: its seat shows away, as any
// dropped player's (N-08).
func TestLeaveDuringStart(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	host, _ := arrive(t, h, "P0", "")
	host.say(protocol.TypeCreate, protocol.Create{Seats: 2})
	var tb protocol.Table
	host.next(protocol.TypeTable, &tb)
	p1, _ := arrive(t, h, "P1", "")
	p1.say(protocol.TypeJoin, protocol.Join{Game: tb.Game})
	p1.next(protocol.TypeTable, nil)
	host.say(protocol.TypeReady, protocol.Ready{Ready: true})
	release := holdHub(h)
	p1.say(protocol.TypeReady, protocol.Ready{Ready: true}) // starts the game
	p1.conn.Close()
	if p1.c.room.Load() != nil {
		t.Fatal("the room is set before the hub started the game")
	}
	p1.c.Leave() // no room yet: only the hub hears it
	release()
	host.untilSeat(1, false)
}

// TestLeaveDuringReconnect (GR-15): a returning player's hello and its
// leave queue at the hub together; the attach and then the leave reach
// the room in that order, so the seat ends away, not taken by a closed
// connection.
func TestLeaveDuringReconnect(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	ps := startTable(t, h, 2)
	ps[0].next(protocol.TypeUpdate, nil)
	token := ps[1].c.token
	ps[1].conn.Close()
	ps[1].c.Leave()
	ps[0].untilSeat(1, false)

	back := &player{t: t, conn: newMemConn()}
	back.c = h.Connect(back.conn)
	release := holdHub(h)
	back.say(protocol.TypeHello, protocol.Hello{Protocol: protocol.Version, Name: "P1", Role: protocol.RolePlayer, Sets: []string{"b2"}, Token: token})
	back.conn.Close()
	back.c.Leave() // the hello waits: no room yet
	release()
	// The attach shows the seat back; the leave after it takes it away.
	ps[0].untilSeat(1, true)
	ps[0].untilSeat(1, false)
}

// TestHubRoomNoDeadlock (GR-16): with a room's queue full, the hub
// still answers after it attaches a returning player there, and the
// room's hand-back to the lobby returns at once with the hub's queue
// full. Before, each waited on the other's full queue for good.
func TestHubRoomNoDeadlock(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	token := "0123456789abcdef0123456789abcdef"
	r, err := NewRoom(engine.Setup{Players: 2}, protocol.Options{}, []roomSeat{{name: "A", token: token}, {name: "B", token: "fedcba9876543210fedcba9876543210"}})
	if err != nil {
		t.Fatal(err)
	}
	r.hub = h
	listed := make(chan struct{})
	h.send(hubRequest{run: func(h *Hub) { h.games = append(h.games, started{room: r}); close(listed) }})
	<-listed
	for len(r.in) < cap(r.in) {
		r.in <- request{run: func(r *Room) { r.flushPresence(0) }} // the room is busy: its queue is full
	}
	arrive(t, h, "A", token) // the hub attaches A to the busy room
	if _, err := ask(context.Background(), h, 2, func(*Hub) bool { return true }); err != nil {
		t.Fatalf("the hub is stuck after the attach: %v", err)
	}
	release := holdHub(h)
	defer release()
	for len(h.in) < cap(h.in) {
		h.in <- hubRequest{run: func(*Hub) {}} // the hub's queue is full too
	}
	back := make(chan struct{})
	go func() { r.backToLobby(); close(back) }()
	select {
	case <-back:
	case <-time.After(2 * time.Second):
		t.Fatal("the room blocked on the hub's full queue")
	}
}

// TestLastGuardCleansUp (GR-17): a room that stops on a panic its own
// guards miss leaves the game list, so it counts in no cap, and its
// player goes back to the lobby: a returning hello finds no game.
func TestLastGuardCleansUp(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	p, w := arrive(t, h, "Ann", "")
	made := make(chan error, 1)
	h.send(hubRequest{run: func(h *Hub) {
		r, err := NewRoom(engine.Setup{Players: 2}, protocol.Options{}, []roomSeat{{name: "Ann", token: w.Token, client: p.c}, {name: "Bob", token: "fedcba9876543210fedcba9876543210"}})
		if err != nil {
			made <- err
			return
		}
		h.setUpRoom(r, 1, "g1", "Ann", []string{"b2"})
		r.rc.limitTick = 0 // Run's ticker panics, outside Room.safely
		p.c.room.Store(r)
		h.run(r, gameInfo("g1", "Ann", 2, 2, []string{"b2"}, protocol.Options{}))
		made <- nil
	}})
	if err := <-made; err != nil {
		t.Fatal(err)
	}
	deadline := time.Now().Add(5 * time.Second)
	for {
		if n, _ := roomsLeft(h); n == 0 {
			break
		}
		if time.Now().After(deadline) {
			t.Fatal("the dead room stays in the game list")
		}
		time.Sleep(10 * time.Millisecond)
	}
	if p.c.room.Load() != nil {
		t.Error("the player still points at the dead room")
	}
	again, w2 := arrive(t, h, "Ann", w.Token)
	if w2.Seat != -1 {
		t.Errorf("the returning player got seat %d of the dead game", w2.Seat)
	}
	again.next(protocol.TypeGames, nil)
}

// TestEndedRoomResyncFreed (GR-22): a resync mark left at a room as it
// ends does not keep the room in memory.
func TestEndedRoomResyncFreed(t *testing.T) {
	h := startHub(t)
	ps := startTable(t, h, 2)
	for _, p := range ps {
		p.next(protocol.TypeUpdate, nil)
	}
	_, room := roomsLeft(h)
	wp := weak.Make(room)
	ps[1].c.resyncAt.Store(room) // a resync waits as the room ends
	ps[0].say(protocol.TypeEnd, struct{}{})
	deadline := time.Now().Add(5 * time.Second)
	for wp.Value() != nil {
		if time.Now().After(deadline) {
			t.Fatalf("the ended room stays in memory; resync mark %v", ps[1].c.resyncAt.Load() != nil)
		}
		runtime.GC()
		time.Sleep(10 * time.Millisecond)
	}
	runtime.KeepAlive(ps)
}

// TestResyncAtStoppedRoom (GR-22): a resync sent to a room that has
// stopped leaves no mark: nobody would ever clear it.
func TestResyncAtStoppedRoom(t *testing.T) {
	t.Parallel()
	h := NewHub()
	c := &Client{hub: h, conn: newMemConn(), seat: -1}
	r := &Room{in: make(chan request), done: make(chan struct{})}
	close(r.done)
	c.room.Store(r)
	msg, err := protocol.Encode(protocol.TypeResync, 1, struct{}{})
	if err != nil {
		t.Fatal(err)
	}
	c.Receive(msg)
	if c.resyncAt.Load() != nil {
		t.Error("the resync mark stays at a stopped room")
	}
}

// TestAskGivesUp (GR-19): an asker of a stalled lobby gets its answer
// within the wait, or as soon as its context ends.
func TestAskGivesUp(t *testing.T) {
	h := startHubWith(t, 10*time.Millisecond)
	release := holdHub(h)
	defer release()
	for len(h.in) < cap(h.in) {
		h.in <- hubRequest{run: func(*Hub) {}}
	}
	start := time.Now()
	if _, err := ask(context.Background(), h, 2, func(*Hub) int { return 1 }); !errors.Is(err, errHubBusy) {
		t.Errorf("a stalled hub: %v, want errHubBusy", err)
	}
	if d := time.Since(start); d > time.Second {
		t.Errorf("waited %v for 2 hub seconds of 10 ms", d)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if _, err := ask(ctx, h, 100, func(*Hub) int { return 1 }); !errors.Is(err, context.Canceled) {
		t.Errorf("a gone caller: %v, want context.Canceled", err)
	}
}

// TestRecordAndLANStalledHub (GR-19): /record answers 503 and a LAN
// probe goes unanswered while the lobby is stuck; neither waits for it.
func TestRecordAndLANStalledHub(t *testing.T) {
	t.Parallel()
	h := startHubWith(t, 10*time.Millisecond)
	release := holdHub(h)
	defer release()
	for len(h.in) < cap(h.in) {
		h.in <- hubRequest{run: func(*Hub) {}}
	}
	rec := httptest.NewRecorder()
	h.downloadRecord(rec, httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/record?game=g1&token=x", nil))
	if rec.Code != http.StatusServiceUnavailable {
		t.Errorf("/record on a stuck lobby: %d, want 503", rec.Code)
	}
	if _, ok := lanGames(t.Context(), h, 1)(); ok {
		t.Error("a LAN probe was answered by a stuck lobby")
	}
}
