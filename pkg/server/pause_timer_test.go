package server

import (
	"testing"
	"time"

	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/server/protocol"
)

// The response timer through a pause (GR-102, owner answer 25): the
// seat that must answer keeps its deadline through its own drop; a
// drop of another seat stops its clock for the pause.

// timerSecond is one test second: the response timer of 60 seconds and
// its 5-second animation allowance are 1.3 s.
const timerSecond = 20 * time.Millisecond

// timerGame starts a 2-player game with a 60-second response timer and
// returns its players, their tokens and the seat that must answer, at a
// prompt only that seat answers.
func timerGame(t *testing.T) (*Hub, []*player, []string, int, protocol.Update) {
	t.Helper()
	h := startHubWith(t, timerSecond)
	ann, wa := arrive(t, h, "Ann", "")
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 2, Options: &protocol.Options{ResponseTimer: 60}})
	var tb protocol.Table
	ann.next(protocol.TypeTable, &tb)
	bob, wb := arrive(t, h, "Bob", "")
	bob.say(protocol.TypeJoin, protocol.Join{Game: tb.Game})
	bob.next(protocol.TypeTable, nil)
	ps := []*player{ann, bob}
	for _, p := range ps {
		p.say(protocol.TypeReady, protocol.Ready{Ready: true})
	}
	last := make([]protocol.Update, 2)
	for i, p := range ps {
		p.next(protocol.TypeUpdate, &last[i])
	}
	// Play on until exactly one seat may act: a start choice both
	// Edens make at once would be another case.
	for range 50 {
		var who []int
		for i, u := range last {
			if len(u.Allowed) > 0 {
				who = append(who, i)
			}
		}
		if len(who) == 1 {
			return h, ps, []string{wa.Token, wb.Token}, who[0], last[who[0]]
		}
		in := last[0].Allowed[0]
		if in.Kind == engine.IntentDiscard {
			in.Objects = in.Objects[:last[0].View.Waiting.Count]
		}
		ps[0].say(protocol.TypeIntent, protocol.Intent{Intent: in})
		for i, p := range ps {
			p.next(protocol.TypeUpdate, &last[i])
		}
	}
	t.Fatal("no prompt for one seat came")
	return nil, nil, nil, 0, protocol.Update{}
}

// rejoin brings seat i back with its token and returns its new player
// and the update that ends the pause.
func rejoin(t *testing.T, h *Hub, token string) (*player, protocol.Update) {
	t.Helper()
	p, _ := arrive(t, h, "again", token)
	u := p.untilUpdate(func(u protocol.Update) bool { return u.Pause == nil })
	return p, u
}

// TestRejoinLoopKeepsDeadline: the seat that must answer drops and
// rejoins again and again; each rejoin keeps its deadline, since its
// clock runs while it is away (owner answer 25.1). The whole pause is
// its own, so no time is added: the forced answer comes at the
// original deadline, here at once at the rejoin that follows it.
func TestRejoinLoopKeepsDeadline(t *testing.T) {
	t.Parallel()
	h, ps, tokens, a, u0 := timerGame(t)
	b := 1 - a
	if u0.Deadline == 0 {
		t.Fatal("no response deadline")
	}
	deadline := time.UnixMilli(u0.Deadline)
	drop := func() {
		ps[a].c.Leave()
		ps[b].untilUpdate(func(u protocol.Update) bool { return u.Pause != nil })
	}
	for time.Until(deadline) > 15*timerSecond {
		drop()
		time.Sleep(5 * timerSecond)
		var u protocol.Update
		ps[a], u = rejoin(t, h, tokens[a])
		if u.Step != u0.Step || u.Deadline != u0.Deadline {
			t.Fatalf("a rejoin: step %d, deadline %d; want step %d, deadline %d", u.Step, u.Deadline, u0.Step, u0.Deadline)
		}
		ps[b].untilUpdate(func(u protocol.Update) bool { return u.Pause == nil })
		time.Sleep(timerSecond)
	}
	// The last drop spans the deadline: nothing moves while it is away.
	drop()
	time.Sleep(time.Until(deadline) + 10*timerSecond)
	if u, ok := ps[b].latest(); ok && u.Step != u0.Step {
		t.Fatalf("the game moved during the pause: step %d", u.Step)
	}
	back := time.Now()
	p, _ := arrive(t, h, "again", tokens[a])
	u := p.untilUpdate(func(u protocol.Update) bool { return u.Step > u0.Step })
	if d := time.Since(back); d > 10*timerSecond {
		t.Errorf("the forced answer came %v after the rejoin, want at once", d)
	}
	if u.Pause != nil {
		t.Errorf("still paused: %+v", u.Pause)
	}
}

// TestOtherDropFreezesClock: while another seat is away, the clock of
// the seat that must answer stands still; after the pause it goes on
// with the time it had left (owner answer 25.2). The server's pause
// lies between the drop's update and the rejoin; the added time is at
// least the time between those two updates and at most the time from
// the Leave to the rejoin's update.
func TestOtherDropFreezesClock(t *testing.T) {
	t.Parallel()
	h, ps, tokens, a, u0 := timerGame(t)
	b := 1 - a
	if u0.Deadline == 0 {
		t.Fatal("no response deadline")
	}
	// Time passes before the drop: it is spent, not given back.
	time.Sleep(10 * timerSecond)
	left := time.Now()
	ps[b].c.Leave()
	ps[a].untilUpdate(func(u protocol.Update) bool { return u.Pause != nil })
	paused := time.Now()
	time.Sleep(20 * timerSecond) // about a third of the 65 the waiting seat had
	back := time.Now()
	var ub protocol.Update
	ps[b], ub = rejoin(t, h, tokens[b])
	u := ps[a].untilUpdate(func(u protocol.Update) bool { return u.Pause == nil })
	resumed := time.Now()
	if u.Step != u0.Step {
		t.Fatalf("the game moved: step %d, want %d", u.Step, u0.Step)
	}
	added := time.Duration(u.Deadline-u0.Deadline) * time.Millisecond
	low, high := back.Sub(paused)-time.Millisecond, resumed.Sub(left)+time.Millisecond
	if added < low || added > high {
		t.Errorf("the pause added %v to the deadline, want %v to %v", added, low, high)
	}
	// The other seat sees the same deadline: the next forced answer.
	if ub.Deadline != u.Deadline {
		t.Errorf("seat %d sees deadline %d, the waiting seat %d", b, ub.Deadline, u.Deadline)
	}
	// The timer answers at the new deadline, not before.
	ps[a].untilUpdate(func(x protocol.Update) bool { return x.Step > u0.Step })
	if now := time.Now().UnixMilli(); now < u.Deadline {
		t.Errorf("the forced answer came %d ms before the new deadline", u.Deadline-now)
	}
}

// TestClocksPerSeat: two seats answer at once (two Edens, 20.22). One
// drops: its clock runs, the other's stops; after the pause only the
// connected seat gained the time. A timeUp past the room's deadline
// answers only the seat whose own deadline passed (owner answer 25.3).
func TestClocksPerSeat(t *testing.T) {
	t.Parallel()
	g := twoEdens(t) // seats 0 and 2 choose
	r := &Room{game: g, seats: []roomSeat{{client: &Client{}}, {client: &Client{}}, {client: &Client{}}}}
	r.deadline = time.Now().Add(time.Hour)
	r.seats[2].client = nil // Eden at seat 2 leaves
	r.syncClocks()
	time.Sleep(50 * time.Millisecond)
	r.seats[2].client = &Client{}
	r.syncClocks()
	if got := r.seatDeadline(2); !got.Equal(r.deadline) {
		t.Errorf("the away Eden gained %v", got.Sub(r.deadline))
	}
	if got := r.seatDeadline(0).Sub(r.deadline); got < 50*time.Millisecond {
		t.Errorf("the connected Eden gained %v, want the 50 ms pause", got)
	}
	if got := r.seatDeadline(1); !got.Equal(r.deadline) {
		t.Errorf("seat 1 answers nothing, yet gained %v", got.Sub(r.deadline))
	}
	// The room's deadline passes; seat 0 still has time.
	r.clockExtra[0] = 2 * time.Hour
	r.deadline = time.Now().Add(-time.Hour)
	r.timeUp(r.timerGen)
	if w := g.Prompt(); w.Kind != engine.PromptChoose || len(w.Players) != 1 || w.Players[0] != 0 {
		t.Fatalf("prompt %+v, want only seat 0 still choosing", w)
	}
}
