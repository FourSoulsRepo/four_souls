package enginedir

import (
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

// scriptRepo is a small copy of this repo's layout in a temporary
// folder: the engine scripts, go.work and the two go.mod that pin the
// engine. Next to it lies an engine clone, rules_engine, that also
// stands in for GitHub, so no test needs the network.
type scriptRepo struct {
	t            *testing.T
	root, engine string
}

func newScriptRepo(t *testing.T) *scriptRepo {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("sh scripts")
	}
	// The real path: Go and pwd must print the same folder names.
	base, err := filepath.EvalSymlinks(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	r := &scriptRepo{t: t, root: filepath.Join(base, "the game"), engine: filepath.Join(base, "rules_engine")}

	t.Setenv("ENGINE", "")
	t.Setenv("GOWORK", "")
	t.Setenv("GOFLAGS", "-modcacherw")
	t.Setenv("GOMODCACHE", filepath.Join(base, "modcache"))
	t.Setenv("GOPROXY", "direct")
	t.Setenv("GONOSUMDB", "*")
	t.Setenv("MISE_TRUSTED_CONFIG_PATHS", base)
	// Git reads the engine from the local clone, and no user settings.
	t.Setenv("GIT_CONFIG_GLOBAL", os.DevNull)
	t.Setenv("GIT_CONFIG_COUNT", "4")
	t.Setenv("GIT_CONFIG_KEY_0", "url.file://"+r.engine+".insteadOf")
	t.Setenv("GIT_CONFIG_VALUE_0", "https://"+module)
	t.Setenv("GIT_CONFIG_KEY_1", "url.file://"+r.engine+".insteadOf")
	t.Setenv("GIT_CONFIG_VALUE_1", "https://"+module+".git")
	t.Setenv("GIT_CONFIG_KEY_2", "user.name")
	t.Setenv("GIT_CONFIG_VALUE_2", "test")
	t.Setenv("GIT_CONFIG_KEY_3", "user.email")
	t.Setenv("GIT_CONFIG_VALUE_3", "test@example.com")

	r.write(filepath.Join(r.engine, "go.mod"), "module "+module+"\n\ngo 1.21\n")
	r.write(filepath.Join(r.engine, "engine.go"), "package rulesengine\n")
	r.git("init", "-q", "-b", "main")
	r.git("add", ".")
	r.git("commit", "-q", "-m", "one")
	r.git("tag", "v0.1.0")
	r.git("commit", "-q", "--allow-empty", "-m", "two")
	r.git("tag", "v0.2.0")

	for _, name := range []string{"engine-version.sh", "engine-link.sh", "engine-bump.sh"} {
		data, err := os.ReadFile(filepath.Join("..", "..", "scripts", name)) //nolint:gosec // the repo's own script
		if err != nil {
			t.Fatal(err)
		}
		r.write(filepath.Join(r.root, "scripts", name), string(data))
		if err := os.Chmod(filepath.Join(r.root, "scripts", name), 0o700); err != nil { //nolint:gosec // a script must be executable
			t.Fatal(err)
		}
	}
	r.write(filepath.Join(r.root, "go.work"), "go 1.21\n\nuse (\n\t.\n\t./pkg/server\n)\n")
	for dir, name := range map[string]string{".": "example.com/game", "pkg/server": "example.com/server"} {
		r.write(filepath.Join(r.root, dir, "go.mod"), "module "+name+"\n\ngo 1.21\n\nrequire "+module+" v0.1.0\n")
		get := exec.CommandContext(t.Context(), "go", "get", module+"@v0.1.0") // writes go.sum
		get.Dir = filepath.Join(r.root, dir)
		get.Env = append(os.Environ(), "GOWORK=off")
		if out, err := get.CombinedOutput(); err != nil {
			t.Fatalf("go get: %v\n%s", err, out)
		}
	}
	return r
}

func (r *scriptRepo) write(name, text string) {
	r.t.Helper()
	if err := os.MkdirAll(filepath.Dir(name), 0o750); err != nil {
		r.t.Fatal(err)
	}
	if err := os.WriteFile(name, []byte(text), 0o600); err != nil { //nolint:gosec // a file of the test's folder
		r.t.Fatal(err)
	}
}

// read returns a file of the game; empty when there is none.
func (r *scriptRepo) read(name string) string {
	r.t.Helper()
	data, err := os.ReadFile(filepath.Join(r.root, name)) //nolint:gosec // a file of the test's folder
	if err != nil && !os.IsNotExist(err) {
		r.t.Fatal(err)
	}
	return string(data)
}

// git runs git in the engine clone and returns what it prints.
func (r *scriptRepo) git(args ...string) string {
	r.t.Helper()
	cmd := exec.CommandContext(r.t.Context(), "git", args...) //nolint:gosec // fixed arguments of the tests
	cmd.Dir = r.engine
	out, err := cmd.CombinedOutput()
	if err != nil {
		r.t.Fatalf("git %v: %v\n%s", args, err, out)
	}
	return strings.TrimSpace(string(out))
}

// script runs a script of the game; ok is whether it must succeed.
func (r *scriptRepo) script(ok bool, name string, args ...string) string {
	r.t.Helper()
	args = append([]string{filepath.Join(r.root, "scripts", name)}, args...)
	cmd := exec.CommandContext(r.t.Context(), "sh", args...) //nolint:gosec // the repo's own script
	cmd.Dir = r.root
	out, err := cmd.CombinedOutput()
	if (err == nil) != ok {
		r.t.Fatalf("%s %v: %v, want success %v\n%s", name, args[1:], err, ok, out)
	}
	return string(out)
}

// pins are the four files a bump changes, as one text.
func (r *scriptRepo) pins() string {
	r.t.Helper()
	return r.read("go.mod") + r.read("go.sum") + r.read("pkg/server/go.mod") + r.read("pkg/server/go.sum")
}

func wantText(t *testing.T, got string, want ...string) {
	t.Helper()
	for _, w := range want {
		if !strings.Contains(got, w) {
			t.Errorf("no %q in:\n%s", w, got)
		}
	}
}

// TestEngineLink: link makes Go use the clone, unlink goes back, and
// neither touches a tracked file or another key of mise.local.toml
// (ADR 055, Decision 3).
func TestEngineLink(t *testing.T) {
	r := newScriptRepo(t)
	pins, goWork := r.pins(), r.read("go.work")
	const own = "# mine\n[env]\nFOO = \"bar\" # keep\n\n[settings]\njobs = 4\n"
	r.write(filepath.Join(r.root, "mise.local.toml"), own)

	head := r.git("rev-parse", "--short=12", "HEAD")
	out := r.script(true, "engine-link.sh", "link")
	wantText(t, out, "linked engine: "+r.engine+" at "+head)
	if strings.Contains(out, "warning") || strings.Contains(out, "uncommitted") {
		t.Errorf("a clean clone with the pinned commit gives a warning:\n%s", out)
	}
	work := filepath.Join(r.root, ".cache", "engine", "go.work")
	conf := r.read("mise.local.toml")
	wantText(t, conf, "# mine", `FOO = "bar" # keep`, "jobs = 4", `GOWORK = "`+work+`"`)

	// Again, with a changed clone; then what Go itself says.
	r.write(filepath.Join(r.engine, "new.go"), "package rulesengine\n")
	wantText(t, r.script(true, "engine-link.sh", "link"), "with uncommitted changes")
	t.Setenv("GOWORK", work)
	wantText(t, r.script(true, "engine-link.sh", "state"), "LINKED", r.engine, head)
	mods, err := exec.CommandContext(t.Context(), "go", "list", "-m", "-f", "{{.Dir}}").Output()
	if err != nil {
		t.Fatal(err)
	}
	for _, dir := range []string{r.root, filepath.Join(r.root, "pkg", "server"), r.engine} {
		wantText(t, string(mods), dir+"\n")
	}

	// Unlink works without the workspace file too: .cache may be gone.
	if err := os.Remove(work); err != nil {
		t.Fatal(err)
	}
	wantText(t, r.script(true, "engine-link.sh", "unlink"), "v0.1.0")
	if got := r.read("mise.local.toml"); got != own {
		t.Errorf("mise.local.toml after unlink:\n%s\nwant:\n%s", got, own)
	}
	t.Setenv("GOWORK", "")
	if out := r.script(true, "engine-link.sh", "state"); out != "" {
		t.Errorf("unlinked, state prints %q", out)
	}
	if r.pins() != pins || r.read("go.work") != goWork {
		t.Error("a tracked file changed")
	}
}

// TestEngineLinkNoFile: a mise.local.toml that link made goes again.
func TestEngineLinkNoFile(t *testing.T) {
	r := newScriptRepo(t)
	r.script(true, "engine-link.sh", "link")
	r.script(true, "engine-link.sh", "unlink")
	if _, err := os.Stat(filepath.Join(r.root, "mise.local.toml")); !os.IsNotExist(err) {
		t.Errorf("mise.local.toml stayed: %v", err)
	}
	r.script(true, "engine-link.sh", "unlink") // nothing to do
}

// TestEngineLinkBehind: a clone without the pinned commit gives a
// warning, whether it is only checked out behind or never got it.
func TestEngineLinkBehind(t *testing.T) {
	r := newScriptRepo(t)
	for _, dir := range []string{".", "pkg/server"} {
		name := filepath.Join(r.root, dir, "go.mod")
		data := strings.Replace(r.read(filepath.Join(dir, "go.mod")), "v0.1.0", "v0.2.0", 1)
		r.write(name, data)
	}
	r.git("checkout", "-q", "v0.1.0")
	wantText(t, r.script(true, "engine-link.sh", "link"), "lacks the pinned commit (v0.2.0)")

	for _, dir := range []string{".", "pkg/server"} {
		name := filepath.Join(r.root, dir, "go.mod")
		data := strings.Replace(r.read(filepath.Join(dir, "go.mod")), "v0.2.0", "v0.2.1-0.20261223210736-0123456789ab", 1)
		r.write(name, data)
	}
	wantText(t, r.script(true, "engine-link.sh", "link"), "lacks the pinned commit")
}

// TestEngineLinkRefuses: link changes nothing without an engine clone,
// or when GOWORK is already set to a file of the reader's own.
func TestEngineLinkRefuses(t *testing.T) {
	r := newScriptRepo(t)
	conf := filepath.Join(r.root, "mise.local.toml")

	missing := filepath.Join(filepath.Dir(r.root), "none")
	t.Setenv("ENGINE", missing)
	wantText(t, r.script(false, "engine-link.sh", "link"), "git clone https://"+module+".git \""+missing+"\"")
	t.Setenv("ENGINE", "pkg/server")
	wantText(t, r.script(false, "engine-link.sh", "link"), "is not the engine", "example.com/server")
	if got := r.read("mise.local.toml"); got != "" {
		t.Errorf("a refused link wrote mise.local.toml:\n%s", got)
	}

	t.Setenv("ENGINE", "../rules_engine")
	const own = "[env]\nGOWORK = \"/elsewhere/go.work\"\n"
	r.write(conf, own)
	wantText(t, r.script(false, "engine-link.sh", "link"), "/elsewhere/go.work")
	wantText(t, r.script(true, "engine-link.sh", "unlink"), "left alone")
	if got := r.read("mise.local.toml"); got != own {
		t.Errorf("mise.local.toml changed:\n%s", got)
	}
}

// TestEngineBump: both go.mod and both go.sum move together, to the
// newest main or to REF, linked or not; the same version changes nothing
// (ADR 055, Decision 2).
func TestEngineBump(t *testing.T) {
	r := newScriptRepo(t)
	both := func(version string) {
		t.Helper()
		if got := strings.TrimSpace(r.script(true, "engine-version.sh")); got != version {
			t.Errorf("pinned %s, want %s", got, version)
		}
		for _, dir := range []string{"", "pkg/server/"} {
			if strings.Contains(r.read(dir+"go.mod"), "indirect") {
				t.Errorf("%sgo.mod: an indirect requirement", dir)
			}
			sums := strings.Split(strings.TrimSpace(r.read(dir+"go.sum")), "\n")
			if len(sums) != 2 || !strings.HasPrefix(sums[0], module+" "+version+" h1:") || !strings.HasPrefix(sums[1], module+" "+version+"/go.mod h1:") {
				t.Errorf("%sgo.sum: %q, want the two sums of %s", dir, sums, version)
			}
		}
	}

	r.script(true, "engine-bump.sh")
	both("v0.2.0") // main, whose commit has that tag

	r.git("commit", "-q", "--allow-empty", "-m", "three")
	head := r.git("rev-parse", "HEAD")
	r.script(true, "engine-link.sh", "link")
	t.Setenv("GOWORK", filepath.Join(r.root, ".cache", "engine", "go.work"))
	wantText(t, r.script(true, "engine-bump.sh", head), "LINKED")
	t.Setenv("GOWORK", "")
	version := strings.TrimSpace(r.script(true, "engine-version.sh"))
	if !strings.HasPrefix(version, "v0.2.1-0.") || !strings.HasSuffix(version, "-"+head[:12]) {
		t.Errorf("version %s, want a pseudo-version of %s", version, head)
	}
	both(version)

	pins := r.pins()
	for _, ref := range []string{"", "main", head, head[:8]} {
		wantText(t, r.script(true, "engine-bump.sh", ref), "nothing to change")
	}
	if r.pins() != pins {
		t.Error("a bump to the pinned commit changed a file")
	}

	out := r.script(true, "engine-bump.sh", "v0.1.0") // back
	both("v0.1.0")
	if strings.Contains(out, "not on engine main") {
		t.Errorf("a commit of main gives a warning:\n%s", out)
	}

	r.git("checkout", "-q", "-b", "side")
	r.git("commit", "-q", "--allow-empty", "-m", "four")
	wantText(t, r.script(true, "engine-bump.sh", "side"), "not on engine main")
}

// TestEngineBumpFails: a failed bump leaves all four files as they were.
func TestEngineBumpFails(t *testing.T) {
	r := newScriptRepo(t)
	pins := r.pins()
	// Never pushed: no commit has this hash.
	for _, ref := range []string{"0123456789abcdef0123456789abcdef01234567", "0123456", "nope"} {
		wantText(t, r.script(false, "engine-bump.sh", ref), "no pushed commit")
		if r.pins() != pins {
			t.Fatalf("a bump to %s changed a file", ref)
		}
	}

	// At the last step: the server's files and the app's are written,
	// then the check for a direct requirement fails.
	mod := strings.Replace(r.read("go.mod"), "v0.1.0", "v0.1.0 // indirect", 1)
	r.write(filepath.Join(r.root, "go.mod"), mod)
	pins = r.pins()
	wantText(t, r.script(false, "engine-bump.sh"), "v0.2.0 // indirect", "are as before")
	if r.pins() != pins {
		t.Errorf("a failed bump changed a file:\n%s", r.pins())
	}
}
