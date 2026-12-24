package prefs

import (
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/FourSoulsRepo/four_souls/internal/msgerr"
	"github.com/FourSoulsRepo/four_souls/internal/settings"
)

// TestSettingsSurviveRestart: a new binding reads what the old one saved.
func TestSettingsSurviveRestart(t *testing.T) {
	path := filepath.Join(t.TempDir(), "settings.json")
	if _, err := New(path).SaveSettings(settings.Settings{Nickname: "Ann"}); err != nil {
		t.Fatal(err)
	}
	if got := New(path).Settings().Nickname; got != "Ann" {
		t.Fatalf("nickname %q after restart, want Ann", got)
	}
}

// A refused setting comes back in the player's words (ADR 021).
func TestSaveSettingsMessages(t *testing.T) {
	p := New(filepath.Join(t.TempDir(), "settings.json"))
	for _, c := range []struct {
		name  string
		s     settings.Settings
		cause error
		key   string
	}{
		{"nickname", settings.Settings{Nickname: " "}, settings.ErrNickname, "error.nickname_length"},
		{"volume", settings.Settings{Nickname: "Ann", Volume: -1}, settings.ErrChoice, "error.setting_value"},
	} {
		_, err := p.SaveSettings(c.s)
		var m msgerr.Error
		if !errors.As(err, &m) || m.Msg.Key.String() != c.key || !errors.Is(err, c.cause) {
			t.Errorf("%s: %v, want %s", c.name, err, c.key)
		}
	}
}

// TestParallelSaveSettings: the frontend may send saves that overlap
// (GR-52); each binding call succeeds and the last file is whole.
func TestParallelSaveSettings(t *testing.T) {
	p := New(filepath.Join(t.TempDir(), "settings.json"))
	errs := make(chan error, 16)
	for i := range cap(errs) {
		go func() {
			_, err := p.SaveSettings(settings.Settings{Nickname: "Ann", Volume: i})
			errs <- err
		}()
	}
	for range cap(errs) {
		if err := <-errs; err != nil {
			t.Fatal(err)
		}
	}
	if got := p.Settings().Nickname; got != "Ann" {
		t.Fatalf("nickname %q, want Ann", got)
	}
}

// TestSaveSettingsDiskError: a file error reads as the disk line, not
// the OS's English (GR-59).
func TestSaveSettingsDiskError(t *testing.T) {
	file := filepath.Join(t.TempDir(), "file")
	if err := os.WriteFile(file, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	_, err := New(filepath.Join(file, "settings.json")).SaveSettings(settings.Settings{Nickname: "Ann"})
	if m, ok := msgerr.MsgOf(err); !ok || m.Key.String() != "error.disk" {
		t.Errorf("a folder that is a file: %v", err)
	}
}
