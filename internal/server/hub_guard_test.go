package server

import (
	"context"
	"fmt"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// TestHubSurvivesEnginePanic: a panic in an engine call on the hub's
// own goroutine (the trial deal of a create) costs that request only.
// The player gets the internal error with no panic text; the log has
// the stack once; the hub takes the next create (34.3, ADR 048,
// Decision 4).
func TestHubSurvivesEnginePanic(t *testing.T) {
	logs := captureLog(t)
	old := trialGame
	trialGame = func(engine.Setup) (*engine.Game, []engine.Event, error) { panic("test: a trial deal bug") }
	t.Cleanup(func() { trialGame = old })
	h := startHub(t)
	ann, _ := arrive(t, h, "Ann", "")
	for range 2 {
		ann.say(protocol.TypeCreate, protocol.Create{Seats: 2})
		var er protocol.Error
		ann.next(protocol.TypeError, &er)
		if er.Code != protocol.ErrInternal || er.Text == nil || er.Text.Key.String() != "error.internal" {
			t.Fatalf("error %+v, want the internal error (Decision 4.3)", er)
		}
		if strings.Contains(er.Message, "trial deal") {
			t.Errorf("the client reads the panic: %q", er.Message)
		}
	}
	out := logs.String()
	if n := strings.Count(out, "server: lobby: panic in a request: test: a trial deal bug"); n != 2 {
		t.Errorf("%d panic lines, want 2:\n%s", n, out)
	}
	if n := strings.Count(out, "[running]"); n != 1 {
		t.Errorf("%d stacks, want the first panic's only:\n%s", n, out)
	}
	// The hub goes on: the next create opens a table.
	ok := make(chan struct{})
	h.send(hubRequest{run: func(*Hub) { trialGame = old; close(ok) }})
	<-ok
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 2})
	var tb protocol.Table
	ann.next(protocol.TypeTable, &tb)
	arrive(t, h, "late", "")
}

// TestRestoreSurvivesResumePanic: a kept game whose Resume panics on the
// next start is lost: its players get the lost notice, its file stays as
// .lost; the other kept game comes back (34.3).
func TestRestoreSurvivesResumePanic(t *testing.T) {
	logs := captureLog(t)
	dir := t.TempDir()
	srv := startKeeping(t, dir)
	url := "ws://" + srv.Addr() + "/ws"
	var pairs [2][]*bot
	var games [2]string
	for i := range pairs {
		pairs[i] = []*bot{dialBot(t, url, "A"+string(rune('0'+i)), uint64(2*i+1)), dialBot(t, url, "B"+string(rune('0'+i)), uint64(2*i+2))}
		pairs[i][0].send(protocol.TypeCreate, protocol.Create{Seats: 2})
		var tb protocol.Table
		pairs[i][0].expect(protocol.TypeTable, &tb)
		games[i] = tb.Game
		pairs[i][1].send(protocol.TypeJoin, protocol.Join{Game: tb.Game})
		pairs[i][1].expect(protocol.TypeTable, nil)
		for _, b := range pairs[i] {
			b.send(protocol.TypeReady, protocol.Ready{Ready: true})
		}
		for _, b := range pairs[i] {
			b.expect(protocol.TypeUpdate, nil) // the game runs
		}
	}
	if err := srv.Shutdown(context.Background()); err != nil {
		t.Fatal(err)
	}

	// The first Resume panics, the second works.
	var calls atomic.Int32
	old := resumeGame
	resumeGame = func(state []byte, meaning int, sets ...engine.CardSet) (*engine.Game, error) {
		if calls.Add(1) == 1 {
			panic("test: a resume bug")
		}
		return old(state, meaning, sets...)
	}
	t.Cleanup(func() { resumeGame = old })
	next := startKeeping(t, dir)
	restored := make(chan struct{})
	next.h.send(hubRequest{run: func(*Hub) { close(restored) }}) // the hub restores before it reads requests
	<-restored
	lost, err := filepath.Glob(filepath.Join(dir, "saves", restartFolder, "*"+restartExt+lostExt))
	if err != nil || len(lost) != 1 {
		t.Fatalf("lost files %v, %v; want one", lost, err)
	}
	gone := 0
	if strings.HasPrefix(filepath.Base(lost[0]), games[1]+".") {
		gone = 1
	}
	for _, b := range pairs[gone] {
		reconnect(next, b)
		var n protocol.Notice
		b.expect(protocol.TypeNotice, &n)
		if n.Kind != protocol.NoticeLost || n.Game != games[gone] {
			t.Errorf("%s: notice %+v, want %q of %s", b.name, n, protocol.NoticeLost, games[gone])
		}
	}
	reconnect(next, pairs[1-gone]...)
	for _, b := range pairs[1-gone] {
		b.untilBack()
	}
	out := logs.String()
	for _, want := range []string{"server: lobby: panic in the restore of " + games[gone] + ": test: a resume bug", "[running]", "cannot go on after the restart: its restore panicked"} {
		if !strings.Contains(out, want) {
			t.Errorf("the log lacks %q:\n%s", want, out)
		}
	}
}

// startCapped runs a hub that allows limit tables and games at once.
func startCapped(t *testing.T, limit int) *Hub {
	t.Helper()
	h := NewHub()
	h.maxGames = limit
	ctx, cancel := context.WithCancel(context.Background())
	go h.Run(ctx)
	t.Cleanup(cancel)
	return h
}

// TestMaxGames: a server at its cap refuses a new table, by create or by
// load, with server_full; a closed table frees its place (EV-70).
func TestMaxGames(t *testing.T) {
	logs := captureLog(t)
	h := startCapped(t, 2)
	startTable(t, h, 2)[0].next(protocol.TypeUpdate, nil) // a running game counts
	ann, _ := arrive(t, h, "Ann", "")
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 2}) // a lobby table counts
	ann.next(protocol.TypeTable, nil)

	cy, _ := arrive(t, h, "Cy", "")
	for _, m := range []struct {
		typ  string
		data any
	}{
		{protocol.TypeCreate, protocol.Create{Seats: 2}},
		{protocol.TypeCreate, protocol.Create{Seats: 2, Options: &protocol.Options{Tutorial: "controls"}}},
		{protocol.TypeLoad, protocol.Load{Save: "g9"}}, // g1 runs: one id, one game (GR-23)
	} {
		cy.say(m.typ, m.data)
		var er protocol.Error
		cy.next(protocol.TypeError, &er)
		if er.Code != protocol.ErrServerFull || er.Text == nil || er.Text.Key.String() != "error.server_full" {
			t.Errorf("%s over the cap: %+v, want server_full", m.typ, er)
		}
		if er.Text != nil && (len(er.Text.Args) != 1 || fmt.Sprint(er.Text.Args[0].Value) != "2") {
			t.Errorf("%s: args %+v, want the cap, 2", m.typ, er.Text.Args)
		}
	}
	if n := strings.Count(logs.String(), "the max_games cap"); n != 1 {
		t.Errorf("%d cap lines in the log, want one while the cap holds", n)
	}

	// Ann leaves; her table closes, and Cy may open one.
	ann.say(protocol.TypeLeave, struct{}{})
	cy.say(protocol.TypeCreate, protocol.Create{Seats: 2})
	cy.next(protocol.TypeTable, nil)
}

// TestResyncsCoalesce: a resync while one waits at the room is dropped,
// as it would send the same view; other messages always go (EV-71).
func TestResyncsCoalesce(t *testing.T) {
	r := &Room{in: make(chan request, 64), done: make(chan struct{})}
	c := &Client{seat: -1}
	c.room.Store(r)
	resync, err := protocol.Encode(protocol.TypeResync, 0, struct{}{})
	if err != nil {
		t.Fatal(err)
	}
	intent, err := protocol.Encode(protocol.TypeIntent, 0, protocol.Intent{})
	if err != nil {
		t.Fatal(err)
	}
	for range 5 {
		c.Receive(resync)
		c.Receive(intent)
	}
	if n := len(r.in); n != 6 {
		t.Fatalf("%d requests queued, want one resync and 5 intents", n)
	}
	// Answered: the next resync goes again.
	c.resyncAt.CompareAndSwap(r, nil)
	c.Receive(resync)
	if n := len(r.in); n != 7 {
		t.Errorf("%d requests queued, want the new resync too", n)
	}
	// Another room is another queue.
	other := &Room{in: make(chan request, 64), done: make(chan struct{})}
	c.room.Store(other)
	c.Receive(resync)
	if n := len(other.in); n != 1 {
		t.Errorf("the new room got %d requests, want the resync", n)
	}
}

// TestBucket: a bucket lets burst messages through at once, then one
// every 1/rate; an idle time refills it up to burst (EV-71).
func TestBucket(t *testing.T) {
	t0 := time.Unix(0, 0)
	b := newBucket(10, 3, t0)
	for i := range 3 {
		if d := b.take(t0); d != 0 {
			t.Fatalf("message %d of the burst waits %v", i+1, d)
		}
	}
	if d := b.take(t0); d != 100*time.Millisecond {
		t.Errorf("the 4th waits %v, want 100ms", d)
	}
	if d := b.take(t0.Add(100 * time.Millisecond)); d != 100*time.Millisecond {
		t.Errorf("the 5th waits %v, want 100ms after the 4th", d)
	}
	if d := b.take(t0.Add(time.Hour)); d != 0 {
		t.Errorf("after an hour: %v, want none", d)
	}
	if b.tokens != 2 {
		t.Errorf("%v tokens after an hour's refill and one message, want burst less one", b.tokens)
	}
}

// TestFloodIsPaced: a client that floods its game's room with resyncs
// and intents is read at msgRate: the flood takes its time, the server
// logs the pacing once, and the room's stall log stays quiet (EV-71).
func TestFloodIsPaced(t *testing.T) {
	oldRate, oldBurst := msgRate, msgBurst
	msgRate, msgBurst = 200, 20
	t.Cleanup(func() { msgRate, msgBurst = oldRate, oldBurst })
	logs := captureLog(t)
	h := startHub(t)
	srv := httptest.NewServer(Handler(h))
	defer srv.Close()
	url := "ws" + strings.TrimPrefix(srv.URL, "http")
	bots := []*bot{dialBot(t, url, "Ann", 1), dialBot(t, url, "Bo", 2)}
	bots[0].send(protocol.TypeCreate, protocol.Create{Seats: 2})
	var tb protocol.Table
	bots[0].expect(protocol.TypeTable, &tb)
	bots[1].send(protocol.TypeJoin, protocol.Join{Game: tb.Game})
	bots[1].expect(protocol.TypeTable, nil)
	for _, b := range bots {
		b.send(protocol.TypeReady, protocol.Ready{Ready: true})
	}
	bots[0].expect(protocol.TypeUpdate, nil)

	const flood = 220
	start := time.Now()
	for i := range flood {
		if i%2 == 0 {
			bots[0].send(protocol.TypeResync, struct{}{})
		} else {
			bots[0].send(protocol.TypeIntent, protocol.Intent{Intent: engine.Intent{Kind: engine.IntentKind(9999)}})
		}
	}
	// The flood's last message is an intent: its refusal comes once the
	// server has read every message before it.
	last := time.Now().Add(10 * time.Second)
	refusals := 0
	for refusals < flood/2 && time.Now().Before(last) {
		e, ok := bots[0].read(time.Until(last))
		if !ok {
			break
		}
		if e.Type == protocol.TypeError {
			refusals++
		}
	}
	took := time.Since(start)
	if refusals != flood/2 {
		t.Fatalf("%d refusals, want one an intent: %d; a paced message is never lost", refusals, flood/2)
	}
	// (220 - 20 burst) / 200 a second = 1 s at least.
	if want := 900 * time.Millisecond; took < want {
		t.Errorf("the flood took %v, want at least %v at %g a second", took, want, msgRate)
	}
	out := logs.String()
	if n := strings.Count(out, "its reads are paced"); n != 1 {
		t.Errorf("%d pacing lines, want one a connection:\n%s", n, out)
	}
	if strings.Contains(out, " took ") {
		t.Errorf("a stall in the log:\n%s", out)
	}
}
