package server

import (
	"context"
	"errors"
	"fmt"
	"net/http/httptest"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gorilla/websocket"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/server/history"
	"github.com/FourSoulsRepo/four_souls/internal/server/store"
	"github.com/FourSoulsRepo/four_souls/internal/world"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// Room memory (35.12): a room and a server hold only what they can
// still use.

// TestCardDataOncePerProcess: two servers share one copy of the card
// data for records, and a server without records, as the tutorial
// server, holds none (GR-46).
func TestCardDataOncePerProcess(t *testing.T) {
	t.Parallel()
	start := func(records string) *Server {
		t.Helper()
		cfg := DefaultConfig()
		cfg.Addr, cfg.Port, cfg.Records, cfg.Saves = "127.0.0.1", freePort(t), records, ""
		srv, err := Start(context.Background(), cfg)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _ = srv.Shutdown(context.Background()) }) //nolint:errcheck // test
		return srv
	}
	a, b := start(t.TempDir()), start(t.TempDir())
	if len(a.h.rc.cards) == 0 {
		t.Fatal("a server with records has no card text (RP-10)")
	}
	if len(b.h.rc.cards) == 0 || &a.h.rc.cards[0] != &b.h.rc.cards[0] {
		t.Error("each server read its own copy of the card data")
	}
	if tut := start(""); tut.h.rc.cards != nil {
		t.Errorf("a server without records holds %d card texts", len(tut.h.rc.cards))
	}
}

// TestGodmodeDepth: a Godmode rollback reaches the last 2,000 live
// steps and no further (owner answer 11, GR-49). Older steps drop at a
// checkpoint, so the room keeps at most godDepth + history.CheckpointEvery of
// them; the update never offers a dropped step, and a rollback to one
// is refused.
func TestGodmodeDepth(t *testing.T) {
	if testing.Short() {
		t.Skip("plays a long game")
	}
	r := longRoom(t, protocol.RollbackGod, 3500)
	if len(r.hist.Live()) < 2000 || len(r.hist.Live()) > 2000+history.CheckpointEvery {
		t.Fatalf("%d live steps after 3,500; want 2,000 to %d", len(r.hist.Live()), 2000+history.CheckpointEvery)
	}
	from := r.hist.From()
	if want := r.hist.Live()[len(r.hist.Live())-2000].N; from != want { // the 2,000th step back (owner answer 11)
		t.Fatalf("rollback from step %d, want %d", from, want)
	}
	if _, base := r.hist.Base(); base >= from {
		t.Fatalf("the base %d is past the first reachable step %d", base, from)
	}

	// The update offers only steps a rollback can still reach.
	c := &Client{conn: newMemConn(), seat: 0}
	for i := range r.seats {
		r.seats[i].client = c // nobody away: no pause
	}
	r.update(c, nil, r.viewBase())
	var u protocol.Update
	nextMsg(t, c, protocol.TypeUpdate, &u)
	if u.RollbackFrom != from {
		t.Errorf("the update says rollback_from %d, want %d", u.RollbackFrom, from)
	}
	if u.RollbackLast != nil && u.RollbackLast.Step < from {
		t.Errorf("the update offers dropped step %d", u.RollbackLast.Step)
	}

	// A step just before the window is refused, even while it is still
	// among the live steps up to the next checkpoint.
	r.rollback(c, rollbackEnv(t, from-1))
	var er protocol.Error
	nextMsg(t, c, protocol.TypeError, &er)
	if er.Code != protocol.ErrRollback {
		t.Fatalf("a rollback past 2,000 steps: %+v", er)
	}
	// The oldest step in the window still rolls back.
	i := slices.IndexFunc(r.hist.Live(), func(s history.Step) bool { return s.N == from })
	if i < 0 {
		t.Fatalf("step %d is not live", from)
	}
	if err := r.rollBackTo(0, i); err != nil {
		t.Fatalf("a rollback 2,000 steps back: %v", err)
	}
	// Undone steps bring no older one back within reach.
	if got := r.hist.From(); got != from {
		t.Errorf("after the rollback: rollback from %d, want still %d", got, from)
	}
	if last := r.lastTarget(); last != nil && last.Step < from {
		t.Errorf("after the rollback the update offers dropped step %d", last.Step)
	}

	// A restart keeps the same bound.
	r = longRoom(t, protocol.RollbackGod, 3500)
	state, err := r.game.Save()
	if err != nil {
		t.Fatal(err)
	}
	f := &store.Restart{Meaning: engine.StateMeaning}
	f.State = state
	if err = r.hist.Export(f); err != nil {
		t.Fatal(err)
	}
	if len(f.Live) > 2000+history.CheckpointEvery {
		t.Errorf("the restart file keeps %d live steps", len(f.Live))
	}
	g, err := engine.Load(state, r.setup.Sets...)
	if err != nil {
		t.Fatal(err)
	}
	b := &Room{game: g, setup: r.setup, opts: r.opts, step: r.step, steps: r.steps}
	b.restoreHistory(f)
	if b.cut != 0 || b.hist.From() != r.hist.From() {
		t.Errorf("after a restart: cut %d, rollback from %d, before %d", b.cut, b.hist.From(), r.hist.From())
	}
}

// TestOverFreesHistory: a finished game lets go of its rollback history,
// checkpoints and bot memory (GR-48); later updates still name the mode
// and the same first step, and a rollback is refused as over.
func TestOverFreesHistory(t *testing.T) {
	t.Parallel()
	r := longRoom(t, protocol.RollbackGod, 600)
	r.bots.memory = make([]*world.Memory, len(r.seats))
	from := r.hist.From()
	r.game.Over = true // as the engine sets it at the end
	r.freeOver()
	if r.hist.On() || r.hist.Live() != nil || r.hist.Checkpoints() != 0 || r.bots.memory != nil {
		t.Fatalf("kept: base %v, %d live steps, %d checkpoints, memory %v", r.hist.On(), len(r.hist.Live()), r.hist.Checkpoints(), r.bots.memory != nil)
	}
	c := &Client{conn: newMemConn(), seat: 0}
	r.update(c, nil, r.viewBase())
	var u protocol.Update
	nextMsg(t, c, protocol.TypeUpdate, &u)
	if u.RollbackMode != protocol.RollbackGod || u.RollbackFrom != from || u.RollbackLast != nil {
		t.Errorf("update after the end: mode %q, from %d (want %d), last %+v", u.RollbackMode, u.RollbackFrom, from, u.RollbackLast)
	}
	r.rollback(c, rollbackEnv(t, from))
	var er protocol.Error
	nextMsg(t, c, protocol.TypeError, &er)
	if er.Text == nil || er.Text.Key != errRollbackOver {
		t.Errorf("a rollback after the end: %+v", er)
	}
}

// rollbackEnv is a rollback request to step.
func rollbackEnv(t *testing.T, step int) protocol.Envelope {
	t.Helper()
	msg, err := protocol.Encode(protocol.TypeRollback, 1, protocol.RollbackTo{Step: step})
	if err != nil {
		t.Fatal(err)
	}
	env, err := protocol.Decode(msg)
	if err != nil {
		t.Fatal(err)
	}
	return env
}

// nextMsg reads the next message of typ sent to c, into v.
func nextMsg(t *testing.T, c *Client, typ string, v any) {
	t.Helper()
	m, ok := c.conn.(*memConn)
	if !ok {
		t.Fatal("not a memConn")
	}
	for {
		select {
		case msg := <-m.out:
			e, err := protocol.Decode(msg)
			if err != nil {
				t.Fatal(err)
			}
			if e.Type != typ {
				continue
			}
			if err := e.Unpack(v); err != nil {
				t.Fatal(err)
			}
			return
		default:
			t.Fatalf("no %s message", typ)
		}
	}
}

// countingPool counts the write buffers gorilla takes and gives back.
type countingPool struct{ gets, puts atomic.Int32 }

func (p *countingPool) Get() any { p.gets.Add(1); return nil }
func (p *countingPool) Put(any)  { p.puts.Add(1) }
func (p *countingPool) counts() string {
	return fmt.Sprintf("%d taken, %d back", p.gets.Load(), p.puts.Load())
}

// TestNoWriteBufferPerConn: a connection holds no gorilla write buffer
// (GR-51). Its messages, pings and pongs never take one; only the one
// message to a refused connection does, and gives it back.
func TestNoWriteBufferPerConn(t *testing.T) {
	if upgrader.WriteBufferPool == nil {
		t.Fatal("the upgrader keeps a write buffer per connection")
	}
	pool := &countingPool{}
	old := upgrader.WriteBufferPool
	upgrader.WriteBufferPool = pool
	t.Cleanup(func() { upgrader.WriteBufferPool = old })
	h := startHub(t)
	h.maxConns = 1
	srv := httptest.NewServer(Handler(h))
	defer srv.Close()
	url := "ws" + strings.TrimPrefix(srv.URL, "http")
	dial := func() *websocket.Conn {
		ws, resp, err := websocket.DefaultDialer.Dial(url, nil)
		if err != nil {
			t.Fatal(err)
		}
		_ = resp.Body.Close()                //nolint:errcheck // test
		t.Cleanup(func() { _ = ws.Close() }) //nolint:errcheck // test
		return ws
	}
	ws := dial()
	hello, err := protocol.Encode(protocol.TypeHello, 1, protocol.Hello{Protocol: protocol.Version, Name: "Ann", Role: protocol.RolePlayer, Sets: []string{"b2"}})
	if err != nil {
		t.Fatal(err)
	}
	pong := make(chan struct{}, 1)
	ws.SetPongHandler(func(string) error { pong <- struct{}{}; return nil })
	if err := errors.Join(ws.WriteMessage(websocket.TextMessage, hello), ws.WriteControl(websocket.PingMessage, nil, time.Now().Add(time.Second))); err != nil {
		t.Fatal(err)
	}
	if err := ws.SetReadDeadline(time.Now().Add(3 * time.Second)); err != nil {
		t.Fatal(err)
	}
	for _, typ := range []string{protocol.TypeWelcome, protocol.TypeGames} {
		_, msg, err := ws.ReadMessage() // the pong is handled meanwhile
		if err != nil {
			t.Fatal(err)
		}
		if env, err := protocol.Decode(msg); err != nil || env.Type != typ {
			t.Fatalf("got %s (%v), want %s", env.Type, err, typ)
		}
	}
	select {
	case <-pong:
	case <-time.After(3 * time.Second):
		t.Fatal("no pong")
	}
	if pool.gets.Load() != 0 {
		t.Fatalf("a served connection took a write buffer: %s", pool.counts())
	}
	refused := dial() // over max_conns
	if err := refused.SetReadDeadline(time.Now().Add(3 * time.Second)); err != nil {
		t.Fatal(err)
	}
	if _, _, err := refused.ReadMessage(); err != nil {
		t.Fatalf("the refused connection got no error message: %v", err)
	}
	if pool.gets.Load() != 1 || pool.puts.Load() != 1 {
		t.Errorf("the refused connection's message: %s, want 1 and 1", pool.counts())
	}
}

// TestResumeDropsFile: a room resumed from a restart file or a save lets
// go of the file once it runs (GR-47): the file holds the whole state
// and history, and nothing reads it later.
func TestResumeDropsFile(t *testing.T) {
	t.Parallel()
	a := longRoom(t, protocol.RollbackGod, 300)
	state, err := a.game.Save()
	if err != nil {
		t.Fatal(err)
	}
	f := &store.Restart{Kind: store.KindGame, Meaning: engine.StateMeaning, Step: a.step, Steps: a.steps}
	f.State = state
	if err = a.hist.Export(f); err != nil {
		t.Fatal(err)
	}
	g, err := engine.Resume(state, engine.StateMeaning, a.setup.Sets...)
	if err != nil {
		t.Fatal(err)
	}
	kept := &Room{game: g, setup: a.setup, opts: a.opts, seats: make([]roomSeat, a.setup.Players), rc: roomConfig{now: time.Now}, kept: f}
	kept.resumeKept()
	if kept.kept != nil {
		t.Error("a room resumed after a restart still holds its restart file")
	}
	if len(kept.hist.Live()) == 0 {
		t.Error("the resumed room lost its rollback history")
	}
	setup := &Room{setup: a.setup, opts: a.opts, seats: make([]roomSeat, a.setup.Players), rc: roomConfig{now: time.Now}, kept: &store.Restart{Kind: store.KindSetup}}
	setup.resumeKept()
	if setup.kept != nil {
		t.Error("a room whose bans start over still holds its restart file")
	}
	loaded := &Room{setup: a.setup, opts: a.opts, seats: make([]roomSeat, a.setup.Players), rc: roomConfig{now: time.Now, saves: t.TempDir()}}
	loaded.loaded = &store.Save{Game: "g1", Step: a.step, Steps: a.steps, State: state}
	loaded.resumeLoaded()
	if loaded.loaded != nil || loaded.game == nil {
		t.Errorf("a loaded room: save kept %v, game %v", loaded.loaded != nil, loaded.game != nil)
	}
}
