package enginedir

import (
	"bytes"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

// TestDir: the folder holds the engine module, not another one.
func TestDir(t *testing.T) {
	dir, err := Dir(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	mod, err := os.ReadFile(filepath.Join(dir, "go.mod")) //nolint:gosec // the engine's own file
	if err != nil {
		t.Fatal(err)
	}
	if first, _, _ := strings.Cut(string(mod), "\n"); strings.TrimSpace(first) != "module "+module {
		t.Errorf("%s holds %q, want %s", dir, first, module)
	}
}

func TestInModuleCache(t *testing.T) {
	cache := t.TempDir()
	t.Setenv("GOMODCACHE", cache)
	for dir, want := range map[string]bool{
		filepath.Join(cache, "github.com", "!four!souls!repo", "rules_engine@v0.4.0"): true,
		cache + "-clone": false,
		filepath.Join(filepath.Dir(cache), "rules_engine"): false,
	} {
		if got, err := InModuleCache(t.Context(), dir); err != nil || got != want {
			t.Errorf("%s: %v, %v; want %v", dir, got, err, want)
		}
	}
}

// TestEngineFiles: scripts/engine-files.sh copies the files the frontend
// and e2e read, writable, drops files the engine no longer has, and
// leaves the rest of the folder alone (ADR 055, Decision 4).
func TestEngineFiles(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("sh script")
	}
	engine, err := Dir(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	to := filepath.Join(t.TempDir(), "engine")
	run := func() {
		t.Helper()
		out, err := exec.CommandContext(t.Context(), "sh", "../../scripts/engine-files.sh", to).CombinedOutput() //nolint:gosec // the repo's own script
		if err != nil {
			t.Fatalf("%v\n%s", err, out)
		}
	}
	run()

	copied := []string{
		"docs/rules/setup.md",
		"testdata/event_kinds.txt",
		"cards/b2/testdata/situations/interactions/lucky-foot-bomb.json",
	}
	for _, name := range copied {
		sameFile(t, filepath.Join(engine, name), filepath.Join(to, name))
	}

	// The next run, over a changed copy: an old file, an edited file, and
	// a file of another task (engine-link's go.work).
	stale := filepath.Join(to, "docs", "rules", "gone.md")
	other := filepath.Join(to, "go.work")
	for _, f := range []string{stale, filepath.Join(to, copied[1]), other} {
		if err := os.WriteFile(f, []byte("old"), 0o600); err != nil {
			t.Fatal(err) // also when a copy is read-only
		}
	}
	run()
	if _, err := os.Stat(stale); !os.IsNotExist(err) {
		t.Errorf("an old file stayed: %v", err)
	}
	if _, err := os.Stat(other); err != nil {
		t.Errorf("a file of another task is gone: %v", err)
	}
	for _, name := range copied {
		sameFile(t, filepath.Join(engine, name), filepath.Join(to, name))
	}
	if left, err := filepath.Glob(filepath.Join(to, ".new.*")); err != nil || len(left) > 0 {
		t.Errorf("temporary folders left: %v, %v", left, err)
	}
}

func sameFile(t *testing.T, want, got string) {
	t.Helper()
	w, err := os.ReadFile(want) //nolint:gosec // an engine file
	if err != nil {
		t.Fatal(err)
	}
	g, err := os.ReadFile(got) //nolint:gosec // its copy in the test's folder
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(w, g) {
		t.Errorf("%s differs from %s", got, want)
	}
}
