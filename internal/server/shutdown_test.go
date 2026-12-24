package server

import (
	"context"
	"errors"
	"net"
	"path/filepath"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/server/store"
	"github.com/FourSoulsRepo/four_souls/internal/world"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// startedGame starts a keeping server with a game of two bots, past its
// first update.
func startedGame(t *testing.T, dir string) (*Server, []*bot) {
	t.Helper()
	srv := startKeeping(t, dir)
	bots := seatTwo(t, "ws://"+srv.Addr()+"/ws", nil)
	for _, b := range bots {
		b.send(protocol.TypeReady, protocol.Ready{Ready: true})
	}
	bots[0].expect(protocol.TypeUpdate, nil)
	return srv, bots
}

// TestShutdownStalledRequest: a request whose body never comes does not
// hold the stop. The game is kept at once, well before the HTTP grace
// ends, the players hear of the restart, and Shutdown returns soon
// after the grace (GR-24; the 35.1 probe sent this request).
func TestShutdownStalledRequest(t *testing.T) {
	dir := t.TempDir()
	srv, bots := startedGame(t, dir)
	var d net.Dialer
	c, err := d.DialContext(t.Context(), "tcp", srv.Addr())
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close() //nolint:errcheck // test
	if _, err := c.Write([]byte("POST /healthz HTTP/1.1\r\nHost: x\r\nContent-Length: 100000\r\n\r\n")); err != nil {
		t.Fatal(err)
	}
	time.Sleep(100 * time.Millisecond) // the request is in its handler

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second) // the dedicated server's stop budget
	defer cancel()
	start := time.Now()
	done := make(chan error, 1)
	go func() { done <- srv.Shutdown(ctx) }()
	keptAfter := time.Duration(-1)
	for time.Since(start) < httpGrace {
		if files, _ := filepath.Glob(filepath.Join(dir, "saves", store.RestartFolder, "*"+store.RestartExt)); len(files) == 1 { //nolint:errcheck // test
			keptAfter = time.Since(start)
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	if keptAfter < 0 {
		t.Fatalf("the game was not kept within the HTTP grace of %v", httpGrace)
	}
	select {
	case err := <-done:
		if err != nil {
			t.Errorf("Shutdown: %v", err)
		}
	case <-time.After(httpGrace + 2*time.Second):
		t.Fatal("Shutdown waited past the HTTP grace for the stalled request")
	}
	for _, b := range bots {
		b.expect(protocol.TypeRestarting, nil)
	}
	t.Logf("kept after %v; stopped after %v", keptAfter.Round(time.Millisecond), time.Since(start).Round(time.Millisecond))
}

// TestShutdownWithinContext: a lobby that hangs cannot hold Shutdown
// past its context; it returns the context's error and names what still
// runs (GR-25).
func TestShutdownWithinContext(t *testing.T) {
	dir := t.TempDir()
	srv, _ := startedGame(t, dir)
	block := make(chan struct{})
	defer close(block)
	srv.h.send(hubRequest{run: func(*Hub) { <-block }}) // the lobby hangs

	ctx, cancel := context.WithTimeout(context.Background(), 200*time.Millisecond)
	defer cancel()
	start := time.Now()
	err := srv.Shutdown(ctx)
	if !errors.Is(err, context.DeadlineExceeded) {
		t.Errorf("Shutdown of a hung lobby: %v; want the deadline", err)
	}
	if d := time.Since(start); d > time.Second {
		t.Errorf("Shutdown took %v with a 200 ms context", d)
	}
	if got := srv.h.stillRunning(); !strings.Contains(got, "the lobby") {
		t.Errorf("still running: %q; want the lobby named", got)
	}
}

// TestStillRunningNamesGames: the games whose rooms run are named.
func TestStillRunningNamesGames(t *testing.T) {
	t.Parallel()
	h := NewHub()
	h.running.Store(&Room{}, "g2")
	h.running.Store(&Room{}, "g1")
	if got, want := h.stillRunning(), "the lobby, games g1, g2"; got != want {
		t.Errorf("still running %q; want %q", got, want)
	}
}

// TestRoomEndWaitsForThinkers: a room that ends waits for its bots'
// thinkers, even one deaf to its context, so a stopped server leaves
// no bot goroutine behind (GR-18).
func TestRoomEndWaitsForThinkers(t *testing.T) {
	t.Parallel()
	h := NewHub()
	var started, finished atomic.Int64
	h.rc.worldFor = func(g *engine.Game, p engine.PlayerID, known engine.Known, seed uint64) (world.Func, error) {
		worlds, err := world.For(g, p, known, seed)
		return func(i int) (*engine.Game, error) {
			started.Add(1)
			defer finished.Add(1)
			time.Sleep(100 * time.Millisecond) // thinks on, whatever its context says
			return worlds(i)
		}, err
	}
	h.rc.second = time.Millisecond
	ctx, cancel := context.WithCancel(context.Background())
	stopped := make(chan struct{})
	go func() { h.Run(ctx); close(stopped) }()
	defer func() { cancel(); <-stopped }()
	ann, _ := arrive(t, h, "Ann", "")
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 2})
	ann.next(protocol.TypeTable, nil)
	ann.seatBot(1, protocol.BotStandard)
	ann.say(protocol.TypeReady, protocol.Ready{Ready: true})
	for started.Load() == 0 {
		var u protocol.Update
		ann.next(protocol.TypeUpdate, &u)
		if in, ok := passOrForced(u); ok && started.Load() == 0 {
			ann.say(protocol.TypeIntent, protocol.Intent{Intent: in})
		}
	}
	cancel()
	<-stopped
	if s, f := started.Load(), finished.Load(); s != f {
		t.Errorf("the room ended with %d of %d bot thoughts still running", s-f, s)
	}
}
