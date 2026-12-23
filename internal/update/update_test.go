package update

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/version"
)

// fakeGitHub serves one latest release with the given files.
type fakeGitHub struct {
	tag   string
	files map[string][]byte // asset name → body
	chunk bool              // send without Content-Length
}

func (f *fakeGitHub) serve(t *testing.T) *httptest.Server {
	t.Helper()
	var ts *httptest.Server
	ts = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/repos/FourSoulsRepo/four_souls/releases/latest" {
			rel := ghRelease{TagName: f.tag, HTMLURL: "https://example.test/rel", Body: "notes"}
			for name := range f.files {
				rel.Assets = append(rel.Assets, ghAsset{Name: name, URL: ts.URL + "/dl/" + name})
			}
			if err := json.NewEncoder(w).Encode(rel); err != nil {
				t.Error(err)
			}
			return
		}
		body, ok := f.files[strings.TrimPrefix(r.URL.Path, "/dl/")]
		if !ok {
			http.NotFound(w, r)
			return
		}
		if f.chunk {
			// A flush before the end makes the response chunked.
			half := len(body) / 2
			_, _ = w.Write(body[:half]) //nolint:errcheck // test server
			if fl, ok := w.(http.Flusher); ok {
				fl.Flush()
			}
			_, _ = w.Write(body[half:]) //nolint:errcheck // test server
			return
		}
		w.Header().Set("Content-Length", strconv.Itoa(len(body)))
		_, _ = w.Write(body) //nolint:errcheck // test server
	}))
	t.Cleanup(ts.Close)
	return ts
}

// sums writes SHA256SUMS.txt over the given files, as release.yml does.
func sums(files map[string][]byte) []byte {
	var b strings.Builder
	for name, body := range files {
		h := sha256.Sum256(body)
		b.WriteString(hex.EncodeToString(h[:]) + "  " + name + "\n")
	}
	return []byte(b.String())
}

var allTargets = []string{"linux-amd64.tar.gz", "windows-amd64.zip", "macos-universal.zip"}

// fullRelease has every archive of both editions, each with its own body.
func fullRelease(ver string) map[string][]byte {
	files := map[string][]byte{}
	for _, target := range allTargets {
		for _, prefix := range []string{"", "for-poor-"} {
			name := "four-souls-" + prefix + ver + "-" + target
			files[name] = []byte(name)
		}
	}
	files["four-souls-server-"+ver+"-linux-amd64.tar.gz"] = []byte("server")
	files[sumsName] = sums(files)
	return files
}

func newTestClient(t *testing.T, ts *httptest.Server, current, edition, goos, goarch string) *Client {
	t.Helper()
	c := New(Config{
		Owner: "FourSoulsRepo", Repo: "four_souls", Name: "FourSouls",
		Current: current, Edition: edition, GOOS: goos, GOARCH: goarch,
	})
	c.API = ts.URL
	c.HTTP = ts.Client()
	c.Executable = filepath.Join(t.TempDir(), "FourSouls")
	if err := os.WriteFile(c.Executable, []byte("old"), 0o700); err != nil { //nolint:gosec // test file
		t.Fatal(err)
	}
	c.Start = func(string, ...string) error { return nil }
	return c
}

func TestNewer(t *testing.T) {
	for _, tc := range []struct {
		latest, current string
		want            bool
	}{
		{"v0.5.0", "0.4.2", true},
		{"v0.4.10", "v0.4.9", true},
		{"v1.0.0", "0.99.99", true},
		{"v0.4.2", "0.4.2", false},
		{"v0.4.1", "0.4.2", false},
		{"v0.5.0", "dev", false},
		{"v0.5.0", "internal-abc123", false},
		{"nightly", "0.4.2", false},
		{"v0.5.0", "0.4.2-test", true},
		{"v0.4.2+build", "0.4.2", false},
		{"v0.5", "0.4.2", false},
		{"v0.5.x", "0.4.2", false},
	} {
		if got := Newer(tc.latest, tc.current); got != tc.want {
			t.Errorf("Newer(%q, %q) = %v, want %v", tc.latest, tc.current, got, tc.want)
		}
	}
}

func TestAssetName(t *testing.T) {
	for _, tc := range []struct {
		edition, goos, goarch, want string
	}{
		{version.EditionFull, "darwin", "arm64", "four-souls-1.2.0-macos-universal.zip"},
		{version.EditionFull, "darwin", "amd64", "four-souls-1.2.0-macos-universal.zip"},
		{version.EditionFull, "windows", "amd64", "four-souls-1.2.0-windows-amd64.zip"},
		{version.EditionFull, "linux", "amd64", "four-souls-1.2.0-linux-amd64.tar.gz"},
		{version.EditionForPoor, "darwin", "arm64", "four-souls-for-poor-1.2.0-macos-universal.zip"},
		{version.EditionForPoor, "windows", "amd64", "four-souls-for-poor-1.2.0-windows-amd64.zip"},
		{version.EditionForPoor, "linux", "amd64", "four-souls-for-poor-1.2.0-linux-amd64.tar.gz"},
	} {
		got, err := AssetName("v1.2.0", tc.edition, tc.goos, tc.goarch)
		if err != nil || got != tc.want {
			t.Errorf("%s %s/%s = %q, %v; want %q", tc.edition, tc.goos, tc.goarch, got, err, tc.want)
		}
	}
	// Linux and Windows on arm64 have no archive since 0.6.7 (owner, 2026-12-04).
	for _, sys := range [][2]string{{"linux", "386"}, {"windows", "386"}, {"freebsd", "amd64"}, {"linux", "arm64"}, {"windows", "arm64"}} {
		if _, err := AssetName("v1.2.0", version.EditionFull, sys[0], sys[1]); !errors.Is(err, ErrNoAsset) {
			t.Errorf("%s/%s: err = %v, want ErrNoAsset", sys[0], sys[1], err)
		}
	}
}

func TestCheckPicksOwnArchive(t *testing.T) {
	ts := (&fakeGitHub{tag: "v1.2.0", files: fullRelease("1.2.0")}).serve(t)
	for _, edition := range []string{version.EditionFull, version.EditionForPoor} {
		for _, sys := range [][2]string{
			{"darwin", "amd64"},
			{"darwin", "arm64"},
			{"windows", "amd64"},
			{"linux", "amd64"},
		} {
			c := newTestClient(t, ts, "1.1.0", edition, sys[0], sys[1])
			st, err := c.Check(context.Background())
			if err != nil {
				t.Fatal(err)
			}
			want, _ := AssetName("v1.2.0", edition, sys[0], sys[1]) //nolint:errcheck // checked in TestAssetName
			if st.Asset != want || !st.CanInstall || st.Reason != ReasonNone {
				t.Errorf("%s %s/%s: %+v, want asset %s", edition, sys[0], sys[1], st, want)
			}
			poor := strings.Contains(st.Asset, "for-poor-")
			if poor != (edition == version.EditionForPoor) {
				t.Errorf("%s build picked %s", edition, st.Asset)
			}
		}
	}
}

// Each edition sees only the other edition's archive: no update.
func TestCheckNeverSwapsEdition(t *testing.T) {
	for _, tc := range []struct{ edition, only string }{
		{version.EditionFull, "four-souls-for-poor-1.2.0-windows-amd64.zip"},
		{version.EditionForPoor, "four-souls-1.2.0-windows-amd64.zip"},
	} {
		files := map[string][]byte{tc.only: []byte("x")}
		files[sumsName] = sums(files)
		ts := (&fakeGitHub{tag: "v1.2.0", files: files}).serve(t)
		c := newTestClient(t, ts, "1.1.0", tc.edition, "windows", "amd64")
		st, err := c.Check(context.Background())
		if err != nil {
			t.Fatal(err)
		}
		if st.Asset != "" || st.CanInstall || st.Reason != ReasonNoArchive {
			t.Errorf("%s: %+v, want no archive", tc.edition, st)
		}
		if err := c.Download(context.Background(), nil); !errors.Is(err, ErrNotReady) {
			t.Errorf("%s: Download err = %v, want ErrNotReady", tc.edition, err)
		}
	}
}

func TestCheckReasons(t *testing.T) {
	ts := (&fakeGitHub{tag: "v1.2.0", files: fullRelease("1.2.0")}).serve(t)
	for _, tc := range []struct {
		current, goarch string
		want            Reason
	}{
		{"dev", "amd64", ReasonNotVersion},
		{"internal-abc123", "amd64", ReasonNotVersion},
		{"1.2.0", "amd64", ReasonNotNewer},
		{"v1.3.0", "amd64", ReasonNotNewer},
		{"1.1.0", "386", ReasonNoArchive},
		{"1.1.0", "amd64", ReasonNone},
	} {
		c := newTestClient(t, ts, tc.current, version.EditionFull, "linux", tc.goarch)
		st, err := c.Check(context.Background())
		if err != nil {
			t.Fatal(err)
		}
		if st.Reason != tc.want || st.CanInstall != (tc.want == ReasonNone) {
			t.Errorf("current %s, %s: reason %q canInstall %v, want %q", tc.current, tc.goarch, st.Reason, st.CanInstall, tc.want)
		}
		if st.Releases != "https://github.com/FourSoulsRepo/four_souls/releases" || st.Latest != "v1.2.0" {
			t.Errorf("status %+v", st)
		}
	}
}

func TestCheckNotWritable(t *testing.T) {
	if runtime.GOOS == "windows" || os.Getuid() == 0 {
		t.Skip("needs a folder this user cannot write")
	}
	ts := (&fakeGitHub{tag: "v1.2.0", files: fullRelease("1.2.0")}).serve(t)
	c := newTestClient(t, ts, "1.1.0", version.EditionFull, "linux", "amd64")
	dir := filepath.Dir(c.Executable)
	if err := os.Chmod(dir, 0o500); err != nil { //nolint:gosec // test folder
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chmod(dir, 0o700) }) //nolint:errcheck,gosec // test cleanup
	st, err := c.Check(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if st.Reason != ReasonNotWritable || st.CanInstall {
		t.Errorf("%+v, want not_writable", st)
	}
}

func TestCheckGitHubDown(t *testing.T) {
	ts := httptest.NewServer(http.NotFoundHandler())
	t.Cleanup(ts.Close)
	c := newTestClient(t, ts, "1.1.0", version.EditionFull, "linux", "amd64")
	if _, err := c.Check(context.Background()); err == nil || !strings.Contains(err.Error(), "404") {
		t.Errorf("err = %v, want HTTP 404", err)
	}
}

// linuxRelease is a release whose linux-amd64 archive really unpacks.
func linuxRelease(t *testing.T) map[string][]byte {
	t.Helper()
	name := "four-souls-1.2.0-linux-amd64.tar.gz"
	files := map[string][]byte{name: makeTarGz(t, releaseEntries("linux"))}
	files[sumsName] = sums(files)
	return files
}

func TestDownloadAndApply(t *testing.T) {
	fake := &fakeGitHub{tag: "v1.2.0", files: linuxRelease(t)}
	ts := fake.serve(t)
	c := newTestClient(t, ts, "1.1.0", version.EditionFull, "linux", "amd64")
	if err := c.Apply(); !errors.Is(err, ErrNoDownload) {
		t.Fatalf("Apply before download: %v", err)
	}
	if err := c.Download(context.Background(), nil); !errors.Is(err, ErrNotReady) {
		t.Fatalf("Download before check: %v", err)
	}
	if _, err := c.Check(context.Background()); err != nil {
		t.Fatal(err)
	}
	if err := c.Download(context.Background(), nil); err != nil {
		t.Fatal(err)
	}
	if filepath.Base(c.payload) != "FourSouls" {
		t.Fatalf("payload %s", c.payload)
	}
	var started []string
	c.Start = func(name string, args ...string) error {
		started = append([]string{name}, args...)
		return nil
	}
	if err := c.Apply(); err != nil {
		t.Fatal(err)
	}
	if len(started) != 2 || started[0] != "/bin/sh" {
		t.Fatalf("started %q", started)
	}
	script, err := os.ReadFile(started[1])
	if err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(script), "NEW="+shQuote(c.payload)) {
		t.Errorf("helper does not name the payload:\n%s", script)
	}
}

func TestDownloadErrors(t *testing.T) {
	name := "four-souls-1.2.0-linux-amd64.tar.gz"
	good := linuxRelease(t)
	for _, tc := range []struct {
		label string
		sums  []byte // nil: no SHA256SUMS.txt
		want  error
	}{
		{"no sums", nil, ErrNoSums},
		{"wrong hash", []byte(strings.Repeat("b", 64) + "  " + name + "\n"), ErrChecksum},
		{"not listed", []byte(strings.Repeat("b", 64) + "  four-souls-1.2.0-for-poor-linux-amd64.tar.gz\n"), ErrChecksum},
		{"bad line", []byte("xyz  " + name + "\n"), ErrChecksum},
	} {
		files := map[string][]byte{name: good[name]}
		if tc.sums != nil {
			files[sumsName] = tc.sums
		}
		ts := (&fakeGitHub{tag: "v1.2.0", files: files}).serve(t)
		c := newTestClient(t, ts, "1.1.0", version.EditionFull, "linux", "amd64")
		if _, err := c.Check(context.Background()); err != nil {
			t.Fatal(err)
		}
		err := c.Download(context.Background(), nil)
		if !errors.Is(err, tc.want) {
			t.Errorf("%s: err = %v, want %v", tc.label, err, tc.want)
		}
		// A failed download leaves no work folder (GR-58).
		if left := workDirs(t, filepath.Dir(c.Executable)); len(left) != 0 || c.workDir != "" {
			t.Errorf("%s: work folders left: %v", tc.label, left)
		}
		if err := c.Apply(); !errors.Is(err, ErrNoDownload) {
			t.Errorf("%s: Apply err = %v, want ErrNoDownload", tc.label, err)
		}
	}
}

func TestDownloadProgress(t *testing.T) {
	for _, chunk := range []bool{false, true} {
		files := linuxRelease(t)
		size := int64(len(files["four-souls-1.2.0-linux-amd64.tar.gz"]))
		ts := (&fakeGitHub{tag: "v1.2.0", files: files, chunk: chunk}).serve(t)
		c := newTestClient(t, ts, "1.1.0", version.EditionFull, "linux", "amd64")
		c.ProgressEvery = time.Hour // only the first and the last call
		if _, err := c.Check(context.Background()); err != nil {
			t.Fatal(err)
		}
		var calls [][2]int64
		err := c.Download(context.Background(), func(done, total int64) {
			calls = append(calls, [2]int64{done, total})
		})
		if err != nil {
			t.Fatal(err)
		}
		wantTotal := size
		if chunk {
			wantTotal = 0
		}
		last := calls[len(calls)-1]
		if len(calls) != 2 || last[0] != size || last[1] != wantTotal {
			t.Errorf("chunked %v: calls %v, want 2 ending at %d of %d", chunk, calls, size, wantTotal)
		}
	}
}

func TestProgressThrottle(t *testing.T) {
	var n int
	pw := &progressWriter{report: func(int64, int64) { n++ }, every: time.Hour}
	pw.call()
	for range 1000 {
		if _, err := pw.Write(make([]byte, 10)); err != nil {
			t.Fatal(err)
		}
	}
	pw.call()
	if n != 2 || pw.done != 10000 {
		t.Errorf("calls %d, done %d", n, pw.done)
	}
}

func TestChecksumExactName(t *testing.T) {
	a, b := strings.Repeat("a", 64), strings.Repeat("b", 64)
	list := a + "  four-souls-1.2.0-for-poor-windows-amd64.zip\n" + b + "  four-souls-1.2.0-windows-amd64.zip\n"
	if got, err := checksumFor(list, "four-souls-1.2.0-windows-amd64.zip"); err != nil || got != b {
		t.Errorf("full: %q %v", got, err)
	}
	if got, err := checksumFor(list, "four-souls-1.2.0-for-poor-windows-amd64.zip"); err != nil || got != a {
		t.Errorf("for-poor: %q %v", got, err)
	}
	if _, err := checksumFor(list, "windows-amd64.zip"); !errors.Is(err, ErrChecksum) {
		t.Errorf("suffix matched: %v", err)
	}
}

func TestQuote(t *testing.T) {
	if got := shQuote(`it's "here" $HOME`); got != `'it'\''s "here" $HOME'` {
		t.Errorf("shQuote = %s", got)
	}
	if got := psQuote("C:\\O'Neil\u2019s"); got != "'C:\\O''Neil\u2019\u2019s'" {
		t.Errorf("psQuote = %s", got)
	}
}

func TestWindowsHelper(t *testing.T) {
	dest := `C:\Users\Олег\Four Souls\FourSouls.exe`
	work := `C:\Users\Олег\Four Souls\.FourSouls-update-1'2`
	got := string(windowsHelper(dest, work+`\payload\FourSouls.exe`, dest+".FourSouls-old", work, 42))
	if !strings.HasPrefix(got, "\uFEFF") {
		t.Error("no UTF-8 BOM")
	}
	for _, want := range []string{
		"$dest = " + psQuote(dest),
		"$work = " + psQuote(work),
		"Wait-Process -Id 42",
		"Start-Process",
		// The helper removes its own work folder (GR-58).
		"Remove-Item -LiteralPath $work -Recurse",
	} {
		if !strings.Contains(got, want) {
			t.Errorf("helper has no %q:\n%s", want, got)
		}
	}
	// The old install stays for the new app's start to remove (GR-58):
	// it is removed only while the current install is still in place.
	for line := range strings.SplitSeq(got, "\r\n") {
		if strings.Contains(line, "Remove-Item -LiteralPath $old") && !strings.Contains(prevLine(got, line), "-not $moved -and (Test-Path -LiteralPath $dest)") {
			t.Errorf("the old install is removed outside the first move: %q", line)
		}
	}
}

// prevLine is the line before line in s.
func prevLine(s, line string) string {
	lines := strings.Split(s, "\r\n")
	for i, l := range lines {
		if l == line && i > 0 {
			return lines[i-1]
		}
	}
	return ""
}

// helperCase is one run of the sh helper in its own folders.
type helperCase struct {
	dir, dest, payload, work, marker string
}

// newHelperCase makes an install folder whose path has spaces and
// quotes, a work folder with the payload in it, and a marker the started
// app writes.
func newHelperCase(t *testing.T) helperCase {
	t.Helper()
	dir := filepath.Join(t.TempDir(), `it's a "dir" $HOME`)
	work := filepath.Join(dir, ".FourSouls-update-1")
	if err := os.MkdirAll(filepath.Join(work, "payload"), 0o700); err != nil {
		t.Fatal(err)
	}
	return helperCase{
		dir:     dir,
		dest:    filepath.Join(dir, "FourSouls"),
		payload: filepath.Join(work, "payload", "FourSouls"),
		work:    work,
		marker:  filepath.Join(dir, "started"),
	}
}

// app writes a script that records who started.
func (h helperCase) app(t *testing.T, path, who string) string {
	t.Helper()
	body := "#!/bin/sh\necho " + who + " > " + shQuote(h.marker) + "\n"
	if err := os.WriteFile(path, []byte(body), 0o700); err != nil { //nolint:gosec // test file
		t.Fatal(err)
	}
	return body
}

// run writes the helper, runs it with env added, and returns its error.
func (h helperCase) run(t *testing.T, env ...string) error {
	t.Helper()
	// A process that already quit stands for the app.
	done := exec.CommandContext(context.Background(), "true")
	if err := done.Run(); err != nil {
		t.Fatal(err)
	}
	script := filepath.Join(h.work, "apply.sh")
	body := unixHelper(h.dest, h.payload, h.dest+".FourSouls-old", h.work, done.Process.Pid, false)
	if err := os.WriteFile(script, body, 0o700); err != nil { //nolint:gosec // test file
		t.Fatal(err)
	}
	cmd := exec.CommandContext(context.Background(), "/bin/sh", script) //nolint:gosec // test script
	cmd.Env = append(os.Environ(), env...)
	out, err := cmd.CombinedOutput()
	if len(out) > 0 {
		t.Logf("helper: %s", out)
	}
	return err
}

// waitStarted waits for the started app's marker and returns who it is.
func (h helperCase) waitStarted(t *testing.T) string {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for {
		if b, err := os.ReadFile(h.marker); err == nil && len(b) > 0 {
			return strings.TrimSpace(string(b))
		}
		if time.Now().After(deadline) {
			t.Fatal("no app started")
		}
		time.Sleep(20 * time.Millisecond)
	}
}

func skipNoSh(t *testing.T) {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("sh helper")
	}
}

// The sh helper really swaps an install whose path has spaces and quotes.
// It keeps the old install for the new app's start and removes its own
// work folder (GR-58).
func TestUnixHelperRuns(t *testing.T) {
	skipNoSh(t)
	h := newHelperCase(t)
	oldApp := h.app(t, h.dest, "old")
	newApp := h.app(t, h.payload, "new")
	if err := h.run(t); err != nil {
		t.Fatal(err)
	}
	if got, err := os.ReadFile(h.dest); err != nil || string(got) != newApp { //nolint:gosec // test file
		t.Fatalf("install = %q, %v", got, err)
	}
	if got, err := os.ReadFile(h.dest + ".FourSouls-old"); err != nil || string(got) != oldApp { //nolint:gosec // test file
		t.Errorf("old install = %q, %v; want it kept", got, err)
	}
	if _, err := os.Stat(h.work); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("work folder left: %v", err)
	}
	if who := h.waitStarted(t); who != "new" {
		t.Errorf("started %q", who)
	}
}

// The second move fails (GR-58): the old install comes back and starts.
// The payload's folder cannot be written, so mv cannot take it out.
func TestUnixHelperRestoresWhenMoveFails(t *testing.T) {
	skipNoSh(t)
	if os.Getuid() == 0 {
		t.Skip("root moves out of a read-only folder")
	}
	h := newHelperCase(t)
	oldApp := h.app(t, h.dest, "old")
	h.app(t, h.payload, "new")
	locked := filepath.Dir(h.payload)
	if err := os.Chmod(locked, 0o500); err != nil { //nolint:gosec // test folder
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chmod(locked, 0o700) }) //nolint:errcheck,gosec // test cleanup
	if err := h.run(t); err == nil {
		t.Error("helper exit 0, want 1")
	}
	if got, err := os.ReadFile(h.dest); err != nil || string(got) != oldApp { //nolint:gosec // test file
		t.Fatalf("install = %q, %v; want the old one back", got, err)
	}
	if _, err := os.Lstat(h.dest + ".FourSouls-old"); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("old copy still aside: %v", err)
	}
	if who := h.waitStarted(t); who != "old" {
		t.Errorf("started %q, want the old app", who)
	}
}

// A move across file systems can fail half way and leave a half copy at
// DEST (GR-55). The helper removes it before the old install comes back,
// so the old .app never lands inside the half copy. A fake mv makes the
// half copy.
func TestUnixHelperRemovesHalfCopy(t *testing.T) {
	skipNoSh(t)
	h := newHelperCase(t)
	h.dest = filepath.Join(h.dir, "FourSouls.app")
	h.payload = filepath.Join(h.work, "payload", "FourSouls.app")
	for _, d := range []string{h.dest, h.payload} {
		if err := os.MkdirAll(d, 0o700); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.WriteFile(filepath.Join(h.dest, "old"), []byte("old"), 0o600); err != nil {
		t.Fatal(err)
	}
	bin := t.TempDir()
	fake := "#!/bin/sh\n" +
		"if [ \"$1\" = " + shQuote(h.payload) + " ]; then mkdir -p \"$2\"; echo half > \"$2/half\"; exit 1; fi\n" +
		"exec /bin/mv \"$@\"\n"
	if err := os.WriteFile(filepath.Join(bin, "mv"), []byte(fake), 0o700); err != nil { //nolint:gosec // test script
		t.Fatal(err)
	}
	if err := h.run(t, "PATH="+bin+":"+os.Getenv("PATH")); err == nil {
		t.Error("helper exit 0, want 1")
	}
	entries, err := os.ReadDir(h.dest)
	if err != nil {
		t.Fatal(err)
	}
	var names []string
	for _, e := range entries {
		names = append(names, e.Name())
	}
	if strings.Join(names, " ") != "old" {
		t.Errorf("install holds %v, want only the old file", names)
	}
	if _, err := os.Lstat(h.dest + ".FourSouls-old"); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("old copy still aside: %v", err)
	}
}

// workDirs lists the update work folders in dir.
func workDirs(t *testing.T, dir string) []string {
	t.Helper()
	entries, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	var out []string
	for _, e := range entries {
		if strings.Contains(e.Name(), "-update-") {
			out = append(out, e.Name())
		}
	}
	return out
}

// The work folder sits next to the install (GR-55), so the helper's
// moves are renames on one file system.
func TestWorkDirNextToInstall(t *testing.T) {
	ts := (&fakeGitHub{tag: "v1.2.0", files: linuxRelease(t)}).serve(t)
	c := newTestClient(t, ts, "1.1.0", version.EditionFull, "linux", "amd64")
	if _, err := c.Check(context.Background()); err != nil {
		t.Fatal(err)
	}
	if err := c.Download(context.Background(), nil); err != nil {
		t.Fatal(err)
	}
	// installDest resolves links (macOS /var is /private/var).
	dir, err := filepath.EvalSymlinks(filepath.Dir(c.Executable))
	if err != nil {
		t.Fatal(err)
	}
	if filepath.Dir(c.workDir) != dir || !strings.HasPrefix(filepath.Base(c.workDir), ".FourSouls-update-") {
		t.Errorf("work folder %s, want .FourSouls-update-* next to %s", c.workDir, c.Executable)
	}
	if !strings.HasPrefix(c.payload, c.workDir+string(filepath.Separator)) {
		t.Errorf("payload %s is not in %s", c.payload, c.workDir)
	}
}

// When the install's folder cannot be written the work folder falls back
// to the OS temp folder (GR-55); such an install cannot update anyway.
func TestWorkDirFallback(t *testing.T) {
	if runtime.GOOS == "windows" || os.Getuid() == 0 {
		t.Skip("needs a folder this user cannot write")
	}
	ts := (&fakeGitHub{tag: "v1.2.0", files: linuxRelease(t)}).serve(t)
	c := newTestClient(t, ts, "1.1.0", version.EditionFull, "linux", "amd64")
	dir := filepath.Dir(c.Executable)
	if err := os.Chmod(dir, 0o500); err != nil { //nolint:gosec // test folder
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chmod(dir, 0o700) }) //nolint:errcheck,gosec // test cleanup
	if got := c.workParent(); got != os.TempDir() {
		t.Errorf("work parent %s, want %s", got, os.TempDir())
	}
	c.TempDir = t.TempDir()
	if got := c.workParent(); got != c.TempDir {
		t.Errorf("work parent %s, want TempDir %s", got, c.TempDir)
	}
}

// blockingGitHub serves the release, then half the archive, and holds the
// body open until the request ends. sent closes when the half is out.
func blockingGitHub(t *testing.T) (ts *httptest.Server, sent <-chan struct{}) {
	t.Helper()
	files := linuxRelease(t)
	name := "four-souls-1.2.0-linux-amd64.tar.gz"
	ch := make(chan struct{})
	var once sync.Once
	ts = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/repos/FourSoulsRepo/four_souls/releases/latest":
			rel := ghRelease{TagName: "v1.2.0", HTMLURL: "https://example.test/rel"}
			for n := range files {
				rel.Assets = append(rel.Assets, ghAsset{Name: n, URL: ts.URL + "/dl/" + n})
			}
			if err := json.NewEncoder(w).Encode(rel); err != nil {
				t.Error(err)
			}
		case "/dl/" + sumsName:
			_, _ = w.Write(files[sumsName]) //nolint:errcheck // test server
		case "/dl/" + name:
			body := files[name]
			w.Header().Set("Content-Length", strconv.Itoa(len(body)))
			_, _ = w.Write(body[:len(body)/2]) //nolint:errcheck // test server
			if fl, ok := w.(http.Flusher); ok {
				fl.Flush()
			}
			once.Do(func() { close(ch) })
			<-r.Context().Done()
		default:
			http.NotFound(w, r)
		}
	}))
	t.Cleanup(ts.Close)
	return ts, ch
}

// A download that brings no bytes for StallTimeout ends with ErrStalled
// and leaves no work folder (GR-54).
func TestDownloadStalls(t *testing.T) {
	ts, _ := blockingGitHub(t)
	c := newTestClient(t, ts, "1.1.0", version.EditionFull, "linux", "amd64")
	c.StallTimeout = 200 * time.Millisecond
	if _, err := c.Check(context.Background()); err != nil {
		t.Fatal(err)
	}
	start := time.Now()
	err := c.Download(context.Background(), nil)
	if !errors.Is(err, ErrStalled) {
		t.Fatalf("err = %v, want ErrStalled", err)
	}
	if d := time.Since(start); d > 10*time.Second {
		t.Errorf("took %v", d)
	}
	if left := workDirs(t, filepath.Dir(c.Executable)); len(left) != 0 {
		t.Errorf("work folders left: %v", left)
	}
	if err := c.Apply(); !errors.Is(err, ErrNoDownload) {
		t.Errorf("Apply err = %v, want ErrNoDownload", err)
	}
}

// While a download runs, Check answers and a second Download is refused;
// Cancel stops it with ErrCanceled (GR-54).
func TestCancelDownload(t *testing.T) {
	ts, sent := blockingGitHub(t)
	c := newTestClient(t, ts, "1.1.0", version.EditionFull, "linux", "amd64")
	c.StallTimeout = time.Hour
	if _, err := c.Check(context.Background()); err != nil {
		t.Fatal(err)
	}
	if c.Cancel() {
		t.Error("Cancel with no download said it stopped one")
	}
	errc := make(chan error, 1)
	go func() { errc <- c.Download(context.Background(), nil) }()
	<-sent
	checked := make(chan error, 1)
	go func() {
		_, err := c.Check(context.Background())
		checked <- err
	}()
	select {
	case err := <-checked:
		if err != nil {
			t.Errorf("Check: %v", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("Check waited for the download")
	}
	if err := c.Download(context.Background(), nil); !errors.Is(err, ErrBusy) {
		t.Errorf("second Download err = %v, want ErrBusy", err)
	}
	if !c.Cancel() {
		t.Error("Cancel found no download")
	}
	select {
	case err := <-errc:
		if !errors.Is(err, ErrCanceled) {
			t.Errorf("err = %v, want ErrCanceled", err)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("Cancel did not stop the download")
	}
	if left := workDirs(t, filepath.Dir(c.Executable)); len(left) != 0 {
		t.Errorf("work folders left: %v", left)
	}
}

// At start the app removes the old install the helper kept and work
// folders older than a day (GR-58). Younger ones may belong to another
// running copy; other folders are not ours.
func TestCleanLeftovers(t *testing.T) {
	ts := httptest.NewServer(http.NotFoundHandler())
	t.Cleanup(ts.Close)
	c := newTestClient(t, ts, "1.1.0", version.EditionFull, "linux", "amd64")
	c.TempDir = t.TempDir()
	dir := filepath.Dir(c.Executable)
	now := time.Now()
	old := now.Add(-25 * time.Hour)
	mk := func(p string, mtime time.Time) {
		if err := os.MkdirAll(filepath.Join(p, "sub"), 0o700); err != nil {
			t.Fatal(err)
		}
		if err := os.Chtimes(p, mtime, mtime); err != nil {
			t.Fatal(err)
		}
	}
	gone := []string{
		c.Executable + ".FourSouls-old",
		filepath.Join(dir, ".FourSouls-update-1"),
		filepath.Join(c.TempDir, "FourSouls-update-2"), // before 35.14
		filepath.Join(c.TempDir, ".FourSouls-update-3"),
	}
	kept := []string{
		filepath.Join(dir, ".FourSouls-update-4"), // young: another copy's
		filepath.Join(c.TempDir, "Other-update-5"),
		filepath.Join(dir, "FourSouls-saves"),
	}
	for _, p := range gone {
		mk(p, old)
	}
	mk(kept[0], now)
	mk(kept[1], old)
	mk(kept[2], old)
	if err := c.CleanLeftovers(now); err != nil {
		t.Fatal(err)
	}
	for _, p := range gone {
		if _, err := os.Lstat(p); !errors.Is(err, os.ErrNotExist) {
			t.Errorf("%s left: %v", p, err)
		}
	}
	for _, p := range append(kept, c.Executable) {
		if _, err := os.Lstat(p); err != nil {
			t.Errorf("%s removed: %v", p, err)
		}
	}
}
