package server

import (
	"slices"
	"time"
)

// The response timer through a pause (GR-102, owner answer 25). The
// room has one deadline; each seat that must answer now has its own
// clock on top of it:
//
//   - A seat's clock stops while the game is paused and the seat is
//     still connected: another seat's drop costs it no time.
//   - It runs while the seat itself is away: its own drop and rejoin
//     give it no new time, so a drop and rejoin loop cannot hold the
//     game. A deadline that passed while it was away answers at once.
//
// The stopped time is added to that seat's deadline (clockExtra). A
// step starts a fresh timer and forgets it all (restartTimer).

// syncClocks starts or stops each answering seat's clock to match the
// pause and who is away. Call it after a seat leaves, comes back or is
// kicked.
func (r *Room) syncClocks() {
	if r.game == nil || r.game.Over || r.deadline.IsZero() {
		return
	}
	now := time.Now()
	if len(r.clockStop) != len(r.seats) {
		r.clockStop = make([]time.Time, len(r.seats))
		r.clockExtra = make([]time.Duration, len(r.seats))
	}
	paused := r.paused()
	away := r.away()
	for i := range r.seats {
		stop := paused && r.answers(i) && !slices.Contains(away, i)
		switch {
		case stop && r.clockStop[i].IsZero():
			r.clockStop[i] = now
		case !stop && !r.clockStop[i].IsZero():
			r.clockExtra[i] += now.Sub(r.clockStop[i])
			r.clockStop[i] = time.Time{}
		}
	}
}

// answers: seat i must answer the prompt now.
func (r *Room) answers(i int) bool {
	for _, p := range r.game.Prompt().Who() {
		if int(p) == i {
			return true
		}
	}
	return false
}

// seatDeadline is when the response timer answers for seat i: the
// room's deadline and the time its clock stood still.
func (r *Room) seatDeadline(i int) time.Time {
	if r.deadline.IsZero() || i < 0 || i >= len(r.clockExtra) {
		return r.deadline
	}
	return r.deadline.Add(r.clockExtra[i])
}

// nextDue is the earliest deadline of a seat that must answer, or the
// room's deadline when none does.
func (r *Room) nextDue() time.Time {
	var due time.Time
	for _, p := range r.game.Prompt().Who() {
		if d := r.seatDeadline(int(p)); due.IsZero() || d.Before(due) {
			due = d
		}
	}
	if due.IsZero() {
		return r.deadline
	}
	return due
}

// forgetClocks drops the seats' clocks: a fresh timer starts.
func (r *Room) forgetClocks() {
	r.clockStop, r.clockExtra = nil, nil
}

// stopTimer stops the response timer but keeps its deadline: the game
// is paused (GR-102).
func (r *Room) stopTimer() {
	if r.timer != nil {
		r.timer.Stop()
		r.timer = nil
	}
	r.timerGen++
}
