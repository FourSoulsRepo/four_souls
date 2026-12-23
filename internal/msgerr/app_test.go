package msgerr

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"testing"
)

// panics is a bound method that hits a bug.
func panics() (n int, err error) {
	defer Recover("Test.Panics", &err)
	panic("a bug") // as a runtime panic would
}

// noError is a bound method with no error result.
func noError() (s []string) {
	defer Recover("Test.NoError", nil)
	panic("boom")
}

// A panic returns the internal message, so the call settles (GR-60).
func TestRecover(t *testing.T) {
	n, err := panics()
	if n != 0 || err == nil {
		t.Fatalf("got %d, %v", n, err)
	}
	if m, ok := MsgOf(err); !ok || m.Key != errInternal {
		t.Errorf("message %v", err)
	}
	if !errors.Is(err, ErrPanic) {
		t.Errorf("cause %v", err)
	}
	if got := noError(); got != nil {
		t.Errorf("no error result: %v", got)
	}
}

// Recover changes nothing when there is no panic.
func TestRecoverNoPanic(t *testing.T) {
	want := errors.New("plain")
	got := func() (err error) {
		defer Recover("Test.Plain", &err)
		return want
	}()
	if !errors.Is(got, want) || got.Error() != "plain" {
		t.Errorf("got %v", got)
	}
}

// Every file or dialog error reads as one line (GR-59); a message, a
// cancel and nil stay.
func TestDisk(t *testing.T) {
	path := &fs.PathError{Op: "remove", Path: "/x.fsrec", Err: fs.ErrPermission}
	for _, err := range []error{path, errors.New("dialog failed"), fmt.Errorf("records: %w", path)} {
		got := Disk(err)
		if m, ok := MsgOf(got); !ok || m.Key != errDisk {
			t.Errorf("%v: %v", err, got)
		}
		if !errors.Is(got, err) {
			t.Errorf("%v: cause lost", err)
		}
	}
	if Disk(nil) != nil {
		t.Error("nil became an error")
	}
	msg := New(errInternal.Msg(), nil)
	if m, ok := MsgOf(Disk(msg)); !ok || m.Key != errInternal {
		t.Errorf("a message changed: %v", Disk(msg))
	}
	if got := Disk(context.Canceled); !errors.Is(got, context.Canceled) {
		t.Errorf("cancel: %v", got)
	} else if _, ok := MsgOf(got); ok {
		t.Errorf("cancel got a message: %v", got)
	}
}
