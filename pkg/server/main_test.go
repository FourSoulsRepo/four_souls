package server

import (
	"os"
	"testing"

	carddb "github.com/FourSoulsRepo/card_db"
)

// TestMain lifts the message pacing (EV-71) for the package's tests:
// their bots answer every update at once, far faster than a person, and
// a whole game at 20 messages a second takes minutes. TestFloodIsPaced
// sets its own rate.
//
// The card data is read once per process (cardTexts, GR-46), so the
// tests point it at the module up front, as the binary finds it next
// to itself; an embedded build ignores the variable.
func TestMain(m *testing.M) {
	defaultConn.msgRate, defaultConn.msgBurst = 1e6, 1e6
	if os.Getenv(carddb.EnvCardsDir) == "" {
		_ = os.Setenv(carddb.EnvCardsDir, "../card_db") //nolint:errcheck // a test without card data says so
	}
	os.Exit(m.Run())
}
