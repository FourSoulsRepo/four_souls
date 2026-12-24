package server

import (
	"errors"
	"fmt"
	"log"
	"runtime/debug"
	"sync/atomic"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// A panic on the room's goroutine is a bug of the server or the
// engine. It costs one request, never the process: every room and the
// hub go on (ADR 048, Decision 4). The engine recovers its own panics
// in Apply and returns *engine.InternalError; the room logs that the
// same way.

// panicLog logs panics of one room, its bots, or the hub: the first
// with its stack, later ones one line each, so a bug that panics every
// move does not flood the log (19.211, GR-67). Any goroutine.
type panicLog struct {
	stacked atomic.Bool
}

// printf logs one panic line; the first also gets the stack: stack, or
// when nil the caller's (debug.Stack).
func (p *panicLog) printf(stack []byte, format string, args ...any) {
	line := fmt.Sprintf(format, args...)
	if !p.stacked.CompareAndSwap(false, true) {
		log.Print(line)
		return
	}
	if stack == nil {
		stack = debug.Stack()
	}
	log.Printf("%s\n%s", line, stack)
}

// safely runs one piece of the room's work. A panic in it is logged;
// the client that asked, if any, gets the internal error, which tells
// nothing of the panic (ADR 048, Decision 4.3).
func (r *Room) safely(c *Client, what string, f func()) {
	defer func() {
		if v := recover(); v != nil {
			r.logPanic(what, v, debug.Stack())
			if c != nil {
				c.fail(0, protocol.ErrInternal, errInternal.Msg())
			}
		}
	}()
	f()
}

// logPanic logs a panic with what replays it: the game, its seed and
// the step (panicLog: the first with its stack). Room goroutine only.
func (r *Room) logPanic(what string, v any, stack []byte) {
	r.panics.printf(stack, "server: game %s: panic in %s: seed %d, step %d: %v", r.recInfo.game, what, r.setup.Seed, r.step, v)
}

// engineFailed looks at an error of the engine's Step. A refusal is the
// player's; anything else is an engine bug and is logged: a recovered
// panic like a panic of the room (Decision 4.4), with the engine's own
// stack. A bug that broke the game (InternalError.Broken) ends it once
// the request is handled (endBroken).
func (r *Room) engineFailed(err error) {
	var re *engine.RuleError
	if errors.As(err, &re) {
		return
	}
	var ie *engine.InternalError
	switch {
	case errors.As(err, &ie):
		r.logPanic(fmt.Sprintf("the engine, applying %+v", ie.Intent), ie.Value, ie.Stack)
		r.broken = r.broken || ie.Broken
	case errors.Is(err, engine.ErrBroken):
		r.broken = true // logged with its InternalError already
	default:
		log.Printf("server: game %s: engine error: seed %d, step %d: %v", r.recInfo.game, r.setup.Seed, r.step, err)
	}
}

// endBroken ends a game an engine bug broke. Its state is half changed
// and the state before could not be rebuilt, so no move, save or
// restart file may use it. The players hear it like any other end
// (endWith); the record ends unfinished.
func (r *Room) endBroken() {
	if !r.broken || r.stopped {
		return
	}
	n := protocol.Notice{Kind: protocol.NoticeBroken, Game: r.recInfo.game}
	log.Printf("server: game %s: an engine bug broke the game; it ends", n.Game)
	r.endWith(n)
}

// The hub's goroutine guards itself the same way: a panic there, as in
// the trial deal of a create (checkOptions) or the engine's Resume of a
// kept game, costs that request, never the process (34.3).

// safely runs one piece of the hub's work. A panic in it is logged; the
// client that asked, if any, gets the internal error. It reports whether
// f panicked.
func (h *Hub) safely(c *Client, what string, f func()) (panicked bool) {
	defer func() {
		if v := recover(); v != nil {
			panicked = true
			h.logPanic(what, v, debug.Stack())
			if c != nil {
				c.fail(0, protocol.ErrInternal, errInternal.Msg())
			}
		}
	}()
	f()
	return false
}

// logPanic logs a panic of the hub's goroutine (panicLog: the first
// with its stack). Hub goroutine only.
func (h *Hub) logPanic(what string, v any, stack []byte) {
	h.panics.printf(stack, "server: lobby: panic in %s: %v", what, v)
}
