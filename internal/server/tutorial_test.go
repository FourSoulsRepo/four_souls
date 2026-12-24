package server

import (
	"context"
	"os"
	"slices"
	"testing"
	"time"

	botai "github.com/FourSoulsRepo/four_souls/internal/bot"
	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// TestTutorialRefused: a server without Config.Tutorials, as every
// dedicated server, refuses a tutorial create (ADR 043, Decision 1.6);
// one with it refuses an unknown tutorial. A host never seats the
// scripted level (Decision 4.1).
func TestTutorialRefused(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	ann, _ := arrive(t, h, "Ann", "")
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 2, Options: &protocol.Options{Tutorial: "controls"}})
	var er protocol.Error
	ann.next(protocol.TypeError, &er)
	if er.Code != protocol.ErrBadSetup || er.Message != "error.tutorials_off" {
		t.Fatalf("a tutorial on a server without tutorials: %+v", er)
	}
	if slices.Contains(protocol.BotLevels(), protocol.BotScript) {
		t.Fatal("hosts are offered the scripted level")
	}
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 2})
	ann.next(protocol.TypeTable, nil)
	ann.say(protocol.TypeBot, protocol.Bot{Seat: 1, Level: protocol.BotScript})
	if code := ann.failure(); code != protocol.ErrBadSetup {
		t.Fatalf("a host seated the scripted level: %s", code)
	}

	h = startHub(t)
	done := make(chan struct{})
	h.send(hubRequest{run: func(h *Hub) { h.tutorials = true; close(done) }})
	<-done
	bob, _ := arrive(t, h, "Bob", "")
	bob.say(protocol.TypeCreate, protocol.Create{Options: &protocol.Options{Tutorial: "nope"}})
	bob.next(protocol.TypeError, &er)
	if er.Code != protocol.ErrBadSetup || er.Message != "error.no_tutorial nope" {
		t.Fatalf("an unknown tutorial: %+v", er)
	}
}

// TestTutorialGame: on a server with Config.Tutorials the create starts
// the controls tutorial at once, no lobby (ADR 043, Decision 1.8): the
// player is Isaac in seat 0, Judas a scripted bot. Passing through
// Isaac's turn, Judas plays Bomb! on Isaac in her first action phase
// (Script 4.1). No record and no save is written (owner's answer 4).
func TestTutorialGame(t *testing.T) {
	t.Parallel()
	records, saves := t.TempDir(), t.TempDir()
	h := NewHub()
	h.rc.second, h.rc.records, h.rc.saves, h.tutorials = time.Millisecond, records, saves, true
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go h.Run(ctx)
	ann, _ := arrive(t, h, "Ann", "")
	ann.say(protocol.TypeCreate, protocol.Create{Options: &protocol.Options{Tutorial: "controls"}})
	var u protocol.Update
	ann.next(protocol.TypeUpdate, &u)
	if len(u.Seats) != 2 || u.Seats[0].Name != "Ann" || u.Seats[0].Bot != "" || u.Seats[1].Bot != protocol.BotScript {
		t.Fatalf("seats %+v, want Ann and a scripted bot", u.Seats)
	}
	if got := []engine.CardRef{u.View.Players[0].Character.Card, u.View.Players[1].Character.Card}; !slices.Equal(got, []engine.CardRef{"isaac", "judas"}) {
		t.Fatalf("characters %v, want Isaac and Judas (Script 1.1)", got)
	}
	for range 2000 {
		if n := len(u.View.Stack); n > 0 && u.View.Stack[n-1].Card == "bomb" {
			top := u.View.Stack[n-1]
			if u.View.Turn.Active != 1 || len(top.Targets) != 1 || top.Targets[0].Kind != engine.TargetPlayer || top.Targets[0].Player != 0 {
				t.Fatalf("Bomb! %+v on turn %+v, want Judas's at Isaac (Script 4.1)", top, u.View.Turn)
			}
			break
		}
		if u.View.Turn.Number > 2 {
			t.Fatal("Judas's turn ended without Bomb! (Script 4.1)")
		}
		if in, ok := passOrForced(u); ok {
			ann.say(protocol.TypeIntent, protocol.Intent{Intent: in})
		}
		ann.next(protocol.TypeUpdate, &u)
	}
	if n := len(u.View.Stack); n == 0 || u.View.Stack[n-1].Card != "bomb" {
		t.Fatal("no Bomb! on the stack")
	}
	for _, dir := range []string{records, saves} {
		if files, err := os.ReadDir(dir); err != nil || len(files) > 0 {
			t.Fatalf("the tutorial wrote %v to %s (%v)", files, dir, err)
		}
	}
	room := ann.c.room.Load()
	if room == nil || room.rc.records != "" || room.rc.saves != "" || room.opts.Rollback != "" || room.opts.ResponseTimer != 0 {
		t.Fatal("the tutorial room records, saves, rolls back or times answers (ADR 043, Decision 2.4)")
	}
}

// TestBotLevelScript: a tutorial's scripted seat plays the scripted level.
func TestBotLevelScript(t *testing.T) {
	t.Parallel()
	if got, err := botLevel(protocol.BotScript); err != nil || got != botai.Scripted {
		t.Fatalf("botLevel(script) = %q, %v", got, err)
	}
}
