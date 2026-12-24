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

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/server/store"
	"github.com/FourSoulsRepo/record"
)

// TestBadRestartFilesLost: a restart file the new server cannot go on
// with becomes .lost at once, so it is logged once, not at every start;
// its players get the "lost" notice when its seats can be read (GR-26).
// A cut file has none to read: it is only renamed.
func TestBadRestartFilesLost(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	ann, bob := newToken(), newToken()
	seats := []store.Seat{{Name: "Ann", Token: ann}, {Name: "Bob", Token: bob}}
	write := func(f *store.Restart, edit func([]byte) []byte) string {
		t.Helper()
		if err := store.WriteRestart(dir, f); err != nil {
			t.Fatal(err)
		}
		path := store.RestartPath(dir, f.Game)
		data, err := os.ReadFile(path) //nolint:gosec // test
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(path, edit(data), 0o600); err != nil {
			t.Fatal(err)
		}
		return path
	}
	same := func(b []byte) []byte { return b }
	cases := map[string]struct {
		path   string
		tokens []string // who hears of it
	}{
		"cut": {write(&store.Restart{Save: store.Save{Game: "g1", Seats: seats}, Kind: store.KindTable, N: 1},
			func(b []byte) []byte { return b[:len(b)/2] }), nil},
		"format": {write(&store.Restart{Save: store.Save{Game: "g2", Seats: seats}, Kind: store.KindTable, N: 2},
			func(b []byte) []byte { return bytes.Replace(b, []byte(`"format":1`), []byte(`"format":99`), 1) }), []string{ann, bob}},
		"kind": {write(&store.Restart{Save: store.Save{Game: "g3", Seats: seats}, Kind: "future", N: 3}, same), []string{ann, bob}},
		// NewRoom refuses a bot on the host's seat.
		"room": {write(&store.Restart{Save: store.Save{Game: "g4", Seats: []store.Seat{{Name: "Bot 1", Bot: "standard", BotN: 1}, {Name: "Bob", Token: bob}}}, Kind: store.KindSetup, N: 4}, same), []string{bob}},
	}
	h := NewHub()
	h.restart = dir
	h.restore()
	for name, c := range cases {
		if _, err := os.Stat(c.path); !os.IsNotExist(err) {
			t.Errorf("%s: the file is still there: %v", name, err)
		}
		if _, err := os.Stat(c.path + store.LostExt); err != nil {
			t.Errorf("%s: no .lost file: %v", name, err)
		}
		game := filepath.Base(c.path[:len(c.path)-len(store.RestartExt)])
		var told []string
		for _, l := range h.lost {
			if l.notice.Game == game && l.notice.Kind == protocol.NoticeLost {
				told = append(told, l.tokens...)
			}
		}
		slices.Sort(told)
		want := slices.Clone(c.tokens)
		slices.Sort(want)
		if !slices.Equal(told, want) {
			t.Errorf("%s: told %v; want %v", name, told, want)
		}
	}
	if len(h.tables) != 0 || len(h.games) != 0 {
		t.Errorf("tables %d, games %d; want none", len(h.tables), len(h.games))
	}
	// Once: the next start finds nothing to lose.
	before := len(h.lost)
	h.restore()
	if len(h.lost) != before {
		t.Errorf("a second start lost %d more", len(h.lost)-before)
	}
}

// TestCutSaveListedNowhere: a save that is not JSON is listed nowhere
// and becomes .bad at the first list, so it is logged once; the other
// saves are listed as before (GR-26).
func TestCutSaveListedNowhere(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	writeSave(t, dir, "g1", "1")
	writeSave(t, dir, "g2", "1")
	path := store.SavePath(dir, "g1")
	data, err := os.ReadFile(path) //nolint:gosec // test
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, data[:len(data)/2], 0o600); err != nil { //nolint:gosec // test: the test's own folder
		t.Fatal(err)
	}
	for range 2 {
		if l := listSaves(dir); len(l) != 1 || l[0].info.ID != "g2" {
			t.Fatalf("listed %+v; want only g2", l)
		}
	}
	if _, err := os.Stat(path + store.BadExt); err != nil {
		t.Errorf("no .bad file: %v", err)
	}
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Errorf("the cut save is still there: %v", err)
	}
	// Its id stays taken: a new game never gets it (GR-23).
	if n := store.LastGameN(dir); n != 2 {
		t.Errorf("last game number %d; want 2", n)
	}
}

// TestCleanStopThenKill: a clean stop stops the record before it writes
// the restart file, which then names the record with no mark (GR-28).
// A kill between the two leaves the last crash checkpoint and a record
// that was stopped after it: the next start cuts the record at the
// checkpoint's mark and appends to it, and it still reads whole and
// replays.
func TestCleanStopThenKill(t *testing.T) {
	t.Parallel()
	dir, disk := t.TempDir(), t.TempDir()
	h, stop := crashHub(t, dir, 20*time.Millisecond)
	tb := &driver{t: t, players: startTableWith(t, h, protocol.Create{Seats: 2}), last: make([]protocol.Update, 2)}
	tb.updates(-1)
	for range 8 {
		tb.act()
	}
	step := tb.last[0].Step
	kept := untilCheckpoint(t, dir, step)
	copyDir(t, filepath.Join(dir, store.RestartFolder), filepath.Join(disk, store.RestartFolder)) // the checkpoint
	for range 4 {
		tb.act()
	}
	stop() // a clean stop: the record is stopped, then the file written

	clean := restartFiles(dir)
	if len(clean) != 1 || clean[0].RecordMark != nil || clean[0].Record != kept.Record {
		t.Fatalf("after a clean stop: %+v; want one file naming %s with no mark", clean, kept.Record)
	}
	if rec, err := record.ReadFile(kept.Record); err != nil || len(rec.Steps) <= kept.Steps {
		t.Fatalf("the stopped record: %v; want more steps than the checkpoint's %d", err, kept.Steps)
	}

	// The kill came after the Stop, before the write: the disk holds the
	// stopped record and the old checkpoint.
	copyDir(t, filepath.Join(dir, "records"), filepath.Join(disk, "records"))
	recPath := filepath.Join(disk, "records", filepath.Base(kept.Record))
	editRestart(t, store.RestartPath(filepath.Join(disk, store.RestartFolder), kept.Game), func(data []byte) []byte {
		from, _ := json.Marshal(kept.Record) //nolint:errcheck,errchkjson // a string
		to, _ := json.Marshal(recPath)       //nolint:errcheck,errchkjson // a string
		return bytes.Replace(data, from, to, 1)
	})
	back, stop2 := comeBack(t, disk, []string{kept.Seats[0].Token, kept.Seats[1].Token})
	if back.last[0].Step != step {
		t.Fatalf("back at step %d; want the checkpoint's %d", back.last[0].Step, step)
	}
	for range 3 {
		back.act()
	}
	stop2()
	rec, err := record.ReadFile(recPath)
	if err != nil {
		t.Fatalf("the record after the kill: %v", err)
	}
	for i, st := range rec.Steps {
		if st.N != i+1 {
			t.Fatalf("record step %d is numbered %d", i+1, st.N)
		}
	}
	if rec.Resumes != 1 || len(rec.Steps) < kept.Steps+3 {
		t.Errorf("%d steps, %d resumes; want at least %d and 1", len(rec.Steps), rec.Resumes, kept.Steps+3)
	}
	replayViews(t, replaySetup(t, rec.Header.Setup), rec)
}

// readOnlyDir is a folder the server cannot write to.
func readOnlyDir(t *testing.T) string {
	t.Helper()
	if os.Geteuid() == 0 {
		t.Skip("root writes to any folder")
	}
	dir := t.TempDir()
	if err := os.Chmod(dir, 0o500); err != nil { //nolint:gosec // a test folder
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.Chmod(dir, 0o700) }) //nolint:errcheck,gosec // so TempDir can remove it
	return dir
}

// TestUnwritableRecordsFolder: a game whose record cannot be made goes
// on without one; its restart file names no record, so the next start
// appends to nothing (GR-28: a failed writer keeps no path).
func TestUnwritableRecordsFolder(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	h, stop := keepingHub(t, dir)
	h.rc.records = readOnlyDir(t)
	tb := &driver{t: t, players: startTableWith(t, h, protocol.Create{Seats: 2}), last: make([]protocol.Update, 2)}
	tb.updates(-1)
	tb.act()
	tokens := tb.stopKept(stop)
	if _, f := keptFile(t, dir); f.Record != "" || f.RecordMark != nil {
		t.Fatalf("restart file names record %q, mark %v; want none", f.Record, f.RecordMark)
	}
	back, _ := comeBack(t, dir, tokens)
	back.act() // the game goes on
}

// TestSaveToUnwritableFolder: a save that cannot be written leaves the
// game running, and its record goes on in the same file: it reads whole
// and replays, with one resume where the save failed (GR-28).
func TestSaveToUnwritableFolder(t *testing.T) {
	t.Parallel()
	recs := t.TempDir()
	h := NewHub()
	h.rc.records, h.rc.saves = recs, readOnlyDir(t)
	ctx, cancel := context.WithCancel(context.Background())
	stopped := make(chan struct{})
	go func() { h.Run(ctx); close(stopped) }()
	defer func() { cancel(); <-stopped }()
	tb := &driver{t: t, players: startTableWith(t, h, protocol.Create{Seats: 2}), last: make([]protocol.Update, 2)}
	tb.updates(-1)
	tb.act()
	tb.players[0].say(protocol.TypeSave, struct{}{})
	var e protocol.Error
	tb.players[0].next(protocol.TypeError, &e)
	for range 3 {
		tb.act()
	}
	cancel()
	<-stopped
	files, err := filepath.Glob(filepath.Join(recs, "*"+record.Ext))
	if err != nil || len(files) != 1 {
		t.Fatalf("records %v, %v; want one", files, err)
	}
	rec, err := record.ReadFile(files[0])
	if err != nil {
		t.Fatalf("the record: %v", err)
	}
	if rec.Resumes != 1 || len(rec.Steps) < 4 {
		t.Errorf("%d steps, %d resumes; want at least 4 and 1", len(rec.Steps), rec.Resumes)
	}
	replayViews(t, replaySetup(t, rec.Header.Setup), rec)
}

// TestPruneKeepsLiveAndSavedRecords: pruning never deletes the record
// of a running game, of a save or of a restart file, however old; an
// old record of no game goes (RP-07, GR-31).
func TestPruneKeepsLiveAndSavedRecords(t *testing.T) {
	t.Parallel()
	dir := t.TempDir()
	h, _ := crashHub(t, dir, time.Hour)
	tb := &driver{t: t, players: startTableWith(t, h, protocol.Create{Seats: 2}), last: make([]protocol.Update, 2)}
	tb.updates(-1)
	tb.act()
	recs := filepath.Join(dir, "records")
	live, err := filepath.Glob(filepath.Join(recs, "*"+record.Ext))
	if err != nil || len(live) != 1 {
		t.Fatalf("records %v, %v; want the game's", live, err)
	}
	named := func(file, name string) {
		t.Helper()
		data, err := json.Marshal(map[string]any{"format": store.Format, "game": "g90", "record": filepath.Join(recs, name)})
		if err != nil {
			t.Fatal(err)
		}
		if err := os.MkdirAll(filepath.Dir(file), 0o750); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(file, data, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	named(store.SavePath(dir, "g90"), "saved"+record.Ext)
	named(store.RestartPath(filepath.Join(dir, store.RestartFolder), "g91"), "kept"+record.Ext)
	old := time.Now().AddDate(0, 0, -40)
	paths := append(live, filepath.Join(recs, "saved"+record.Ext), filepath.Join(recs, "kept"+record.Ext), filepath.Join(recs, "orphan"+record.Ext))
	for _, p := range paths {
		if _, err := os.Stat(p); os.IsNotExist(err) {
			if err := os.WriteFile(p, nil, 0o600); err != nil {
				t.Fatal(err)
			}
		}
		if err := os.Chtimes(p, old, old); err != nil {
			t.Fatal(err)
		}
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() { pruneLoop(ctx, h, recs, 30); close(done) }()
	orphan := paths[len(paths)-1]
	for range 500 {
		if _, err := os.Stat(orphan); os.IsNotExist(err) {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	cancel()
	<-done
	if _, err := os.Stat(orphan); !os.IsNotExist(err) {
		t.Errorf("the old record of no game is still there: %v", err)
	}
	for _, p := range paths[:len(paths)-1] {
		if _, err := os.Stat(p); err != nil {
			t.Errorf("%s was pruned: %v", filepath.Base(p), err)
		}
	}
}
