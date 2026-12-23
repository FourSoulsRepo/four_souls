package server

import (
	"bytes"
	"errors"
	"log"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards/b2"
)

// bugNote is an engine bug: it changes the state, then panics, as the
// ability goes on the stack (Ability.Note runs then).
func bugNote(c *engine.Ctx) []int {
	c.G.Players[c.Controller].Cents += 50
	panic("test card: a bug")
}

// panicSet's characters have a ↷ ability that is an engine bug.
var panicSet = engine.CardSet{Name: "panics", Cards: []engine.CardDef{
	{Ref: "bug_a", Kind: engine.CharacterCard, HP: 2, ATK: 1, Tap: true, Abilities: []engine.Ability{bugAbility}},
	{Ref: "bug_b", Kind: engine.CharacterCard, HP: 2, ATK: 1, Tap: true, Abilities: []engine.Ability{bugAbility}},
}}

var bugAbility = engine.Ability{Kind: engine.Activated, Text: "↷: A bug.", Costs: []engine.Cost{engine.Tap()}, Note: bugNote, Effects: []engine.Effect{engine.GainCents(1)}}

// syncLog collects the log while a test runs; the hub's and rooms'
// goroutines write to it.
type syncLog struct {
	mu  sync.Mutex
	buf bytes.Buffer
}

func (l *syncLog) Write(p []byte) (int, error) {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.buf.Write(p) //nolint:wrapcheck // a buffer
}

func (l *syncLog) String() string {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.buf.String()
}

func captureLog(t *testing.T) *syncLog {
	t.Helper()
	l := &syncLog{}
	prev := log.Writer()
	log.SetOutput(l)
	t.Cleanup(func() { log.SetOutput(prev) })
	return l
}

// startPanicRoom runs a room of two players whose characters are
// panicSet's, under the hub, as Hub.start does.
func startPanicRoom(t *testing.T, h *Hub) (*Room, []*player) {
	t.Helper()
	var players []*player
	var seats []roomSeat
	for _, name := range []string{"A0", "A1"} {
		p, w := arrive(t, h, name, "")
		players = append(players, p)
		seats = append(seats, roomSeat{name: name, token: w.Token, client: p.c})
	}
	setup := engine.Setup{Seed: 7, Players: 2, Sets: []engine.CardSet{b2.Set, panicSet}, Characters: []engine.CardRef{"bug_a", "bug_b"}}
	room, err := NewRoom(setup, protocol.Options{}, seats)
	if err != nil {
		t.Fatal(err)
	}
	h.send(hubRequest{run: func(h *Hub) {
		h.setUpRoom(room, 99, "panics", "A0", []string{"b2"})
		for _, p := range players {
			p.c.room.Store(room)
		}
		h.run(room, gameInfo("panics", "A0", 2, 2, []string{"b2"}, protocol.Options{}))
	}})
	return room, players
}

// settled reads p's updates until none comes for a moment, and returns
// the last one.
func (p *player) settled() protocol.Update {
	p.t.Helper()
	var u protocol.Update
	p.next(protocol.TypeUpdate, &u)
	for {
		select {
		case msg := <-p.conn.out:
			e, err := protocol.Decode(msg)
			if err != nil {
				p.t.Fatal(err)
			}
			if e.Type == protocol.TypeUpdate {
				if err := e.Unpack(&u); err != nil {
					p.t.Fatal(err)
				}
			}
		case <-time.After(200 * time.Millisecond):
			return u
		}
	}
}

// toBug plays the panic room until a player may use their bug ability:
// each update's actor sends its first allowed intent. It returns that
// player and the activation.
func toBug(t *testing.T, players []*player) (*player, engine.Intent) {
	t.Helper()
	for range 50 {
		for _, p := range players {
			u := p.settled()
			for _, in := range u.Allowed {
				if in.Kind == engine.IntentActivate {
					return p, in
				}
			}
			if len(u.Allowed) > 0 {
				p.say(protocol.TypeIntent, protocol.Intent{Intent: u.Allowed[0]})
			}
		}
	}
	t.Fatal("no bug ability to use")
	return nil, engine.Intent{}
}

// TestRoomSurvivesEnginePanic: an engine panic while applying an intent
// costs that intent only. The player gets the internal error with no
// panic text or stack; the log has the seed, the step and the stack,
// once; the room, the hub and another room go on (ADR 048, Decision 4).
func TestRoomSurvivesEnginePanic(t *testing.T) {
	logs := captureLog(t)
	h := startHub(t)
	other := startTable(t, h, 2)
	other[0].settled()
	_, players := startPanicRoom(t, h)
	p, bug := toBug(t, players)

	for range 2 { // the state is as before, so the bug may be used again
		p.say(protocol.TypeIntent, protocol.Intent{Intent: bug})
		var er protocol.Error
		p.next(protocol.TypeError, &er)
		if er.Code != protocol.ErrInternal || er.Text == nil || er.Text.Key.String() != "error.internal" {
			t.Fatalf("error %+v, want the internal error (Decision 4.3)", er)
		}
		for _, leak := range []string{"test card", "goroutine", "panic"} {
			if strings.Contains(er.Message, leak) {
				t.Errorf("the client reads %q: %q", leak, er.Message)
			}
		}
	}
	out := logs.String()
	for _, want := range []string{"game panics: panic in the engine, applying", "seed 7, step ", "test card: a bug", "[running]"} {
		if !strings.Contains(out, want) {
			t.Errorf("the log lacks %q:\n%s", want, out)
		}
	}
	if n := strings.Count(out, "test card: a bug"); n != 2 {
		t.Errorf("%d panic lines, want 2", n)
	}
	if n := strings.Count(out, "[running]"); n != 1 {
		t.Errorf("%d stacks, want one a room (as logBotPanic, 19.211)", n)
	}

	// The room goes on: it answers a resync.
	p.say(protocol.TypeResync, nil)
	if u := p.settled(); len(u.Allowed) == 0 {
		t.Error("after the panic the player may do nothing")
	}
	// The other room plays on, and the hub takes a new player.
	acted := false
	for _, q := range other {
		q.say(protocol.TypeResync, nil)
		if u := q.settled(); len(u.Allowed) > 0 {
			q.say(protocol.TypeIntent, protocol.Intent{Intent: u.Allowed[0]})
			q.next(protocol.TypeUpdate, nil)
			acted = true
		}
	}
	if !acted {
		t.Error("nobody in the other room may act")
	}
	arrive(t, h, "late", "")
}

// TestRoomSurvivesServerPanic: a panic in the room's own code (here a
// request with no client: handle fails it on a nil client) is logged,
// and the room goes on (ADR 048, Decision 4.1).
func TestRoomSurvivesServerPanic(t *testing.T) {
	logs := captureLog(t)
	h := startHub(t)
	room, players := startPanicRoom(t, h)
	players[0].settled()
	room.send(request{msg: []byte("{")})
	players[0].say(protocol.TypeResync, nil)
	players[0].next(protocol.TypeUpdate, nil)
	if out := logs.String(); !strings.Contains(out, "game panics: panic in a request: seed 7") || !strings.Contains(out, "[running]") {
		t.Errorf("no panic line with a stack:\n%s", out)
	}
}

// TestBrokenGameEnds: an engine bug that broke the game (Broken; ADR
// 048, Decision 2.4) ends it: the players get the game_broken notice
// and the room stops (Decision 4).
func TestBrokenGameEnds(t *testing.T) {
	captureLog(t)
	conn := newMemConn()
	r := &Room{seats: []roomSeat{{client: &Client{conn: conn}}, {kicked: true}}}
	r.recInfo.game = "g1"
	r.engineFailed(&engine.RuleError{Rule: "R-PRIO-01"})
	r.engineFailed(errors.New("chain: no"))
	r.endBroken()
	if r.stopped {
		t.Fatal("a refusal or a plain error ended the game")
	}
	r.engineFailed(&engine.InternalError{Value: "a bug", Broken: true})
	r.endBroken()
	if !r.stopped {
		t.Fatal("the broken game goes on")
	}
	p := &player{t: t, conn: conn}
	var n protocol.Notice
	p.next(protocol.TypeNotice, &n)
	if n.Kind != protocol.NoticeBroken || n.Game != "g1" {
		t.Errorf("notice %+v, want game_broken", n)
	}
}
