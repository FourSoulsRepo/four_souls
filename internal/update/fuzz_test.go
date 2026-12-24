package update

import (
	"archive/tar"
	"archive/zip"
	"bytes"
	"compress/gzip"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// FuzzParseVersion: a version that parses prints back to the same
// numbers, and Newer is never true both ways (GR-73).
func FuzzParseVersion(f *testing.F) {
	for _, s := range []string{"1.2.3", "v0.0.1-rc.1", " v10.20.30+x ", "1.2", "1..3", "01.2.3", "99999999999999999999.0.0", "-1.2.3", "dev"} {
		f.Add(s, "1.2.3")
	}
	f.Fuzz(func(t *testing.T, a, b string) {
		v, ok := parseVersion(a)
		if ok {
			again, ok2 := parseVersion(fmt.Sprintf("%d.%d.%d", v.Major, v.Minor, v.Patch))
			if !ok2 || again.Compare(v) != 0 || v.Major < 0 || v.Minor < 0 || v.Patch < 0 {
				t.Errorf("parseVersion(%q) = %v; its print reads %v, %v", a, v, again, ok2)
			}
		}
		if Newer(a, b) && Newer(b, a) {
			t.Errorf("%q and %q are each newer than the other", a, b)
		}
		if Newer(a, a) {
			t.Errorf("%q is newer than itself", a)
		}
	})
}

// FuzzChecksumFor: a hash found is 64 lowercase hex digits from a line
// that names exactly that file (GR-73).
func FuzzChecksumFor(f *testing.F) {
	a := strings.Repeat("a", 64)
	f.Add(a+"  four-souls-1.2.0-windows-amd64.zip\n", "four-souls-1.2.0-windows-amd64.zip")
	f.Add(strings.ToUpper(a)+" *x.zip\n"+a+"  x.zip", "x.zip")
	f.Add("zz  x.zip\n", "x.zip")
	f.Add(a+"  x.zip extra\n", "x.zip")
	f.Fuzz(func(t *testing.T, sums, name string) {
		sum, err := checksumFor(sums, name)
		if err != nil {
			return
		}
		if len(sum) != 64 || strings.Trim(sum, "0123456789abcdef") != "" {
			t.Errorf("hash %q", sum)
		}
		named := false
		for line := range strings.SplitSeq(sums, "\n") {
			fields := strings.Fields(line)
			if len(fields) == 2 && strings.TrimPrefix(fields[1], "*") == name && strings.EqualFold(fields[0], sum) {
				named = true
			}
		}
		if !named {
			t.Errorf("hash %q for %q: no line names that file with it", sum, name)
		}
	})
}

// fuzzEntries reads archive entries from fuzz text: one per line, "d"
// a folder, "l" a link, "f" a file, then the name, a NUL, the link's
// target or the file's body.
func fuzzEntries(text string) []entry {
	var out []entry
	for line := range strings.SplitSeq(text, "\n") {
		if line == "" {
			continue
		}
		name, rest, _ := strings.Cut(line[1:], "\x00")
		switch line[0] {
		case 'd':
			out = append(out, entry{name: name, dir: true})
		case 'l':
			out = append(out, entry{name: name, link: rest})
		default:
			out = append(out, entry{name: name, body: rest})
		}
	}
	return out
}

// tarGzOf and zipOf pack entries; false when the format cannot hold
// them (e.g. a name too long).
func tarGzOf(entries []entry) ([]byte, bool) {
	var buf bytes.Buffer
	gz := gzip.NewWriter(&buf)
	tw := tar.NewWriter(gz)
	for _, e := range entries {
		h := &tar.Header{Name: e.name, Mode: 0o755, Typeflag: tar.TypeReg, Size: int64(len(e.body))}
		switch {
		case e.dir:
			h.Typeflag, h.Size = tar.TypeDir, 0
		case e.link != "":
			h.Typeflag, h.Linkname, h.Size = tar.TypeSymlink, e.link, 0
		}
		if tw.WriteHeader(h) != nil {
			return nil, false
		}
		if _, err := tw.Write([]byte(e.body)); h.Size > 0 && err != nil {
			return nil, false
		}
	}
	if tw.Close() != nil || gz.Close() != nil {
		return nil, false
	}
	return buf.Bytes(), true
}

func zipOf(entries []entry) ([]byte, bool) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for _, e := range entries {
		h := &zip.FileHeader{Name: e.name, Method: zip.Store}
		body := e.body
		switch {
		case e.dir:
			h.SetMode(fs.ModeDir | 0o755)
			body = ""
		case e.link != "":
			h.SetMode(fs.ModeSymlink | 0o777)
			body = e.link
		default:
			h.SetMode(0o755)
		}
		w, err := zw.CreateHeader(h)
		if err != nil {
			return nil, false
		}
		if _, err := w.Write([]byte(body)); err != nil {
			return nil, false
		}
	}
	if zw.Close() != nil {
		return nil, false
	}
	return buf.Bytes(), true
}

// FuzzUnpack: whatever an archive holds, unpack writes nothing outside
// its folder, and no link it leaves leads outside, also when it refuses
// the archive halfway (GR-57, GR-73).
func FuzzUnpack(f *testing.F) {
	f.Add("dd/\nld/s\x00..\nlx\x00D/s/..\nfFourSouls\x00app")
	f.Add("fa/../../x\x00evil\nfFourSouls\x00app")
	f.Add("la\x00b\nlb\x00a\nfa/c\x00x")
	f.Add("lup\x00..\nfup/x\x00y")
	f.Add("ld\x00.\nld2\x00d/d/d/..\nf/abs\x00x\nfC:\\x\x00y\nl\\\\host\\s\x00z")
	f.Add("dFourSouls.app/\nfFourSouls.app/Contents/MacOS/FourSouls\x00m")
	f.Fuzz(func(t *testing.T, text string) {
		entries := fuzzEntries(text)
		if len(entries) > 20 {
			return
		}
		for _, pack := range []struct {
			ext string
			of  func([]entry) ([]byte, bool)
		}{{".tar.gz", tarGzOf}, {".zip", zipOf}} {
			data, ok := pack.of(entries)
			if !ok {
				continue
			}
			dir := t.TempDir()
			archive := filepath.Join(dir, "a"+pack.ext)
			if err := os.WriteFile(archive, data, 0o600); err != nil {
				t.Fatal(err)
			}
			dest := filepath.Join(dir, "out", "dest")
			_, _ = unpack(archive, dest, "FourSouls", "linux") //nolint:errcheck // only what it leaves matters
			checkInside(t, dir, dest, archive)
		}
	})
}

// checkInside: dir holds only archive and dest's folders; every link
// under dest stays under dest, as written and as the disk resolves it.
func checkInside(t *testing.T, dir, dest, archive string) {
	t.Helper()
	root, err := filepath.EvalSymlinks(dir)
	if err != nil {
		t.Fatal(err)
	}
	realDest := filepath.Join(root, "out", "dest")
	err = filepath.WalkDir(dir, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if p == dir || p == archive || p == filepath.Join(dir, "out") || p == dest {
			return nil
		}
		rel, err := filepath.Rel(dest, p)
		if err != nil {
			return err //nolint:wrapcheck // the test fails on it
		}
		if !filepath.IsLocal(rel) {
			t.Errorf("%s written outside the folder", p)
			return nil
		}
		if d.Type()&fs.ModeSymlink == 0 {
			return nil
		}
		target, err := os.Readlink(p)
		if err != nil {
			return err //nolint:wrapcheck // the test fails on it
		}
		if r, err := filepath.Rel(dest, filepath.Join(filepath.Dir(p), target)); err != nil || filepath.IsAbs(target) || !filepath.IsLocal(r) && r != "." {
			t.Errorf("link %s -> %s points outside", rel, target)
		}
		if to, err := filepath.EvalSymlinks(p); err == nil {
			if r, err := filepath.Rel(realDest, to); err != nil || !filepath.IsLocal(r) && r != "." {
				t.Errorf("link %s -> %s leads to %s, outside", rel, target, to)
			}
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
}
