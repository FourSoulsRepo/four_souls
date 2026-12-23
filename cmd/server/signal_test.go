//go:build !windows

package main

import (
	"bufio"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"strings"
	"syscall"
	"testing"
	"time"
)

// signalChild is set in the copy of this test binary that
// TestSecondSignalQuits starts.
const signalChild = "FOUR_SOULS_TEST_SIGNAL_CHILD"

// TestSecondSignalQuits: the first SIGTERM starts the stop; a stop that
// hangs still ends at the second signal, at once (GR-20).
func TestSecondSignalQuits(t *testing.T) {
	if os.Getenv(signalChild) == "1" {
		ctx, stop := stopSignals()
		defer stop()
		fmt.Println("ready")
		<-ctx.Done()
		fmt.Println("stopping")
		time.Sleep(time.Minute) // a stop that hangs
		fmt.Println("stop ran to its end")
		return
	}
	cmd := exec.CommandContext(t.Context(), os.Args[0], "-test.run=^TestSecondSignalQuits$") //nolint:gosec // this test binary
	cmd.Env = append(os.Environ(), signalChild+"=1")
	out, in := io.Pipe()
	cmd.Stdout, cmd.Stderr = in, in
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	lines := bufio.NewScanner(out)
	want := func(text string) {
		t.Helper()
		for lines.Scan() {
			if strings.Contains(lines.Text(), text) {
				return
			}
		}
		t.Fatalf("the child never printed %q", text)
	}
	want("ready")
	if err := cmd.Process.Signal(syscall.SIGTERM); err != nil {
		t.Fatal(err)
	}
	// The signals are back to their default.
	want("a second Ctrl-C or SIGTERM quits at once")
	// The rest of the output: Wait waits for it to be read.
	go func() { _, _ = io.Copy(io.Discard, out) }() //nolint:errcheck // test
	start := time.Now()
	if err := cmd.Process.Signal(syscall.SIGTERM); err != nil {
		t.Fatal(err)
	}
	done := make(chan error, 1)
	go func() { done <- cmd.Wait() }()
	select {
	case err := <-done:
		var exit *exec.ExitError
		if !errors.As(err, &exit) {
			t.Fatalf("the child ended with %v; want killed by the signal", err)
		}
		if d := time.Since(start); d > 5*time.Second {
			t.Errorf("the second signal took %v to quit", d)
		}
	case <-time.After(10 * time.Second):
		_ = cmd.Process.Kill() //nolint:errcheck // the test failed already
		t.Fatal("a second SIGTERM did not quit the server")
	}
}
