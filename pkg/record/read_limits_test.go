package record

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"errors"
	"io"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// readers are Read and ReadBrief: every check holds for both.
var readers = map[string]func(io.Reader) (*Record, error){"read": Read, "brief": ReadBrief}

// plainRecord is a record's unpacked lines: a header and n steps.
func plainRecord(t *testing.T, n int) []byte {
	t.Helper()
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	h := header()
	h.Kind, h.Format = "header", Format
	if err := enc.Encode(h); err != nil {
		t.Fatal(err)
	}
	for i := 1; i <= n; i++ {
		if err := enc.Encode(Step{Kind: "step", N: i, Intent: json.RawMessage(`{"kind":"pass"}`), Events: json.RawMessage(`[]`), Checksum: 7, View: json.RawMessage(`{"n":1}`)}); err != nil {
			t.Fatal(err)
		}
	}
	return buf.Bytes()
}

// packed gzips plain; closed false leaves the part open, as a crash
// after a flush does.
func packed(t *testing.T, plain []byte, closed bool) []byte {
	t.Helper()
	var buf bytes.Buffer
	gz := gzip.NewWriter(&buf)
	if _, err := gz.Write(plain); err != nil {
		t.Fatal(err)
	}
	var err error
	if closed {
		err = gz.Close()
	} else {
		err = gz.Flush()
	}
	if err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}

// TestCutMidLine: a record cut inside a line keeps every step before
// the cut, as a cut at a line's end does (GR-30). Three whole steps,
// then half of the fourth: three steps read, with no error.
func TestCutMidLine(t *testing.T) {
	plain := plainRecord(t, 4)
	last := bytes.LastIndexByte(plain[:len(plain)-1], '\n') + 1 // where step 4 starts
	half := plain[:last+(len(plain)-last)/2]
	for _, closed := range []bool{false, true} {
		for name, read := range readers {
			rec, err := read(bytes.NewReader(packed(t, half, closed)))
			if err != nil || len(rec.Steps) != 3 || rec.Steps[2].N != 3 {
				t.Errorf("%s, part closed %v: %v, %+v; want steps 1 to 3", name, closed, err, rec)
			}
		}
	}
}

// TestCutRecordFile is the 35.1 probe: a record of 50 steps cut at half
// its bytes reads up to the cut, with no error (GR-30).
func TestCutRecordFile(t *testing.T) {
	path := filepath.Join(t.TempDir(), "g2"+Ext)
	w, err := Create(path, header())
	if err != nil {
		t.Fatal(err)
	}
	for i := range 50 {
		if serr := w.Step(map[string]int{"i": i}, []int{}, nil, 1); serr != nil {
			t.Fatal(serr)
		}
	}
	if cerr := w.Close(End{Finished: true}); cerr != nil {
		t.Fatal(cerr)
	}
	data, err := os.ReadFile(path) //nolint:gosec // the test's own file
	if err != nil {
		t.Fatal(err)
	}
	for name, read := range readers {
		rec, err := read(bytes.NewReader(data[:len(data)/2]))
		if err != nil || len(rec.Steps) >= 50 || rec.End != nil {
			t.Fatalf("%s: %v, %+v; want the steps before the cut and no end", name, err, rec)
		}
		for i, s := range rec.Steps {
			if s.N != i+1 {
				t.Errorf("%s: step %d is numbered %d", name, i+1, s.N)
			}
		}
	}
}

// lowerCaps sets the reader's caps for one test.
func lowerCaps(t *testing.T, steps int, bytes int64) {
	t.Helper()
	oldSteps, oldBytes := maxSteps, maxBytes
	maxSteps, maxBytes = steps, bytes
	t.Cleanup(func() { maxSteps, maxBytes = oldSteps, oldBytes })
}

// TestStepCap: a record with more step and rollback lines than
// maxSteps is refused as ErrTooLarge, an ErrFormat; one at the cap
// reads (GR-14).
func TestStepCap(t *testing.T) {
	lowerCaps(t, 5, maxBytes)
	for name, read := range readers {
		if rec, err := read(bytes.NewReader(packed(t, plainRecord(t, 5), true))); err != nil || len(rec.Steps) != 5 {
			t.Errorf("%s: 5 steps at a cap of 5: %v", name, err)
		}
		_, err := read(bytes.NewReader(packed(t, plainRecord(t, 6), true)))
		if !errors.Is(err, ErrTooLarge) || !errors.Is(err, ErrFormat) {
			t.Errorf("%s: 6 steps at a cap of 5: %v; want ErrTooLarge", name, err)
		}
		// Rollback lines count too: 4 steps and 2 rollbacks are 6 lines.
		more := plainRecord(t, 4)
		for _, b := range []Rollback{{Kind: "rollback", N: 5, To: 4, Undid: 1}, {Kind: "rollback", N: 6, To: 3, Undid: 1}} {
			line, jerr := json.Marshal(b)
			if jerr != nil {
				t.Fatal(jerr)
			}
			more = append(append(more, line...), '\n')
		}
		if _, err := read(bytes.NewReader(packed(t, more, true))); !errors.Is(err, ErrTooLarge) {
			t.Errorf("%s: 4 steps and 2 rollbacks at a cap of 5: %v; want ErrTooLarge", name, err)
		}
	}
}

// TestByteCap: a record that unpacks to more than maxBytes is refused,
// however small its file: a gzip bomb (GR-14). One of exactly maxBytes
// reads.
func TestByteCap(t *testing.T) {
	plain := plainRecord(t, 3)
	file := packed(t, plain, true)
	for name, read := range readers {
		lowerCaps(t, maxSteps, int64(len(plain)))
		if _, err := read(bytes.NewReader(file)); err != nil {
			t.Errorf("%s: %d bytes at a cap of as many: %v", name, len(plain), err)
		}
		lowerCaps(t, maxSteps, int64(len(plain)-1))
		if _, err := read(bytes.NewReader(file)); !errors.Is(err, ErrTooLarge) {
			t.Errorf("%s: %d bytes at a cap of one less: %v; want ErrTooLarge", name, len(plain), err)
		}
	}
	// A bomb: a header, then a megabyte of lines of no known kind packs
	// to a few kilobytes.
	bomb := append(plainRecord(t, 0), bytes.Repeat([]byte(`{"kind":"x"}`+"\n"), 1<<16)...)
	lowerCaps(t, maxSteps, 64<<10)
	for name, read := range readers {
		if _, err := read(bytes.NewReader(packed(t, bomb, true))); !errors.Is(err, ErrTooLarge) {
			t.Errorf("%s: a bomb: %v; want ErrTooLarge", name, err)
		}
	}
}

// TestCapsFitADay: the caps hold five times a day of the fastest real
// games (e2e games: about 4 steps a second, 400 bytes a step) at the
// default game_hours of 24 (GR-14, the derivation at maxSteps).
func TestCapsFitADay(t *testing.T) {
	const day, steps, size, margin = 24 * time.Hour, 4, 400, 5
	n := int(day.Seconds()) * steps * margin
	if maxSteps < n || maxBytes < int64(n*size) {
		t.Errorf("caps %d steps, %d bytes; want at least %d and %d", maxSteps, maxBytes, n, n*size)
	}
}
