package website

import (
	"encoding/json"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"testing"

	"github.com/FourSoulsRepo/four_souls/internal/enginedir"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// stackOf runs Stack on the stacked example with moves; it fails the
// test on an error answer.
func stackOf(t *testing.T, moves string) StackAnswer {
	t.Helper()
	payload, err := os.ReadFile("testdata/stacked-bomb-and-lucky-foot.json")
	if err != nil {
		t.Fatal(err)
	}
	out := Stack(`{"payload":` + string(payload) + `,"moves":` + moves + `}`)
	var ans struct {
		StackAnswer
		Error string `json:"error"`
	}
	if err := json.Unmarshal([]byte(out), &ans); err != nil || ans.Error != "" {
		t.Fatalf("%s: %v", out, err)
	}
	return ans.StackAnswer
}

// TestStack: the stacked example (a roll of 2, Isaac's Bomb! on Maggy,
// his Lucky Foot on the roll) step by step, as the page shows it.
func TestStack(t *testing.T) {
	a := stackOf(t, `[]`)
	// Top first: Lucky Foot went on the stack last (R-STACK-02); its
	// owner, Isaac, holds priority (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, Priority).
	kinds := func(s StackState) []string {
		var out []string
		for _, it := range s.Stack {
			out = append(out, it.Kind+" "+string(it.Card))
		}
		return out
	}
	if got, want := kinds(a.State), []string{"ability lucky_foot", "loot bomb", "roll "}; !slices.Equal(got, want) {
		t.Fatalf("stack %v, want %v", got, want)
	}
	if a.State.Stack[2].Roll != 2 || a.State.Priority == nil || *a.State.Priority != 0 || a.State.Phase != "action" {
		t.Fatalf("state %+v; want the roll of 2, Isaac's priority, the action phase", a.State)
	}
	// Bomb! aims at Maggy, as its choices say.
	if aims := a.State.Stack[1].Aims; len(aims) != 1 || aims[0].Player == nil || *aims[0].Player != 1 {
		t.Fatalf("Bomb! aims at %+v, want Maggy", aims)
	}
	// Lucky Foot aims at the roll.
	if aims := a.State.Stack[0].Aims; len(aims) != 1 || aims[0].Item != "roll" {
		t.Fatalf("Lucky Foot aims at %+v, want the roll", aims)
	}
	if got := a.State.Players[1]; got.Character != "maggy" || got.HP != 2 || got.Damage != 0 {
		t.Fatalf("Maggy %+v; want 2 HP (b2.json), no damage", got)
	}

	// Lucky Foot resolves and asks how much to add ("up to 2").
	a = stackOf(t, `[{"kind":"resolve"}]`)
	q := a.State.Question
	if q == nil || q.Player != 0 || !slices.ContainsFunc(q.Options, func(o StackOption) bool { return o.Label == "2" && !o.Say.IsZero() }) {
		t.Fatalf("question %+v; want Isaac asked, 2 an option with its words", q)
	}
	if a.State.Priority != nil {
		t.Fatalf("priority %d while a question is open", *a.State.Priority)
	}
	m := a.Moves[0]
	if !m.Allowed || !slices.ContainsFunc(m.Events, func(e StackEvent) bool { return e.Kind == engine.EvPassed && e.Rule == "R-PRIO-05" }) {
		t.Fatalf("resolve %+v; want the passes, each with R-PRIO-05", m)
	}

	// Add 2: the roll is a 4 (Lucky Foot); Lucky Foot has resolved.
	a = stackOf(t, `[{"kind":"resolve"},{"kind":"choose","choices":["2"]}]`)
	if a.State.Stack[len(a.State.Stack)-1].Roll != 4 {
		t.Fatalf("stack %+v; want the roll at 4", a.State.Stack)
	}
	var item string
	for _, mv := range a.Moves {
		for _, e := range mv.Events {
			if e.Kind == engine.EvStackResolved {
				item = e.Item + " " + string(e.Card) + " " + e.Rule
			}
		}
	}
	if item != "ability lucky_foot R-STACK-03" {
		t.Fatalf("resolved %q, want Lucky Foot's ability with R-STACK-03", item)
	}
}

// TestStackRefusal: a refused move links its rule and changes nothing;
// a pass hands priority on.
func TestStackRefusal(t *testing.T) {
	// Lucky Foot is deactivated (its ability is on the stack): its ↷
	// cost can't be paid, and "the cost must be paid" (R-ABIL-07, as
	// the wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md's used Razor Blade).
	a := stackOf(t, `[{"kind":"activate","card":"lucky_foot"}]`)
	m := a.Moves[0]
	if m.Allowed || m.Rule != "R-ABIL-07" || m.Say.IsZero() {
		t.Fatalf("move %+v; want refused by R-ABIL-07 with its words", m)
	}
	if len(a.State.Stack) != 3 || a.State.Priority == nil || *a.State.Priority != 0 {
		t.Fatalf("state %+v; want the three items and Isaac's priority, as before", a.State)
	}
	// Isaac passes once: Maggy is next in turn order (R-PRIO-03).
	a = stackOf(t, `[{"kind":"pass"}]`)
	if a.State.Priority == nil || *a.State.Priority != 1 {
		t.Fatalf("priority %v after Isaac's pass, want Maggy", a.State.Priority)
	}
}

// TestStackErrors: every error is an error answer that says why.
func TestStackErrors(t *testing.T) {
	moves := strings.Repeat(`{"kind":"pass"},`, engine.MaxExploreMoves) + `{"kind":"pass"}`
	cases := map[string]string{
		`not json`:                                            "stack:",
		`{"moves":[]}`:                                        "needs a payload",
		`{"payload":{},"moves":[],"extra":1}`:                 "unknown field",
		`{"payload":{"sets":["b2"]},"moves":[]}`:              "needs players",
		`{"payload":{"sets":["b2"]},"moves":[` + moves + `]}`: "at most 100",
	}
	for in, want := range cases {
		var ans struct{ Error string }
		if err := json.Unmarshal([]byte(Stack(in)), &ans); err != nil || !strings.Contains(ans.Error, want) {
			t.Errorf("Stack(%.60s): %q, want an error with %q", in, ans.Error, want)
		}
	}
}

// TestEventRulesExist: every rule ID the map names is a rule of the
// rules text (an anchor **R-XXX-NN**), and every kind is an engine
// event kind (the engine's testdata/event_kinds.txt).
func TestEventRulesExist(t *testing.T) {
	eng, err := enginedir.Dir(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	dir := filepath.Join(eng, "docs", "rules")
	files, err := filepath.Glob(filepath.Join(dir, "*.md"))
	if err != nil || len(files) == 0 {
		t.Fatalf("no rules files in %s: %v", dir, err)
	}
	anchor := regexp.MustCompile(`\*\*(R-[A-Z]+-\d+)\*\*`)
	rules := map[string]bool{}
	for _, f := range files {
		b, rerr := os.ReadFile(f) //nolint:gosec // rules files from Glob
		if rerr != nil {
			t.Fatal(rerr)
		}
		for _, m := range anchor.FindAllStringSubmatch(string(b), -1) {
			rules[m[1]] = true
		}
	}
	kinds, err := os.ReadFile(filepath.Join(eng, "testdata", "event_kinds.txt")) //nolint:gosec // the engine's own file
	if err != nil {
		t.Fatal(err)
	}
	known := strings.Fields(string(kinds))
	for k, id := range eventRules {
		if !rules[id] {
			t.Errorf("%s: rule %s is not in the rules text", k, id)
		}
		if !slices.Contains(known, string(k)) {
			t.Errorf("%s is no engine event kind", k)
		}
	}
	if EventRule("no_such_kind") != "" {
		t.Error("an unknown kind has a rule")
	}
}
