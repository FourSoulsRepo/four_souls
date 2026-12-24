package website

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

// addPayloads adds each example payload of testdata as a seed.
func addPayloads(f *testing.F, add func(payload string)) {
	f.Helper()
	files, err := filepath.Glob("testdata/*.json")
	if err != nil || len(files) == 0 {
		f.Fatalf("no payloads: %v", err)
	}
	for _, p := range files {
		data, err := os.ReadFile(p) //nolint:gosec // the test's own files
		if err != nil {
			f.Fatal(err)
		}
		add(string(data))
	}
	add(`{}`)
	add(`{"sets":["b2"],"setup":{"players":[]}}`)
	add(`{"sets":["b2"],"setup":{"players":[{"character":"isaac","hp":-9,"cents":-1}],"active":7}}`)
}

// answers: an answer to the page is JSON, never a panic
// (GR-73); the page reads every answer as JSON. cmd/website recovers a
// panic, but one here is still a bug.
func answers(t *testing.T, name, out string) {
	t.Helper()
	if !json.Valid([]byte(out)) {
		t.Fatalf("%s answered %q: not JSON", name, out)
	}
}

// FuzzStack: any stack link data gets an answer (ADR 039, 4).
func FuzzStack(f *testing.F) {
	addPayloads(f, func(p string) {
		f.Add(p, `[]`)
		f.Add(p, `[{"player":0,"kind":"pass"},{"player":1,"kind":"play","card":"a_penny"}]`)
		f.Add(p, `[{"player":9,"kind":"x","choice":-1}]`)
	})
	f.Fuzz(func(t *testing.T, payload, moves string) {
		answers(t, "Stack", Stack(`{"payload":`+payload+`,"moves":`+moves+`}`))
	})
}

// FuzzCheck: any situation payload a page sends gets an answer from
// Check, HP and MonsterHP.
func FuzzCheck(f *testing.F) {
	addPayloads(f, func(p string) { f.Add(p) })
	f.Fuzz(func(t *testing.T, payload string) {
		answers(t, "Check", Check(payload))
		answers(t, "HP", HP(payload))
		answers(t, "MonsterHP", MonsterHP(payload))
	})
}
