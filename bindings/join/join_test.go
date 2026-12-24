package join

import (
	"encoding/json"
	"errors"
	"fmt"
	"testing"

	"github.com/FourSoulsRepo/server/lan"
)

// No network is a message the player reads; other errors read as the
// search line (ADR 021, GR-95).
func TestLanError(t *testing.T) {
	if lanError(nil) != nil {
		t.Error("nil error gave a message")
	}
	err := lanError(fmt.Errorf("find: %w", lan.ErrNoNetwork))
	var m struct {
		Key string `json:"key"`
	}
	if jerr := json.Unmarshal([]byte(err.Error()), &m); jerr != nil || m.Key != "error.lan_no_network" {
		t.Errorf("no network: %q, %v", err.Error(), jerr)
	}
	// Any other error is the OS's English: the search line, the cause
	// kept for the log (GR-95).
	other := errors.New("socket")
	got := lanError(other)
	if jerr := json.Unmarshal([]byte(got.Error()), &m); jerr != nil || m.Key != "error.lan_search" || !errors.Is(got, other) {
		t.Errorf("other error: %v", got)
	}
}
