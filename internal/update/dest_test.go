package update

import (
	"os"
	"path/filepath"
	"testing"
)

// TestInstallDest: on macOS an update replaces the whole FourSouls.app
// the running binary is in; elsewhere, and for a Mac binary outside an
// .app, the executable itself (installDest's doc; GR-76). A link to
// the app counts as the app.
func TestInstallDest(t *testing.T) {
	dir, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	app := filepath.Join(dir, "Apps", "FourSouls.app")
	inApp := filepath.Join(app, "Contents", "MacOS", "FourSouls")
	bare := filepath.Join(dir, "bin", "FourSouls")
	for _, p := range []string{inApp, bare} {
		if err := os.MkdirAll(filepath.Dir(p), 0o750); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(p, []byte("app"), 0o700); err != nil { //nolint:gosec // test file
			t.Fatal(err)
		}
	}
	link := filepath.Join(dir, "FourSouls-link")
	if err := os.Symlink(inApp, link); err != nil {
		t.Fatal(err)
	}
	for _, c := range []struct {
		goos, exe, want string
	}{
		{"darwin", inApp, app},
		{"darwin", link, app},
		{"darwin", bare, bare},
		{"linux", inApp, inApp},
		{"windows", bare, bare},
	} {
		cl := New(Config{Name: "FourSouls", GOOS: c.goos})
		cl.Executable = c.exe
		got, err := cl.installDest()
		if err != nil || got != c.want {
			t.Errorf("%s, %s: %q, %v; want %q", c.goos, c.exe, got, err, c.want)
		}
	}
	cl := New(Config{Name: "FourSouls", GOOS: "darwin"})
	cl.Executable = filepath.Join(dir, "missing")
	if _, err := cl.installDest(); err == nil {
		t.Error("a missing executable: no error")
	}
}
