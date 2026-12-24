package server

import (
	"context"
	"slices"
	"sync"
	"time"
)

// thinkShare hands out the hub's hard-bot think slots fairly between
// rooms (GR-08; owner answer 7 of step 35). A free slot goes at once.
// When none is free, a move waits in its room's queue, and a slot given
// back goes to the room that waited longest, not to the room that just
// thought: rooms take turns, one move each. So one room with three hard
// bots cannot hold the slot while another room's bot waits. Each move
// is still bounded by -bot_think (Decision 9.8). Safe for any goroutine.
type thinkShare struct {
	mu   sync.Mutex
	free int
	// turn holds the rooms with a waiting move, in turn order; waits
	// holds each room's moves, oldest first.
	turn  []any
	waits map[any][]*thinkWait
}

// thinkWait is one move that waits for a slot; ready closes when the
// slot is its own.
type thinkWait struct{ ready chan struct{} }

// newThinkShare makes a share of n slots.
func newThinkShare(n int) *thinkShare {
	return &thinkShare{free: n, waits: map[any][]*thinkWait{}}
}

// take gets a slot for a move of room within wait. ok false: no slot
// came in time, or ctx ended; nothing is held then.
func (s *thinkShare) take(ctx context.Context, room any, wait time.Duration) bool {
	s.mu.Lock()
	if s.free > 0 {
		s.free--
		s.mu.Unlock()
		return true
	}
	w := &thinkWait{ready: make(chan struct{})}
	if len(s.waits[room]) == 0 {
		s.turn = append(s.turn, room)
	}
	s.waits[room] = append(s.waits[room], w)
	s.mu.Unlock()
	t := time.NewTimer(wait)
	defer t.Stop()
	select {
	case <-w.ready:
		return true
	case <-t.C:
	case <-ctx.Done():
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	select {
	case <-w.ready:
		return true // given at the same moment: it is ours
	default:
	}
	s.drop(room, w)
	return false
}

// drop takes w out of room's queue. The caller holds mu.
func (s *thinkShare) drop(room any, w *thinkWait) {
	q := slices.DeleteFunc(s.waits[room], func(x *thinkWait) bool { return x == w })
	if len(q) > 0 {
		s.waits[room] = q
		return
	}
	delete(s.waits, room)
	s.turn = slices.DeleteFunc(s.turn, func(x any) bool { return x == room })
}

// give returns a slot: to the oldest move of the room first in turn,
// which then goes to the back of the turn if it has more; else the slot
// is free.
func (s *thinkShare) give() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if len(s.turn) == 0 {
		s.free++
		return
	}
	room := s.turn[0]
	q := s.waits[room]
	w := q[0]
	s.turn = s.turn[1:]
	if len(q) > 1 {
		s.waits[room] = q[1:]
		s.turn = append(s.turn, room)
	} else {
		delete(s.waits, room)
	}
	close(w.ready)
}
