package msgerr

import (
	"context"
	"errors"
	"fmt"
	"log"
	"runtime/debug"

	engine "github.com/FourSoulsRepo/rules_engine"
)

// The app's own messages for any binding (GR-59, GR-60); their words
// are in frontend/src/locales/en.json.
var (
	errDisk     = engine.NewKey("error.disk")
	errInternal = engine.NewKey("error.app_internal")
)

// ErrPanic is the cause of the message Recover returns.
var ErrPanic = errors.New("binding panicked")

// Disk gives a file, folder or dialog error the player's words: one
// line for every such error (GR-59). The cause goes to the log, as the
// player cannot read it. A message error, a cancel and nil stay as
// they are.
func Disk(err error) error { return Logged(errDisk.Msg(), err) }

// Logged gives err the player's line m and writes the cause to the
// log, as the player cannot read it (GR-95): for a network or OS error
// with no words of its own. A message error, a cancel and nil stay as
// they are.
func Logged(m engine.Msg, err error) error {
	var e Error
	switch {
	case err == nil, errors.As(err, &e), errors.Is(err, context.Canceled):
		return err
	}
	log.Printf("app: %v", err)
	return New(m, err)
}

// Recover turns a panic in a bound method into a message error, so the
// frontend's promise settles (GR-60): Wails recovers it too, but then
// never answers the call. The method defers it first, with its name:
//
//	func (r *Records) Open(path string) (s Summary, err error) {
//		defer msgerr.Recover("Records.Open", &err)
//
// The panic and its stack go to the log. err is nil for a method with
// no error result; it then returns its zero values.
func Recover(method string, err *error) {
	p := recover()
	if p == nil {
		return
	}
	log.Printf("%s: panic: %v\n%s", method, p, debug.Stack())
	if err != nil {
		*err = New(errInternal.Msg(), fmt.Errorf("%w: %s: %v", ErrPanic, method, p))
	}
}

// MsgOf is the message an error carries for the player; ok is false for
// an error without one.
func MsgOf(err error) (m engine.Msg, ok bool) {
	var e Error
	if errors.As(err, &e) {
		return e.Msg, true
	}
	return engine.Msg{}, false
}
