package main

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"testing"

	carddb "github.com/FourSoulsRepo/card_db"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards"
)

// markerDir holds one exceptions file per set: testdata/marker/<set>.txt.
var markerDir = filepath.Join("testdata", "marker")

// markerHeader opens every exceptions file; the test writes it again
// with MARKER_TODO=1.
const markerHeader = `# Magic Marker numbers: exceptions to TestMarkerNumbersMatchCardDB (ADR 046 item 7).
# The check: every number printed in a card's effect text is a value of
# engine.CardNumbers, and every value of CardNumbers is printed.
# One line per exception: card ref, value, reason, split by spaces.
#   ref     the engine card ref, as in card_db ("the_d6", "x@2").
#   value   the number, without its sign.
#   reason  why the two sides differ; the rest of the line.
# A reason "todo" is work left for step 32; it ends with none.
# Any other reason is lasting: the digit is no number of effect text.
# Each line must still be needed: a line that matches nothing fails.
# Rewrite the todo lines: MARKER_TODO=1 go test ./cmd/cardgen -run TestMarkerNumbersMatchCardDB
`

// printedNumber matches a number in effect text: digits, or one circled
// digit (❶ … ❻, ➀ … ➅). Icon tokens ("{LV10 Effect}") are taken out first.
var (
	printedNumber = regexp.MustCompile(`[0-9]+|[❶❷❸❹❺❻➀➁➂➃➄➅]`)
	iconToken     = regexp.MustCompile(`\{[^}]*\}`)
)

// circled are the values of the circled digits.
var circled = map[string]int{
	"❶": 1, "❷": 2, "❸": 3, "❹": 4, "❺": 5, "❻": 6,
	"➀": 1, "➁": 2, "➂": 3, "➃": 4, "➄": 5, "➅": 6,
}

// printedValues lists the numbers in a card's English effect lines,
// once each, smallest first.
func printedValues(c carddb.Card) []int {
	var out []int
	for _, line := range c.Text[carddb.Lang("en")].Effects {
		for _, m := range printedNumber.FindAllString(iconToken.ReplaceAllString(line, " "), -1) {
			n, ok := circled[m]
			if !ok {
				var err error
				if n, err = strconv.Atoi(m); err != nil {
					continue // more digits than an int holds: no number of a card
				}
			}
			if n > 0 && !slices.Contains(out, n) {
				out = append(out, n)
			}
		}
	}
	slices.Sort(out)
	return out
}

// listedValues lists the values of engine.CardNumbers, once each,
// smallest first.
func listedValues(d engine.CardDef) []int {
	var out []int
	for _, n := range engine.CardNumbers(d) {
		if !slices.Contains(out, n.Value) {
			out = append(out, n.Value)
		}
	}
	slices.Sort(out)
	return out
}

// markerKey is one card's value.
type markerKey struct {
	ref   string
	value int
}

// markerGap is a value on one side only.
type markerGap struct {
	markerKey
	printed bool // printed, not listed; else listed, not printed
}

func (g markerGap) String() string {
	if g.printed {
		return fmt.Sprintf("%s: %d is printed, CardNumbers lacks it", g.ref, g.value)
	}
	return fmt.Sprintf("%s: CardNumbers lists %d, the text does not print it", g.ref, g.value)
}

// markerGaps lists every value printed or listed on one side only, in
// the set's card order.
func markerGaps(t *testing.T, db *carddb.DB, set engine.CardSet) []markerGap {
	t.Helper()
	var out []markerGap
	for _, d := range set.Cards {
		ref, err := carddb.ParseRef(string(d.Ref))
		if err != nil {
			t.Fatal(err)
		}
		c, ok := db.Get(ref)
		if !ok {
			continue
		}
		printed, listed := printedValues(c), listedValues(d)
		var gaps []markerGap
		for _, n := range printed {
			if !slices.Contains(listed, n) {
				gaps = append(gaps, markerGap{markerKey{string(d.Ref), n}, true})
			}
		}
		for _, n := range listed {
			if !slices.Contains(printed, n) {
				gaps = append(gaps, markerGap{markerKey{string(d.Ref), n}, false})
			}
		}
		slices.SortFunc(gaps, func(a, b markerGap) int { return a.value - b.value })
		out = append(out, gaps...)
	}
	return out
}

// markerLine is one line of an exceptions file.
type markerLine struct {
	markerKey
	reason string
}

// readMarkerFile reads a set's exceptions file; a missing file has none.
func readMarkerFile(path string) ([]markerLine, error) {
	data, err := os.ReadFile(path) //nolint:gosec // a test file of this repo
	if os.IsNotExist(err) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	var out []markerLine
	for i, line := range strings.Split(string(data), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		fields := strings.SplitN(line, " ", 3)
		if len(fields) < 3 || strings.TrimSpace(fields[2]) == "" {
			return nil, fmt.Errorf("%s:%d: want \"ref value reason\", got %q", path, i+1, line)
		}
		n, err := strconv.Atoi(fields[1])
		if err != nil || n <= 0 {
			return nil, fmt.Errorf("%s:%d: value %q is no number above 0", path, i+1, fields[1])
		}
		out = append(out, markerLine{markerKey{fields[0], n}, strings.TrimSpace(fields[2])})
	}
	return out, nil
}

// TestMarkerNumbersMatchCardDB: Magic Marker reaches every number in
// effect text (ADR 046 item 7). The values engine.CardNumbers lists for
// a card are the numbers its card_db English effect lines print, but
// for the lines of testdata/marker/<set>.txt. MARKER_TODO=1 rewrites
// those files: lasting lines stay, every other gap gets a todo line.
func TestMarkerNumbersMatchCardDB(t *testing.T) {
	db, err := carddb.Load(os.DirFS("../../pkg/card_db"))
	if err != nil {
		t.Fatal(err)
	}
	sets := cards.Sets()
	for _, ch := range cards.Challenges() {
		if s, ok := cards.ChallengeSet(ch); ok && !slices.ContainsFunc(sets, func(x engine.CardSet) bool { return x.Code == s.Code }) {
			sets = append(sets, s)
		}
	}
	rewrite := os.Getenv("MARKER_TODO") != ""
	for _, set := range sets {
		path := filepath.Join(markerDir, set.Code+".txt")
		lines, err := readMarkerFile(path)
		if err != nil {
			t.Fatal(err)
		}
		gaps := markerGaps(t, db, set)
		reasons := map[markerKey]string{}
		for _, l := range lines {
			if _, dup := reasons[l.markerKey]; dup {
				t.Errorf("%s: %s %d is listed twice", path, l.ref, l.value)
			}
			reasons[l.markerKey] = l.reason
		}
		if rewrite {
			if err := writeMarkerFile(path, gaps, reasons); err != nil {
				t.Fatal(err)
			}
			continue
		}
		used := map[markerKey]bool{}
		for _, g := range gaps {
			if _, ok := reasons[g.markerKey]; ok {
				used[g.markerKey] = true
				continue
			}
			t.Errorf("%s; read it with c.Num and list it, or add a line to %s", g, path)
		}
		for _, l := range lines {
			if !used[l.markerKey] {
				t.Errorf("%s: %s %d matches no gap now; remove the line", path, l.ref, l.value)
			}
		}
	}
}

// writeMarkerFile writes a set's exceptions file: a line for every gap,
// with its lasting reason or todo.
func writeMarkerFile(path string, gaps []markerGap, reasons map[markerKey]string) error {
	var b strings.Builder
	b.WriteString(markerHeader)
	for _, g := range gaps {
		reason := reasons[g.markerKey]
		if reason == "" {
			reason = "todo"
		}
		fmt.Fprintf(&b, "%s %d %s\n", g.ref, g.value, reason)
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o750); err != nil {
		return err
	}
	return os.WriteFile(path, []byte(b.String()), 0o600)
}

// TestMarkerStatNumbersHaveLabels: Magic Marker names every stat number
// a card lists by its stat (ADR 046 item 12), so none falls back to
// ask.number.stat: a flag stat a card lists has its own label too
// (Curse of Fatigue, Cursed Lil Haunt; 32.13).
func TestMarkerStatNumbersHaveLabels(t *testing.T) {
	fallback := engine.NewKey("ask.number.stat")
	sets := cards.Sets()
	for _, ch := range cards.Challenges() {
		if s, ok := cards.ChallengeSet(ch); ok {
			sets = append(sets, s)
		}
	}
	for _, set := range sets {
		for _, d := range set.Cards {
			for _, n := range engine.CardNumbers(d) {
				if n.Kind == engine.NumStat && n.Label().Key == fallback {
					t.Errorf("%s: stat %v of %d has no ask.number.stat.<stat> label", d.Ref, n.Stat, n.Value)
				}
			}
		}
	}
}
