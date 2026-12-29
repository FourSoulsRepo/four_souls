package main

import (
	"bytes"
	"context"
	"errors"
	"io"
	"maps"
	"os"
	"path/filepath"
	"strings"
	"testing"

	carddb "github.com/FourSoulsRepo/card_db"
	"github.com/FourSoulsRepo/four_souls/internal/website"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards"
)

// engineDir is the folder of the engine this repo builds with.
func engineDir(t *testing.T) string {
	t.Helper()
	eng, err := findEngine(t.Context())
	if err != nil {
		t.Fatal(err)
	}
	return eng.dir
}

func TestCardStatus(t *testing.T) {
	dir := t.TempDir()
	files := map[string]string{
		"stub.go":        "// " + StubMarker + " implement\n",
		"done.go":        "package x\n",
		"tested.go":      "package x\n",
		"tested_test.go": "package x\n",
		"by_file.go":     "package x\n",
		"testdata/situations/by_file/a-case.json": "{}",
	}
	for name, src := range files {
		if err := os.MkdirAll(filepath.Dir(filepath.Join(dir, name)), 0o750); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(dir, name), []byte(src), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	for id, want := range map[string]Status{"stub": NotStarted, "done": Implemented, "tested": Tested, "by_file": Tested, "missing": NotStarted} {
		got, err := cardStatus(dir, carddb.Ref{ID: id, Version: 1})
		if err != nil || got != want {
			t.Errorf("%s: %v, %v; want %v", id, got, err, want)
		}
	}
}

// TestReportIsCurrent fails when a card changed but the report was not
// regenerated: go run ./cmd/cardgen -report
func TestReportIsCurrent(t *testing.T) {
	dir := engineDir(t)
	db, err := carddb.Load(os.DirFS("../../pkg/card_db"))
	if err != nil {
		t.Fatal(err)
	}
	want, err := report(db, filepath.Join(dir, cardsDir))
	if err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(filepath.Join(dir, reportFile)) //nolint:gosec // the engine's own file
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got, want) {
		t.Fatalf("%s is out of date; run: go run ./cmd/cardgen -report", reportFile)
	}
}

// TestThreePlusMatchesCardDB: the engine leaves out the cards card_db
// marks with the 3+ player symbol (R-CARD-32), and no others.
func TestThreePlusMatchesCardDB(t *testing.T) {
	db, err := carddb.Load(os.DirFS("../../pkg/card_db"))
	if err != nil {
		t.Fatal(err)
	}
	for _, set := range cards.Sets() {
		for _, d := range set.Cards {
			ref, err := carddb.ParseRef(string(d.Ref))
			if err != nil {
				t.Fatal(err)
			}
			c, ok := db.Get(ref)
			if !ok {
				continue
			}
			if c.ThreePlus != d.ThreePlus {
				t.Errorf("%s: card_db three_plus %v, engine ThreePlus %v", d.Ref, c.ThreePlus, d.ThreePlus)
			}
		}
	}
}

// soulCount sums the soul icons in a card's reward box.
func soulCount(c carddb.Card) int {
	n := 0
	for _, r := range c.Rewards {
		if k, ok := rewardCount(r.Count); ok && r.Kind == "Soul" {
			n += k
		}
	}
	return n
}

// TestBossesHaveSouls: every boss gives a soul. foursouls.com left the
// soul off Famine; overrides/b2.json puts it back.
func TestBossesHaveSouls(t *testing.T) {
	db, err := carddb.Load(os.DirFS("../../pkg/card_db"))
	if err != nil {
		t.Fatal(err)
	}
	for _, ref := range db.Refs() {
		c, _ := db.Get(ref)
		if c.Type == "Boss Card" && soulCount(c) == 0 {
			t.Errorf("%s: boss without a soul", ref)
		}
	}
}

// TestSoulsMatchCardDB: the engine's Soul matches the card_db reward box.
func TestSoulsMatchCardDB(t *testing.T) {
	db, err := carddb.Load(os.DirFS("../../pkg/card_db"))
	if err != nil {
		t.Fatal(err)
	}
	for _, set := range cards.Sets() {
		for _, d := range set.Cards {
			ref, err := carddb.ParseRef(string(d.Ref))
			if err != nil {
				t.Fatal(err)
			}
			c, ok := db.Get(ref)
			if !ok {
				continue
			}
			if want := soulCount(c); d.Soul != want {
				t.Errorf("%s: card_db souls %d, engine Soul %d", d.Ref, want, d.Soul)
			}
		}
	}
}

// rewardSums totals the printed cents, loot and treasure of a reward box.
// Rolled counts and other icons are left out.
func rewardSums(c carddb.Card) map[string]int {
	out := map[string]int{}
	for _, r := range c.Rewards {
		if k, ok := rewardCount(r.Count); ok && rewardKinds[r.Kind] != "" {
			out[r.Kind] += k
		}
	}
	return out
}

// TestRewardsMatchCardDB: a monster's fixed rewards match the card_db
// reward box. foursouls.com added extra icons to Ring of Flies and
// Mom's Dead Hand; overrides/b2.json fixes them.
func TestRewardsMatchCardDB(t *testing.T) {
	db, err := carddb.Load(os.DirFS("../../pkg/card_db"))
	if err != nil {
		t.Fatal(err)
	}
	names := map[engine.RewardKind]string{engine.RewardCents: "Coin", engine.RewardLoot: "Loot", engine.RewardTreasure: "Treasure"}
	for _, set := range cards.Sets() {
		for _, d := range set.Cards {
			ref, err := carddb.ParseRef(string(d.Ref))
			if err != nil {
				t.Fatal(err)
			}
			c, ok := db.Get(ref)
			if !ok || d.Kind != engine.MonsterCard {
				continue
			}
			got := map[string]int{}
			for _, r := range d.Rewards {
				if !r.Roll {
					got[names[r.Kind]] += r.Amount
				}
			}
			if want := rewardSums(c); !maps.Equal(got, want) {
				t.Errorf("%s: card_db rewards %v, engine %v", d.Ref, want, got)
			}
		}
	}
}

// TestWebsiteSetsAreFinished: the rules website carries finished sets
// only (ADR 026); a listed set must have no stub card left.
func TestWebsiteSetsAreFinished(t *testing.T) {
	dir := engineDir(t)
	db, err := carddb.Load(os.DirFS("../../pkg/card_db"))
	if err != nil {
		t.Fatal(err)
	}
	for _, code := range website.Sets {
		n := 0
		for _, ref := range db.Refs() {
			c, _ := db.Get(ref)
			if c.Set != code {
				continue
			}
			n++
			st, err := cardStatus(filepath.Join(dir, cardsDir, code), ref)
			if err != nil {
				t.Fatal(err)
			}
			if st == NotStarted {
				t.Errorf("website set %s: %s is a stub", code, ref)
			}
		}
		if n == 0 {
			t.Errorf("website set %s has no cards in card_db", code)
		}
	}
}

// TestReportFile: -report writes the file -report-file names, from the
// cards in -out, and nothing else (GR-72).
func TestReportFile(t *testing.T) {
	dir := t.TempDir()
	to := filepath.Join(dir, "status.md")
	var out strings.Builder
	err := run(t.Context(), []string{"-report", "-data", "../../pkg/card_db", "-report-file", to}, &out, findEngine)
	if err != nil {
		t.Fatal(err)
	}
	md, err := os.ReadFile(to) //nolint:gosec // the test's own file
	if err != nil || len(md) == 0 {
		t.Fatalf("report %d bytes, %v", len(md), err)
	}
	if !strings.Contains(out.String(), to) {
		t.Errorf("printed %q, want the file name", out.String())
	}
	if err := run(t.Context(), nil, &out, findEngine); !errors.Is(err, errUsage) {
		t.Errorf("no -set, no -report: %v, want errUsage", err)
	}
}

// TestReadOnlyEngine: with the engine in Go's module cache, cardgen
// stops before it writes there and says to link a clone; other target
// folders still work (ADR 055, Decision 5).
func TestReadOnlyEngine(t *testing.T) {
	// A writable stand-in for the module cache: a write there would work,
	// so the test sees it.
	cached := t.TempDir()
	find := func(context.Context) (engineFolder, error) {
		return engineFolder{dir: cached, readOnly: true}, nil
	}
	const data = "../../pkg/card_db"
	other := t.TempDir()
	for _, args := range [][]string{
		{"-set", "b2"},
		{"-report"},
		{"-set", "b2", "-report"},
		{"-set", "b2", "-report-file", filepath.Join(other, "status.md")},
		{"-report", "-out", other},
		{"-set", "b2", "-report", "-out", other},
	} {
		err := run(t.Context(), append([]string{"-data", data}, args...), io.Discard, find)
		if !errors.Is(err, errReadOnly) || !strings.Contains(err.Error(), "mise run engine-link") {
			t.Errorf("%q: %v, want the hint to link a clone", args, err)
		}
	}
	for _, dir := range []string{cached, other} {
		if left, err := os.ReadDir(dir); err != nil || len(left) > 0 {
			t.Errorf("%s: %d files written, %v; want none", dir, len(left), err)
		}
	}

	for _, args := range [][]string{
		{"-set", "b2", "-out", filepath.Join(other, "cards")},
		{"-report", "-report-file", filepath.Join(other, "status.md")},
	} {
		if err := run(t.Context(), append([]string{"-data", data}, args...), io.Discard, find); err != nil {
			t.Errorf("%q: %v", args, err)
		}
	}
	for _, name := range []string{"cards/b2/set_gen.go", "status.md"} {
		if _, err := os.Stat(filepath.Join(other, name)); err != nil {
			t.Error(err)
		}
	}
}

// TestDefaultTargets: without -out and -report-file, cardgen writes into
// the engine's folder.
func TestDefaultTargets(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "docs"), 0o750); err != nil {
		t.Fatal(err)
	}
	find := func(context.Context) (engineFolder, error) { return engineFolder{dir: dir}, nil }
	if err := run(t.Context(), []string{"-data", "../../pkg/card_db", "-set", "b2", "-report"}, io.Discard, find); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"cards/b2/set_gen.go", reportFile} {
		if _, err := os.Stat(filepath.Join(dir, name)); err != nil {
			t.Error(err)
		}
	}
}
