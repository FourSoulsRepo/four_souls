package main

import (
	"errors"
	"io/fs"
	"os"
	"os/exec"
	"strings"
	"testing"
)

// TestServerNoticeListsEveryModule: the server archives ship
// release/SERVER-NOTICE, not the app's NOTICE (GR-87). Every module the
// server links, as the release builds it (-tags embed), is named there.
func TestServerNoticeListsEveryModule(t *testing.T) {
	if testing.Short() {
		t.Skip("runs go list")
	}
	const path = "../../../../release/SERVER-NOTICE"
	notice, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		t.Skipf("%s is missing: this module is not in the game repo (ADR 054, item 9)", path)
	}
	if err != nil {
		t.Fatal(err)
	}
	out, err := exec.CommandContext(t.Context(), "go", "list", "-deps", "-tags", "embed",
		"-f", "{{if not .Standard}}{{with .Module}}{{.Path}}{{end}}{{end}}", ".").Output()
	if err != nil {
		t.Fatalf("go list: %v", err)
	}
	seen := map[string]bool{}
	for mod := range strings.FieldsSeq(string(out)) {
		if seen[mod] {
			continue
		}
		seen[mod] = true
		if !strings.Contains(string(notice), mod+" ") {
			t.Errorf("release/SERVER-NOTICE does not name %s, which the server links", mod)
		}
	}
	// The probe of GR-87: gorilla is the one third-party module today.
	if !seen["github.com/gorilla/websocket"] {
		t.Errorf("go list found no gorilla/websocket: %q", out)
	}
}
