package update

import (
	"bytes"
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// The PowerShell helper's runs (GR-97): only Windows has it, so these
// tests build only there; CI runs them on a Windows runner (job
// update-helper-windows). TestWindowsHelper checks the script's text on
// every system.

// psCase is one run of the PowerShell helper in its own folders: an
// install whose path has quotes, a curly quote, a $ and Cyrillic, as a
// Windows user name may.
type psCase struct {
	dir, dest, payload, work, marker string
}

func newPSCase(t *testing.T) psCase {
	t.Helper()
	dir := filepath.Join(t.TempDir(), "it's a \u2018dir\u2019 $HOME Олег")
	work := filepath.Join(dir, ".FourSouls-update-1")
	if err := os.MkdirAll(filepath.Join(work, "payload"), 0o700); err != nil {
		t.Fatal(err)
	}
	return psCase{
		dir:     dir,
		dest:    filepath.Join(dir, "FourSouls.exe"),
		payload: filepath.Join(work, "payload", "FourSouls.exe"),
		work:    work,
		marker:  filepath.Join(dir, "started"),
	}
}

// fakeApp is a small program that writes who into "started" next to
// itself, wherever it runs from: the started app says which install it is.
const fakeApp = `package main

import (
	"os"
	"path/filepath"
)

var who = "?"

func main() {
	exe, err := os.Executable()
	if err != nil {
		os.Exit(1)
	}
	_ = os.WriteFile(filepath.Join(filepath.Dir(exe), "started"), []byte(who), 0o600)
}
`

// buildApp builds fakeApp as who into path and returns its bytes.
func buildApp(t *testing.T, path, who string) []byte {
	t.Helper()
	gobin, err := exec.LookPath("go")
	if err != nil {
		t.Skip("no go tool to build the fake app")
	}
	src := filepath.Join(t.TempDir(), "main.go")
	if err = os.WriteFile(src, []byte(fakeApp), 0o600); err != nil {
		t.Fatal(err)
	}
	cmd := exec.CommandContext(context.Background(), gobin, "build", "-ldflags", "-X main.who="+who, "-o", path, src) //nolint:gosec // test build
	cmd.Env = append(os.Environ(), "GOWORK=off", "GOFLAGS=")
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("build the fake app: %v\n%s", err, out)
	}
	data, err := os.ReadFile(path) //nolint:gosec // test file
	if err != nil {
		t.Fatal(err)
	}
	return data
}

// run writes the helper as Apply does and runs it as Apply starts it,
// with the app already quit.
func (h psCase) run(t *testing.T) {
	t.Helper()
	done := exec.CommandContext(context.Background(), "cmd", "/c", "exit 0")
	if err := done.Run(); err != nil {
		t.Fatal(err)
	}
	script := filepath.Join(h.work, "apply.ps1")
	body := windowsHelper(h.dest, h.payload, h.dest+".FourSouls-old", h.work, done.Process.Pid)
	if err := os.WriteFile(script, body, 0o700); err != nil { //nolint:gosec // test file
		t.Fatal(err)
	}
	cmd := exec.CommandContext(context.Background(), "powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script) //nolint:gosec // test script
	out, err := cmd.CombinedOutput()
	if len(out) > 0 {
		t.Logf("helper: %s", out)
	}
	if err != nil {
		t.Fatalf("powershell: %v", err)
	}
}

// waitStarted waits for the started app's marker and returns who it is.
func (h psCase) waitStarted(t *testing.T) string {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	for {
		if b, err := os.ReadFile(h.marker); err == nil && len(b) > 0 {
			return strings.TrimSpace(string(b))
		}
		if time.Now().After(deadline) {
			t.Fatal("no app started")
		}
		time.Sleep(50 * time.Millisecond)
	}
}

// sameFile tells whether path holds want.
func sameFile(t *testing.T, path string, want []byte) bool {
	t.Helper()
	got, err := os.ReadFile(path) //nolint:gosec // test file
	return err == nil && bytes.Equal(got, want)
}

// The helper really swaps the install, keeps the old one for the new
// app's start (GR-58), removes its work folder and starts the new app
// (ADR 029, UC-43).
func TestWindowsHelperRuns(t *testing.T) {
	h := newPSCase(t)
	oldApp := buildApp(t, h.dest, "old")
	newApp := buildApp(t, h.payload, "new")
	h.run(t)
	if !sameFile(t, h.dest, newApp) {
		t.Fatal("the install is not the new app")
	}
	if !sameFile(t, h.dest+".FourSouls-old", oldApp) {
		t.Error("the old install was not kept")
	}
	if _, err := os.Stat(h.work); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("work folder left: %v", err)
	}
	if who := h.waitStarted(t); who != "new" {
		t.Errorf("started %q", who)
	}
}

// The second move fails while Windows holds the new files (GR-58): the
// helper retries, then puts the old install back and starts it, and
// no old copy stays aside. An open handle without delete sharing (as
// os.Open makes it) stands for an antivirus that holds the payload.
// The helper retries for about 30 s.
func TestWindowsHelperRestoresWhenMoveFails(t *testing.T) {
	if testing.Short() {
		t.Skip("the helper retries for 30 s")
	}
	h := newPSCase(t)
	oldApp := buildApp(t, h.dest, "old")
	buildApp(t, h.payload, "new")
	f, err := os.Open(h.payload)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close() //nolint:errcheck // test
	h.run(t)
	if !sameFile(t, h.dest, oldApp) {
		t.Fatal("the install is not the old app")
	}
	if _, err := os.Lstat(h.dest + ".FourSouls-old"); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("old copy still aside: %v", err)
	}
	if who := h.waitStarted(t); who != "old" {
		t.Errorf("started %q, want the old app", who)
	}
}
