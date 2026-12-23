package server

import (
	"os"
	"testing"
)

// TestMain lifts the message pacing (EV-71) for the package's tests:
// their bots answer every update at once, far faster than a person, and
// a whole game at 20 messages a second takes minutes. TestFloodIsPaced
// sets its own rate.
func TestMain(m *testing.M) {
	msgRate, msgBurst = 1e6, 1e6
	os.Exit(m.Run())
}
