package record

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"fmt"
	"io"
	"math"
	"math/rand/v2"
	"os"
	"path/filepath"
	"runtime"
	"testing"
)

// gameView is a stand-in judge view of about 3 KB, as in a real game
// (ADR 031, item 6.4): mostly the same as the step before.
func gameView(rng *rand.Rand, n int) json.RawMessage {
	var b bytes.Buffer
	fmt.Fprintf(&b, `{"turn":{"number":%d,"player":%d},"players":[`, n/40, n%4)
	for p := range 4 {
		if p > 0 {
			b.WriteByte(',')
		}
		fmt.Fprintf(&b, `{"id":%d,"hp":%d,"cents":%d,"in_play":[`, p, 1+rng.IntN(4), rng.IntN(30))
		for c := range 12 {
			if c > 0 {
				b.WriteByte(',')
			}
			fmt.Fprintf(&b, `{"id":%d,"card":"card_%d","charged":%t,"counters":%d}`, 100*p+c, (p*31+c*7)%97, rng.IntN(5) > 0, rng.IntN(3))
		}
		b.WriteString(`]}`)
	}
	b.WriteString(`]}`)
	return b.Bytes()
}

// writeGame writes steps steps to w, flushing after every one: the
// worst case, a slow game that flushes each step alone.
func writeGame(t *testing.T, w *Writer, steps int) {
	t.Helper()
	rng := rand.New(rand.NewPCG(1, 2)) //nolint:gosec // test data
	for n := range steps {
		if err := w.Step(map[string]int{"player": n % 4, "kind": n % 7}, []map[string]int{{"kind": n % 9}}, gameView(rng, n), uint64(n)); err != nil { //nolint:gosec // n is small
			t.Fatal(err)
		}
		if err := w.Flush(); err != nil {
			t.Fatal(err)
		}
	}
}

// TestWriterHeap: an open record holds far less than a gzip.Writer's
// compressor, about 1 MB (34.18, EV-69): no compressor between flushes,
// only the last primed bytes of lines.
//
// The compressors are shared through a sync.Pool, one per flush that
// runs at the same time: on a loaded machine more flushes overlap, and
// each extra compressor added about 27 KB a record here (136,793 B
// against 131,072 B, 2026-12-23). They are no record's, so liveHeap
// empties the pool first, and takes the least of a few samples (35.18).
func TestWriterHeap(t *testing.T) {
	const rooms = 40
	dir := t.TempDir()
	ws := make([]*Writer, rooms)
	before := liveHeap()
	for i := range ws {
		w, err := Create(filepath.Join(dir, fmt.Sprintf("g%d%s", i, Ext)), header())
		if err != nil {
			t.Fatal(err)
		}
		writeGame(t, w, 30)
		ws[i] = w
	}
	per := (int64(liveHeap()) - int64(before)) / rooms //nolint:gosec // heap sizes fit
	for _, w := range ws {
		if err := w.Stop(); err != nil {
			t.Fatal(err)
		}
	}
	// The primed 16 KB and a waiting line.
	const limit = 128 << 10
	t.Logf("live heap per open record: %d B", per)
	if per > limit {
		t.Errorf("live heap per open record %d B, want at most %d B", per, limit)
	}
}

// liveHeap is the heap in use with the compressor pool empty: two
// collections free what a sync.Pool holds (its victim cache too). The
// least of three samples drops what another goroutine had just made.
func liveHeap() uint64 {
	least := uint64(math.MaxUint64)
	for range 3 {
		runtime.GC()
		runtime.GC()
		var m runtime.MemStats
		runtime.ReadMemStats(&m)
		least = min(least, m.HeapAlloc)
	}
	return least
}

// TestFlushesCompressTogether: matches reach back across flushes, so a
// record flushed after every step is about as small as gzip.Writer
// makes it; the bytes are one gzip part with every line.
func TestFlushesCompressTogether(t *testing.T) {
	path := filepath.Join(t.TempDir(), "g"+Ext)
	w, err := Create(path, header())
	if err != nil {
		t.Fatal(err)
	}
	writeGame(t, w, 300)
	if err = w.Close(End{Finished: true}); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(path) //nolint:gosec // test file
	if err != nil {
		t.Fatal(err)
	}
	gz, err := gzip.NewReader(bytes.NewReader(data))
	if err != nil {
		t.Fatal(err)
	}
	gz.Multistream(false)
	plain, err := io.ReadAll(gz)
	if err != nil {
		t.Fatalf("not one whole gzip part: %v", err)
	}
	if rest, _ := io.ReadAll(gz); len(rest) != 0 { //nolint:errcheck // only the length matters
		t.Errorf("%d bytes after the gzip part", len(rest))
	}
	// The same lines through gzip.Writer, flushed the same way.
	var want bytes.Buffer
	ref := gzip.NewWriter(&want)
	for line := range bytes.Lines(plain) {
		if _, werr := ref.Write(line); werr != nil {
			t.Fatal(werr)
		}
		if ferr := ref.Flush(); ferr != nil {
			t.Fatal(ferr)
		}
	}
	if cerr := ref.Close(); cerr != nil {
		t.Fatal(cerr)
	}
	t.Logf("%d steps: %d B; gzip.Writer %d B; plain %d B", 300, len(data), want.Len(), len(plain))
	if len(data) > want.Len()*11/10 {
		t.Errorf("record %d B, gzip.Writer %d B: matches do not reach across flushes", len(data), want.Len())
	}
	rec, err := Read(bytes.NewReader(data))
	if err != nil || len(rec.Steps) != 300 || rec.End == nil {
		t.Fatalf("read %v; err %v", rec, err)
	}
}

// TestCrashMidFlush: a server killed while it writes a flush leaves the
// file cut inside it. Read keeps every line before the cut; a line cut
// in two is an error, as with gzip.Writer (ADR 007, Negative 2). Cut
// between flushes, the record reads with no error (RP-08).
func TestCrashMidFlush(t *testing.T) {
	path := filepath.Join(t.TempDir(), "g"+Ext)
	w, err := Create(path, header())
	if err != nil {
		t.Fatal(err)
	}
	defer w.Stop() //nolint:errcheck // the test ends here
	writeGame(t, w, 10)
	flushed, err := os.ReadFile(path) //nolint:gosec // test file
	if err != nil {
		t.Fatal(err)
	}
	writeGame(t, w, 10)
	data, err := os.ReadFile(path) //nolint:gosec // test file
	if err != nil {
		t.Fatal(err)
	}
	for cut := len(flushed); cut < len(data); cut += 37 {
		rec, err := Read(bytes.NewReader(data[:cut]))
		if cut == len(flushed) && err != nil {
			t.Fatalf("cut after a flush: %v", err)
		}
		if rec == nil || len(rec.Steps) < 10 || rec.End != nil {
			t.Fatalf("cut at %d: %+v; want at least 10 steps, no end", cut, rec)
		}
	}
}

// failAfter takes n writes, then fails every one.
type failAfter struct {
	n      int
	writes int
}

func (f *failAfter) Write(p []byte) (int, error) {
	f.writes++
	if f.writes > f.n {
		return 0, os.ErrClosed
	}
	return len(p), nil
}

// TestStreamStopsAfterError: after a failed write a stream writes
// nothing more, not even its trailer, as gzip.Writer.
func TestStreamStopsAfterError(t *testing.T) {
	out := &failAfter{n: 1}
	s := newStream(out)
	for range 3 {
		if _, err := s.Write([]byte("{}\n")); err != nil {
			t.Fatal(err)
		}
		_ = s.Flush() //nolint:errcheck // Close reports it
	}
	if err := s.Close(); err == nil {
		t.Error("Close after a failed write gave no error")
	}
	if out.writes != 2 {
		t.Errorf("%d writes, want 2: one taken, one failed", out.writes)
	}
}
