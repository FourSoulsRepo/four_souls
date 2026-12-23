package carddb

import (
	"fmt"
	"os"
	"regexp"
	"slices"
	"strings"
	"testing"
)

// marks are what a translated line keeps from its English line (29.1):
// icon tokens such as {Tap Effect}, the ¢ sign, dice faces and every
// digit. A digit that went missing is often a letter read in its place,
// e.g. "З" for 3.
var marks = regexp.MustCompile(`\{[^}]*\}|¢|[❶-❻➀-➅]|[0-9]`)

// iconMarks are the marks of a note: a note quotes a source, and the
// Russian card may cite it by other numbers, e.g. Psalm 33:21 for 34:20.
var iconMarks = regexp.MustCompile(`\{[^}]*\}|¢|[❶-❻➀-➅]`)

// lineMarks are the marks of one line, sorted: their order may change
// with the word order of a language.
func lineMarks(re *regexp.Regexp, s string) []string {
	m := re.FindAllString(s, -1)
	slices.Sort(m)
	return m
}

// TestTranslatedText checks every card text in a language other than
// English against the English text of the same card (29.1): the same
// count of effects, footnotes and notes, and the same marks per line.
// Notes may be left out: not every Russian card prints them (29.1).
func TestTranslatedText(t *testing.T) {
	db, err := Load(os.DirFS("."))
	if err != nil {
		t.Fatal(err)
	}
	checked := 0
	for _, ref := range db.Refs() {
		c, _ := db.Get(ref)
		texts := []map[Lang]Text{c.Text}
		if c.Back != nil {
			texts = append(texts, c.Back.Text)
		}
		for _, text := range texts {
			en := text[English]
			for lang, tr := range text {
				if lang == English || !hasText(tr) {
					continue
				}
				checked++
				for _, p := range textProblems(en, tr) {
					t.Errorf("%s %s: %s", ref, lang, p)
				}
			}
		}
	}
	t.Logf("%d translated texts checked", checked)
}

// TestTranslatedWords checks the owner's answers for Russian (29.13):
// no "ё" anywhere, and each keyword box reads the same on every card.
func TestTranslatedWords(t *testing.T) {
	db, err := Load(os.DirFS("."))
	if err != nil {
		t.Fatal(err)
	}
	keywords := map[string]string{} // lang + title -> text
	for _, ref := range db.Refs() {
		c, _ := db.Get(ref)
		texts := []map[Lang]Text{c.Text}
		if c.Back != nil {
			texts = append(texts, c.Back.Text)
		}
		for _, text := range texts {
			for lang, tr := range text {
				if lang == English {
					continue
				}
				all := slices.Concat([]string{tr.Name}, tr.Effects, tr.Notes)
				for _, f := range tr.Footnotes {
					all = append(all, f.Title, f.Text)
					key := string(lang) + " " + f.Title
					if seen, ok := keywords[key]; ok && seen != f.Text {
						t.Errorf("%s %s: keyword %s reads %q, elsewhere %q", ref, lang, f.Title, f.Text, seen)
					}
					keywords[key] = f.Text
				}
				if lang != "ru" {
					continue
				}
				for _, line := range all {
					if strings.ContainsAny(line, "ёЁ") {
						t.Errorf("%s ru: %q has ё; the owner wants е (29.13)", ref, line)
					}
				}
			}
		}
	}
}

// TestRussianBaseGame checks that every Base Game V2 card has its
// Russian text wherever English has some (29.10): effects and keyword
// boxes. The Russian cards print every one of them (step 29).
func TestRussianBaseGame(t *testing.T) {
	russianSet(t, "b2")
}

// TestRussianChallenges does the same for the challenge cards and
// their backs (29.14).
func TestRussianChallenges(t *testing.T) {
	russianSet(t, "challenge")
}

// russianSet fails for each card of set, back faces too, that lacks
// Russian effects or keyword boxes where English has them.
func russianSet(t *testing.T, set string) {
	t.Helper()
	db, err := Load(os.DirFS("."))
	if err != nil {
		t.Fatal(err)
	}
	cards := 0
	for _, ref := range db.Refs() {
		c, _ := db.Get(ref)
		if c.Set != set {
			continue
		}
		faces := []Card{c}
		if back, ok := c.BackCard(); ok {
			faces = append(faces, back)
		}
		for _, f := range faces {
			cards++
			en, ru := f.Text[English], f.Text["ru"]
			if ru.Name == "" {
				t.Errorf("%s: no Russian name", f.ID)
			}
			if len(en.Effects) > 0 && len(ru.Effects) == 0 {
				t.Errorf("%s: no Russian effects", f.ID)
			}
			if len(en.Footnotes) > 0 && len(ru.Footnotes) == 0 {
				t.Errorf("%s: no Russian keyword boxes", f.ID)
			}
		}
	}
	if cards == 0 {
		t.Fatalf("no %s cards loaded", set)
	}
	t.Logf("%d %s cards checked", cards, set)
}

// hasText reports whether t has more than a name.
func hasText(t Text) bool {
	return len(t.Effects) > 0 || len(t.Footnotes) > 0 || len(t.Notes) > 0
}

// textProblems lists where tr differs from en in shape or marks.
func textProblems(en, tr Text) []string {
	var out []string
	lines := func(field string, re *regexp.Regexp, a, b []string) {
		if len(b) == 0 && field == "notes" {
			return // a note the card does not print stays out (29.1)
		}
		if len(a) != len(b) {
			out = append(out, fmt.Sprintf("%s: %d lines, English has %d", field, len(b), len(a)))
			return
		}
		for i := range a {
			if want, got := lineMarks(re, a[i]), lineMarks(re, b[i]); !slices.Equal(want, got) {
				out = append(out, fmt.Sprintf("%s %d: marks %q, English has %q", field, i+1, got, want))
			}
		}
	}
	lines("effects", marks, en.Effects, tr.Effects)
	lines("notes", iconMarks, en.Notes, tr.Notes)
	var enFoot, trFoot []string
	for _, f := range en.Footnotes {
		enFoot = append(enFoot, f.Text)
	}
	for _, f := range tr.Footnotes {
		trFoot = append(trFoot, f.Text)
		if f.Text == "" {
			out = append(out, fmt.Sprintf("footnote %s: no text; keywords are translated (29.13)", f.Title))
		}
	}
	lines("footnotes", marks, enFoot, trFoot)
	return out
}

func TestTextProblems(t *testing.T) {
	en := Text{Effects: []string{"{Tap Effect}Look at the top 3 cards.", "Gain 3¢."}, Notes: []string{"Psalm 34:20"}}
	cases := []struct {
		name string
		tr   Text
		want int
	}{
		{"same", Text{Effects: []string{"{Tap Effect}Посмотри 3 верхние карты.", "Получи 3¢."}}, 0},
		{"letter for a digit", Text{Effects: []string{"{Tap Effect}Посмотри З верхние карты.", "Получи 3¢."}}, 1},
		{"lost icon", Text{Effects: []string{"Посмотри 3 верхние карты.", "Получи 3¢."}}, 1},
		{"one line short", Text{Effects: []string{"{Tap Effect}Посмотри 3 верхние карты."}}, 1},
		{"other verse numbers", Text{Effects: []string{"{Tap Effect}Посмотри 3 верхние карты.", "Получи 3¢."}, Notes: []string{"Псалом 33:21"}}, 0},
		{"lost die face", Text{Effects: []string{"{Tap Effect}Посмотри 3 верхние карты.", "Получи 3¢."}}, 0},
		{"empty keyword text", Text{Effects: []string{"{Tap Effect}Посмотри 3 верхние карты.", "Получи 3¢."}, Footnotes: []Footnote{{Title: "-Вечный-"}}}, 2},
		{"notes left out", Text{Effects: []string{"{Tap Effect}Посмотри 3 верхние карты.", "Получи 3¢."}}, 0},
		{"extra note", Text{Effects: []string{"{Tap Effect}Посмотри 3 верхние карты.", "Получи 3¢."}, Notes: []string{"Нота.", "Ещё."}}, 1},
	}
	for _, c := range cases {
		if got := textProblems(en, c.tr); len(got) != c.want {
			t.Errorf("%s: %d problems %q, want %d", c.name, len(got), got, c.want)
		}
	}
}
