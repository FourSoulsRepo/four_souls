package server

import (
	"testing"
	"time"

	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/server/protocol"
)

// flood is how many cheap messages a test sends at once: 10 s of the
// 20 a second a client may send (connConfig.msgRate).
const flood = 200

// collect reads p's messages of type typ for d; it returns how many
// came and the last one.
func (p *player) collect(typ string, d time.Duration) (int, protocol.Envelope) {
	p.t.Helper()
	n := 0
	var last protocol.Envelope
	end := time.After(d)
	for {
		select {
		case msg := <-p.conn.out:
			e, err := protocol.Decode(msg)
			if err != nil {
				p.t.Fatal(err)
			}
			if e.Type == typ {
				n++
				last = e
			}
		case <-end:
			return n, last
		}
	}
}

// pacedMost is how many broadcasts the others may get from a flood
// that the room reads within one gap (GR-89): one at once, and one
// when the gap ends, with the newest state.
const pacedMost = 2

// TestWaitTurnFloodStaysWithSender is the GR-89 probe: "wait for my
// turn" shows only in the sender's own update, so a flood of it sends
// the other players nothing, and the response timer goes on (N-07):
// the waiting player cannot hold the game by sending it.
func TestWaitTurnFloodStaysWithSender(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	players := startTableWith(t, h, protocol.Create{Seats: 2, Options: &protocol.Options{ResponseTimer: minResponseTimer}})
	var before [2]protocol.Update
	for i, p := range players {
		before[i] = p.settled()
	}
	if before[1].Deadline == 0 {
		t.Fatal("no response timer")
	}
	time.Sleep(5 * time.Millisecond) // a restarted timer would show a later deadline
	sender, other := players[1], players[0]
	for range flood {
		sender.say(protocol.TypeWaitTurn, protocol.WaitTurn{On: false}) // off: it never passes
	}
	n, last := sender.collect(protocol.TypeUpdate, 500*time.Millisecond)
	if n != flood {
		t.Errorf("the sender got %d updates, want one a message: %d", n, flood)
	}
	var u protocol.Update
	if err := last.Unpack(&u); err != nil {
		t.Fatal(err)
	}
	if u.Deadline != before[1].Deadline || u.Step != before[1].Step {
		t.Errorf("after the flood: step %d deadline %d, want step %d deadline %d as before", u.Step, u.Deadline, before[1].Step, before[1].Deadline)
	}
	if n, _ := other.collect(protocol.TypeUpdate, 300*time.Millisecond); n != 0 {
		t.Errorf("the other player got %d updates from a wait flood, want 0", n)
	}
}

// TestVoteFloodIsPaced: votes while paused change what everyone sees,
// so they are broadcast, but at most once per gap; the newest vote
// still goes (GR-89).
func TestVoteFloodIsPaced(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	players := startTable(t, h, 3)
	for _, p := range players {
		p.next(protocol.TypeUpdate, nil)
	}
	players[2].c.Leave()
	for _, p := range players[:2] {
		p.untilUpdate(func(u protocol.Update) bool { return u.Pause != nil })
	}
	players[1].collect(protocol.TypeUpdate, 300*time.Millisecond) // the rest of the pause
	// One kick vote of two connected players kicks nobody (N-08), so
	// each vote is only shown.
	for i := range flood {
		players[0].say(protocol.TypeVote, protocol.Vote{Kick: i%2 == 0})
	}
	n, last := players[1].collect(protocol.TypeUpdate, time.Second)
	if n == 0 || n > pacedMost {
		t.Fatalf("the other player got %d updates from %d votes, want 1 to %d", n, flood, pacedMost)
	}
	var u protocol.Update
	if err := last.Unpack(&u); err != nil {
		t.Fatal(err)
	}
	if u.Pause == nil || len(u.Pause.Votes) != 1 || u.Pause.Votes[0].Kick {
		t.Errorf("the last update's votes %+v, want seat 0's last vote: no kick", u.Pause)
	}
}

// TestReadyFloodIsPaced: a ready toggled again and again reaches the
// table at most once per gap, the newest one last (GR-89).
func TestReadyFloodIsPaced(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	host, tb := openTable(t, h, 3) // a free seat: the table never starts
	bob, _ := arrive(t, h, "Bob", "")
	bob.say(protocol.TypeJoin, protocol.Join{Game: tb.Game})
	bob.next(protocol.TypeTable, nil)
	host.next(protocol.TypeTable, nil)
	time.Sleep(lobbyGap) // the join's table message opened a gap
	for i := range flood {
		bob.say(protocol.TypeReady, protocol.Ready{Ready: i%2 == 1})
	}
	n, last := host.collect(protocol.TypeTable, time.Second)
	if n == 0 || n > pacedMost {
		t.Fatalf("the host got %d tables from %d readies, want 1 to %d", n, flood, pacedMost)
	}
	var got protocol.Table
	if err := last.Unpack(&got); err != nil {
		t.Fatal(err)
	}
	if !got.Seats[1].Ready {
		t.Errorf("the last table's seat 1 %+v, want Bob's last ready", got.Seats[1])
	}
}

// TestPickFloodIsPaced: a draft pick changed again and again reaches
// the others at most once per gap (GR-89).
func TestPickFloodIsPaced(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	players := setupTable(t, h, 2, protocol.Options{Picking: protocol.PickDraft, DraftSize: 3})
	var offers []engine.CardRef
	for i, p := range players {
		var s protocol.Setup
		p.next(protocol.TypeSetup, &s)
		if i == 0 {
			offers = s.Offers
		}
	}
	time.Sleep(time.Duration(float64(time.Second) * castGap)) // the deal's setup opened a gap
	for i := range flood {
		players[0].say(protocol.TypePick, protocol.PickCard{Card: offers[i%len(offers)]})
	}
	if n, _ := players[1].collect(protocol.TypeSetup, time.Second); n == 0 || n > pacedMost {
		t.Errorf("the other player got %d setups from %d picks, want 1 to %d", n, flood, pacedMost)
	}
}
