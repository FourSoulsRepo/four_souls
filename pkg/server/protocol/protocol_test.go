package protocol

import (
	"bytes"
	"encoding/json"
	"flag"
	"os"
	"regexp"
	"slices"
	"strings"
	"testing"
	"unicode/utf8"

	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards/b2"
)

var update = flag.Bool("update", false, "rewrite testdata/golden.jsonl")

func ptr[T any](v T) *T { return &v }

// TestGolden pins the JSON of every message (ADR 006). If it fails, the
// wire format changed: if a field was renamed or removed, bump Version;
// then run with -update.
func TestGolden(t *testing.T) {
	g, _, err := engine.NewGame(engine.Setup{Seed: 1, Players: 2, Sets: []engine.CardSet{b2.Set}, Characters: []engine.CardRef{"isaac", "cain"}})
	if err != nil {
		t.Fatal(err)
	}
	p := g.Prompt().Player
	view := g.View(engine.Viewer{Kind: engine.ViewPlayer, Player: p})
	messages := []struct {
		typ  string
		id   int
		data any
	}{
		{TypeHello, 1, Hello{Protocol: Version, App: "0.1.0", Name: "Ann", Role: RolePlayer, Sets: []string{"b2"}, Dice: "tear"}},
		// A fixed sample: an engine version bump is not a wire change.
		{TypeWelcome, 1, Welcome{Protocol: Version, App: "0.1.0", Engine: "0.1.0", Token: "t0k3n", Seat: 0, Presence: true, Name: "Basement"}},
		{TypeIntent, 2, Intent{Intent: engine.Intent{Kind: engine.IntentPass}}},
		{TypeResync, 3, struct{}{}},
		{TypeUpdate, 0, Update{Step: 1, Events: []engine.Event{{Kind: engine.EvLooted, Player: 0, Card: "a_dime"}, {Kind: engine.EvStackResolved, Player: 1, Card: "the_d6", Label: msg(t, "event.copy_of", engine.CardArg("card", "a_dime"))}}, View: view, Allowed: g.Allowed(p), Aims: []engine.Aim{{Intent: 0, Targets: []engine.OptionView{{Object: 320, Player: engine.NoPlayer}, {Player: 1, IsPlayer: true}}, Reason: msg(t, "refuse.pick.monster_or_player")}}, Blocked: []engine.Block{{Kind: engine.IntentAttack, Reason: msg(t, "refuse.not_your_turn")}, {Kind: engine.IntentPlayLoot, Object: 314, Reason: msg(t, "refuse.loot_your_turn")}}, Seats: []Seat{{Seat: 0, Name: "Ann", Connected: true, Dice: "tear"}, {Seat: 1, Name: "Bo"}}, RollbackMode: RollbackGod, RollbackFrom: 1, Rollback: &Rollback{Seat: 1, To: 1, Undid: 3}, RollbackLast: &RollbackStep{Step: 2, Seat: 0, Last: 3}, RollbackVote: &RollbackVote{Step: 2, Seat: 1, Author: 0, Undo: 1, Voters: []int{1}, Votes: []RollbackBallot{{Seat: 1, Yes: true}}, Need: 1, Deadline: 1760000000000}, RollbackEnd: &RollbackEnd{Step: 2, Seat: 1, Why: VoteDeclined}, RollbackCut: 9, You: 1}},
		{TypeError, 2, Error{Code: ErrRefused, Message: "no loot play available", Rule: "R-CARD-08", Text: ptr(msg(t, "refuse.no_loot_plays"))}},
		{TypeError, 3, Error{Code: ErrBadName, Message: "error.bad_name 20", Text: ptr(msg(t, "error.bad_name", engine.N("n", 20)))}},
		{TypeList, 4, struct{}{}},
		{TypeGames, 4, Games{Games: []GameInfo{{ID: "g1", Host: "Ann", Seats: 4, Taken: 2, Sets: []string{"b2"}, Rollback: RollbackGod}}}},
		{TypeCreate, 5, Create{Seats: 3, Sets: []string{"b2"}, Options: &Options{Picking: PickDraft, DraftSize: 3, BanRounds: 1, BanTimer: 30, HostBans: []engine.CardRef{"eden"}, ResponseTimer: 90, Rollback: RollbackGod}}},
		{TypeJoin, 6, Join{Game: "g1"}},
		{TypeReady, 7, Ready{Ready: true}},
		{TypeLeave, 8, struct{}{}},
		{TypeTable, 0, Table{Game: "g1", You: 1, Seats: []Seat{{Seat: 0, Name: "Ann", Connected: true, Ready: true, Dice: "tear"}, {Seat: 1, Name: "Bo", Connected: true}}, Sets: []string{"b2"}, Options: &Options{Picking: PickRandom}}},
		{TypeSetup, 0, Setup{Phase: PhaseBan, Round: 1, Turn: 0, Pool: []engine.CardRef{"isaac", "cain"}, Banned: []Ban{{Seat: -1, Card: "eden"}}, Deadline: 1760000000000, Seats: []Seat{{Seat: 0, Name: "Ann"}}, You: 2}},
		{TypeBan, 9, BanCard{Card: "cain"}},
		{TypePick, 10, PickCard{Card: "isaac"}},
		{TypeVote, 12, Vote{Kick: true}},
		{TypeSave, 13, struct{}{}},
		{TypeSaved, 0, Saved{Save: "g1"}},
		{TypeLoad, 14, Load{Save: "g1"}},
		{TypeWaitTurn, 15, WaitTurn{On: true}},
		{TypeIntent, 16, Intent{Intent: engine.Intent{Kind: engine.IntentThrow}}},
		{TypePresence, 17, Presence{From: &Spot{Hand: 2}, Point: &Point{X: 0.25, Y: 0.5}}},
		{TypePresence, 0, Presence{Seat: 1, From: &Spot{Object: 314}, At: &Spot{Player: ptr(engine.PlayerID(0))}}},
		{TypePresence, 0, Presence{Seat: 1, At: &Spot{Deck: ptr(engine.MonsterDeck)}}},
		{TypePresence, 0, Presence{Seat: 1, At: &Spot{StackID: 3}}},
		{TypePresence, 0, Presence{Seat: 1, Held: &Spot{Hand: 4}}},
		{TypeRollback, 18, RollbackTo{Step: 7}},
		{TypeRollback, 19, RollbackTo{Step: 7, Ask: true}},
		{TypeRollbackVote, 20, RollbackVoteAnswer{Yes: true}},
		{TypeRollbackCancel, 21, struct{}{}},
		{TypeEnd, 22, struct{}{}},
		{TypeNotice, 0, Notice{Kind: NoticeEnded, Game: "g1"}},
		// A challenge game (ADR 028, Decision 10).
		{TypeCreate, 23, Create{Seats: 2, Sets: []string{"b2"}, Options: &Options{Challenge: "krampus", Difficulty: engine.DifficultyHard}}},
		{TypeGames, 0, Games{Games: []GameInfo{{ID: "g2", Host: "Ann", Seats: 2, Taken: 1, Sets: []string{"b2"}, Challenge: "krampus", Difficulty: engine.DifficultyHard}}}},
		// Bots (ADR 033, Decision 10).
		{TypeWelcome, 26, Welcome{Protocol: Version, App: "0.1.0", Engine: "0.1.0", Token: "t0k3n", Seat: -1, Create: true, Bots: BotLevels()}},
		{TypeBot, 24, Bot{Seat: 2, Level: BotHard}},
		{TypeBot, 25, Bot{Seat: 2}},
		{TypeTable, 0, Table{Game: "g3", You: 0, Seats: []Seat{{Seat: 0, Name: "Ann", Connected: true}, {Seat: 1, Name: "Bot 1", Ready: true, Bot: BotStandard, BotN: 1}, {Seat: 2}}, Sets: []string{"b2"}, Options: &Options{}}},
		// Two vs two (ADR 040, items 1 and 2).
		{TypeCreate, 27, Create{Seats: 4, Sets: []string{"b2"}, Options: &Options{Teams: TeamsABAB}}},
		{TypeGames, 0, Games{Games: []GameInfo{{ID: "g4", Host: "Ann", Seats: 4, Taken: 1, Sets: []string{"b2"}, Teams: TeamsAABB}}}},
		{TypeSwap, 28, Swap{A: 1, B: 3}},
		{TypeExplain, 11, Explain{Object: 314}},
		{TypeExplained, 11, Explained{Object: 314, Blocked: []engine.Block{{Kind: engine.IntentPlayLoot, Object: 314, Reason: msg(t, "refuse.loot_your_turn")}}}},
		{TypeRestarting, 0, struct{}{}},
	}
	sent := map[string]bool{}
	for _, m := range messages {
		sent[m.typ] = true
	}
	for name, typ := range messageTypes(t) {
		if !sent[typ] {
			t.Errorf("%s has no line above: the client's type for it would go unchecked (FR-82)", name)
		}
	}
	var got bytes.Buffer
	for _, m := range messages {
		b, encErr := Encode(m.typ, m.id, m.data)
		if encErr != nil {
			t.Fatal(encErr)
		}
		got.Write(b)
		got.WriteByte('\n')
	}
	const file = "testdata/golden.jsonl"
	if *update {
		if werr := os.WriteFile(file, got.Bytes(), 0o600); werr != nil {
			t.Fatal(werr)
		}
	}
	want, err := os.ReadFile(file)
	if err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(got.Bytes(), want) {
		t.Errorf("the wire format changed (ADR 006): bump protocol.Version unless fields were only added, then run go test ./pkg/server/protocol -update")
	}
}

// messageTypes are the Type… constants of protocol.go, by name.
func messageTypes(t *testing.T) map[string]string {
	t.Helper()
	src, err := os.ReadFile("protocol.go")
	if err != nil {
		t.Fatal(err)
	}
	types := map[string]string{}
	for _, m := range regexp.MustCompile(`(?m)^\t(Type\w+)\s*= "(\w+)"`).FindAllStringSubmatch(string(src), -1) {
		types[m[1]] = m[2]
	}
	if len(types) < 30 {
		t.Fatalf("only %d message types found in protocol.go; the search is broken", len(types))
	}
	return types
}

func TestRoundTrip(t *testing.T) {
	b, err := Encode(TypeHello, 5, Hello{Protocol: Version, Name: "Bo", Role: RoleSpectator})
	if err != nil {
		t.Fatal(err)
	}
	e, err := Decode(b)
	if err != nil || e.Type != TypeHello || e.ID != 5 {
		t.Fatalf("decode: %+v, %v", e, err)
	}
	var h Hello
	if err := e.Unpack(&h); err != nil || h.Name != "Bo" || h.Role != RoleSpectator {
		t.Fatalf("unpack: %+v, %v", h, err)
	}
	if _, err := Decode([]byte(`{"id":1}`)); err == nil {
		t.Error("a message without a type was accepted")
	}
	if _, err := Decode([]byte(`not json`)); err == nil {
		t.Error("bad JSON was accepted")
	}
	var raw json.RawMessage = []byte(`{"name": 7}`)
	if err := (Envelope{Type: TypeHello, Data: raw}).Unpack(&h); err == nil {
		t.Error("a wrong field type was accepted")
	}
}

func TestCheckVersion(t *testing.T) {
	if CheckVersion(Version) != "" || CheckVersion(Version-1) != ErrClientOutdated || CheckVersion(Version+1) != ErrServerOutdated {
		t.Error("CheckVersion")
	}
}

func TestNames(t *testing.T) {
	for in, want := range map[string]string{"  Ann ": "Ann", "Олег": "Олег"} {
		if got, ok := CleanName(in); !ok || got != want {
			t.Errorf("CleanName(%q) = %q, %v", in, got, ok)
		}
	}
	for _, bad := range []string{"", "   ", "a\x07b", "ThisNameIsWayTooLongForUs"} {
		if _, ok := CleanName(bad); ok {
			t.Errorf("CleanName(%q) accepted", bad)
		}
	}
	// A server name may be longer than a nickname (N-18).
	if got, ok := CleanServerName(" ThisNameIsWayTooLongForUs "); !ok || got != "ThisNameIsWayTooLongForUs" {
		t.Errorf("CleanServerName = %q, %v", got, ok)
	}
	if _, ok := CleanServerName(strings.Repeat("x", MaxServerName+1)); ok {
		t.Error("CleanServerName accepted a too long name")
	}
	if got := UniqueName("Ann", []string{"Ann", "Ann (2)"}); got != "Ann (3)" {
		t.Errorf("UniqueName = %q", got)
	}
}

// TestNamesRefuseFormatChars: invisible and bidi format characters (Cf)
// make two names look the same, so a name holding one is refused
// (GR-13). A server name follows the same rule.
func TestNamesRefuseFormatChars(t *testing.T) {
	for _, bad := range []string{"Ann\u200b", "\u202eAnn", "A\u200dnn", "Ann\ufeff", "Ann\u2066"} {
		if _, ok := CleanName(bad); ok {
			t.Errorf("CleanName(%q) accepted a format character", bad)
		}
		if _, ok := CleanServerName(bad); ok {
			t.Errorf("CleanServerName(%q) accepted a format character", bad)
		}
	}
}

// TestNamesKeepEmoji: emoji use format characters too; a joiner between
// two pictographs and a flag's tag characters stay (GR-13). A joiner
// next to a letter, or at an end, only hides, so it is refused.
func TestNamesKeepEmoji(t *testing.T) {
	scotland := "\U0001f3f4\U000e0067\U000e0062\U000e0073\U000e0063\U000e0074\U000e007f"
	for _, good := range []string{"\U0001f468\u200d\U0001f4bb", "Ann \U0001f469\U0001f3fd\u200d\U0001f52c", scotland, "\u2764\ufe0f\u200d\U0001f525"} {
		if _, ok := CleanName(good); !ok {
			t.Errorf("CleanName(%q) refused an emoji", good)
		}
	}
	for _, bad := range []string{"Ann\u200d", "\u200d\U0001f468", "\U0001f468\u200dA", "A\U000e0067"} {
		if _, ok := CleanName(bad); ok {
			t.Errorf("CleanName(%q) accepted a hiding format character", bad)
		}
	}
}

// TestDropFormat: a name saved before GR-13 loses only its hiding
// format characters.
func TestDropFormat(t *testing.T) {
	for in, want := range map[string]string{
		"Ann\u200b":                  "Ann",
		"\u202eAnn\ufeff":            "Ann",
		"\U0001f468\u200d\U0001f4bb": "\U0001f468\u200d\U0001f4bb",
		// 19.312: the tag goes, then the joiner it left at the start.
		"\U000e0020\u200d\U0001f600": "\U0001f600",
	} {
		if got := DropFormat(in); got != want {
			t.Errorf("DropFormat(%q) = %q, want %q", in, got, want)
		}
	}
}

// TestUniqueNameWithinMaxName: a taken name of MaxName characters gets
// its number and still fits MaxName, so it passes CleanName (GR-13).
func TestUniqueNameWithinMaxName(t *testing.T) {
	long := strings.Repeat("Я", MaxName)
	taken := []string{long}
	for range 12 { // past " (9)" to the wider " (10)"
		got := UniqueName(long, taken)
		if n := utf8.RuneCountInString(got); n > MaxName {
			t.Fatalf("UniqueName = %q, %d characters; the most is %d", got, n, MaxName)
		}
		if _, ok := CleanName(got); !ok || slices.Contains(taken, got) {
			t.Fatalf("UniqueName = %q: not a clean, free name", got)
		}
		taken = append(taken, got)
	}
}

func TestCleanDice(t *testing.T) {
	for id, want := range map[string]string{
		"tear":                  "tear",
		"holy_set-2":            "holy_set-2",
		"":                      "",
		"Tear":                  "",
		"../x":                  "",
		strings.Repeat("a", 33): "",
	} {
		if got := CleanDice(id); got != want {
			t.Errorf("CleanDice(%q) = %q, want %q", id, got, want)
		}
	}
}

// msg is a message for the golden file; the key's words are in en.json.
func msg(t *testing.T, key string, args ...engine.Arg) engine.Msg {
	t.Helper()
	return engine.NewKey(key).Msg(args...)
}

// Encode writes the same bytes as marshalling the Envelope, with or
// without an ID, so the wire format does not change.
func TestEncodeMatchesEnvelope(t *testing.T) {
	data := map[string]string{"a": "<b>&", "c": "d"}
	raw, err := json.Marshal(data)
	if err != nil {
		t.Fatal(err)
	}
	for _, id := range []int{0, 7} {
		want, err := json.Marshal(Envelope{Type: TypeNotice, ID: id, Data: raw})
		if err != nil {
			t.Fatal(err)
		}
		got, err := Encode(TypeNotice, id, data)
		if err != nil {
			t.Fatal(err)
		}
		if string(got) != string(want) {
			t.Errorf("id %d: got %s, want %s", id, got, want)
		}
	}
}
