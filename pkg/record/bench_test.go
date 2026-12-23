package record

import (
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"testing"
	"time"
)

// realRecord is one real game's record: a 4-player load-test game of
// 248 steps, written by the encoder before GR-38 (35.10).
const realRecord = "testdata/real.fsrec"

// realSteps reads the steps of the real record.
func realSteps(tb testing.TB) []Step {
	tb.Helper()
	rec, err := ReadFile(realRecord)
	if err != nil {
		tb.Fatal(err)
	}
	if len(rec.Steps) == 0 {
		tb.Fatal("no steps in the real record")
	}
	return rec.Steps
}

// benchPace is how many steps a busy table makes a second, as in the
// 35.1 probe (GR-39): about 5.
const benchPace = 5

// BenchmarkWriterStep is what a record costs a room for each step:
// Step, the writer goroutine's line and its share of the flushes, at
// benchPace steps a second. Run it with -cpu 1: all of it is then CPU
// the room's server spends. file_B/step is the compressed size.
func BenchmarkWriterStep(b *testing.B) {
	steps := realSteps(b)
	perFlush := max(1, int(benchPace*flushEvery/time.Second))
	path := filepath.Join(b.TempDir(), "g"+Ext)
	w, err := Create(path, header())
	if err != nil {
		b.Fatal(err)
	}
	b.ReportAllocs()
	b.ResetTimer()
	for i := range b.N {
		s := steps[i%len(steps)]
		if serr := w.Step(s.Intent, s.Events, s.View, s.Checksum); serr != nil {
			b.Fatal(serr)
		}
		if (i+1)%perFlush == 0 {
			if ferr := w.Flush(); ferr != nil {
				b.Fatal(ferr)
			}
		}
	}
	if err = w.Stop(); err != nil {
		b.Fatal(err)
	}
	b.StopTimer()
	info, err := os.Stat(path)
	if err != nil {
		b.Fatal(err)
	}
	b.ReportMetric(float64(info.Size())/float64(b.N), "file_B/step")
}

// BenchmarkStepLine is the writer goroutine's work for one step line,
// without compression.
func BenchmarkStepLine(b *testing.B) {
	steps := realSteps(b)
	w := &Writer{gz: newStream(io.Discard)}
	w.enc = json.NewEncoder(w.gz)
	b.ReportAllocs()
	b.ResetTimer()
	for i := range b.N {
		if err := w.write(steps[i%len(steps)]); err != nil {
			b.Fatal(err)
		}
		w.gz.buf = w.gz.buf[:0]
	}
}
