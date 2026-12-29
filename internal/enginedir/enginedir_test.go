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

// TestEngineVersion: scripts/engine-version.sh, the check of mise run
// lint, prints the version both go.mod require, and fails when they
// differ or do not pin one (ADR 055, Decision 1).
func TestEngineVersion(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("sh script")
	}
	const (
		v1 = "v0.6.0"
		v2 = "v0.6.1-0.20261223210736-e69aea3e1fe9"
	)
	block := func(version string) string {
		return "module m\n\nrequire (\n\texample.com/a v1.0.0\n\t" + module + " " + version + "\n)\n"
	}
	line := func(version string) string { return "module m\n\nrequire " + module + " " + version + "\n" }
	replace := "\nreplace " + module + " => ../rules_engine\n"
	for name, c := range map[string]struct {
		app, server string
		want        string // empty: it fails
	}{
		"same":              {block(v2), block(v2), v2},
		"same, other forms": {block(v1), line(v1), v1},
		"different":         {block(v1), block(v2), ""},
		"app has none":      {"module m\n", block(v1), ""},
		"server has none":   {block(v1), "module m\n", ""},
		"both have none":    {"module m\n", "module m\n", ""},
		"replaced":          {block(v1) + replace, block(v1) + replace, ""},
		"replaced in one":   {block(v1), block(v1) + replace, ""},
	} {
		t.Run(name, func(t *testing.T) {
			root := t.TempDir()
			server := filepath.Join(root, "pkg", "server")
			if err := os.MkdirAll(server, 0o750); err != nil {
				t.Fatal(err)
			}
			for dir, mod := range map[string]string{root: c.app, server: c.server} {
				if err := os.WriteFile(filepath.Join(dir, "go.mod"), []byte(mod), 0o600); err != nil {
					t.Fatal(err)
				}
			}
			out, err := exec.CommandContext(t.Context(), "sh", "../../scripts/engine-version.sh", root).Output() //nolint:gosec // the repo's own script
			if got := strings.TrimSpace(string(out)); got != c.want || (err == nil) != (c.want != "") {
				t.Errorf("%q, %v; want %q", got, err, c.want)
			}
		})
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
