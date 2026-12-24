package server

import (
	"context"
	"path/filepath"
	"testing"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/server/store"
)

// TestServeFailureReported: when the game port stops serving while the
// server runs (here its listener is closed under it), Failed gets the
// error, so a dedicated server stops instead of staying up but deaf;
// Shutdown still keeps the game (GR-33, N-20). Shutdown alone sends
// nothing.
func TestServeFailureReported(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	srv, _ := startedGame(t, dir)
	select {
	case err := <-srv.Failed():
		t.Fatalf("failed before any fault: %v", err)
	default:
	}
	if err := srv.ln.Close(); err != nil {
		t.Fatal(err)
	}
	select {
	case err := <-srv.Failed():
		if err == nil {
			t.Error("Failed sent a nil error")
		}
	case <-time.After(5 * time.Second):
		t.Fatal("the closed game port was not reported")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = srv.Shutdown(ctx) //nolint:errcheck // the closed listener may be named; the kept game counts
	files, err := filepath.Glob(filepath.Join(dir, "saves", store.RestartFolder, "*"+store.RestartExt))
	if err != nil || len(files) != 1 {
		t.Errorf("restart files %v (%v), want the game kept", files, err)
	}
}

// TestShutdownSendsNoFailure: a plain Shutdown is no failure (GR-33).
func TestShutdownSendsNoFailure(t *testing.T) {
	t.Parallel()
	srv := startKeeping(t, t.TempDir())
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		t.Fatal(err)
	}
	select {
	case err := <-srv.Failed():
		t.Errorf("Shutdown reported %v", err)
	case <-time.After(200 * time.Millisecond):
	}
}
