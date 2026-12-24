package server

import (
	"bytes"
	"context"
	"encoding/json"
	"maps"
	"mime"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	carddb "github.com/FourSoulsRepo/card_db"
	"github.com/FourSoulsRepo/four_souls/internal/assets"
	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/record"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards"
	"github.com/FourSoulsRepo/rules_engine/cards/challenge"
)

// TestRecordReplays: a game's record replays in the engine with every
// checksum matching; a stopped game is marked unfinished (6.9). The
// header names the server (N-18). Every step keeps the judge view after
// it, as the engine builds it (ADR 031).
func TestRecordReplays(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	h := NewHub()
	h.rc.records = dir
	h.rc.cards = []record.Card{{Ref: "the_d6", Name: "The D6"}}
	h.rc.name = "Basement"
	ctx, cancel := context.WithCancel(context.Background())
	stopped := make(chan struct{})
	go func() { h.Run(ctx); close(stopped) }()
	players := startTable(t, h, 2)
	for range 30 { // whoever is asked attacks, or answers with the first allowed intent
		for _, p := range players {
			up, ok := p.latest()
			if !ok || len(up.Allowed) == 0 || up.View.Over {
				continue
			}
			in := up.Allowed[0]
			for _, a := range up.Allowed {
				if a.Kind == engine.IntentAttack {
					in = a // attacks roll, so the record keeps throws (15.60)
				}
			}
			if in.Kind == engine.IntentDiscard {
				in.Objects = in.Objects[:up.View.Waiting.Count]
			}
			p.say(protocol.TypeIntent, protocol.Intent{Intent: in})
		}
		time.Sleep(5 * time.Millisecond)
	}
	cancel()
	<-stopped

	files, err := filepath.Glob(filepath.Join(dir, "*"+record.Ext))
	if err != nil || len(files) != 1 {
		t.Fatalf("records %v, %v", files, err)
	}
	if name := filepath.Base(files[0]); !strings.HasSuffix(name, "_P0_P1"+record.Ext) {
		t.Errorf("record %s does not name its players", name)
	}
	rec, err := record.ReadFile(files[0])
	if err != nil {
		t.Fatal(err)
	}
	if rec.End == nil || rec.End.Finished || len(rec.Steps) == 0 || rec.Header.Seats[0].Name != "P0" || len(rec.Header.Cards) != 1 {
		t.Fatalf("record: %d steps, end %+v, header %+v", len(rec.Steps), rec.End, rec.Header.Seats)
	}
	if rec.Header.Server != "Basement" {
		t.Errorf("record server %q", rec.Header.Server)
	}
	setup := replaySetup(t, rec.Header.Setup)
	var steps []engine.StepRecord
	throws := 0
	for _, st := range rec.Steps {
		var in engine.Intent
		if err := json.Unmarshal(st.Intent, &in); err != nil {
			t.Fatal(err)
		}
		if in.Kind == engine.IntentThrow {
			throws++
		}
		steps = append(steps, engine.StepRecord{Intent: in, Checksum: st.Checksum})
	}
	if throws == 0 {
		t.Error("the record keeps no throw")
	}
	if _, err := engine.Replay(setup, steps); err != nil {
		t.Fatalf("the record does not replay: %v", err)
	}
	replayViews(t, setup, rec)
}

// replayViews replays a record step by step in the engine. Each step's
// checksum and judge view must match the engine's after it (ADR 031).
// It returns the replayed game.
func replayViews(t *testing.T, setup engine.Setup, rec *record.Record) *engine.Game {
	t.Helper()
	if rec.Header.Format != record.Format {
		t.Errorf("record format %d", rec.Header.Format)
	}
	g, err := engine.Replay(setup, nil)
	if err != nil {
		t.Fatal(err)
	}
	for _, st := range rec.Steps {
		var in engine.Intent
		if jerr := json.Unmarshal(st.Intent, &in); jerr != nil {
			t.Fatal(jerr)
		}
		got, serr := g.Step(in)
		if serr != nil {
			t.Fatalf("step %d: %v", st.N, serr)
		}
		if got.Checksum != st.Checksum {
			t.Fatalf("step %d: checksum %d, record %d", st.N, got.Checksum, st.Checksum)
		}
		want, merr := json.Marshal(g.View(engine.Viewer{Kind: engine.ViewJudge}))
		if merr != nil {
			t.Fatal(merr)
		}
		if !bytes.Equal(st.View, want) {
			t.Fatalf("step %d: record view\n%s\nengine judge view\n%s", st.N, st.View, want)
		}
	}
	return g
}

// replaySetup rebuilds a game's engine setup from its record header, as
// a replayer does (ADR 007, item 5.1): the sets, then the challenge's
// own set, which the header's sets leave out (ADR 028), and the teams
// (ADR 040, item 6).
func replaySetup(t *testing.T, s record.Setup) engine.Setup {
	t.Helper()
	setup := engine.Setup{
		Seed: s.Seed, Players: s.Players, BonusSouls: s.BonusSouls,
		DeckRatios: s.DeckRatios, Rooms: s.RoomDeck, Difficulty: s.Difficulty,
		Teams:     s.Teams,     // a 2 vs 2 game (ADR 040, item 6)
		GiveCents: s.GiveCents, // offers of ¢ (ADR 041, item 1.5)
	}
	for _, code := range s.Sets {
		set, ok := cards.Find(code)
		if !ok {
			t.Fatalf("unknown set %s", code)
		}
		setup.Sets = append(setup.Sets, set)
	}
	if s.Challenge != "" {
		c, ok := cards.FindChallenge(s.Challenge)
		if !ok {
			t.Fatalf("unknown challenge %s", s.Challenge)
		}
		set, _ := cards.ChallengeSet(c)
		setup.Challenge, setup.Sets = c, append(setup.Sets, set)
	}
	for _, c := range s.Characters {
		setup.Characters = append(setup.Characters, engine.CardRef(c))
	}
	for _, c := range s.Banned {
		setup.Banned = append(setup.Banned, engine.CardRef(c))
	}
	return setup
}

// TestDownloadRecord: only the game's players, only after it is over
// (RP-05).
func TestDownloadRecord(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	path := filepath.Join(dir, "g1_Иван"+record.Ext)
	if err := os.WriteFile(path, []byte("rec"), 0o600); err != nil {
		t.Fatal(err)
	}
	h := startHub(t)
	room := &Room{tokens: []string{"tok"}, path: path}
	done := make(chan struct{})
	h.send(hubRequest{run: func(h *Hub) {
		h.games = append(h.games, started{info: protocol.GameInfo{ID: "g1", Started: true}, room: room})
		close(done)
	}})
	<-done
	srv := httptest.NewServer(http.HandlerFunc(h.downloadRecord))
	defer srv.Close()
	var disposition string
	get := func(q string) int {
		resp, err := http.Get(srv.URL + "/record?" + q) //nolint:noctx // test
		if err != nil {
			t.Fatal(err)
		}
		_ = resp.Body.Close() //nolint:errcheck // test
		disposition = resp.Header.Get("Content-Disposition")
		return resp.StatusCode
	}
	if code := get("game=g1&token=tok"); code != http.StatusConflict {
		t.Errorf("before the end: %d", code)
	}
	room.over.Store(true)
	if code := get("game=g1&token=other"); code != http.StatusForbidden {
		t.Errorf("a stranger: %d", code)
	}
	if code := get("game=nope&token=tok"); code != http.StatusNotFound {
		t.Errorf("no game: %d", code)
	}
	if code := get("game=g1&token=tok"); code != http.StatusOK {
		t.Errorf("a player after the end: %d", code)
	}
	if _, params, err := mime.ParseMediaType(disposition); err != nil || params["filename"] != "g1_Иван"+record.Ext {
		t.Errorf("Content-Disposition %q: %v %v", disposition, params, err)
	}
}

// TestBackFacesMatchCardData: every two-sided card has the same back
// ref in the engine and in card_db, so a flipped card's view and its
// record text name a card the client has (ADR 023).
func TestBackFacesMatchCardData(t *testing.T) {
	t.Setenv(assets.EnvCardsDir, "../../pkg/card_db")
	db, err := carddb.Load(assets.CardsFS())
	if err != nil {
		t.Fatal(err)
	}
	engineBacks := map[string]string{}
	for _, set := range append(cards.Sets(), challenge.Set) {
		for _, d := range set.Cards {
			if d.Back != "" {
				engineBacks[string(d.Ref)] = string(d.Back)
			}
		}
	}
	dataBacks := map[string]string{}
	for _, ref := range db.Refs() {
		if c, _ := db.Get(ref); c.Back != nil {
			dataBacks[ref.String()] = c.Back.ID
		}
	}
	if len(engineBacks) == 0 || !maps.Equal(engineBacks, dataBacks) {
		t.Errorf("backs: engine %v, card_db %v", engineBacks, dataBacks)
	}
	texts := map[string]bool{}
	for _, c := range loadCardTexts() { // the env above, not the process's copy
		texts[c.Ref] = true
	}
	for _, back := range dataBacks {
		if !texts[back] {
			t.Errorf("records carry no text for back %s", back)
		}
	}
}

// TestBotsRecord: a game's record names its bot seats with their levels
// and numbers, and a human's seat as before. It goes on over a restart:
// one resume, the bots' moves are steps like any, and it replays with
// every checksum (ADR 033, Decision 16.5; ADR 007, item 2.20; 23.9).
func TestBotsRecord(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	h, stop := botHub(t, dir, time.Millisecond)
	ann, w := arrive(t, h, "Ann", "")
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 3})
	ann.next(protocol.TypeTable, nil)
	ann.seatBot(1, protocol.BotStandard)
	ann.seatBot(2, protocol.BotHard)
	ann.say(protocol.TypeReady, protocol.Ready{Ready: true})
	playUntil := func(p *player, step int) {
		t.Helper()
		for {
			var u protocol.Update
			p.next(protocol.TypeUpdate, &u)
			if u.View.Over || u.Step > step {
				return
			}
			if in, ok := passOrForced(u); ok {
				p.say(protocol.TypeIntent, protocol.Intent{Intent: in})
			}
		}
	}
	playUntil(ann, 20)
	stop()
	h, stop = botHub(t, dir, time.Millisecond)
	back, _ := arrive(t, h, "Ann", w.Token)
	playUntil(back, 40)
	stop()

	files, err := filepath.Glob(filepath.Join(dir, "records", "*"+record.Ext))
	if err != nil || len(files) != 1 {
		t.Fatalf("records %v, %v", files, err)
	}
	rec, err := record.ReadFile(files[0])
	if err != nil {
		t.Fatal(err)
	}
	want := []record.Seat{{Seat: 0, Name: "Ann"}, {Seat: 1, Name: "Bot 1", Bot: protocol.BotStandard, BotN: 1}, {Seat: 2, Name: "Bot 2", Bot: protocol.BotHard, BotN: 2}}
	if !slices.Equal(rec.Header.Seats, want) {
		t.Errorf("record seats %+v, want %+v", rec.Header.Seats, want)
	}
	if rec.Resumes != 1 {
		t.Errorf("resumes %d, want 1", rec.Resumes)
	}
	var steps []engine.StepRecord
	bots := 0
	for _, st := range rec.Steps {
		var in engine.Intent
		if err := json.Unmarshal(st.Intent, &in); err != nil {
			t.Fatal(err)
		}
		if in.Player != 0 {
			bots++
		}
		steps = append(steps, engine.StepRecord{Intent: in, Checksum: st.Checksum})
	}
	if bots == 0 || len(steps) <= 40 {
		t.Errorf("%d steps, %d of bots; want over 40, some of bots", len(steps), bots)
	}
	if _, err := engine.Replay(replaySetup(t, rec.Header.Setup), steps); err != nil {
		t.Fatalf("the record does not replay: %v", err)
	}
}

// TestBotSeatRecordToken: a bot's seat has the empty token; a record
// request with an empty, a missing or an invalid token gets nothing
// from a game with bots, even once it is over (RP-05, 23.7).
func TestBotSeatRecordToken(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	path := filepath.Join(dir, "g1"+record.Ext)
	if err := os.WriteFile(path, []byte("rec"), 0o600); err != nil {
		t.Fatal(err)
	}
	h := startHub(t)
	room := &Room{tokens: []string{"tok", ""}, path: path}
	room.over.Store(true)
	done := make(chan struct{})
	h.send(hubRequest{run: func(h *Hub) {
		h.games = append(h.games, started{info: protocol.GameInfo{ID: "g1", Started: true}, room: room})
		close(done)
	}})
	<-done
	srv := httptest.NewServer(http.HandlerFunc(h.downloadRecord))
	defer srv.Close()
	for _, q := range []string{"game=g1&token=", "game=g1", "game=g1&token=%20", "game=g1&token=not-a-token"} {
		resp, err := http.Get(srv.URL + "/record?" + q) //nolint:noctx // test
		if err != nil {
			t.Fatal(err)
		}
		_ = resp.Body.Close() //nolint:errcheck // test
		if resp.StatusCode != http.StatusForbidden {
			t.Errorf("%s: %d, want forbidden", q, resp.StatusCode)
		}
	}
}

// ADR 040 item 6: a 2 vs 2 game's record keeps its teams, and the game
// replays from the header with every checksum and judge view (ADR 031).
func TestTeamRecordReplays(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	teams := []int{0, 1, 0, 1}                   // A B A B (R-WIN-06)
	opts := protocol.Options{NoDeckRatios: true} // b2 alone is short of the deck ratios
	setup := engineSetup(5, 4, []string{"b2"}, opts)
	setup.Teams = teams
	seats := []roomSeat{{name: "Ann", token: "a"}, {name: "Bo", token: "b"}, {name: "Cy", token: "c"}, {name: "Di", token: "d"}}
	room, err := NewRoom(setup, opts, seats)
	if err != nil {
		t.Fatal(err)
	}
	room.rc.records, room.path = dir, filepath.Join(dir, "g1"+record.Ext)
	room.recInfo = recordInfo{game: "g1", sets: []string{"b2"}}
	room.play([]engine.CardRef{"isaac", "cain", "samson", "judas"})
	g := room.game
	for range 60 { // whoever is asked attacks, or answers with the first allowed intent
		if g.Over {
			break
		}
		for p := range 4 {
			allowed := g.Allowed(engine.PlayerID(p))
			if len(allowed) == 0 {
				continue
			}
			in := allowed[0]
			for _, a := range allowed {
				if a.Kind == engine.IntentAttack {
					in = a
				}
			}
			if in.Kind == engine.IntentDiscard {
				in.Objects = in.Objects[:g.Waiting.Count]
			}
			events, aerr := room.apply(in)
			if aerr != nil {
				t.Fatalf("apply %+v: %v", in, aerr)
			}
			room.after(events, true)
			break
		}
	}
	room.closeRecord(g.Over)
	rec, err := record.ReadFile(room.path)
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(rec.Header.Setup.Teams, teams) {
		t.Fatalf("record teams %v, want %v", rec.Header.Setup.Teams, teams)
	}
	if len(rec.Steps) < 20 {
		t.Fatalf("the record has %d steps", len(rec.Steps))
	}
	replayed := replayViews(t, replaySetup(t, rec.Header.Setup), rec)
	if !slices.Equal(replayed.Teams, teams) {
		t.Errorf("replayed teams %v, want %v", replayed.Teams, teams)
	}
}
