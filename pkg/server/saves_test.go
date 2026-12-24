package server

import (
	"bytes"
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
	"testing"
	"time"

	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards/b2"
	"github.com/FourSoulsRepo/server/internal/store"
	"github.com/FourSoulsRepo/server/protocol"
)

// writeSave puts a saved game of a fresh 2-player game into dir, for
// Ann and Bob; it returns their seat tokens.
func writeSave(t testing.TB, dir, id, engineVersion string) (ann, bob string) {
	t.Helper()
	return writeSaveOf(t, dir, id, engineVersion, newToken(), newToken())
}

// writeSaveOf writes a save as writeSave does, for Ann's and Bob's
// given tokens.
func writeSaveOf(t testing.TB, dir, id, engineVersion, ann, bob string) (string, string) {
	t.Helper()
	g, _, err := engine.NewGame(engine.Setup{Seed: 5, Players: 2, Sets: []engine.CardSet{b2.Set}, BonusSouls: true})
	if err != nil {
		t.Fatal(err)
	}
	state, err := g.Save()
	if err != nil {
		t.Fatal(err)
	}
	f := store.Save{
		Format: store.Format, Engine: engineVersion, Game: id, Sets: []string{"b2"},
		Seats: []store.Seat{{Name: "Ann", Token: ann}, {Name: "Bob", Token: bob}}, State: state,
	}
	data, err := json.Marshal(f)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(dir, 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, id+store.SaveExt), data, 0o600); err != nil {
		t.Fatal(err)
	}
	return ann, bob
}

func startHubWithSaves(t *testing.T, saves string) *Hub {
	t.Helper()
	h := NewHub()
	h.rc.saves = saves
	ctx, cancel := context.WithCancel(context.Background())
	go h.Run(ctx)
	t.Cleanup(cancel)
	return h
}

// TestLoadChecks: a dedicated server loads a save only for its players,
// by their seat tokens (GR-02, owner answer 1): a player lists only the
// saves they hold a seat in, and a nickname alone claims nothing.
func TestLoadChecks(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	annToken, bobToken := writeSave(t, dir, "g1", engine.Version)
	writeSaveOf(t, dir, "g2", "0.0.0-older", annToken, bobToken)
	h := startHubWithSaves(t, dir)

	ann, _ := arrive(t, h, "Ann", annToken)
	var games protocol.Games
	ann.next(protocol.TypeGames, &games)
	if len(games.Saves) != 2 || games.Saves[0].ID != "g1" || games.Saves[1].ID != "g2" {
		t.Fatalf("Ann's saves %+v, want g1 and g2", games.Saves)
	}
	ann.say(protocol.TypeLoad, protocol.Load{Save: "g2"})
	if code := ann.failure(); code != protocol.ErrSaveVersion {
		t.Errorf("an older save: %s", code)
	}
	ann.say(protocol.TypeLoad, protocol.Load{Save: "../g1"})
	if code := ann.failure(); code != protocol.ErrNoSave {
		t.Errorf("a path: %s", code)
	}
	cy, _ := arrive(t, h, "Cy", "")
	games = protocol.Games{} // an empty list leaves the saves out
	cy.next(protocol.TypeGames, &games)
	if len(games.Saves) != 0 {
		t.Errorf("a stranger lists saves %+v", games.Saves)
	}
	// A save with no seat of theirs is one that is not there (GR-90):
	// the same answer, byte for byte, as for an id with no save, so a
	// stranger learns no id. Even its engine version stays hidden.
	cy.say(protocol.TypeLoad, protocol.Load{Save: "g404"})
	none := cy.next(protocol.TypeError, nil).Data
	for _, id := range []string{"g1", "g2"} {
		cy.say(protocol.TypeLoad, protocol.Load{Save: id})
		if got := cy.next(protocol.TypeError, nil).Data; string(got) != string(none) {
			t.Errorf("a stranger loads %s: %s; for no save: %s", id, got, none)
		}
	}
	if !bytes.Contains(none, []byte(protocol.ErrNoSave)) || bytes.Contains(none, []byte(dir)) {
		t.Errorf("no save: %s, want %s and no folder", none, protocol.ErrNoSave)
	}
	// A nickname is no seat on a dedicated server.
	fakeBob, _ := arrive(t, h, "Bob", "")
	fakeBob.say(protocol.TypeLoad, protocol.Load{Save: "g1"})
	if got := fakeBob.next(protocol.TypeError, nil).Data; string(got) != string(none) {
		t.Errorf("a stranger called Bob: %s", got)
	}

	ann.say(protocol.TypeLoad, protocol.Load{Save: "g1"})
	var tb protocol.Table
	ann.next(protocol.TypeTable, &tb)
	if tb.You != 0 || tb.Loaded != "g1" || tb.Seats[1].Name != "Bob" || tb.Seats[1].Connected {
		t.Fatalf("table %+v", tb)
	}
	// The loaded table is no row of a stranger's list either.
	cy.say(protocol.TypeList, struct{}{})
	games = protocol.Games{}
	cy.next(protocol.TypeGames, &games)
	if len(games.Games) != 0 || len(games.Saves) != 0 {
		t.Errorf("a stranger lists %+v", games)
	}
	// Its open table is one that is not there too: a join answers as
	// for an id with no table (GR-90), and so does a load.
	cy.say(protocol.TypeJoin, protocol.Join{Game: "g404"})
	noCode, noKey := cy.refusal()
	for _, p := range []*player{cy, fakeBob} {
		p.say(protocol.TypeJoin, protocol.Join{Game: "g1"})
		if code, key := p.refusal(); code != noCode || key != noKey || code != protocol.ErrNoGame {
			t.Errorf("a stranger joins: %s %s; for no table: %s %s", code, key, noCode, noKey)
		}
		p.say(protocol.TypeLoad, protocol.Load{Save: "g1"})
		if got := p.next(protocol.TypeError, nil).Data; string(got) != string(none) {
			t.Errorf("a stranger loads the open table: %s", got)
		}
	}
	// Bob's token takes him back to his seat of the open table at once.
	bob, w := arrive(t, h, "Bob", bobToken)
	bob.next(protocol.TypeTable, &tb)
	if w.Seat != 1 || tb.You != 1 {
		t.Errorf("Bob back at seat %d, table seat %d; want 1", w.Seat, tb.You)
	}
	ann.say(protocol.TypeReady, protocol.Ready{Ready: true})
	bob.say(protocol.TypeReady, protocol.Ready{Ready: true})
	var u protocol.Update
	bob.next(protocol.TypeUpdate, &u)
	if u.Seats[0].Name != "Ann" || len(u.View.Players) != 2 {
		t.Fatalf("continued game %+v", u.Seats)
	}
	if _, err := os.Stat(filepath.Join(dir, "g1"+store.SaveExt)); !os.IsNotExist(err) {
		t.Error("the save was not removed once the game went on")
	}
}

// TestSaveTakeoverRefused is the 35.1 probe (GR-02) as a test: on a
// dedicated server strangers who say hello as the save's players, Ann
// and Bob, see no save, get no seat, and the save stays on disk.
func TestSaveTakeoverRefused(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	writeSave(t, dir, "g7", engine.Version)
	h := startHubWithSaves(t, dir)
	for _, name := range []string{"Spy", "Ann", "Bob"} {
		p, _ := arrive(t, h, name, "") // not their tokens
		var games protocol.Games
		p.next(protocol.TypeGames, &games)
		if len(games.Saves) != 0 {
			t.Errorf("%s lists saves %+v", name, games.Saves)
		}
		p.say(protocol.TypeLoad, protocol.Load{Save: "g7"})
		if code := p.failure(); code != protocol.ErrNoSave { // as no save (GR-90)
			t.Errorf("%s loads g7: %s, want %s", name, code, protocol.ErrNoSave)
		}
	}
	if _, err := os.Stat(store.SavePath(dir, "g7")); err != nil {
		t.Errorf("the save is gone: %v", err)
	}
}

// TestNameClaimsOnAppHost: the app's own host keeps the nickname
// fallback (owner answer 1.3, N-11): every save is listed, and a friend
// whose app lost the token comes back by nickname. Only the host opens
// a save there (N-17).
func TestNameClaimsOnAppHost(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	writeSave(t, dir, "g1", engine.Version)
	h := NewHub()
	h.rc.saves, h.hostOnly = dir, true
	ctx, cancel := context.WithCancel(context.Background())
	t.Cleanup(cancel)
	go h.Run(ctx)

	ann, _ := arriveLocal(t, h, "Ann")
	var games protocol.Games
	ann.next(protocol.TypeGames, &games)
	if len(games.Saves) != 1 {
		t.Fatalf("the host's saves %+v", games.Saves)
	}
	ann.say(protocol.TypeLoad, protocol.Load{Save: "g1"})
	var tb protocol.Table
	ann.next(protocol.TypeTable, &tb)
	if tb.You != 0 {
		t.Fatalf("the host's seat %d", tb.You)
	}
	bob, _ := arrive(t, h, "Bob", "")
	bob.say(protocol.TypeJoin, protocol.Join{Game: "g1"})
	bob.next(protocol.TypeTable, &tb)
	if tb.You != 1 {
		t.Errorf("Bob's seat %d", tb.You)
	}
}

// TestBotsSaveAndLoad: a saved game keeps its bots' levels and numbers.
// Loaded, its table seats them at once, ready; nobody takes a bot's
// seat, not even a player called "Bot 1"; the game starts when its
// player is back, and the bots play on. A server that does not allow a
// saved bot's level refuses the load, as it refuses seating that bot
// (ADR 033, Decisions 16.1, 16.2, 17.1; 23.9).
func TestBotsSaveAndLoad(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	h, _ := botHub(t, dir, time.Millisecond)
	ann, _ := arrive(t, h, "Ann", "")
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 3})
	ann.next(protocol.TypeTable, nil)
	ann.seatBot(1, protocol.BotStandard)
	ann.seatBot(2, protocol.BotHard)
	ann.say(protocol.TypeReady, protocol.Ready{Ready: true})
	saved, asked := "", false
	for saved == "" {
		e := ann.nextOf(protocol.TypeUpdate, protocol.TypeSaved)
		if e.Type == protocol.TypeSaved {
			var s protocol.Saved
			if err := e.Unpack(&s); err != nil {
				t.Fatal(err)
			}
			saved = s.Save
			continue
		}
		var u protocol.Update
		if err := e.Unpack(&u); err != nil {
			t.Fatal(err)
		}
		if u.View.Over {
			t.Fatal("the game ended before the save")
		}
		if !asked && u.Step > 10 && u.View.Turn.Active != 0 {
			ann.say(protocol.TypeSave, struct{}{}) // in a bot's turn
			asked = true
			continue
		}
		if in, ok := passOrForced(u); ok {
			ann.say(protocol.TypeIntent, protocol.Intent{Intent: in})
		}
	}
	f, err := store.ReadSave(filepath.Join(dir, "saves"), saved)
	if err != nil {
		t.Fatal(err)
	}
	want := []store.Seat{{Name: "Ann", Token: f.Seats[0].Token}, {Name: "Bot 1", Bot: protocol.BotStandard, BotN: 1}, {Name: "Bot 2", Bot: protocol.BotHard, BotN: 2}}
	if !slices.Equal(f.Seats, want) || f.Seats[0].Token == "" {
		t.Fatalf("saved seats %+v, want %+v", f.Seats, want)
	}

	// A server of standard bots only refuses it.
	strict := NewHub()
	strict.rc.saves, strict.bots = h.rc.saves, []string{protocol.BotStandard}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go strict.Run(ctx)
	sa, _ := arrive(t, strict, "Ann", f.Seats[0].Token) // only a player of it hears more than "no save" (GR-90)
	sa.say(protocol.TypeLoad, protocol.Load{Save: saved})
	if code, key := sa.refusal(); code != protocol.ErrBadSetup || key != "error.bot_level" {
		t.Errorf("a hard bot on a server of standard bots: %s %s", code, key)
	}

	// "Bot 1" is no player of the save.
	impostor, _ := arrive(t, h, "Bot 1", "")
	impostor.say(protocol.TypeLoad, protocol.Load{Save: saved})
	if code := impostor.failure(); code != protocol.ErrNoSave { // as no save (GR-90)
		t.Errorf("a player called Bot 1 loads: %s", code)
	}

	ann.say(protocol.TypeLoad, protocol.Load{Save: saved})
	var tb protocol.Table
	ann.next(protocol.TypeTable, &tb)
	for i, s := range tb.Seats[1:] {
		if s.Bot != want[i+1].Bot || s.BotN != i+1 || s.Name != want[i+1].Name || !s.Ready {
			t.Errorf("seat %d of the loaded table %+v, want a ready bot", i+1, s)
		}
	}
	impostor.say(protocol.TypeJoin, protocol.Join{Game: tb.Game})
	if code := impostor.failure(); code != protocol.ErrNoGame { // as no table (GR-90)
		t.Errorf("a player called Bot 1 joins: %s", code)
	}
	// A saved game's seats are its own: no bot changes there (Decision 16).
	ann.say(protocol.TypeBot, protocol.Bot{Seat: 1, Level: protocol.BotHard})
	if code, key := ann.refusal(); code != protocol.ErrBadSetup || key != "error.bot_saved" {
		t.Errorf("a bot changed at a saved game's table: %s %s", code, key)
	}
	ann.say(protocol.TypeReady, protocol.Ready{Ready: true})
	var u protocol.Update
	ann.next(protocol.TypeUpdate, &u)
	if u.Step != f.Step || u.Pause != nil {
		t.Fatalf("the loaded game at step %d, pause %+v; want step %d, going on", u.Step, u.Pause, f.Step)
	}
	turn := u.View.Turn.Number
	for u.View.Turn.Number < turn+3 { // a whole turn of a bot
		if u.View.Over {
			return
		}
		if in, ok := passOrForced(u); ok {
			ann.say(protocol.TypeIntent, protocol.Intent{Intent: in})
		}
		u = protocol.Update{}
		ann.next(protocol.TypeUpdate, &u)
		if u.Pause != nil {
			t.Fatalf("the loaded game paused: %+v", u.Pause)
		}
	}
}

// nextOf waits for the next message of one of the given types.
func (p *player) nextOf(types ...string) protocol.Envelope {
	p.t.Helper()
	for {
		select {
		case msg := <-p.conn.out:
			e, err := protocol.Decode(msg)
			if err != nil {
				p.t.Fatal(err)
			}
			if slices.Contains(types, e.Type) {
				return e
			}
		case <-time.After(5 * time.Second):
			p.t.Fatalf("no %v message", types)
			return protocol.Envelope{}
		}
	}
}

// TestSaveAndLoadAtOnce: a load sent the moment saved arrives gets its
// table, in a normal game as in a challenge (19.198).
func TestSaveAndLoadAtOnce(t *testing.T) {
	t.Parallel()
	h := startHubWithSaves(t, t.TempDir())
	players := startTableWith(t, h, protocol.Create{Seats: 2})
	players[0].next(protocol.TypeUpdate, nil)
	players[0].say(protocol.TypeSave, struct{}{})
	var saved protocol.Saved
	players[0].next(protocol.TypeSaved, &saved)
	players[0].say(protocol.TypeLoad, protocol.Load(saved))
	var tb protocol.Table
	players[0].next(protocol.TypeTable, &tb)
	if tb.Loaded != saved.Save {
		t.Fatalf("loaded table %+v", tb)
	}
}

// TestEndAndCreateAtOnce: a create sent the moment the end notice
// arrives gets its table (19.198, 5.24).
func TestEndAndCreateAtOnce(t *testing.T) {
	t.Parallel()
	h := startHubWithSaves(t, t.TempDir())
	players := startTableWith(t, h, protocol.Create{Seats: 2})
	players[0].next(protocol.TypeUpdate, nil)
	players[0].say(protocol.TypeEnd, struct{}{})
	players[0].next(protocol.TypeNotice, nil)
	players[0].say(protocol.TypeCreate, protocol.Create{Seats: 2})
	players[0].next(protocol.TypeTable, nil)
}

// ownSeat is the seat whose hand u shows: the viewer's own (a hand is
// shown only to its player in a free-for-all or 2 vs 2 game).
func ownSeat(t *testing.T, u protocol.Update) int {
	t.Helper()
	seat := -1
	for i, pl := range u.View.Players {
		if pl.Hand != nil {
			if seat >= 0 {
				t.Fatalf("two hands shown: seats %d and %d", seat, i)
			}
			seat = i
		}
	}
	if seat < 0 {
		t.Fatal("no hand shown")
	}
	return seat
}

// handIDs are the object IDs of a seat's hand in u.
func handIDs(u protocol.Update, seat int) []engine.ObjectID {
	var ids []engine.ObjectID
	for _, c := range u.View.Players[seat].Hand {
		ids = append(ids, c.ID)
	}
	return ids
}

// TestLoadedRandomSeatsKept: a saved game with Random seats on comes
// back with every player in their saved seat, with their own hand and
// character; a 2 vs 2 save keeps its teams too (19.253). Expected seats
// come from the save itself: its game seats are final (UC-09 step 4,
// N-11 "goes on exactly as saved"; ADR 040, item 2.5: a saved game
// keeps its seats and teams).
func TestLoadedRandomSeatsKept(t *testing.T) {
	t.Parallel()
	// The seed's shuffle moves the saved seats, so a second shuffle at
	// load would show (checked below).
	const seed = 7
	for _, mode := range []string{"", protocol.TeamsABAB} {
		t.Run("teams="+mode, func(t *testing.T) {
			dir := t.TempDir()
			h := NewHub()
			h.rc.saves, h.testSeeds = dir, true
			ctx, cancel := context.WithCancel(context.Background())
			t.Cleanup(cancel)
			go h.Run(ctx)
			players := startTableWith(t, h, protocol.Create{Seats: 4, Options: &protocol.Options{RandomSeats: true, Seed: seed, Teams: mode}})
			type held struct {
				seat      int
				character engine.ObjectID
				hand      []engine.ObjectID
			}
			before := make([]held, len(players))
			var first protocol.Update
			host := -1
			for i, p := range players {
				var u protocol.Update
				p.next(protocol.TypeUpdate, &u)
				s := ownSeat(t, u)
				before[i] = held{seat: s, character: u.View.Players[s].Character.ID, hand: handIDs(u, s)}
				if s == 0 {
					host = i
				}
				first = u
			}
			players[host].say(protocol.TypeSave, struct{}{})
			var saved protocol.Saved
			players[host].next(protocol.TypeSaved, &saved)
			f, err := store.ReadSave(dir, saved.Save)
			if err != nil {
				t.Fatal(err)
			}
			// The save's seats are the game's seats (the source of truth).
			want := make([]string, len(f.Seats))
			again := make([]roomSeat, len(f.Seats))
			for i, s := range f.Seats {
				want[i], again[i] = s.Name, roomSeat{name: s.Name, token: s.Token}
			}
			if got := seatNames(first.Seats); !slices.Equal(got, want) {
				t.Fatalf("saved seats %q, game seats %q", want, got)
			}
			shuffleSeats(again, seed)
			if slices.EqualFunc(again, f.Seats, func(r roomSeat, s store.Seat) bool { return r.name == s.Name }) {
				t.Fatalf("seed %d does not move the saved seats %q; pick another", seed, want)
			}

			players[host].say(protocol.TypeLoad, protocol.Load(saved))
			players[host].next(protocol.TypeTable, nil)
			for i, p := range players {
				if i != host {
					p.say(protocol.TypeJoin, protocol.Join{Game: saved.Save})
					p.next(protocol.TypeTable, nil)
				}
			}
			for _, p := range players {
				p.say(protocol.TypeReady, protocol.Ready{Ready: true})
			}
			for i, p := range players {
				var u protocol.Update
				p.next(protocol.TypeUpdate, &u)
				if got := seatNames(u.Seats); !slices.Equal(got, want) {
					t.Errorf("continued game seats %q, want the saved %q", got, want)
				}
				s := ownSeat(t, u)
				now := held{seat: s, character: u.View.Players[s].Character.ID, hand: handIDs(u, s)}
				if now.seat != before[i].seat || now.character != before[i].character || !slices.Equal(now.hand, before[i].hand) {
					t.Errorf("%s continues as %+v, saved as %+v", f.Seats[before[i].seat].Name, now, before[i])
				}
				if !slices.Equal(u.View.Teams, first.View.Teams) {
					t.Errorf("continued teams %v, saved %v", u.View.Teams, first.View.Teams)
				}
			}
		})
	}
}
