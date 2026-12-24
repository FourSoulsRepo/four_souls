package record

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"
)

// gzipped is plain packed as one gzip part, as a record file is.
func gzipped(plain []byte) []byte {
	var buf bytes.Buffer
	w := gzip.NewWriter(&buf)
	_, _ = w.Write(plain) //nolint:errcheck // a bytes.Buffer
	_ = w.Close()         //nolint:errcheck // a bytes.Buffer
	return buf.Bytes()
}

// FuzzRead: any record file, packed or not, reads or fails; neither
// Read nor ReadBrief panics, nor Live on what they return (GR-73). A
// record that reads keeps its promises: Live is in step order, and
// leaves out only steps a rollback reached back to.
func FuzzRead(f *testing.F) {
	f.Add([]byte(`{"kind":"header","format":2}` + "\n" + `{"kind":"step","n":1}` + "\n" + `{"kind":"rollback","n":3,"to":1}` + "\n" + `{"kind":"end"}` + "\n"))
	f.Add([]byte(`{"kind":"header","format":99}` + "\n"))
	f.Add([]byte(`{"kind":"header","format":2}` + "\n" + `{"kind":"step","n":-5,`))
	f.Add([]byte(`{"kind":"header","format":2}` + "\n" + `{"kind":"step","n":2}` + "\n" + `{"kind":"resume"}` + "\n" + `{"kind":"step","n":1}` + "\n"))
	// GR-78: a hand-edited duplicate key; see TestBriefTrustsTheEncoder.
	f.Add([]byte(`{"kind":"header","format":2}` + "\n" + `{"kind":"step","n":0,"n":1}` + "\n"))
	f.Fuzz(func(t *testing.T, plain []byte) {
		for _, data := range [][]byte{gzipped(plain), plain} {
			for _, brief := range []bool{false, true} {
				rec, err := read(bytes.NewReader(data), brief)
				if rec == nil {
					continue
				}
				live := rec.Live()
				if err == nil {
					checkLive(t, rec, live)
				}
			}
		}
	})
}

// checkLive: the live steps come in record order; a step is left out
// only when a rollback after it reached back to it (ADR 020, item 9).
func checkLive(t *testing.T, rec *Record, live []Step) {
	t.Helper()
	if len(live) > len(rec.Steps) {
		t.Fatalf("%d live steps of %d", len(live), len(rec.Steps))
	}
	j := 0
	for i, s := range rec.Steps {
		if j < len(live) && live[j].N == s.N && bytes.Equal(live[j].Intent, s.Intent) {
			j++
			continue
		}
		// Only a rollback that reaches back to a step drops it. In a
		// file out of order the rollback may come before it.
		undone := slices.ContainsFunc(rec.Rollbacks, func(b Rollback) bool { return b.To <= s.N })
		if !undone {
			t.Fatalf("step %d (n %d) left out of Live, no rollback undid it", i, s.N)
		}
	}
	if j != len(live) {
		t.Fatalf("Live has %d steps not in the record's order", len(live)-j)
	}
}

// FuzzWrittenRecord: a record the Writer writes, with steps, rollbacks,
// flushes and a resume part, reads back the same through Read and
// ReadBrief; its Live steps are those the model keeps; and a copy cut
// anywhere reads a prefix of its steps (GR-30). ops: per byte, the low
// two bits: 0 and 1 a step, 2 a rollback (b>>2)%6 steps back, 3 a flush
// or, with bit 7, a stop and an Append (a save and a load).
func FuzzWrittenRecord(f *testing.F) {
	f.Add([]byte{0, 0, 1, 2, 0, 3, 0x83, 1, 6, 0}, uint16(100))
	f.Add([]byte{0, 0x83, 0x83, 2, 3}, uint16(0))
	f.Add([]byte{1, 1, 1, 1, 22, 0, 0, 3, 10}, uint16(65535))
	f.Fuzz(func(t *testing.T, ops []byte, cut uint16) {
		if len(ops) > 200 {
			return
		}
		path := filepath.Join(t.TempDir(), "g1"+Ext)
		w, err := Create(path, header())
		if err != nil {
			t.Fatal(err)
		}
		n := 0             // the record's last number, steps and rollbacks
		var model []int    // the live steps' numbers
		var steps []int    // every step's number
		var backs [][2]int // each rollback's number and its to
		for _, op := range ops {
			switch op & 3 {
			case 0, 1:
				n++
				if err = w.Step(map[string]int{"op": int(op)}, []int{n}, json.RawMessage(`{"n":1}`), uint64(n)); err != nil { //nolint:gosec // n is small
					t.Fatal(err)
				}
				model = append(model, n)
				steps = append(steps, n)
			case 2:
				to := max(1, n-int(op>>2)%6)
				n++
				if err = w.Rollback(to, 0, 0); err != nil {
					t.Fatal(err)
				}
				model = slices.DeleteFunc(model, func(s int) bool { return s >= to })
				backs = append(backs, [2]int{n, to})
			case 3:
				if op&0x80 == 0 {
					if err = w.Flush(); err != nil {
						t.Fatal(err)
					}
					continue
				}
				if err = w.Stop(); err != nil {
					t.Fatal(err)
				}
				if w, err = Append(path, n, time.Unix(0, 0)); err != nil {
					t.Fatal(err)
				}
			}
		}
		if err = w.Close(End{Finished: true}); err != nil {
			t.Fatal(err)
		}
		data, err := os.ReadFile(path) //nolint:gosec // the test's own file
		if err != nil {
			t.Fatal(err)
		}
		full, err := Read(bytes.NewReader(data))
		if err != nil {
			t.Fatalf("Read: %v", err)
		}
		brief, err := ReadBrief(bytes.NewReader(data))
		if err != nil {
			t.Fatalf("ReadBrief: %v", err)
		}
		if got := numbers(full.Steps); !slices.Equal(got, steps) {
			t.Fatalf("Read steps %v, wrote %v", got, steps)
		}
		if got := numbers(brief.Steps); !slices.Equal(got, steps) {
			t.Fatalf("ReadBrief steps %v, wrote %v", got, steps)
		}
		var gotBacks [][2]int
		for _, b := range full.Rollbacks {
			gotBacks = append(gotBacks, [2]int{b.N, b.To})
		}
		if !slices.Equal(gotBacks, backs) || len(brief.Rollbacks) != len(backs) {
			t.Fatalf("rollbacks %v (brief %d), wrote %v", gotBacks, len(brief.Rollbacks), backs)
		}
		if full.End == nil || !full.End.Finished || brief.End == nil {
			t.Fatalf("end %v, brief end %v", full.End, brief.End)
		}
		if got := numbers(full.Live()); !slices.Equal(got, model) {
			t.Fatalf("Live %v, want %v", got, model)
		}
		if got := numbers(brief.Live()); !slices.Equal(got, model) {
			t.Fatalf("brief Live %v, want %v", got, model)
		}
		// A copy cut at any byte (a crash mid-write) reads only whole
		// steps, in order: a prefix of the steps.
		cutAt := int(cut) % (len(data) + 1)
		if rec, _ := Read(bytes.NewReader(data[:cutAt])); rec != nil { //nolint:errcheck // a cut file may fail
			if got := numbers(rec.Steps); !slices.Equal(got, steps[:min(len(got), len(steps))]) || len(got) > len(steps) {
				t.Fatalf("cut at %d of %d: steps %v, not a prefix of %v", cutAt, len(data), got, steps)
			}
		}
	})
}

// numbers is the N of each step.
func numbers(steps []Step) []int {
	out := []int{}
	for _, s := range steps {
		out = append(out, s.N)
	}
	return out
}

// TestBriefTrustsTheEncoder: ReadBrief takes a step's N from where the
// encoder writes it (stepStart), without decoding the line, so a list
// of records stays fast. Only the Writer's lines are promised to read
// the same in both (FuzzWrittenRecord). A hand-edited line with a
// second "n" reads its first in ReadBrief and its last in Read, as
// encoding/json keeps the last (GR-78): accepted, as no writer makes
// such a line.
func TestBriefTrustsTheEncoder(t *testing.T) {
	data := gzipped([]byte(`{"kind":"header","format":2}` + "\n" + `{"kind":"step","n":0,"n":1}` + "\n"))
	full, err := Read(bytes.NewReader(data))
	if err != nil {
		t.Fatal(err)
	}
	brief, err := ReadBrief(bytes.NewReader(data))
	if err != nil {
		t.Fatal(err)
	}
	if full.Steps[0].N != 1 || brief.Steps[0].N != 0 {
		t.Errorf("Read n %d (want the last, 1), ReadBrief n %d (want the first, 0)", full.Steps[0].N, brief.Steps[0].N)
	}
}
