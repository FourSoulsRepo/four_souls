package website

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/FourSoulsRepo/four_souls/internal/cardinfo"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards"
)

// The payloads in testdata are what cmd/website/smoke.mjs sends to the
// real .wasm; here they run through the same Go code.
func TestCheckPayloads(t *testing.T) {
	files, err := filepath.Glob("testdata/*.json")
	if err != nil || len(files) == 0 {
		t.Fatalf("no payloads: %v", err)
	}
	for _, f := range files {
		t.Run(f, func(t *testing.T) {
			data, err := os.ReadFile(f) //nolint:gosec // test files from Glob
			if err != nil {
				t.Fatal(err)
			}
			out := Check(string(data))
			var ans struct {
				engine.Answer
				Error string `json:"error"`
			}
			if err := json.Unmarshal([]byte(out), &ans); err != nil || ans.Error != "" {
				t.Fatalf("%s: %v", out, err)
			}
			if ans.Matches == nil || !*ans.Matches {
				t.Errorf("answer %+v; want it to match the expectation", ans)
			}
			if !ans.Allowed && ans.Say.IsZero() {
				t.Errorf("refusal without a message key: %+v", ans)
			}
		})
	}
}

// The stacked example resolves top first: Lucky Foot makes the roll of
// 2 a 4 before the roll resolves, and Bomb! resolves in between (12.5).
func TestCheckStackedExample(t *testing.T) {
	data, err := os.ReadFile("testdata/stacked-bomb-and-lucky-foot.json")
	if err != nil {
		t.Fatal(err)
	}
	var ans engine.Answer
	if err := json.Unmarshal([]byte(Check(string(data))), &ans); err != nil {
		t.Fatal(err)
	}
	var order []string
	roll := 0
	for _, e := range ans.Events {
		switch e.Kind { //nolint:exhaustive // only these two matter here
		case engine.EvStackResolved:
			if e.Card != "" {
				order = append(order, string(e.Card))
			}
		case engine.EvRollResolved:
			roll = e.Amount
		}
	}
	if strings.Join(order, " ") != "lucky_foot bomb" || roll != 4 {
		t.Errorf("resolved %q, roll %d; want lucky_foot, bomb, then a roll of 4", order, roll)
	}
}

func TestCheckError(t *testing.T) {
	for _, bad := range []string{"not json", `{"sets":["test"],"setup":{"players":[{"character":"isaac"}]},"action":{"kind":"pass"}}`} {
		var out struct {
			Error string `json:"error"`
		}
		if err := json.Unmarshal([]byte(Check(bad)), &out); err != nil || out.Error == "" {
			t.Errorf("%s: %+v, %v; want an error answer", bad, out, err)
		}
	}
}

func TestRecover(t *testing.T) {
	out := func() (out string) {
		defer Recover(&out)
		panic("boom")
	}()
	if !strings.Contains(out, `"error":"internal error: boom"`) {
		t.Errorf("got %s", out)
	}
}

// The site shows cards of its sets only; without thumbnails, as text.
func TestCards(t *testing.T) {
	var got []cardinfo.CardInfo
	if err := json.Unmarshal([]byte(Cards(os.DirFS("../../pkg/card_db"), nil)), &got); err != nil {
		t.Fatal(err)
	}
	seen := map[string]bool{}
	for _, c := range got {
		seen[c.Set] = true
		if c.Image != "" || len(c.Images) != 0 {
			t.Fatalf("%s has images: %q %v", c.Ref, c.Image, c.Images)
		}
	}
	for _, code := range Sets {
		if !seen[code] {
			t.Errorf("no cards of set %s", code)
		}
	}
	if len(seen) != len(Sets) {
		t.Errorf("sets %v; want only %v", seen, Sets)
	}
}

// With thumbnails, a card that has one gets its path, as image() takes
// it (ADR 038 item 3.2); the others stay text cards.
func TestCardsWithThumbnails(t *testing.T) {
	webp := []byte("RIFF\x00\x00\x00\x00WEBP")
	thumbs := fstest.MapFS{"en/b2/a_penny.webp": {Data: webp}}
	var got []cardinfo.CardInfo
	if err := json.Unmarshal([]byte(Cards(os.DirFS("../../pkg/card_db"), thumbs)), &got); err != nil {
		t.Fatal(err)
	}
	with := 0
	for _, c := range got {
		if len(c.Images) != 0 {
			t.Errorf("%s: images %v; want none", c.Ref, c.Images)
		}
		if c.Image == "" {
			continue
		}
		with++
		if c.Ref != "a_penny" || c.Image != "b2/a_penny.webp" {
			t.Errorf("%s: image %q; want only a_penny with b2/a_penny.webp", c.Ref, c.Image)
		}
		if b := Image(thumbs, c.Image); string(b) != string(webp) {
			t.Errorf("Image(%q) = %q", c.Image, b)
		}
	}
	if with != 1 {
		t.Errorf("%d cards with a thumbnail; want 1", with)
	}
}

func TestImageMissing(t *testing.T) {
	thumbs := fstest.MapFS{"en/b2/a_penny.webp": {Data: []byte("x")}, "go.mod": {Data: []byte("x")}}
	for _, p := range []string{"b2/nope.webp", "../go.mod", "/b2/a_penny.webp", ""} {
		if b := Image(thumbs, p); b != nil {
			t.Errorf("Image(%q) = %q; want nil", p, b)
		}
	}
	if b := Image(nil, "b2/a_penny.webp"); b != nil {
		t.Errorf("Image without thumbnails = %q; want nil", b)
	}
}

func TestSetsAreEngineSets(t *testing.T) {
	for _, code := range Sets {
		if _, ok := cards.Find(code); !ok {
			t.Errorf("set %s is not an engine set", code)
		}
	}
}

func TestVersionAndNotice(t *testing.T) {
	if v := Version(); !strings.Contains(v, `"engine":"`+engine.Version+`"`) {
		t.Errorf("version %s", v)
	}
	if n := Notice(); !strings.Contains(n, "unofficial") {
		t.Errorf("notice %s", n)
	}
	if s := SetsJSON(); !strings.HasPrefix(s, `["b2"`) {
		t.Errorf("sets %s", s)
	}
}
