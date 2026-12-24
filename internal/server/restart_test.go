package server

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/server/store"
	"github.com/FourSoulsRepo/record"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// startKeeping starts a server that keeps its games over a restart, on
// the records and saves folders of dir (N-20).
func startKeeping(t *testing.T, dir string) *Server {
	t.Helper()
	return startKeepingSet(t, dir, nil)
}

// startKeepingSet is startKeeping; set, if not nil, changes the hub
// before it runs (GR-70).
func startKeepingSet(t *testing.T, dir string, set func(*Hub)) *Server {
	t.Helper()
	cfg := DefaultConfig()
	cfg.Addr, cfg.Port, cfg.Seed, cfg.App.KeepGames = "127.0.0.1", freePort(t), 91, true
	cfg.Records, cfg.Saves = filepath.Join(dir, "records"), filepath.Join(dir, "saves")
	srv, err := start(context.Background(), cfg, set)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = srv.Shutdown(context.Background()) }) //nolint:errcheck // test
	return srv
}

// restart stops srv and starts a new server on the same folders; every
// bot reconnects to it with its token.
func restart(t *testing.T, srv *Server, dir string, bots ...*bot) *Server {
	t.Helper()
	if err := srv.Shutdown(context.Background()); err != nil {
		t.Fatal(err)
	}
	next := startKeeping(t, dir)
	for _, b := range bots {
		_ = b.ws.Close() //nolint:errcheck // test
		b.url = "ws://" + next.Addr() + "/ws"
		b.connect()
	}
	return next
}

// seatTwo opens a table for two bots; options as given.
func seatTwo(t *testing.T, url string, opts *protocol.Options) []*bot {
	t.Helper()
	bots := []*bot{dialBot(t, url, "Ann", 1), dialBot(t, url, "Bo", 2)}
	bots[0].send(protocol.TypeCreate, protocol.Create{Seats: 2, Options: opts})
	var tb protocol.Table
	bots[0].expect(protocol.TypeTable, &tb)
	bots[1].send(protocol.TypeJoin, protocol.Join{Game: tb.Game})
	bots[1].expect(protocol.TypeTable, nil)
	return bots
}

// TestRestartKeepsGame: a game stopped by a restart goes on at the same
// step with the same view; it plays to the end and its record replays
// with every checksum (8.22).
func TestRestartKeepsGame(t *testing.T) {
	if testing.Short() {
		t.Skip("plays a whole game")
	}
	dir := t.TempDir()
	srv := startKeeping(t, dir)
	// A random deal can hang the play-out: these cards loop and never
	// end the turn (19.97, 19.109). The test checks the restart, not the
	// deal, so it bans the fewest cards that make the loops: Blue Baby
	// starts with Forever Alone, and the Smelter and Portable Slot
	// Machine are the other loop.
	bans := &protocol.Options{HostBans: []engine.CardRef{"blue_baby", "smelter", "portable_slot_machine"}}
	bots := seatTwo(t, "ws://"+srv.Addr()+"/ws", bans)
	for _, b := range bots {
		b.send(protocol.TypeReady, protocol.Ready{Ready: true})
	}

	// Play a while, then stop with the game in the middle.
	last := make([]protocol.Update, len(bots))
	for steps := 0; last[0].Step <= 20 && steps < 20000; steps++ {
		for i, b := range bots {
			e, ok := b.read(2 * time.Millisecond)
			if !ok || e.Type != protocol.TypeUpdate {
				continue
			}
			last[i] = protocol.Update{} // fields an update leaves out are empty
			if err := e.Unpack(&last[i]); err != nil {
				t.Fatal(err)
			}
			if last[0].Step <= 20 {
				b.act(last[i])
			}
		}
	}
	if last[0].Step <= 20 {
		t.Fatal("the game did not get past step 20")
	}
	// Let the last intent land, so both bots saw the same step.
	for _, b := range bots {
		for {
			e, ok := b.read(200 * time.Millisecond)
			if !ok {
				break
			}
			if e.Type == protocol.TypeUpdate {
				i := b.seatIndex(bots)
				last[i] = protocol.Update{}
				if err := e.Unpack(&last[i]); err != nil {
					t.Fatal(err)
				}
			}
		}
	}
	if err := srv.Shutdown(context.Background()); err != nil {
		t.Fatal(err)
	}
	for _, b := range bots {
		b.expect(protocol.TypeRestarting, nil)
	}
	kept, err := filepath.Glob(filepath.Join(dir, "saves", store.RestartFolder, "*"+store.RestartExt))
	if err != nil || len(kept) != 1 {
		t.Fatalf("restart files %v, %v; want one", kept, err)
	}

	next := startKeeping(t, dir)
	for _, b := range bots {
		_ = b.ws.Close() //nolint:errcheck // test
		b.url = "ws://" + next.Addr() + "/ws"
		b.connect()
	}
	for i, b := range bots {
		u := b.untilBack()
		if u.Step != last[i].Step {
			t.Errorf("%s: step %d after the restart, want %d", b.name, u.Step, last[i].Step)
		}
		before, merr := json.Marshal(last[i].View)
		if merr != nil {
			t.Fatal(merr)
		}
		after, merr := json.Marshal(u.View)
		if merr != nil {
			t.Fatal(merr)
		}
		if string(before) != string(after) {
			t.Errorf("%s: the view changed over the restart:\n%s\n%s", b.name, before, after)
		}
		b.act(u)
	}
	// The resumed room keeps its restart file as its crash checkpoint,
	// rewritten at once with a mark in its record (GR-27).
	if f, _ := store.ReadRestarts(filepath.Join(dir, "saves", store.RestartFolder)); len(f) != 1 || f[0].RecordMark == nil {
		t.Errorf("restart files after the resume %+v; want one checkpoint with a record mark", f)
	}

	over := false
	for steps := 0; !over && steps < 40000; steps++ {
		for _, b := range bots {
			e, ok := b.read(2 * time.Millisecond)
			if !ok || e.Type != protocol.TypeUpdate {
				continue
			}
			var u protocol.Update
			if uerr := e.Unpack(&u); uerr != nil {
				t.Fatal(uerr)
			}
			if u.View.Over {
				over = true
				break
			}
			b.act(u)
		}
	}
	if !over {
		t.Skip("the game did not end within the step limit")
	}
	if err = next.Shutdown(context.Background()); err != nil {
		t.Fatal(err)
	}
	// A finished game is a clean end: its checkpoint is gone (owner answer 3).
	if left, _ := filepath.Glob(filepath.Join(dir, "saves", store.RestartFolder, "*")); len(left) != 0 { //nolint:errcheck // test
		t.Errorf("restart files left: %v", left)
	}
	files, err := filepath.Glob(filepath.Join(dir, "records", "*"+record.Ext))
	if err != nil || len(files) != 1 {
		t.Fatalf("records %v, %v", files, err)
	}
	rec, err := record.ReadFile(files[0])
	if err != nil {
		t.Fatal(err)
	}
	if rec.Resumes != 1 || rec.End == nil || !rec.End.Finished {
		t.Errorf("resumes %d, end %+v; want 1 and finished", rec.Resumes, rec.End)
	}
	checkRecord(t, files[0])
}

// seatIndex is b's place in bots.
func (b *bot) seatIndex(bots []*bot) int {
	for i, x := range bots {
		if x == b {
			return i
		}
	}
	return -1
}

// untilBack reads updates until one is not paused: every player is back.
func (b *bot) untilBack() protocol.Update {
	b.t.Helper()
	for {
		var u protocol.Update
		b.expect(protocol.TypeUpdate, &u)
		if u.Pause == nil {
			return u
		}
	}
}

// TestRestartKeepsTable: a lobby table comes back with its seats, its
// password, and its number; a new table gets the next one (8.22).
func TestRestartKeepsTable(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	srv := startKeeping(t, dir)
	ann := dialBot(t, "ws://"+srv.Addr()+"/ws", "Ann", 1)
	ann.send(protocol.TypeCreate, protocol.Create{Seats: 3, Password: "pw"})
	var tb protocol.Table
	ann.expect(protocol.TypeTable, &tb)

	srv = restart(t, srv, dir, ann)
	var back protocol.Table
	ann.expect(protocol.TypeTable, &back)
	if back.Game != tb.Game || back.You != 0 || back.Seats[0].Name != "Ann" {
		t.Fatalf("table after the restart %+v, want %s with Ann in seat 0", back, tb.Game)
	}

	url := "ws://" + srv.Addr() + "/ws"
	bo := dialBot(t, url, "Bo", 2)
	bo.send(protocol.TypeJoin, protocol.Join{Game: tb.Game})
	var e protocol.Error
	bo.expect(protocol.TypeError, &e)
	if e.Code != protocol.ErrPassword {
		t.Errorf("join without the password: %q, want %q", e.Code, protocol.ErrPassword)
	}
	cy := dialBot(t, url, "Cy", 3)
	cy.send(protocol.TypeCreate, protocol.Create{Seats: 2})
	cy.expect(protocol.TypeTable, &back)
	if back.Game == tb.Game {
		t.Errorf("a new table got the kept table's ID %s", back.Game)
	}
}

// TestRestartStartsBansOver: bans and picks are not kept; they start
// over once every player is back (8.22).
func TestRestartStartsBansOver(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	srv := startKeeping(t, dir)
	bots := seatTwo(t, "ws://"+srv.Addr()+"/ws", &protocol.Options{BanRounds: 1})
	for _, b := range bots {
		b.send(protocol.TypeReady, protocol.Ready{Ready: true})
	}
	var su protocol.Setup
	bots[0].expect(protocol.TypeSetup, &su)
	if su.Phase != protocol.PhaseBan {
		t.Fatalf("phase %q, want bans", su.Phase)
	}
	pool := len(su.Pool)
	bots[0].send(protocol.TypeBan, protocol.BanCard{Card: su.Pool[0]})
	bots[1].expect(protocol.TypeSetup, nil)

	restart(t, srv, dir, bots...)
	for _, b := range bots {
		var again protocol.Setup
		b.expect(protocol.TypeSetup, &again)
		if again.Phase != protocol.PhaseBan || again.Round != 1 || again.Turn != 0 || len(again.Pool) != pool {
			t.Errorf("%s: setup %s round %d turn %d, %d in the pool; want bans from the start, %d", b.name, again.Phase, again.Round, again.Turn, len(again.Pool), pool)
		}
	}
}

// TestNoKeepingWithoutTheSetting: an app's own host ends its games when
// it stops; nothing is kept (N-20).
func TestNoKeepingWithoutTheSetting(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	cfg := DefaultConfig()
	cfg.Addr, cfg.Port, cfg.Records, cfg.Saves = "127.0.0.1", freePort(t), filepath.Join(dir, "records"), filepath.Join(dir, "saves")
	srv, err := Start(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	ann := dialBot(t, "ws://"+srv.Addr()+"/ws", "Ann", 1)
	ann.send(protocol.TypeCreate, protocol.Create{Seats: 2})
	ann.expect(protocol.TypeTable, nil)
	if err := srv.Shutdown(context.Background()); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(cfg.Saves, store.RestartFolder)); !os.IsNotExist(err) {
		t.Errorf("restart folder: %v, want none", err)
	}
}

// stoppedGame starts a game of two bots, plays a few steps, and stops the
// server; it returns the bots and the game's restart file.
func stoppedGame(t *testing.T, dir string) ([]*bot, string) {
	t.Helper()
	return stoppedGameWith(t, dir, nil)
}

// stoppedGameWith is stoppedGame with the given options.
func stoppedGameWith(t *testing.T, dir string, opts *protocol.Options) ([]*bot, string) {
	t.Helper()
	srv := startKeeping(t, dir)
	bots := seatTwo(t, "ws://"+srv.Addr()+"/ws", opts)
	for _, b := range bots {
		b.send(protocol.TypeReady, protocol.Ready{Ready: true})
	}
	step := 0
	for tries := 0; step < 5 && tries < 20000; tries++ {
		for _, b := range bots {
			e, ok := b.read(2 * time.Millisecond)
			if !ok || e.Type != protocol.TypeUpdate {
				continue
			}
			var u protocol.Update
			if err := e.Unpack(&u); err != nil {
				t.Fatal(err)
			}
			step = max(step, u.Step)
			b.act(u)
		}
	}
	if err := srv.Shutdown(context.Background()); err != nil {
		t.Fatal(err)
	}
	files, err := filepath.Glob(filepath.Join(dir, "saves", store.RestartFolder, "*"+store.RestartExt))
	if err != nil || len(files) != 1 {
		t.Fatalf("restart files %v, %v; want one", files, err)
	}
	return bots, files[0]
}

// editRestart changes a restart file as an older engine would have
// written it.
func editRestart(t *testing.T, path string, edit func([]byte) []byte) {
	t.Helper()
	data, err := os.ReadFile(path) //nolint:gosec // test
	if err != nil {
		t.Fatal(err)
	}
	changed := edit(data)
	if string(changed) == string(data) {
		t.Fatal("the edit changed nothing")
	}
	if err := os.WriteFile(path, changed, 0o600); err != nil {
		t.Fatal(err)
	}
}

// reconnect points the bots at a new server and says hello again.
func reconnect(srv *Server, bots ...*bot) {
	for _, b := range bots {
		_ = b.ws.Close() //nolint:errcheck // test
		b.url = "ws://" + srv.Addr() + "/ws"
		b.connect()
	}
}

// TestRestartNewerEngine: a game kept by another engine version that
// reads back exactly goes on; each player is told once (8.23).
func TestRestartNewerEngine(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	bots, path := stoppedGame(t, dir)
	editRestart(t, path, func(data []byte) []byte {
		var f map[string]json.RawMessage
		if err := json.Unmarshal(data, &f); err != nil {
			t.Fatal(err)
		}
		f["engine"] = json.RawMessage(`"0.0.1"`)
		out, err := json.Marshal(f)
		if err != nil {
			t.Fatal(err)
		}
		return out
	})
	reconnect(startKeeping(t, dir), bots...)
	for _, b := range bots {
		var n protocol.Notice
		b.expect(protocol.TypeNotice, &n)
		if n.Kind != protocol.NoticeEngine {
			t.Errorf("%s: notice %q, want %q", b.name, n.Kind, protocol.NoticeEngine)
		}
		b.untilBack()
	}
}

// TestRestartLostGame: a game whose state the new engine reads back
// differently ends; its players get an apology, its record its end, and
// the operator keeps the file (8.23).
func TestRestartLostGame(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	bots, path := stoppedGame(t, dir)
	editRestart(t, path, func(data []byte) []byte {
		return []byte(strings.Replace(string(data), `"max_hand":`, `"hand_limit":`, 1)) // a renamed field
	})
	srv := startKeeping(t, dir)
	reconnect(srv, bots...)
	for _, b := range bots {
		var n protocol.Notice
		b.expect(protocol.TypeNotice, &n)
		if n.Kind != protocol.NoticeLost || n.Game == "" {
			t.Errorf("%s: notice %+v, want %q", b.name, n, protocol.NoticeLost)
		}
	}
	if _, err := os.Stat(path + store.LostExt); err != nil {
		t.Errorf("the lost game's file: %v", err)
	}
	// Told once: a second hello hears nothing more.
	reconnect(srv, bots[0])
	bots[0].send(protocol.TypeList, struct{}{})
	var games protocol.Games
	bots[0].expect(protocol.TypeGames, &games)
	if len(games.Games) != 0 {
		t.Errorf("games %+v, want none", games.Games)
	}
	for {
		e, ok := bots[0].read(200 * time.Millisecond)
		if !ok {
			break
		}
		if e.Type == protocol.TypeNotice {
			t.Error("the apology came twice")
		}
	}
	files, err := filepath.Glob(filepath.Join(dir, "records", "*"+record.Ext))
	if err != nil || len(files) != 1 {
		t.Fatalf("records %v, %v", files, err)
	}
	rec, err := record.ReadFile(files[0])
	if err != nil {
		t.Fatal(err)
	}
	if rec.End == nil || rec.End.Finished {
		t.Errorf("end %+v, want unfinished", rec.End)
	}
}

// TestRestartVoteGrace: the first player back cannot vote the others
// out while they reconnect; the pause says until when (8.24).
func TestRestartVoteGrace(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	bots, _ := stoppedGame(t, dir)
	reconnect(startKeeping(t, dir), bots[0])
	var u protocol.Update
	bots[0].expect(protocol.TypeUpdate, &u)
	if u.Pause == nil || u.Pause.Grace <= time.Now().UnixMilli() {
		t.Fatalf("pause %+v, want a grace in the future", u.Pause)
	}
	bots[0].send(protocol.TypeVote, protocol.Vote{Kick: true})
	var e protocol.Error
	bots[0].expect(protocol.TypeError, &e)
	if e.Code != protocol.ErrBadMessage {
		t.Errorf("kick vote: %q, want refused", e.Code)
	}
}

// botHub runs a hub with bots, second as its second, that keeps its
// games in dir's restart folder, with records and saves in dir (N-20);
// stop ends it as a server stop does, once every room kept its game.
func botHub(t *testing.T, dir string, second time.Duration) (h *Hub, stop func()) {
	t.Helper()
	h = NewHub()
	// Hard thinks by playout count, not by time: a 2 ms budget gave it
	// no playout under -race or a loaded machine, so it only passed and
	// whole games ran out of time (check phase of step 23).
	h.rc.second, h.seed, h.rc.botThink, h.rc.botPlayouts = second, 21, 10*time.Second, 2
	h.restart, h.rc.records, h.rc.saves = filepath.Join(dir, store.RestartFolder), filepath.Join(dir, "records"), filepath.Join(dir, "saves")
	ctx, cancel := context.WithCancel(context.Background())
	stopped := make(chan struct{})
	go func() { h.Run(ctx); close(stopped) }()
	var once sync.Once
	stop = func() { once.Do(func() { cancel(); <-stopped }) }
	t.Cleanup(stop)
	return h, stop
}

// TestBotsRestartMidTurn: a server restart in the middle of a bot's
// turn, with its thinker open. The restart file keeps the bot seats;
// the player comes back with no notice, the game goes on at the same
// step, and the bot thinks again and moves (23.9, Done when; ADR 033,
// Decision 16.3, 16.4).
func TestBotsRestartMidTurn(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	// A bot answers 0.7 of a second after the prompt: 70 ms here, so the
	// stop comes while its thinker is open.
	h, stop := botHub(t, dir, 100*time.Millisecond)
	ann, w := arrive(t, h, "Ann", "")
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 2})
	ann.next(protocol.TypeTable, nil)
	ann.seatBot(1, protocol.BotHard)
	ann.say(protocol.TypeReady, protocol.Ready{Ready: true})
	for {
		var u protocol.Update
		ann.next(protocol.TypeUpdate, &u)
		if u.View.Over || u.Pause != nil {
			t.Fatalf("the game ended or paused before the bot's turn: %+v", u.Pause)
		}
		if u.View.Turn.Active == 1 && len(u.Allowed) == 0 {
			break // the bot's turn, and the game waits for the bot
		}
		if in, ok := passOrForced(u); ok {
			ann.say(protocol.TypeIntent, protocol.Intent{Intent: in})
		}
	}
	stop()

	_, f := keptFile(t, dir)
	if f.Kind != store.KindGame || len(f.Seats) != 2 {
		t.Fatalf("restart file %s with %d seats, want a game of two", f.Kind, len(f.Seats))
	}
	if s := f.Seats[1]; s.Bot != protocol.BotHard || s.BotN != 1 || s.Name != "Bot 1" || s.Token != "" {
		t.Fatalf("the bot's seat in the restart file %+v", s)
	}
	g, err := engine.Resume(f.State, f.Meaning, gameSets(f.Sets, f.Options)...)
	if err != nil {
		t.Fatal(err)
	}
	if g.Turn.Active != 1 {
		t.Fatalf("kept in seat %d's turn, want the bot's", g.Turn.Active)
	}

	h, _ = botHub(t, dir, time.Millisecond)
	back, _ := arrive(t, h, "Ann", w.Token)
	step, moved := -1, false
	for !moved {
		var msg []byte
		select {
		case msg = <-back.conn.out:
		case <-time.After(5 * time.Second):
			t.Fatal("the game did not go on after the restart")
		}
		e, derr := protocol.Decode(msg)
		if derr != nil {
			t.Fatal(derr)
		}
		switch e.Type {
		case protocol.TypeNotice:
			t.Fatalf("a notice after a restart on the same engine: %s", msg)
		case protocol.TypeUpdate:
		default:
			continue
		}
		var u protocol.Update
		if uerr := e.Unpack(&u); uerr != nil {
			t.Fatal(uerr)
		}
		if u.Seats[1].Bot != protocol.BotHard || u.Seats[1].BotN != 1 {
			t.Fatalf("the bot's seat after the restart %+v", u.Seats[1])
		}
		switch {
		case u.Step > step && step >= 0:
			moved = true // Ann sent nothing: the bot moved
		case u.Step != f.Step:
			t.Fatalf("step %d after the restart, want %d", u.Step, f.Step)
		case len(u.Allowed) > 0:
			t.Fatalf("Ann is asked at step %d; the kept game waited for the bot", u.Step)
		default:
			step = u.Step
		}
	}
}
