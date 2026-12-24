package server

import (
	"context"
	"encoding/json"
	"net/http"
	"os"
	"slices"
	"testing"
	"time"

	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/server/internal/config"
	"github.com/FourSoulsRepo/server/internal/store"
	"github.com/FourSoulsRepo/server/protocol"
)

// Lobby cost (35.7): the save index, the save limits, lists encoded
// once and coalesced, and /status without the hub (GR-34, GR-35).

// writeSaveAt puts a save in dir that lists, saved at saved, with a
// human seat for each token. Its state is no game: it lists, it does
// not load.
func writeSaveAt(t *testing.T, dir, id string, saved time.Time, tokens ...string) {
	t.Helper()
	f := store.Save{Format: store.Format, Engine: engine.Version, Game: id, Saved: saved, Sets: []string{"b2"}, State: json.RawMessage(`{}`)}
	for _, tok := range tokens {
		f.Seats = append(f.Seats, store.Seat{Name: "P" + tok[:4], Token: tok})
	}
	data, err := json.Marshal(f)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(dir, 0o750); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(store.SavePath(dir, id), data, 0o600); err != nil {
		t.Fatal(err)
	}
}

func exists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}

// indexIDs asks the hub for the ids in its save index.
func indexIDs(t *testing.T, h *Hub) []string {
	t.Helper()
	ids, err := ask(t.Context(), h, 2, func(h *Hub) []string {
		var out []string
		for _, s := range h.savedGames {
			out = append(out, s.info.ID)
		}
		return out
	})
	if err != nil {
		t.Fatal(err)
	}
	return ids
}

// waitFor polls ok for up to 5 s.
func waitFor(t *testing.T, what string, ok func() bool) {
	t.Helper()
	for end := time.Now().Add(5 * time.Second); time.Now().Before(end); time.Sleep(5 * time.Millisecond) {
		if ok() {
			return
		}
	}
	t.Fatalf("still not %s", what)
}

// TestSaveIndexReadsNoFile: a list comes from the hub's index, not the
// folder (GR-34): a save cut on disk after the start is still listed
// and not renamed. The load reads the file: then the cut save becomes
// .bad (GR-26) and leaves the index and the list.
func TestSaveIndexReadsNoFile(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	annToken, _ := writeSave(t, dir, "g1", engine.Version)
	h := startHubWithSaves(t, dir)
	ann, _ := arrive(t, h, "Ann", annToken)
	var games protocol.Games
	ann.next(protocol.TypeGames, &games)
	if len(games.Saves) != 1 {
		t.Fatalf("saves %+v, want g1", games.Saves)
	}
	if err := os.WriteFile(store.SavePath(dir, "g1"), []byte(`{"format":`), 0o600); err != nil {
		t.Fatal(err)
	}
	ann.say(protocol.TypeList, struct{}{})
	games = protocol.Games{}
	ann.next(protocol.TypeGames, &games)
	if len(games.Saves) != 1 || exists(store.SavePath(dir, "g1")+store.BadExt) {
		t.Fatalf("a list read the folder: saves %+v", games.Saves)
	}
	ann.say(protocol.TypeLoad, protocol.Load{Save: "g1"})
	if code := ann.failure(); code != protocol.ErrNoSave {
		t.Errorf("a cut save loads: %s", code)
	}
	if !exists(store.SavePath(dir, "g1") + store.BadExt) {
		t.Error("the cut save is not .bad")
	}
	if ids := indexIDs(t, h); len(ids) != 0 {
		t.Errorf("index %v after the bad load, want empty", ids)
	}
}

// TestSaveIndexFollowsGames: a save a room writes is in the index, so
// its player lists it; once its game goes on, it leaves the index, as
// its file leaves the folder (UC-09).
func TestSaveIndexFollowsGames(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	h := startHubWithSaves(t, dir)
	players := startTableWith(t, h, protocol.Create{Seats: 2})
	players[0].next(protocol.TypeUpdate, nil)
	players[0].say(protocol.TypeSave, struct{}{})
	var saved protocol.Saved
	players[0].next(protocol.TypeSaved, &saved)
	// The room posts the save to the hub before saved goes out; the hub
	// may take it a moment later.
	waitFor(t, "in the index", func() bool { return slices.Equal(indexIDs(t, h), []string{saved.Save}) })
	players[0].say(protocol.TypeList, struct{}{})
	games := protocol.Games{}
	for len(games.Saves) == 0 { // a lobby list may come first
		players[0].next(protocol.TypeGames, &games)
	}
	if games.Saves[0].ID != saved.Save || games.Saves[0].Host != games.Saves[0].Seats[0] {
		t.Errorf("listed %+v", games.Saves)
	}
	players[0].say(protocol.TypeLoad, protocol.Load(saved))
	players[0].next(protocol.TypeTable, nil)
	players[1].say(protocol.TypeJoin, protocol.Join{Game: saved.Save})
	players[1].next(protocol.TypeTable, nil)
	for _, p := range players {
		p.say(protocol.TypeReady, protocol.Ready{Ready: true})
	}
	players[0].next(protocol.TypeUpdate, nil)
	waitFor(t, "out of the index", func() bool { return len(indexIDs(t, h)) == 0 })
	if exists(store.SavePath(dir, saved.Save)) {
		t.Error("the save file stays")
	}
}

// TestSaveRetention: a dedicated server deletes a save save_days after
// it was saved (owner answer 5 of step 35: 30 days), at its start and
// at its checks; a save at a loaded table stays. save_days 0 and the
// app's host keep every save.
func TestSaveRetention(t *testing.T) {
	t.Parallel()
	now := time.Date(2026, 12, 23, 12, 0, 0, 0, time.UTC)
	day := 24 * time.Hour
	run := func(t *testing.T, days int, hostOnly bool) (*Hub, *fakeClock, string) {
		t.Helper()
		dir := t.TempDir()
		ann := newToken()
		writeSaveAt(t, dir, "g1", now.Add(-31*day), ann) // past 30 days
		writeSaveAt(t, dir, "g2", now.Add(-29*day), ann) // within them
		h, clock := startAbuseHub(t, func(h *Hub) { h.rc.saves, h.saveDays, h.hostOnly = dir, days, hostOnly })
		return h, clock, dir
	}
	t.Run("dedicated", func(t *testing.T) {
		h, clock, dir := run(t, config.DefaultSaveDays, false)
		if ids := indexIDs(t, h); !slices.Equal(ids, []string{"g2"}) || exists(store.SavePath(dir, "g1")) {
			t.Fatalf("after the start: index %v, g1 on disk %v; want only g2", ids, exists(store.SavePath(dir, "g1")))
		}
		clock.Add(2 * day) // g2 is 31 days old now
		waitFor(t, "g2 deleted", func() bool { return !exists(store.SavePath(dir, "g2")) })
		if ids := indexIDs(t, h); len(ids) != 0 {
			t.Errorf("index %v", ids)
		}
	})
	t.Run("in use", func(t *testing.T) {
		dir := t.TempDir()
		annToken, _ := writeSave(t, dir, "g1", engine.Version)
		f, err := store.ReadSave(dir, "g1")
		if err != nil {
			t.Fatal(err)
		}
		f.Saved = now // the fake clock's start (startAbuseHub)
		data, err := json.Marshal(f)
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(store.SavePath(dir, "g1"), data, 0o600); err != nil {
			t.Fatal(err)
		}
		h, clock := startAbuseHub(t, func(h *Hub) { h.rc.saves, h.saveDays = dir, config.DefaultSaveDays })
		ann, _ := arrive(t, h, "Ann", annToken)
		ann.say(protocol.TypeLoad, protocol.Load{Save: "g1"})
		ann.next(protocol.TypeTable, nil)
		clock.Add(31 * day)
		time.Sleep(50 * time.Millisecond) // ten checks
		if !exists(store.SavePath(dir, "g1")) {
			t.Error("the save of a loaded table was deleted")
		}
	})
	for _, c := range []struct {
		name     string
		days     int
		hostOnly bool
	}{{"save_days 0", 0, false}, {"app host", config.DefaultSaveDays, true}} {
		t.Run(c.name, func(t *testing.T) {
			h, _, _ := run(t, c.days, c.hostOnly)
			if ids := indexIDs(t, h); !slices.Equal(ids, []string{"g1", "g2"}) {
				t.Errorf("index %v, want both kept", ids)
			}
		})
	}
}

// TestSaveCapPerToken: a dedicated server keeps at most 10 saves per
// player token (owner answer 5 of step 35); a new save over it deletes
// that token's oldest. A shared save counts for each of its players and
// goes for all of them; a save in use and the new one stay; saving a
// loaded game again counts once.
func TestSaveCapPerToken(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	t0 := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	ann, bob, cy := newToken(), newToken(), newToken()
	ids := []string{"g1", "g2", "g3", "g4", "g5", "g6", "g7", "g8", "g9", "g10"}
	for i, id := range ids { // g1 the oldest
		tokens := []string{ann}
		if id == "g3" {
			tokens = append(tokens, bob)
		}
		writeSaveAt(t, dir, id, t0.Add(time.Duration(i)*time.Hour), tokens...)
	}
	h := NewHub()
	h.rc.saves = dir
	h.indexSaves()
	h.tables = []*table{{id: "g1", loaded: &store.Save{Game: "g1"}}} // g1 is in use

	put := func(id string, saved time.Time, tokens ...string) {
		writeSaveAt(t, dir, id, saved, tokens...)
		f, err := store.ReadSave(dir, id)
		if err != nil {
			t.Fatal(err)
		}
		h.putSave(listedOf(f, time.Time{}))
	}
	put("g11", t0.Add(20*time.Hour), ann, cy) // Ann's 11th: g2 goes, not g1
	if exists(store.SavePath(dir, "g2")) || !exists(store.SavePath(dir, "g1")) || !exists(store.SavePath(dir, "g11")) {
		t.Fatalf("after g11: g1 %v, g2 %v, g11 %v; want g2 gone", exists(store.SavePath(dir, "g1")), exists(store.SavePath(dir, "g2")), exists(store.SavePath(dir, "g11")))
	}
	put("g12", t0.Add(21*time.Hour), ann) // next: g3, Bob's too
	if exists(store.SavePath(dir, "g3")) {
		t.Error("the shared g3 stays over Ann's cap")
	}
	put("g12", t0.Add(22*time.Hour), ann) // the same game again
	want := []string{"g1", "g10", "g11", "g12", "g4", "g5", "g6", "g7", "g8", "g9"}
	var got []string
	for _, s := range h.savedGames {
		got = append(got, s.info.ID)
	}
	if !slices.Equal(got, want) {
		t.Errorf("index %v, want %v", got, want)
	}
	for _, id := range want {
		if !exists(store.SavePath(dir, id)) {
			t.Errorf("%s deleted", id)
		}
	}
}

// TestSaveCapTotal: with max_saves a dedicated server keeps at most
// that many saves of all players together (owner answer 22 of step 35):
// a new save over it deletes the oldest; a save in use and the new one
// stay. 0 is no cap, and the app's host ignores it (owner answer 20).
func TestSaveCapTotal(t *testing.T) {
	t.Parallel()
	t0 := time.Date(2026, 12, 1, 0, 0, 0, 0, time.UTC)
	ids := func(h *Hub) []string {
		var got []string
		for _, s := range h.savedGames {
			got = append(got, s.info.ID)
		}
		return got
	}
	run := func(t *testing.T, maxSaves int, hostOnly bool) (*Hub, func(id string, at int)) {
		t.Helper()
		dir := t.TempDir()
		for i, id := range []string{"g1", "g2", "g3"} { // g1 the oldest, each its own player
			writeSaveAt(t, dir, id, t0.Add(time.Duration(i)*time.Hour), newToken())
		}
		h := NewHub()
		h.rc.saves, h.maxSaves, h.hostOnly = dir, maxSaves, hostOnly
		h.indexSaves()
		put := func(id string, at int) {
			writeSaveAt(t, dir, id, t0.Add(time.Duration(at)*time.Hour), newToken())
			f, err := store.ReadSave(dir, id)
			if err != nil {
				t.Fatal(err)
			}
			h.putSave(listedOf(f, time.Time{}))
		}
		return h, put
	}
	t.Run("cap reached", func(t *testing.T) {
		h, put := run(t, 3, false)
		h.tables = []*table{{id: "g1", loaded: &store.Save{Game: "g1"}}} // g1 is in use
		put("g4", 10)                                                    // a 4th of 3: g2 goes, not g1
		if got, want := ids(h), []string{"g1", "g3", "g4"}; !slices.Equal(got, want) {
			t.Fatalf("index %v, want %v", got, want)
		}
		if exists(store.SavePath(h.rc.saves, "g2")) {
			t.Error("g2 still on disk")
		}
		h.tables = nil
		put("g5", 11) // now g1 is free and the oldest
		if got, want := ids(h), []string{"g3", "g4", "g5"}; !slices.Equal(got, want) {
			t.Errorf("index %v, want %v", got, want)
		}
	})
	t.Run("lowered cap at the start", func(t *testing.T) {
		h, _ := run(t, 2, false)
		if got, want := ids(h), []string{"g2", "g3"}; !slices.Equal(got, want) {
			t.Errorf("index %v, want %v", got, want)
		}
	})
	t.Run("the new save stays", func(t *testing.T) {
		h, put := run(t, 1, false)
		h.tables = []*table{{id: "g3", loaded: &store.Save{Game: "g3"}}} // the only one left
		put("g4", 10)
		if got, want := ids(h), []string{"g3", "g4"}; !slices.Equal(got, want) {
			t.Errorf("index %v, want %v: the one in use and the new one", got, want)
		}
	})
	for _, c := range []struct {
		name     string
		maxSaves int
		hostOnly bool
	}{{"max_saves 0", 0, false}, {"app host", 1, true}} {
		t.Run(c.name, func(t *testing.T) {
			h, put := run(t, c.maxSaves, c.hostOnly)
			put("g4", 10)
			if got, want := ids(h), []string{"g1", "g2", "g3", "g4"}; !slices.Equal(got, want) {
				t.Errorf("index %v, want every save kept", got)
			}
		})
	}
}

// rawGames waits for the next games message on p's connection, as its
// bytes.
func (p *player) rawGames() []byte {
	p.t.Helper()
	for {
		select {
		case msg := <-p.conn.out:
			if e, err := protocol.Decode(msg); err == nil && e.Type == protocol.TypeGames {
				return msg
			}
		case <-time.After(5 * time.Second):
			p.t.Fatal("no games message")
			return nil
		}
	}
}

// TestLobbyListEncodedOnce: one lobby change encodes each distinct list
// once and sends those bytes (GR-35): strangers share one; a save's
// player gets their own, with the save; on the app's host all share.
func TestLobbyListEncodedOnce(t *testing.T) {
	t.Parallel()
	for _, hostOnly := range []bool{false, true} {
		dir := t.TempDir()
		annToken, _ := writeSave(t, dir, "g1", engine.Version)
		h := NewHub()
		h.rc.saves, h.hostOnly, h.lobbyGap = dir, hostOnly, 0
		ctx, cancel := context.WithCancel(context.Background())
		go h.Run(ctx)
		ann, _ := arrive(t, h, "Ann", annToken)
		cy, _ := arrive(t, h, "Cy", "")
		dee, _ := arrive(t, h, "Dee", "")
		for _, p := range []*player{ann, cy, dee} {
			p.next(protocol.TypeGames, nil) // the hello's own list
		}
		h.post(hubRequest{run: (*Hub).lobbyChanged})
		a, c, d := ann.rawGames(), cy.rawGames(), dee.rawGames()
		if &c[0] != &d[0] {
			t.Errorf("host only %v: two strangers got lists encoded apart", hostOnly)
		}
		if same := &a[0] == &c[0]; same != hostOnly {
			t.Errorf("host only %v: the save's player shares the strangers' bytes: %v", hostOnly, same)
		}
		var games protocol.Games
		if e, err := protocol.Decode(a); err != nil || e.Unpack(&games) != nil || len(games.Saves) != 1 {
			t.Errorf("Ann's list %s", a)
		}
		cancel()
	}
}

// TestLobbyBroadcastsCoalesced: a burst of lobby changes reaches a
// lobby client as at most one list per lobbyGap: the first at once, the
// last state after the gap (GR-35, about 250 ms).
func TestLobbyBroadcastsCoalesced(t *testing.T) {
	t.Parallel()
	h := NewHub()
	h.lobbyGap = 300 * time.Millisecond
	ctx, cancel := context.WithCancel(context.Background())
	t.Cleanup(cancel)
	go h.Run(ctx)
	lurker, _ := arrive(t, h, "Lurker", "")
	lurker.next(protocol.TypeGames, nil)
	for i := range 6 {
		p, _ := arrive(t, h, "Host", "")
		p.say(protocol.TypeCreate, protocol.Create{Seats: 2 + i%3})
	}
	type got struct {
		at    time.Time
		games int
	}
	var lists []got
	for end := time.After(1500 * time.Millisecond); ; {
		select {
		case msg := <-lurker.conn.out:
			var games protocol.Games
			e, err := protocol.Decode(msg)
			if err != nil || e.Type != protocol.TypeGames || e.Unpack(&games) != nil {
				continue
			}
			lists = append(lists, got{time.Now(), len(games.Games)})
			continue
		case <-end:
		}
		break
	}
	if len(lists) == 0 || lists[len(lists)-1].games != 6 {
		t.Fatalf("lists %+v; the last must show all 6 tables", lists)
	}
	// Six creates in 1.5 s: at most 1 + 1.5 s / 300 ms lists, and none
	// sooner than a gap after the one before (a little slack for timers).
	if len(lists) > 6 {
		t.Errorf("%d lists for 6 changes", len(lists))
	}
	for i := 1; i < len(lists); i++ {
		if d := lists[i].at.Sub(lists[i-1].at); d < 250*time.Millisecond {
			t.Errorf("lists %d and %d %s apart", i-1, i, d)
		}
	}
}

// TestPresenceEncodedOnce: a presence goes to every other client as the
// same bytes, encoded once (GR-35), and never back to its sender.
func TestPresenceEncodedOnce(t *testing.T) {
	t.Parallel()
	conns := []*memConn{newMemConn(), newMemConn(), newMemConn()}
	r := &Room{rc: roomConfig{presence: true}}
	for _, c := range conns {
		r.clients = append(r.clients, &Client{conn: c, seat: -1})
	}
	r.relayPresence(r.clients[0], protocol.Presence{Seat: 0})
	if len(conns[0].out) != 0 {
		t.Error("the sender got its presence")
	}
	b, c := <-conns[1].out, <-conns[2].out
	if &b[0] != &c[0] {
		t.Error("the presence was encoded per client")
	}
}

// TestStatusWithoutHub: /status answers from the hub's last status, so
// a busy lobby never holds it (35.7); the count is still the tables'.
func TestStatusWithoutHub(t *testing.T) {
	t.Parallel()
	srv, _ := startLAN(t, false)
	p, _ := arrive(t, srv.h, "Ann", "")
	p.say(protocol.TypeCreate, protocol.Create{Seats: 2})
	p.next(protocol.TypeTable, nil)
	release := make(chan struct{})
	srv.h.send(hubRequest{run: func(*Hub) { <-release }})
	defer close(release)
	client := http.Client{Timeout: time.Second}
	resp, err := client.Get("http://" + srv.Addr() + "/status") //nolint:noctx // test
	if err != nil {
		t.Fatalf("/status while the hub is busy: %v", err)
	}
	defer resp.Body.Close() //nolint:errcheck // test
	var st protocol.ServerStatus
	if err := json.NewDecoder(resp.Body).Decode(&st); err != nil || st.Open != 1 {
		t.Errorf("status %+v, %v; want 1 open", st, err)
	}
}
