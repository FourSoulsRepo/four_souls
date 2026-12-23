// Package website is what the rules website's .wasm answers (ADR 026).
// cmd/website exports these functions to JavaScript; here they are
// plain Go, so tests run without a browser.
package website

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"slices"
	"strings"

	carddb "github.com/FourSoulsRepo/card_db"
	"github.com/FourSoulsRepo/four_souls/internal/cardinfo"
	"github.com/FourSoulsRepo/four_souls/internal/legal"
	"github.com/FourSoulsRepo/four_souls/internal/version"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards"
)

// Sets are the set codes the site carries: finished sets only, with no
// stub card left. A cmd/cardgen test checks that (ADR 026).
// A set joins when step 14 finishes it.
var Sets = []string{"b2", "g2", "fsp2", "r"}

// Version is the engine and app versions, as JSON.
func Version() string { return encode(version.Get()) }

// SetsJSON is Sets as JSON.
func SetsJSON() string { return encode(Sets) }

// Cards is every card of Sets, as JSON. fsys is the card data (card_db's
// data/ folder). thumbs is the thumbnails, en/<set>/<file> (ADR 038);
// nil in a build without images, and every card shows as text.
// A card with a thumbnail has image "<set>/<file>", the path Image
// takes; images is always empty: the site has English thumbnails only.
// A character names its starting item (26.5), every card its copies in
// its set (26.7), a card that is shuffled into a deck that deck (26.8),
// and a card with abilities each of them (26.9), from the engine's cards.
func Cards(fsys, thumbs fs.FS) string {
	var langs []carddb.Lang
	if thumbs != nil {
		fsys = withThumbs{data: fsys, thumbs: thumbs}
		langs = []carddb.Lang{carddb.English}
	}
	all, err := cardinfo.List(fsys, langs)
	if err != nil {
		return failure(err)
	}
	facts, err := engineFacts()
	if err != nil {
		return failure(err)
	}
	out := make([]Card, 0, len(all))
	for _, c := range all {
		if !slices.Contains(Sets, c.Set) {
			continue
		}
		c.Image = strings.TrimPrefix(c.Image, cardinfo.ImagePrefix+string(carddb.English)+"/")
		c.Images = map[string]string{}
		f := facts[c.Ref]
		out = append(out, Card{CardInfo: c, StartingItem: f.StartingItem, Copies: f.Copies, Deck: f.Deck, Abilities: f.Abilities})
	}
	return encode(out)
}

// Card is one card as cards() gives it: what the app shows of it, and a
// character's starting item, which the constructor puts in with it
// (ADR 038 item 8.2).
type Card struct {
	cardinfo.CardInfo
	// StartingItem is the item a character starts with (R-CARD-26);
	// none for other cards and for one that picks it in the game (Eden).
	StartingItem string `json:"startingItem,omitempty"`
	// Copies is how many copies the card's own set has (CardDef.Copies,
	// at least 1); a reprint in another set is not counted. The
	// constructor puts no card in more places than that (26.7).
	Copies int `json:"copies,omitempty"`
	// Deck is the deck the card is shuffled into: "treasure", "loot",
	// "monster" or "room" (R-ZONE-04); none for a card of no deck and
	// for one that starts outside the game, as a starting item
	// (CardDef.Outside). setup.decks takes only that deck's cards (26.8).
	Deck string `json:"deck,omitempty"`
	// Abilities are the card's abilities, in the engine's order: a
	// payload's "ability" is an index into this list (wiki
	// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, setup.stack and action). The constructor's
	// Stack and Goal steps offer them (26.9).
	Abilities []Ability `json:"abilities,omitempty"`
}

// Ability is one of a card's abilities (CardDef.Abilities): its kind,
// "activated", "loot", "triggered" or "as", and its English text.
type Ability struct {
	Kind string `json:"kind"`
	Text string `json:"text"`
}

// cardFacts are what the engine knows of a card beyond its data.
type cardFacts struct {
	StartingItem string
	Copies       int
	Deck         string
	Abilities    []Ability
}

// abilityKind names an ability's kind for the page.
func abilityKind(k engine.AbilityKind) string {
	switch k {
	case engine.Activated:
		return "activated"
	case engine.LootAbility:
		return "loot"
	case engine.Triggered:
		return "triggered"
	case engine.AsAbility:
		return "as" // off the stack (R-ABIL-41)
	}
	return ""
}

// engineFacts maps each card of Sets to its facts: a character's
// starting item, as the engine deals it (CardDef.StartingItem), its
// copies and its deck.
func engineFacts() (map[string]cardFacts, error) {
	facts := map[string]cardFacts{}
	for _, code := range Sets {
		s, ok := cards.Find(code)
		if !ok {
			return nil, fmt.Errorf("unknown card set %q", code)
		}
		for _, d := range s.Cards {
			f := cardFacts{StartingItem: string(d.StartingItem), Copies: max(d.Copies, 1)}
			if deck, ok := d.Kind.Deck(); ok && !d.Outside {
				f.Deck = deck.String()
			}
			for _, a := range d.Abilities {
				f.Abilities = append(f.Abilities, Ability{Kind: abilityKind(a.Kind), Text: a.Text})
			}
			facts[string(d.Ref)] = f
		}
	}
	return facts, nil
}

// Image is the thumbnail at path, as in a card's image: "b2/<id>.webp".
// It is nil when the build has no images or the path names none.
func Image(thumbs fs.FS, path string) []byte {
	name := string(carddb.English) + "/" + path
	if thumbs == nil || !fs.ValidPath(name) {
		return nil
	}
	b, err := fs.ReadFile(thumbs, name)
	if err != nil {
		return nil
	}
	return b
}

// withThumbs is card data whose images/ folder is the thumbnails, so
// cardinfo finds a card's thumbnail where it looks for its image.
type withThumbs struct{ data, thumbs fs.FS }

func (w withThumbs) Open(name string) (fs.File, error) {
	if rest, ok := strings.CutPrefix(name, carddb.ImagesDir+"/"); ok {
		f, err := w.thumbs.Open(rest)
		if err != nil {
			return nil, fmt.Errorf("thumbnail: %w", err)
		}
		return f, nil
	}
	f, err := w.data.Open(name)
	if err != nil {
		return nil, fmt.Errorf("card data: %w", err)
	}
	return f, nil
}

// siteSets are the engine's card sets of Sets.
func siteSets() ([]engine.CardSet, error) {
	sets := make([]engine.CardSet, 0, len(Sets))
	for _, code := range Sets {
		s, ok := cards.Find(code)
		if !ok {
			return nil, fmt.Errorf("unknown card set %q", code)
		}
		sets = append(sets, s)
	}
	return sets, nil
}

// Check answers a situation payload (LR-04) with the site's card sets.
func Check(payload string) string {
	sets, err := siteSets()
	if err != nil {
		return failure(err)
	}
	ans, err := engine.RunSituation([]byte(payload), sets...)
	if err != nil {
		return failure(err)
	}
	return encode(ans)
}

// HP is each seat's max HP once the payload's table is set up, as JSON:
// one number per setup.players entry. The engine counts it, with the HP
// the cards in play give (26.13), so the page never copies a card's
// effect. The seats' damage is left out: it does not change max HP, and
// the constructor asks this to know how much damage fits.
func HP(payload string) string {
	sets, err := siteSets()
	if err != nil {
		return failure(err)
	}
	var s engine.Situation
	if err = json.Unmarshal([]byte(payload), &s); err != nil {
		return failure(fmt.Errorf("situation: %w", err))
	}
	for i := range s.Setup.Players {
		s.Setup.Players[i].Damage = 0
	}
	g, err := engine.BuildTable(s.Setup, sets...)
	if err != nil {
		return failure(err)
	}
	hp := make([]int, len(g.Players))
	for i := range g.Players {
		hp[i] = g.PlayerHP(engine.PlayerID(i))
	}
	return encode(hp)
}

// MonsterHP is the max HP of the card in each monster slot once the
// payload's table is set up, as JSON: one number per setup.monsters
// entry, in slot order (26.8). The engine counts it, with what the cards
// in play give (a room's "Monsters have +1{HP}"), so the page never
// copies a card's effect. setup.monster_damage is left out: it does not
// change max HP, and the constructor asks this to know how much fits.
func MonsterHP(payload string) string {
	sets, err := siteSets()
	if err != nil {
		return failure(err)
	}
	var s engine.Situation
	if err = json.Unmarshal([]byte(payload), &s); err != nil {
		return failure(fmt.Errorf("situation: %w", err))
	}
	s.Setup.MonsterDamage = nil
	g, err := engine.BuildTable(s.Setup, sets...)
	if err != nil {
		return failure(err)
	}
	hp := make([]int, len(g.Monsters))
	for i, slot := range g.Monsters {
		if id, ok := slot.TopOf(); ok {
			hp[i] = g.HP(id)
		}
	}
	return encode(hp)
}

// Notice is the fan-game notice (L-01), as JSON.
func Notice() string { return encode(legal.Notice) }

// Recover turns a panic into an error answer, so nothing panics into
// the page. Use it as: defer website.Recover(&out).
func Recover(out *string) {
	if r := recover(); r != nil {
		*out = failure(fmt.Errorf("internal error: %v", r))
	}
}

// failure is an error answer: {"error": "…"}.
func failure(err error) string {
	return encode(struct {
		Error string `json:"error"`
	}{err.Error()})
}

func encode(v any) string {
	b, err := json.Marshal(v)
	if err != nil {
		return failure(errors.New("encode: " + err.Error()))
	}
	return string(b)
}

// EmbeddedCards is Cards of the card data built into the binary, or an
// error answer when the build has none (built without -tags embed).
func EmbeddedCards(thumbs fs.FS) string {
	fsys, ok := carddb.Embedded()
	if !ok {
		return failure(errors.New("no card data: build with -tags embed"))
	}
	return Cards(fsys, thumbs)
}
