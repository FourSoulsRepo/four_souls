package website

import (
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"testing/fstest"

	carddb "github.com/FourSoulsRepo/card_db"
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

// HP counts the HP the items in play give (26.13). Expected values from
// the cards (b2.json): Isaac and Maggy have HP 2 (their HP stat);
// Breakfast and Dinner each say "+1{HP}". A trinket item (Bloody Penny)
// gives none. Damage, even more than the HP, does not change max HP.
func TestHP(t *testing.T) {
	payload := `{"sets":["b2"],"setup":{"players":[
		{"character":"isaac","items":["breakfast","dinner"],"damage":5},
		{"character":"maggy","items":["bloody_penny"],"dead":true}]}}`
	var got []int
	if err := json.Unmarshal([]byte(HP(payload)), &got); err != nil {
		t.Fatal(err)
	}
	if want := []int{4, 2}; !slices.Equal(got, want) {
		t.Errorf("HP = %v; want %v", got, want)
	}
}

func TestHPError(t *testing.T) {
	for _, bad := range []string{"not json", `{"sets":["b2"],"setup":{"players":[{"character":"nobody"}]}}`} {
		var out struct {
			Error string `json:"error"`
		}
		if err := json.Unmarshal([]byte(HP(bad)), &out); err != nil || out.Error == "" {
			t.Errorf("%s: %+v, %v; want an error answer", bad, out, err)
		}
	}
}

// MonsterHP counts each monster slot card's max HP (26.8). Expected
// values from the cards: Fly's HP stat is 1 and Big Spider's 3
// (b2.json); Red Champions says "Monsters have +1{HP}" (r.json). Damage
// on a slot card, even more than its HP, does not change max HP.
func TestMonsterHP(t *testing.T) {
	for _, c := range []struct {
		payload string
		want    []int
	}{
		{`{"sets":["b2"],"setup":{"players":[{"character":"isaac"},{"character":"maggy"}],
			"monsters":["fly","big_spider"],"monster_damage":{"big_spider":9}}}`, []int{1, 3}},
		{`{"sets":["b2","r"],"setup":{"players":[{"character":"isaac"},{"character":"maggy"}],
			"monsters":["fly","big_spider"],"rooms":["red_champions"]}}`, []int{2, 4}},
		{`{"sets":["b2"],"setup":{"players":[{"character":"isaac"},{"character":"maggy"}]}}`, []int{}},
	} {
		var got []int
		if err := json.Unmarshal([]byte(MonsterHP(c.payload)), &got); err != nil {
			t.Fatal(err)
		}
		if !slices.Equal(got, c.want) {
			t.Errorf("MonsterHP(%s) = %v; want %v", c.payload, got, c.want)
		}
	}
}

func TestMonsterHPError(t *testing.T) {
	for _, bad := range []string{"not json", `{"sets":["b2"],"setup":{"players":[{"character":"isaac"}],"monsters":["nobody"]}}`} {
		var out struct {
			Error string `json:"error"`
		}
		if err := json.Unmarshal([]byte(MonsterHP(bad)), &out); err != nil || out.Error == "" {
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

// A character names its starting item (26.5). The expected item comes
// from the card data, not the engine (CLAUDE.md 5.25): card_db lists a
// character's starting item as its one related Eternal Treasure Card.
// Isaac's is The D6; Eden's card text has her choose one in the game
// from the top 3 treasure cards, so she has none.
func TestCardsStartingItems(t *testing.T) {
	db, err := carddb.Load(os.DirFS("../../pkg/card_db"))
	if err != nil {
		t.Fatal(err)
	}
	var got []Card
	if err := json.Unmarshal([]byte(Cards(os.DirFS("../../pkg/card_db"), nil)), &got); err != nil {
		t.Fatal(err)
	}
	byRef := map[string]Card{}
	for _, c := range got {
		byRef[c.Ref] = c
	}
	if s := byRef["isaac"].StartingItem; s != "the_d6" {
		t.Errorf("isaac starts with %q; want the_d6", s)
	}
	if s := byRef["eden"].StartingItem; s != "" {
		t.Errorf("eden starts with %q; want none", s)
	}
	characters := 0
	for _, c := range got {
		if c.Type != "Character Card" {
			if c.StartingItem != "" {
				t.Errorf("%s (%s) has starting item %q", c.Ref, c.Type, c.StartingItem)
			}
			continue
		}
		characters++
		ref, err := carddb.ParseRef(c.Ref)
		if err != nil {
			t.Fatal(err)
		}
		data, _ := db.Get(ref)
		want := ""
		for _, r := range data.Related {
			if rel, ok := db.Get(carddb.Ref{ID: r, Version: 1}); ok && rel.Type == "Eternal Treasure Card" {
				want = r
			}
		}
		if c.StartingItem != want {
			t.Errorf("%s starts with %q; card data relates %q", c.Ref, c.StartingItem, want)
		}
	}
	if characters == 0 {
		t.Error("no characters")
	}
}

// Every card names its copies in its own set (26.7). The expected count
// comes from the card data, not the engine (CLAUDE.md 5.25): card_db's
// "copies", e.g. 6 for A Penny! and 1 for The D6 in b2.json.
func TestCardsCopies(t *testing.T) {
	db, err := carddb.Load(os.DirFS("../../pkg/card_db"))
	if err != nil {
		t.Fatal(err)
	}
	var got []Card
	if err := json.Unmarshal([]byte(Cards(os.DirFS("../../pkg/card_db"), nil)), &got); err != nil {
		t.Fatal(err)
	}
	byRef := map[string]Card{}
	for _, c := range got {
		byRef[c.Ref] = c
	}
	if n := byRef["a_penny"].Copies; n != 6 {
		t.Errorf("a_penny has %d copies; b2.json has 6", n)
	}
	if n := byRef["the_d6"].Copies; n != 1 {
		t.Errorf("the_d6 has %d copies; b2.json has 1", n)
	}
	checked := 0
	for _, c := range got {
		if c.Set != "b2" || c.Front != "" {
			continue
		}
		ref, err := carddb.ParseRef(c.Ref)
		if err != nil {
			t.Fatal(err)
		}
		data, ok := db.Get(ref)
		if !ok {
			t.Fatalf("%s is not in the card data", c.Ref)
		}
		if c.Copies != max(data.Copies, 1) {
			t.Errorf("%s has %d copies; card data has %d", c.Ref, c.Copies, data.Copies)
		}
		checked++
	}
	if checked == 0 {
		t.Error("no b2 cards")
	}
}

// A card names the deck it is shuffled into (26.8). The expected decks
// come from the rules and the card data, not the engine (CLAUDE.md
// 5.25): each deck holds only its own card type (R-ZONE-04); a monster
// and an event both sit in the monster deck (R-CARD-09); a starting item
// comes with its character (R-SETUP-07, R-CARD-26), so it is in no deck;
// characters and bonus souls have no deck (R-SETUP-06, R-SETUP-07).
// Types from b2.json: A Penny! (1 Cent Card), Boomerang (Active
// Treasure), Fly (Basic Monster), Chest (Good Event), The D6 (Eternal
// Treasure, Isaac's starting item), Soul of Greed (Bonus Soul).
func TestCardsDeck(t *testing.T) {
	var got []Card
	if err := json.Unmarshal([]byte(Cards(os.DirFS("../../pkg/card_db"), nil)), &got); err != nil {
		t.Fatal(err)
	}
	byRef := map[string]Card{}
	for _, c := range got {
		byRef[c.Ref] = c
	}
	for ref, want := range map[string]string{
		"a_penny": "loot", "boomerang": "treasure", "fly": "monster", "chest": "monster",
		"the_d6": "", "isaac": "", "soul_of_greed": "",
	} {
		if c, ok := byRef[ref]; !ok || c.Deck != want {
			t.Errorf("%s: deck %q (found %v); want %q", ref, c.Deck, ok, want)
		}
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

// A card names its abilities in the engine's order (26.9): a payload's
// "ability" indexes them. The expected kinds come from the card text in
// b2.json, not the engine (CLAUDE.md 5.25): Lucky Foot's "{Tap Effect}Add
// up to 2 to a non-attack roll." is one activated ability (R-ABIL-08);
// A Penny!'s "Gain 1¢." is a loot card's ability (R-ABIL-17); Big
// Spider's "When this dies, …" is a triggered ability (R-ABIL-13); Fly
// has no text, so no ability.
func TestCardsAbilities(t *testing.T) {
	var got []Card
	if err := json.Unmarshal([]byte(Cards(os.DirFS("../../pkg/card_db"), nil)), &got); err != nil {
		t.Fatal(err)
	}
	byRef := map[string]Card{}
	for _, c := range got {
		byRef[c.Ref] = c
	}
	for ref, want := range map[string]struct{ kind, text string }{
		"lucky_foot": {"activated", "Add up to 2 to a non-attack roll."},
		"a_penny":    {"loot", "Gain 1¢."},
		"big_spider": {"triggered", "When this dies, the active player may attack the monster deck an additional time."},
	} {
		a := byRef[ref].Abilities
		if len(a) != 1 || a[0].Kind != want.kind || !strings.Contains(a[0].Text, want.text) {
			t.Errorf("%s abilities %+v; want one %s ability with %q", ref, a, want.kind, want.text)
		}
	}
	if a := byRef["fly"].Abilities; len(a) != 0 {
		t.Errorf("fly abilities %+v; want none", a)
	}
}
