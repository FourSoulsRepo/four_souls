package main

import (
	"context"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"testing"
)

// TestCheckStamp: scripts/check-stamp.sh passes for the stamp the app
// and the website build with, and fails for a symbol that moved, as
// internal/version.App did in 35.20 (GR-98).
func TestCheckStamp(t *testing.T) {
	if testing.Short() {
		t.Skip("builds the check program twice")
	}
	if runtime.GOOS == "windows" {
		t.Skip("sh script")
	}
	run := func(stamp string) (string, error) {
		cmd := exec.CommandContext(context.Background(), "sh", "../../scripts/check-stamp.sh", stamp) //nolint:gosec // the test's own stamps
		out, err := cmd.CombinedOutput()
		return string(out), err
	}
	if out, err := run("-X github.com/FourSoulsRepo/server/version.App"); err != nil {
		t.Errorf("the app's stamp: %v\n%s", err, out)
	}
	out, err := run("-X github.com/FourSoulsRepo/four_souls/internal/version.App")
	if err == nil || !strings.Contains(out, "did not land") {
		t.Errorf("a moved symbol passed: %v\n%s", err, out)
	}
}

// TestStampTasks: the app and site tasks check the stamp they build
// with (GR-98).
func TestStampTasks(t *testing.T) {
	data, err := os.ReadFile("../../mise.toml")
	if err != nil {
		t.Skip("no mise.toml: the module alone")
	}
	for _, task := range []string{"[tasks.app]", "[tasks.site]"} {
		_, body, ok := strings.Cut(string(data), "\n"+task+"\n")
		if !ok {
			t.Fatalf("no %s", task)
		}
		body, _, _ = strings.Cut(body, "\n[tasks.")
		if !strings.Contains(body, `sh scripts/check-stamp.sh "$stamp"`) || !strings.Contains(body, `$stamp=$VERSION`) {
			t.Errorf("%s does not check the stamp it builds with", task)
		}
	}
}
