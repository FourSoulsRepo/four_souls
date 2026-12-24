package main

import (
	"bytes"
	"context"
	"path/filepath"
	"testing"

	engine "github.com/FourSoulsRepo/rules_engine"

	"github.com/FourSoulsRepo/four_souls/internal/server/config"
	"github.com/FourSoulsRepo/four_souls/internal/version"
)

// TestVersionFlag: -version prints the app and engine versions and
// exits 0, without starting a server (GR-83). The line matches the
// banner's, which operators already grep for ("app 0.3.2, ...").
func TestVersionFlag(t *testing.T) {
	old := version.App
	version.App = "9.8.7-stamp"
	t.Cleanup(func() { version.App = old })
	want := "app 9.8.7-stamp, rules engine " + engine.Version + "\n"
	missing := filepath.Join(t.TempDir(), "missing.json")
	for name, args := range map[string][]string{
		"alone": {"-version"},
		// Other flags are not checked: no listen, no config file read.
		"with others": {"-port", "0", "-config", missing, "-version"},
	} {
		t.Run(name, func(t *testing.T) {
			var out bytes.Buffer
			if err := run(context.Background(), args, &out); err != nil {
				t.Fatalf("run %v: %v", args, err)
			}
			if out.String() != want {
				t.Errorf("run %v printed %q, want %q", args, out.String(), want)
			}
		})
	}
}

// TestVersionEnvIgnored: FOUR_SOULS_VERSION does not stop the server,
// so a stray variable cannot turn a container into a one-shot.
func TestVersionEnvIgnored(t *testing.T) {
	t.Setenv(config.EnvPrefix+"VERSION", "true")
	if _, _, err := parseAll(nil); err != nil {
		t.Fatalf("FOUR_SOULS_VERSION=true: %v, want a normal parse", err)
	}
}
