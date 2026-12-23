package record

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"io"
	"os"
	"strings"
	"testing"
)

// encoderLine is the step line as the writer made it before GR-38:
// json.Encoder with its defaults. ok is false when it fails.
func encoderLine(s Step) ([]byte, bool) {
	var b bytes.Buffer
	if err := json.NewEncoder(&b).Encode(s); err != nil {
		return nil, false
	}
	return b.Bytes(), true
}

// checkLine: appendStep makes the encoder's bytes, or leaves the step
// to the encoder (owner answer 8: same bytes).
func checkLine(t *testing.T, s Step) (fast bool) {
	t.Helper()
	want, wantOK := encoderLine(s)
	got, ok := appendStep([]byte("x"), s)
	if !ok {
		if string(got) != "x" {
			t.Errorf("a refused step changed the buffer: %q", got)
		}
		return false
	}
	if !wantOK {
		t.Fatalf("hand-written line %q for a step the encoder refuses", got)
	}
	if !bytes.Equal(got[1:], want) {
		t.Fatalf("hand-written line\n%q\nencoder\n%q", got[1:], want)
	}
	return true
}

// TestStepLineReal: every step line of a real game, written by the
// encoder, is written again byte for byte by hand, and none needs the
// encoder (GR-38).
func TestStepLineReal(t *testing.T) {
	f, err := os.Open(realRecord)
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close() //nolint:errcheck // reading only
	gz, err := gzip.NewReader(f)
	if err != nil {
		t.Fatal(err)
	}
	plain, err := io.ReadAll(gz)
	if err != nil {
		t.Fatal(err)
	}
	n := 0
	for line := range bytes.Lines(plain) {
		if !bytes.HasPrefix(line, stepStart) {
			continue
		}
		var s Step
		if err := json.Unmarshal(line, &s); err != nil {
			t.Fatal(err)
		}
		got, ok := appendStep(nil, s)
		if !ok {
			t.Fatalf("step %d needs the encoder", s.N)
		}
		if !bytes.Equal(got, line) {
			t.Fatalf("step %d:\n%q\nfile\n%q", s.N, got, line)
		}
		checkLine(t, s)
		n++
	}
	if n < 200 {
		t.Fatalf("%d steps in the real record, want a whole game", n)
	}
}

// stepCases are raw fields the encoder changes or refuses, and some it
// keeps. The encoder's rules: encoding/json compacts a RawMessage and,
// with its default SetEscapeHTML(true), escapes <, >, &, U+2028 and
// U+2029; a nil RawMessage is null; invalid JSON is an error.
var stepCases = []string{
	`{"a":1}`, `[]`, `{}`, `null`, `true`, `false`, `0`, `-0`, `12`, `-1.5e+3`, `1E9`, `0.25`,
	`"plain"`, `"↷: Put a counter"`, `"é"`, `"\u00e9"`, `"\ud83d\ude00"`, `"a\"b\\c\/d\b\f\n\r\t"`,
	"\"\xff\xfe\"",                    // invalid UTF-8: copied as it is
	`"<b>"`, `"&amp;"`, `{"t":"a>b"}`, // escaped for HTML
	"\"\u2028\"", "\"\u2029\"", "\"\xe2\x80\"", // U+2028, U+2029 escaped; a cut sequence kept
	`{ "a": 1 }`, " [1, 2]", "[1]\n", "{\"a\":\t1}", // spaces dropped
	``, `{`, `{"a":}`, `[1,]`, `01`, `1.`, `.5`, `1e`, `-`, `+1`, `tru`, `nul`, `"open`, `"\x"`, `"\u12"`, `"\u12zz"`,
	"\"a\x01\"", `{"a":1}x`, `{"a" 1}`, `{1:2}`, `[1 2]`, `{"a":1,}`, // invalid
	strings.Repeat("[", 1001) + strings.Repeat("]", 1001),   // deeper than canonical follows
	strings.Repeat("[", 10001) + strings.Repeat("]", 10001), // deeper than the encoder allows
}

// TestStepLineCases: each case as intent, events and view.
func TestStepLineCases(t *testing.T) {
	for _, c := range stepCases {
		raw := json.RawMessage(c)
		checkLine(t, Step{Kind: "step", N: 7, Intent: raw, Events: json.RawMessage(`[]`), Checksum: 1 << 63, View: raw})
		checkLine(t, Step{Kind: "step", N: 7, Intent: json.RawMessage(`{}`), Events: raw, Checksum: 3})
	}
	// Nil intent and events are null; an empty view is left out.
	for _, s := range []Step{
		{Kind: "step", N: 1},
		{Kind: "step", N: 1, Intent: json.RawMessage(``), Events: json.RawMessage(`[]`)},
		{Kind: "step", N: 1, Intent: json.RawMessage(`{}`), Events: json.RawMessage(`[]`), View: json.RawMessage(``)},
		{Kind: "x<", N: -3, Intent: json.RawMessage(`{}`), Events: json.RawMessage(`[]`)},
	} {
		checkLine(t, s)
	}
	// Fields in the encoder's form take the fast path.
	if !checkLine(t, Step{Kind: "step", N: 2, Intent: json.RawMessage(`{"k":"\u003c"}`), Events: json.RawMessage(`[1]`), View: json.RawMessage(`{"a":[true,null]}`)}) {
		t.Error("a step in the encoder's form took the encoder")
	}
}

// FuzzStepLine: for any fields, the hand-written line is the encoder's,
// or the encoder writes it.
func FuzzStepLine(f *testing.F) {
	for _, c := range stepCases {
		f.Add([]byte(c), []byte(`[]`), []byte(c), 5, uint64(9))
	}
	f.Fuzz(func(t *testing.T, intent, events, view []byte, n int, sum uint64) {
		checkLine(t, Step{Kind: "step", N: n, Intent: intent, Events: events, Checksum: sum, View: view})
	})
}

// BenchmarkCanonical is the check a view of a real game takes.
func BenchmarkCanonical(b *testing.B) {
	steps := realSteps(b)
	b.ReportAllocs()
	b.ResetTimer()
	for i := range b.N {
		if !canonical(steps[i%len(steps)].View) {
			b.Fatal("not canonical")
		}
	}
}
