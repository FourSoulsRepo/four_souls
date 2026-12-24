package server

import (
	"path/filepath"
	"slices"
	"testing"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/record"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards/b2"
)

// Giving ¢ on the server (ADR 041, 28.3): the offer and the answer are
// ordinary intents; the timer and a kicked seat decline.

// giftCents is each player's ¢ on a gift table.
const giftCents = 6

// giftRoom is a room of two players, Isaac and Cain, with giftCents
// each, in player 0's action phase: player 0 holds priority.
// seats[1] may be a kicked seat or a bot. Nothing runs the room: the
// test hands it its requests.
func giftRoom(t *testing.T, giving bool, second roomSeat) (*Room, []*player) {
	t.Helper()
	opts := protocol.Options{NoGiveCents: !giving}
	seats := []roomSeat{{name: "Ann", token: "a", client: &Client{conn: newMemConn()}}, second}
	r, err := NewRoom(engineSetup(1, 2, []string{"b2"}, opts), opts, seats)
	if err != nil {
		t.Fatal(err)
	}
	r.rc.second, r.rc.botThink, r.rc.botPlayouts = time.Millisecond, 10*time.Second, 2
	r.recInfo.game = "g1"
	t.Cleanup(r.stopThinkers)
	g, err := engine.BuildTable(engine.SituationSetup{
		Players: []engine.SituationPlayer{{Character: "isaac", Cents: giftCents}, {Character: "cain", Cents: giftCents}},
		Game:    &engine.SituationGame{Type: engine.GameRegular, GiveCents: giving},
	}, b2.Set)
	if err != nil {
		t.Fatal(err)
	}
	r.game = g
	r.setBase()
	r.resetMemory()
	if w := g.Prompt(); w.Kind != engine.PromptPriority || w.Player != 0 {
		t.Fatalf("prompt %+v, want player 0's priority", w)
	}
	var out []*player
	for _, s := range seats {
		if s.client == nil {
			continue
		}
		conn, ok := s.client.conn.(*memConn)
		if !ok {
			t.Fatal("not a test connection")
		}
		out = append(out, &player{t: t, conn: conn, c: s.client})
	}
	return r, out
}

// sendIntent hands the room p's intent, as its client sends it.
func sendIntent(t *testing.T, r *Room, p *player, in engine.Intent) {
	t.Helper()
	p.id++
	msg, err := protocol.Encode(protocol.TypeIntent, p.id, protocol.Intent{Intent: in})
	if err != nil {
		t.Fatal(err)
	}
	r.handle(request{client: p.c, msg: msg})
}

// offer: player 0 offers n¢ to player 1, who is asked (R-BARTER-07).
func offer(t *testing.T, r *Room, ann *player, n int) {
	t.Helper()
	sendIntent(t, r, ann, engine.Intent{Kind: engine.IntentGive, Choice: 1, Amount: n})
	w := r.game.Prompt()
	if w.Kind != engine.PromptChoose || w.Player != 1 || w.Purpose != engine.ChooseGift {
		t.Fatalf("prompt %+v, want player 1 asked about the offer", w)
	}
	if c := r.game.Choice; c == nil || c.Amount != n || c.Owner != 0 {
		t.Fatalf("choice %+v, want %d¢ from player 0", c, n)
	}
}

// cents checks both players' ¢ and that player 0 holds priority again
// (R-BARTER-08).
func cents(t *testing.T, r *Room, ann, bo int) {
	t.Helper()
	if got := [2]int{r.game.Players[0].Cents, r.game.Players[1].Cents}; got != [2]int{ann, bo} {
		t.Errorf("cents %v, want [%d %d]", got, ann, bo)
	}
	if w := r.game.Prompt(); w.Kind != engine.PromptPriority || w.Player != 0 {
		t.Errorf("prompt %+v, want the giver's priority (R-BARTER-08)", w)
	}
}

// declined: an update to p since its last read shows the offer
// declined.
func declined(t *testing.T, p *player) {
	t.Helper()
	for {
		select {
		case msg := <-p.conn.out:
			var u protocol.Update
			if e, err := protocol.Decode(msg); err != nil || e.Type != protocol.TypeUpdate || e.Unpack(&u) != nil {
				continue
			}
			if slices.ContainsFunc(u.Events, func(e engine.Event) bool { return e.Kind == engine.EvGiftDeclined }) {
				return
			}
		default:
			t.Error("no gift_declined event")
			return
		}
	}
}

// TestGiftAccepted: an offer of 4¢ and its accept are plain intents; the
// Amount comes through, and 4¢ move (R-BARTER-05, R-BARTER-07).
func TestGiftAccepted(t *testing.T) {
	t.Parallel()
	r, ps := giftRoom(t, true, roomSeat{name: "Bo", token: "b", client: &Client{conn: newMemConn()}})
	ann, bo := ps[0], ps[1]
	offer(t, r, ann, 4)
	var u protocol.Update
	bo.next(protocol.TypeUpdate, &u)
	for u.View.Waiting.Purpose != engine.ChooseGift {
		bo.next(protocol.TypeUpdate, &u)
	}
	// ADR 041, item 3.3: two options, 0 Decline and 1 Accept.
	if len(u.Allowed) != 2 || u.Allowed[1].Kind != engine.IntentChoose || u.Allowed[1].Choice != 1 {
		t.Fatalf("receiver allowed %+v, want decline and accept", u.Allowed)
	}
	sendIntent(t, r, bo, engine.Intent{Kind: engine.IntentChoose, Choice: 1})
	cents(t, r, giftCents-4, giftCents+4) // R-BARTER-07: the ¢ move on an accept
}

// TestGiftDeclined: a declined offer changes nothing (R-BARTER-07).
func TestGiftDeclined(t *testing.T) {
	t.Parallel()
	r, ps := giftRoom(t, true, roomSeat{name: "Bo", token: "b", client: &Client{conn: newMemConn()}})
	offer(t, r, ps[0], 6)
	sendIntent(t, r, ps[1], engine.Intent{Kind: engine.IntentChoose, Choice: 0})
	declined(t, ps[0])
	cents(t, r, giftCents, giftCents)
}

// TestGiftTimerDeclines: the response timer answers the offer with
// option 0, a decline (ADR 041, item 3.4; N-07).
func TestGiftTimerDeclines(t *testing.T) {
	t.Parallel()
	r, ps := giftRoom(t, true, roomSeat{name: "Bo", token: "b", client: &Client{conn: newMemConn()}})
	offer(t, r, ps[0], 3)
	r.timeUp(r.timerGen)
	declined(t, ps[0])
	cents(t, r, giftCents, giftCents)
}

// TestGiftKickedDeclines: a kicked seat declines at once (ADR 041, item
// 3.4; N-08).
func TestGiftKickedDeclines(t *testing.T) {
	t.Parallel()
	r, ps := giftRoom(t, true, roomSeat{name: "Bo", token: "b", kicked: true})
	sendIntent(t, r, ps[0], engine.Intent{Kind: engine.IntentGive, Choice: 1, Amount: 3})
	declined(t, ps[0])
	cents(t, r, giftCents, giftCents)
}

// TestGiftOff: with the option off, an offer is refused with
// R-BARTER-10 and the player's words; nothing changes.
func TestGiftOff(t *testing.T) {
	t.Parallel()
	r, ps := giftRoom(t, false, roomSeat{name: "Bo", token: "b", client: &Client{conn: newMemConn()}})
	ann := ps[0]
	sendIntent(t, r, ann, engine.Intent{Kind: engine.IntentGive, Choice: 1, Amount: 3})
	var er protocol.Error
	ann.next(protocol.TypeError, &er)
	if er.Code != protocol.ErrRefused || er.Rule != "R-BARTER-10" || er.Text == nil || er.Text.Key.String() != "refuse.give.off" {
		t.Errorf("error %+v, want a refusal by R-BARTER-10", er)
	}
	cents(t, r, giftCents, giftCents)
}

// TestGiftBotAccepts: a bot offered ¢ accepts (ADR 041, item 5.2).
func TestGiftBotAccepts(t *testing.T) {
	t.Parallel()
	r, ps := giftRoom(t, true, roomSeat{name: botName(1), bot: protocol.BotStandard, botN: 1})
	offer(t, r, ps[0], 5)
	serveBots(t, r, func() bool { return r.game.Prompt().Purpose != engine.ChooseGift })
	cents(t, r, giftCents-5, giftCents+5) // R-BARTER-07: the ¢ move on an accept
}

// TestGiftNeverForced: the forced answer at priority passes or ends the
// turn, never offers (ADR 041, item 4.3); a player with ¢ and nothing
// else to do is still passed for (N-05, item 4.2).
func TestGiftNeverForced(t *testing.T) {
	t.Parallel()
	r, _ := giftRoom(t, true, roomSeat{name: "Bo", token: "b", client: &Client{conn: newMemConn()}})
	in, ok := r.forcedIntent(0)
	if !ok || (in.Kind != engine.IntentPass && in.Kind != engine.IntentEndTurn) {
		t.Errorf("forced %+v, %v; want a pass or the end of the turn", in, ok)
	}
	one := 1
	g, err := engine.BuildTable(engine.SituationSetup{
		Players: []engine.SituationPlayer{
			{Character: "isaac", Cents: giftCents},
			{Character: "cain", Cents: giftCents, Deactivated: []engine.CardRef{"character"}}, // nothing to use
		},
		Priority: &one, Phase: "end",
		Game: &engine.SituationGame{Type: engine.GameRegular, GiveCents: true},
	}, b2.Set)
	if err != nil {
		t.Fatal(err)
	}
	r.game = g
	if !slices.ContainsFunc(g.Allowed(1), func(x engine.Intent) bool { return x.Kind == engine.IntentGive }) {
		t.Fatal("player 1 may not offer; the test checks nothing")
	}
	in, ok = r.autoIntent()
	if !ok || in.Kind != engine.IntentPass || in.Player != 1 {
		t.Errorf("auto intent %+v, %v; want player 1 passed for (N-05)", in, ok)
	}
}

// TestGiftOption: the option reaches the engine and the record header;
// missing means on (ADR 041, item 1). A challenge always turns it off,
// even when the host asked for it (R-COOP-06, R-BARTER-10).
func TestGiftOption(t *testing.T) {
	t.Parallel()
	for name, c := range map[string]struct {
		opts protocol.Options
		want bool
	}{
		"default":   {protocol.Options{}, true},
		"off":       {protocol.Options{NoGiveCents: true}, false},
		"challenge": {*krampus(engine.DifficultyNormal), false},
	} {
		opts := c.opts
		if msg := checkChallenge(&opts, 2); !msg.IsZero() {
			t.Fatal(msg)
		}
		if err := checkOptions(engine.NewGame, &opts, []string{"b2"}, 2); err != nil {
			t.Fatal(err)
		}
		if opts.Challenge != "" && !opts.NoGiveCents {
			t.Errorf("%s: a challenge keeps giving on", name)
		}
		dir := t.TempDir()
		room, err := NewRoom(engineSetup(3, 2, []string{"b2"}, opts), opts, []roomSeat{{name: "Ann", token: "a"}, {name: "Bo", token: "b"}})
		if err != nil {
			t.Fatal(err)
		}
		room.rc.records, room.path = dir, filepath.Join(dir, "g1"+record.Ext)
		room.recInfo = recordInfo{game: "g1", sets: []string{"b2"}}
		room.play([]engine.CardRef{"isaac", "cain"})
		if room.game.Giving != c.want {
			t.Errorf("%s: giving %v, want %v", name, room.game.Giving, c.want)
		}
		room.closeRecord(false)
		rec, err := record.ReadFile(room.path)
		if err != nil {
			t.Fatal(err)
		}
		if rec.Header.Setup.GiveCents != c.want {
			t.Errorf("%s: record give_cents %v, want %v", name, rec.Header.Setup.GiveCents, c.want)
		}
	}
}

// TestGiftChallengeCreate: a challenge asked for with giving on is
// created with it off (R-COOP-06, R-BARTER-10).
func TestGiftChallengeCreate(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	ann, _ := arrive(t, h, "Ann", "")
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 2, Options: &protocol.Options{Challenge: "krampus", Difficulty: engine.DifficultyNormal}})
	var tb protocol.Table
	ann.next(protocol.TypeTable, &tb)
	if tb.Options == nil || !tb.Options.NoGiveCents {
		t.Errorf("options %+v, want giving off in a challenge", tb.Options)
	}
}
