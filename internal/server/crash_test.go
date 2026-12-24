package server

import (
	"bytes"
	"context"
	"encoding/json"
	"math/rand/v2"
	"os"
	"path/filepath"
	"sync"
	"testing"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/server/store"
	"github.com/FourSoulsRepo/record"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards/b2"
)

// crashHub is keepingHub with a crash checkpoint every every (GR-27),
// and saves in dir.
func crashHub(t *testing.T, dir string, every time.Duration) (*Hub, func()) {
	t.Helper()
	h := NewHub()
	h.restart, h.rc.records, h.rc.saves = filepath.Join(dir, store.RestartFolder), filepath.Join(dir, "records"), dir
	h.rc.crashKeep = every
	ctx, cancel := context.WithCancel(context.Background())
	stopped := make(chan struct{})
	go func() { h.Run(ctx); close(stopped) }()
	var once sync.Once
	stop := func() { once.Do(func() { cancel(); <-stopped }) }
	t.Cleanup(stop)
	return h, stop
}

// restartFiles reads dir's restart files; none is nil.
func restartFiles(dir string) []*store.Restart {
	files, _ := store.ReadRestarts(filepath.Join(dir, store.RestartFolder))
	return files
}

// untilCheckpoint waits until dir holds one checkpoint of a game at step.
func untilCheckpoint(t *testing.T, dir string, step int) *store.Restart {
	t.Helper()
	for range 500 {
		if f := restartFiles(dir); len(f) == 1 && f[0].Kind == store.KindGame && f[0].Step == step {
			return f[0]
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatalf("no checkpoint at step %d: %+v", step, restartFiles(dir))
	return nil
}

// copyDir copies the files of from into to, as a disk holds them now.
func copyDir(t *testing.T, from, to string) {
	t.Helper()
	entries, err := os.ReadDir(from)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.MkdirAll(to, 0o750); err != nil {
		t.Fatal(err)
	}
	for _, e := range entries {
		data, err := os.ReadFile(filepath.Join(from, e.Name())) //nolint:gosec // test
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(to, e.Name()), data, 0o600); err != nil { //nolint:gosec // test: the test's own folders
			t.Fatal(err)
		}
	}
}

// TestCrashKeepsGame: a server checkpoints its running game, plays on
// and is killed: no Shutdown, no keep. A new server on what the disk
// held brings the game back at the checkpoint's step, with the same
// view, and its record reads whole and replays with every checksum:
// the steps after the checkpoint died with the crash (GR-27, owner
// answer 3; GR-28).
func TestCrashKeepsGame(t *testing.T) {
	t.Parallel()
	dir, disk := t.TempDir(), t.TempDir()
	h, stop := crashHub(t, dir, 20*time.Millisecond)
	tb := &driver{t: t, players: startTableWith(t, h, protocol.Create{Seats: 2}), last: make([]protocol.Update, 2)}
	tb.updates(-1)
	for range 12 {
		tb.act()
	}
	step, view := tb.last[0].Step, viewJSON(t, tb.last[0])
	kept := untilCheckpoint(t, dir, step)
	if kept.RecordMark == nil || kept.Record == "" {
		t.Fatalf("checkpoint record %q, mark %v; want both", kept.Record, kept.RecordMark)
	}
	// Nothing changed: no new write (owner answer 3: only a changed game).
	time.Sleep(100 * time.Millisecond)
	if again := untilCheckpoint(t, dir, step); !again.Saved.Equal(kept.Saved) {
		t.Errorf("a game that did not change was written again: %v, then %v", kept.Saved, again.Saved)
	}

	// The disk at the crash: this checkpoint, and a record that went on.
	copyDir(t, filepath.Join(dir, store.RestartFolder), filepath.Join(disk, store.RestartFolder))
	for range 6 {
		tb.act()
	}
	time.Sleep(1500 * time.Millisecond) // the record flushes every second: the lost steps are on disk
	copyDir(t, filepath.Join(dir, "records"), filepath.Join(disk, "records"))
	recPath := filepath.Join(disk, "records", filepath.Base(kept.Record))
	editRestart(t, store.RestartPath(filepath.Join(disk, store.RestartFolder), kept.Game), func(data []byte) []byte {
		from, err := json.Marshal(kept.Record)
		if err != nil {
			t.Fatal(err)
		}
		to, err := json.Marshal(recPath) // the same disk, at a new place
		if err != nil {
			t.Fatal(err)
		}
		return bytes.Replace(data, from, to, 1)
	})
	before, err := record.ReadFile(recPath)
	if err != nil || len(before.Steps) <= kept.Steps {
		t.Fatalf("the crashed record holds %d steps (%v); want more than the checkpoint's %d", len(before.Steps), err, kept.Steps)
	}
	stop() // the old server is gone; it wrote only to its own folder

	tokens := []string{kept.Seats[0].Token, kept.Seats[1].Token}
	back, stop := comeBack(t, disk, tokens)
	if back.last[0].Step != step || viewJSON(t, back.last[0]) != view {
		t.Fatalf("back at step %d; want the checkpoint's %d with its view", back.last[0].Step, step)
	}
	for range 4 {
		back.act()
	}
	stop()
	rec, err := record.ReadFile(recPath)
	if err != nil {
		t.Fatalf("the record after the crash: %v", err)
	}
	// The lost steps are gone: the numbers run on from the checkpoint's,
	// each once; four acts made at least four more.
	if len(rec.Steps) < kept.Steps+4 || rec.Resumes != 1 {
		t.Errorf("record: %d steps, %d resumes; want at least %d and 1", len(rec.Steps), rec.Resumes, kept.Steps+4)
	}
	for i, st := range rec.Steps {
		if st.N != i+1 {
			t.Fatalf("record step %d is numbered %d", i+1, st.N)
		}
	}
	replayViews(t, replaySetup(t, rec.Header.Setup), rec)
}

// TestCrashCheckpointAndSaves: a save is a clean end, so its game's
// checkpoint goes; a loaded save is checkpointed at once, before the
// save is deleted, so a crash right after the load keeps it (GR-27).
func TestCrashCheckpointAndSaves(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	h, _ := crashHub(t, dir, 20*time.Millisecond)
	tb := &driver{t: t, players: startTableWith(t, h, protocol.Create{Seats: 2}), last: make([]protocol.Update, 2)}
	tb.updates(-1)
	tb.act()
	kept := untilCheckpoint(t, dir, tb.last[0].Step)
	tb.players[0].say(protocol.TypeSave, struct{}{})
	tb.players[0].next(protocol.TypeSaved, nil)
	for range 100 {
		if len(restartFiles(dir)) == 0 {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	if f := restartFiles(dir); len(f) != 0 {
		t.Fatalf("after the save: restart files %+v; want none", f)
	}
	if _, err := store.ReadSave(dir, kept.Game); err != nil {
		t.Fatalf("the save: %v", err)
	}

	// A fresh save, with the players' tokens, is loaded on a new server.
	g, _, err := engine.NewGame(engine.Setup{Seed: 5, Players: 2, Sets: []engine.CardSet{b2.Set}, BonusSouls: true})
	if err != nil {
		t.Fatal(err)
	}
	state, err := g.Save()
	if err != nil {
		t.Fatal(err)
	}
	other := t.TempDir()
	tokens := []string{newToken(), newToken()}
	data, err := json.Marshal(store.Save{
		Format: store.Format, Engine: engine.Version, Game: "g7", Sets: []string{"b2"},
		Seats: []store.Seat{{Name: "Ann", Token: tokens[0]}, {Name: "Bob", Token: tokens[1]}}, State: state,
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(store.SavePath(other, "g7"), data, 0o600); err != nil {
		t.Fatal(err)
	}
	h2, _ := crashHub(t, other, time.Hour) // no tick: only the load's own checkpoint
	ann, _ := arrive(t, h2, "Ann", tokens[0])
	ann.say(protocol.TypeLoad, protocol.Load{Save: "g7"})
	ann.next(protocol.TypeTable, nil)
	bob, _ := arrive(t, h2, "Bob", tokens[1])
	bob.say(protocol.TypeJoin, protocol.Join{Game: "g7"})
	bob.next(protocol.TypeTable, nil)
	for _, p := range []*player{ann, bob} {
		p.say(protocol.TypeReady, protocol.Ready{Ready: true})
	}
	ann.next(protocol.TypeUpdate, nil)
	for range 100 {
		if _, err := os.Stat(store.SavePath(other, "g7")); os.IsNotExist(err) {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	if _, err := os.Stat(store.SavePath(other, "g7")); !os.IsNotExist(err) {
		t.Fatalf("the loaded save is still there: %v", err)
	}
	if f := restartFiles(other); len(f) != 1 || f[0].Game != "g7" || f[0].Kind != store.KindGame {
		t.Errorf("after the load: restart files %+v; want the game's checkpoint", f)
	}
}

// BenchmarkCrashKeep is one checkpoint of a game at about 3,000 steps:
// the save, the history, the record mark and the atomic write, with
// both fsyncs (GR-27).
func BenchmarkCrashKeep(b *testing.B) {
	dir := b.TempDir()
	h := NewHub()
	h.restart, h.rc.records = filepath.Join(dir, store.RestartFolder), filepath.Join(dir, "records")
	setup := engine.Setup{Seed: 11, Players: 2, Sets: []engine.CardSet{b2.Set}, BonusSouls: true, Banned: []engine.CardRef{"blue_baby", "smelter", "portable_slot_machine"}}
	room, err := NewRoom(setup, protocol.Options{}, []roomSeat{{name: "Ann", token: newToken()}, {name: "Bob", token: newToken()}})
	if err != nil {
		b.Fatal(err)
	}
	h.setUpRoom(room, 1, "g1", "Ann", []string{"b2"})
	g, _, err := engine.NewGame(setup)
	if err != nil {
		b.Fatal(err)
	}
	room.game = g
	room.path = recordPath(h.rc.records, "g1", room.seats, time.Now())
	room.openRecord(setup)
	defer room.closeRecord(false)
	rng := rand.New(rand.NewPCG(11, 11)) //nolint:gosec // a benchmark, not a secret
	for room.steps < 3000 && !g.Over {
		acted := false
		for seat := range 2 {
			if allowed := g.Allowed(engine.PlayerID(seat)); len(allowed) > 0 {
				if _, err := room.apply(allowed[rng.IntN(len(allowed))]); err == nil {
					room.step++
					acted = true
				}
				break
			}
		}
		if !acted {
			break
		}
	}
	state, _ := g.Save() //nolint:errcheck // the size only
	// build is the CPU part: the save, the history and the JSON; whole
	// adds the record mark and the atomic write with their fsyncs.
	b.Run("build", func(b *testing.B) {
		for b.Loop() {
			f, err := room.restartFile()
			if err != nil {
				b.Fatal(err)
			}
			if _, err := json.Marshal(f); err != nil { //nolint:gosec // G117: as writeRestart; a test table has no password
				b.Fatal(err)
			}
		}
	})
	b.Run("whole", func(b *testing.B) {
		for b.Loop() {
			room.crashKeep(true)
		}
		// After the loop: a metric reported before b.Loop is reset (GR-44).
		b.ReportMetric(float64(room.steps), "steps")
		b.ReportMetric(float64(len(state)), "save-bytes")
	})
}
