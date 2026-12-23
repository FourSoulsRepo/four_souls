package record

import (
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// crashCopy copies the record as a crash leaves it on disk: the last
// gzip part has no end.
func crashCopy(t *testing.T, path string) string {
	t.Helper()
	data, err := os.ReadFile(path) //nolint:gosec // the test's own file
	if err != nil {
		t.Fatal(err)
	}
	out := filepath.Join(t.TempDir(), "crashed"+Ext)
	if err := os.WriteFile(out, data, 0o600); err != nil { //nolint:gosec // the test's own folder
		t.Fatal(err)
	}
	return out
}

// TestCutAfterCrash: a server checkpoints a game at a mark, plays on,
// and crashes. The next server cuts the record at the mark and appends:
// the record reads whole, with the steps after the mark gone (GR-27,
// GR-28). Their game was lost with the crash; the game goes on from
// the checkpoint, at the mark's step.
func TestCutAfterCrash(t *testing.T) {
	path := filepath.Join(t.TempDir(), "g5"+Ext)
	w, err := Create(path, header())
	if err != nil {
		t.Fatal(err)
	}
	for i := range 2 {
		if serr := w.Step(i, nil, nil, 1); serr != nil {
			t.Fatal(serr)
		}
	}
	mark, err := w.Mark()
	if err != nil {
		t.Fatal(err)
	}
	for i := range 2 {
		if serr := w.Step(10+i, nil, nil, 1); serr != nil {
			t.Fatal(serr)
		}
	}
	if ferr := w.Flush(); ferr != nil {
		t.Fatal(ferr)
	}
	crashed := crashCopy(t, path)
	if serr := w.Stop(); serr != nil {
		t.Fatal(serr)
	}

	if cerr := Cut(crashed, mark); cerr != nil {
		t.Fatal(cerr)
	}
	w, err = Append(crashed, 2, time.Date(2026, 12, 23, 0, 0, 0, 0, time.UTC))
	if err != nil {
		t.Fatal(err)
	}
	if serr := w.Step(2, nil, nil, 7); serr != nil {
		t.Fatal(serr)
	}
	if cerr := w.Close(End{Finished: true}); cerr != nil {
		t.Fatal(cerr)
	}
	rec, err := ReadFile(crashed)
	if err != nil {
		t.Fatal(err)
	}
	// Steps 1 and 2 before the mark, then the resumed step 3.
	if len(rec.Steps) != 3 || rec.Steps[2].N != 3 || string(rec.Steps[2].Intent) != "2" || rec.Resumes != 1 || rec.End == nil {
		t.Errorf("steps %d, resumes %d, end %+v; want 3 steps (last intent 2), 1 resume, an end", len(rec.Steps), rec.Resumes, rec.End)
	}
}

// TestAppendAfterCrashWithoutCut is why Cut exists: a part with no end,
// then a new part, reads as broken (GR-28).
func TestAppendAfterCrashWithoutCut(t *testing.T) {
	path := filepath.Join(t.TempDir(), "g6"+Ext)
	w, err := Create(path, header())
	if err != nil {
		t.Fatal(err)
	}
	if serr := w.Step(0, nil, nil, 1); serr != nil {
		t.Fatal(serr)
	}
	if ferr := w.Flush(); ferr != nil {
		t.Fatal(ferr)
	}
	crashed := crashCopy(t, path)
	if serr := w.Stop(); serr != nil {
		t.Fatal(serr)
	}
	w, err = Append(crashed, 1, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if cerr := w.Close(End{}); cerr != nil {
		t.Fatal(cerr)
	}
	if _, err := ReadFile(crashed); err == nil {
		t.Error("a part with no end, then another part, read without an error")
	}
}

// TestCutShort: a file shorter than its mark (the disk never got the
// bytes) is not grown with zeros.
func TestCutShort(t *testing.T) {
	path := filepath.Join(t.TempDir(), "g7"+Ext)
	w, err := Create(path, header())
	if err != nil {
		t.Fatal(err)
	}
	mark, err := w.Mark()
	if err != nil {
		t.Fatal(err)
	}
	if serr := w.Stop(); serr != nil {
		t.Fatal(serr)
	}
	if terr := os.Truncate(path, mark.Size-1); terr != nil {
		t.Fatal(terr)
	}
	if err := Cut(path, Mark{Size: mark.Size, CRC: mark.CRC, Len: mark.Len}); !errors.Is(err, ErrShort) {
		t.Errorf("Cut of a short file: %v; want ErrShort", err)
	}
	if info, err := os.Stat(path); err != nil || info.Size() != mark.Size-1 {
		t.Errorf("the short file changed size: %v", err)
	}
}
