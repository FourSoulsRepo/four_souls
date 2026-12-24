package record

import (
	"path/filepath"
	"testing"
	"time"
)

// writeSteps queues n steps on w.
func writeSteps(t *testing.T, w *Writer, n int) {
	t.Helper()
	for range n {
		if err := w.Step(map[string]int{"k": 1}, nil, nil, 7); err != nil {
			t.Fatal(err)
		}
	}
}

// TestStopWritesEveryLine: a graceful stop writes every batched line (18.17).
func TestStopWritesEveryLine(t *testing.T) {
	path := filepath.Join(t.TempDir(), "g.fsrec")
	w, err := Create(path, header())
	if err != nil {
		t.Fatal(err)
	}
	writeSteps(t, w, 500)
	if err = w.Stop(); err != nil {
		t.Fatal(err)
	}
	rec, err := ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if len(rec.Steps) != 500 {
		t.Errorf("read %d steps after Stop, want 500", len(rec.Steps))
	}
}

// TestFlushMakesLinesReadable: Flush puts the queued lines in the file
// while the record is still open.
func TestFlushMakesLinesReadable(t *testing.T) {
	path := filepath.Join(t.TempDir(), "g.fsrec")
	w, err := Create(path, header())
	if err != nil {
		t.Fatal(err)
	}
	defer w.Stop() //nolint:errcheck // the test ends here
	writeSteps(t, w, 3)
	if err = w.Flush(); err != nil {
		t.Fatal(err)
	}
	rec, err := ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if len(rec.Steps) != 3 {
		t.Errorf("read %d steps after Flush, want 3", len(rec.Steps))
	}
}

// setFlushEvery lowers flushEvery for one test.
func setFlushEvery(t *testing.T, d time.Duration) {
	t.Helper()
	old := flushEvery
	flushEvery = d
	t.Cleanup(func() { flushEvery = old })
}

// TestTickFlushes: lines wait at most flushEvery before they are in the
// file, without a Flush or a stop.
func TestTickFlushes(t *testing.T) {
	setFlushEvery(t, 300*time.Millisecond)
	path := filepath.Join(t.TempDir(), "g.fsrec")
	w, err := Create(path, header())
	if err != nil {
		t.Fatal(err)
	}
	defer w.Stop() //nolint:errcheck // the test ends here
	writeSteps(t, w, 3)
	time.Sleep(flushEvery + 500*time.Millisecond)
	rec, err := ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if len(rec.Steps) != 3 {
		t.Errorf("read %d steps after a tick, want 3", len(rec.Steps))
	}
}

// TestFlushEveryFiveSeconds: owner answer 8 (GR-39).
func TestFlushEveryFiveSeconds(t *testing.T) {
	if flushEvery != 5*time.Second || flushSize != 64<<10 {
		t.Errorf("flush every %v or %d B, want 5s or 64 KB (owner answer 8)", flushEvery, flushSize)
	}
}

// TestSizeFlushes: once 64 KB of lines wait they are in the file at
// once, long before flushEvery (owner answer 8, GR-51).
func TestSizeFlushes(t *testing.T) {
	setFlushEvery(t, time.Hour)
	path := filepath.Join(t.TempDir(), "g.fsrec")
	w, err := Create(path, header())
	if err != nil {
		t.Fatal(err)
	}
	defer w.Stop() //nolint:errcheck // the test ends here
	steps := realSteps(t)
	queued, size := 0, 0
	for _, s := range steps {
		if err := w.Step(s.Intent, s.Events, s.View, s.Checksum); err != nil {
			t.Fatal(err)
		}
		queued++
		size += len(s.Intent) + len(s.Events) + len(s.View) // less than the line
		if size >= flushSize {
			break
		}
	}
	if size < flushSize {
		t.Fatal("the real record is shorter than flushSize")
	}
	deadline := time.Now().Add(5 * time.Second)
	for {
		rec, err := ReadFile(path)
		if err != nil {
			t.Fatal(err)
		}
		if len(rec.Steps) >= queued {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("read %d steps with %d B waiting, want %d", len(rec.Steps), size, queued)
		}
		time.Sleep(20 * time.Millisecond)
	}
}
