package cardinfo

import (
	"maps"
	"os"
	"slices"
	"testing"
	"testing/fstest"

	carddb "github.com/FourSoulsRepo/card_db"
)

// Texts holds each language with effects or footnotes, English too; a
// language with a name or notes alone has none, so the client keeps the
// English text whole (29.2).
func TestListTexts(t *testing.T) {
	set := `{"set":{"code":"b2","name":"B","order":1},"cards":[
		{"id":"the_d6","type":"Eternal Treasure Card","copies":1,"text":{
			"en":{"name":"The D6","effects":["{Tap Effect}Reroll."],"footnotes":[{"title":"-Eternal-","text":"This can't be destroyed."}],"notes":["A note."]},
			"ru":{"name":"D6","effects":["{Tap Effect}Перебрось."],"footnotes":[{"title":"-Вечный-","text":""}]},
			"de":{"name":"Der W6"},
			"fr":{"name":"Le D6","notes":["Une note."]}}},
		{"id":"cain","type":"Character Card","copies":1,"text":{"en":{"name":"Cain"}}}]}`
	cards, err := List(fstest.MapFS{"data/b2.json": {Data: []byte(set)}}, nil)
	if err != nil {
		t.Fatal(err)
	}
	d6, cain := cards[1], cards[0]
	if d6.Ref != "the_d6" || cain.Ref != "cain" {
		t.Fatalf("refs %q, %q", d6.Ref, cain.Ref)
	}
	if got := slices.Sorted(maps.Keys(d6.Texts)); !slices.Equal(got, []string{"en", "ru"}) {
		t.Fatalf("languages with text %q, want en and ru", got)
	}
	ru := d6.Texts["ru"]
	if !slices.Equal(ru.Effects, []string{"{Tap Effect}Перебрось."}) || len(ru.Footnotes) != 1 || ru.Footnotes[0] != (carddb.Footnote{Title: "-Вечный-"}) {
		t.Errorf("ru text %+v", ru)
	}
	// Effects and Footnotes stay English.
	if !slices.Equal(d6.Effects, []string{"{Tap Effect}Reroll."}) || d6.Footnotes[0].Title != "-Eternal-" {
		t.Errorf("english text %q %+v", d6.Effects, d6.Footnotes)
	}
	if !slices.Equal(d6.Texts["en"].Effects, d6.Effects) {
		t.Errorf("texts.en %+v, effects %q", d6.Texts["en"], d6.Effects)
	}
	// A card with no text: an empty map, and lists never nil.
	if cain.Texts == nil || len(cain.Texts) != 0 || cain.Effects == nil || cain.Footnotes == nil {
		t.Errorf("cain texts %v, effects %v, footnotes %v", cain.Texts, cain.Effects, cain.Footnotes)
	}
	if en := d6.Texts["en"]; en.Footnotes == nil || ru.Effects == nil {
		t.Errorf("nil list in %+v or %+v", en, ru)
	}
}

// Isaac's Russian text is read off his card (29.1, b2.json text.ru).
func TestListTextsIsaac(t *testing.T) {
	cards, err := List(os.DirFS("../../pkg/card_db"), nil)
	if err != nil {
		t.Fatal(err)
	}
	i := slices.IndexFunc(cards, func(c CardInfo) bool { return c.Ref == "isaac" })
	if i < 0 {
		t.Fatal("no isaac")
	}
	// b2.json, isaac, text.ru.effects.
	want := []string{"{Tap Effect}Разыграй дополнительную карту добычи в этом ходу."}
	if got := cards[i].Texts["ru"].Effects; !slices.Equal(got, want) {
		t.Errorf("isaac ru effects %q, want %q", got, want)
	}
}
