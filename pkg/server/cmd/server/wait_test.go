package main

import (
	"context"
	"errors"
	"testing"
)

// TestWaitServeFailure: run waits for a signal or a port that stopped
// serving; the failure comes back as run's error, so main exits
// non-zero and Docker or systemd restarts the server (GR-33). A signal
// is a clean stop.
func TestWaitServeFailure(t *testing.T) {
	t.Parallel()
	failed := make(chan error, 1)
	boom := errors.New("accept: closed")
	failed <- boom
	if err := wait(context.Background(), failed); !errors.Is(err, boom) {
		t.Errorf("wait = %v, want the serve error", err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	if err := wait(ctx, make(chan error)); err != nil {
		t.Errorf("wait after a signal = %v, want nil", err)
	}
}
