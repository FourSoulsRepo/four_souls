package store

import (
	"encoding/json"
	"errors"
	"maps"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/version"
	"github.com/FourSoulsRepo/record"
)

// save is a small save of game id, for the tests.
func save(id string) *Save {
	return &Save{
		Format: Format, App: "1.2.3", Engine: "4.5.6", Protocol: protocol.Version, Game: id,
		Saved: time.Date(2026, 12, 1, 10, 0, 0, 0, time.UTC), Sets: []string{"b2"},
		Seats: []Seat{{Name: "Ann", Token: "ta"}, {Name: "Bot 1", Bot: "standard", BotN: 1}},
		Step:  7, Steps: 6, Record: "/records/g1.fsrec", State: json.RawMessage(`{"x":1}`),
	}
}

// exists reports whether path is there.
func exists(path string) bool {
	_, err := os.Stat(path)
	return err == nil
}

// TestSaveKeys: a save's JSON keys stay as saves on disk have them
// (N-11): a new server reads old saves. omitempty seat fields stay out.
func TestSaveKeys(t *testing.T) {
	data, err := json.Marshal(save("g1"))
	if err != nil {
		t.Fatal(err)
	}
	var m map[string]json.RawMessage
	if err := json.Unmarshal(data, &m); err != nil {
		t.Fatal(err)
	}
	want := []string{"app", "engine", "format", "game", "options", "protocol", "record", "saved", "seats", "sets", "state", "step", "steps"}
	if got := slices.Sorted(maps.Keys(m)); !slices.Equal(got, want) {
		t.Errorf("keys %v, want %v", got, want)
	}
	if got, want := string(m["seats"]), `[{"name":"Ann","token":"ta"},{"name":"Bot 1","token":"","bot":"standard","bot_n":1}]`; got != want {
		t.Errorf("seats %s, want %s", got, want)
	}
}

// TestRestartKeys: a restart file is flat: the save's keys and its own
// side by side, empty history and mark left out (N-20, ADR 020 item 10).
func TestRestartKeys(t *testing.T) {
	f := &Restart{Save: *save("g2"), Kind: KindGame, N: 2, Host: "Ann"}
	data, err := json.Marshal(f) //nolint:gosec // G117: as WriteRestart; a test table's password
	if err != nil {
		t.Fatal(err)
	}
	var m map[string]json.RawMessage
	if err = json.Unmarshal(data, &m); err != nil {
		t.Fatal(err)
	}
	want := []string{"app", "engine", "format", "game", "host", "kind", "n", "options", "protocol", "record", "saved", "seats", "sets", "started", "state", "step", "steps"}
	if got := slices.Sorted(maps.Keys(m)); !slices.Equal(got, want) {
		t.Errorf("keys %v, want %v", got, want)
	}
	f.Seed, f.Password, f.Meaning, f.BaseStep = 9, "pw", 3, 4
	f.Base = json.RawMessage(`{}`)
	f.Live = []KeptStep{{N: 5, Intent: json.RawMessage(`{"kind":"pass"}`), Checksum: 11, Barrier: true}}
	f.RecordMark = &record.Mark{}
	if data, err = json.Marshal(f); err != nil { //nolint:gosec // G117: as WriteRestart; a test table's password
		t.Fatal(err)
	}
	m = nil
	if err = json.Unmarshal(data, &m); err != nil {
		t.Fatal(err)
	}
	for _, k := range []string{"seed", "password", "meaning", "base", "base_step", "live", "record_mark"} {
		if _, ok := m[k]; !ok {
			t.Errorf("no %q", k)
		}
	}
	if got, want := string(m["live"]), `[{"n":5,"intent":{"kind":"pass"},"checksum":11,"barrier":true}]`; got != want {
		t.Errorf("live %s, want %s", got, want)
	}
}

// TestWriteSave: a save is written whole, 0600, in a folder made for
// it, and reads back as it was.
func TestWriteSave(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "saves")
	if err := WriteSave(dir, save("g1")); err != nil {
		t.Fatal(err)
	}
	info, err := os.Stat(SavePath(dir, "g1"))
	if err != nil {
		t.Fatal(err)
	}
	if info.Mode().Perm() != 0o600 {
		t.Errorf("mode %v, want 0600: a save holds every hand (RP-05)", info.Mode().Perm())
	}
	got, err := ReadSave(dir, "g1")
	if err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(got, save("g1")) {
		t.Errorf("read back %+v\nwant %+v", got, save("g1"))
	}
	if entries, err := os.ReadDir(dir); err != nil || len(entries) != 1 {
		t.Errorf("%d files in the folder (%v), want only the save", len(entries), err)
	}
}

// TestReadSaveIDs: an id with a path part, a dot, or none names no
// save: a client sends it (N-11).
func TestReadSaveIDs(t *testing.T) {
	dir := t.TempDir()
	for _, id := range []string{"", "../g1", `a\b`, "g1.fssave", ".", "g/1"} {
		if _, err := ReadSave(dir, id); err == nil || err.Error() != "no such save" {
			t.Errorf("ReadSave(%q): %v, want no such save", id, err)
		}
	}
	if _, err := ReadSave(dir, "g9"); err == nil || !strings.HasPrefix(err.Error(), "no such save: ") {
		t.Errorf("a missing save: %v", err)
	}
}

// TestReadSaveBad: a save that is not JSON becomes .bad and is read
// no more; one of another format stays as it is, for that server
// (GR-26).
func TestReadSaveBad(t *testing.T) {
	dir := t.TempDir()
	if err := os.WriteFile(SavePath(dir, "g1"), []byte(`{"format":1,"game":`), 0o600); err != nil {
		t.Fatal(err)
	}
	other := save("g2")
	other.Format = Format + 1
	if err := WriteSave(dir, other); err != nil {
		t.Fatal(err)
	}
	for _, id := range []string{"g1", "g2"} {
		if _, err := ReadSave(dir, id); err == nil || err.Error() != "not a save this server can read" {
			t.Errorf("%s: %v", id, err)
		}
	}
	if exists(SavePath(dir, "g1")) || !exists(SavePath(dir, "g1")+BadExt) {
		t.Error("the cut save is not renamed to .bad")
	}
	if !exists(SavePath(dir, "g2")) {
		t.Error("another format's save was moved")
	}
	if _, err := ReadSave(dir, "g1"); err == nil || !strings.HasPrefix(err.Error(), "no such save") {
		t.Errorf("a .bad save read again: %v", err)
	}
}

// TestListSaves: only the saves ReadSave reads, by id, each named by its
// file and with the file's time.
func TestListSaves(t *testing.T) {
	if ListSaves("") != nil || ListSaves(filepath.Join(t.TempDir(), "none")) != nil {
		t.Error("no folder lists saves")
	}
	dir := t.TempDir()
	for _, id := range []string{"g3", "g1"} {
		if err := WriteSave(dir, save(id)); err != nil {
			t.Fatal(err)
		}
	}
	// A copy under another name lists by the file's name, as a load reads it.
	data, err := os.ReadFile(SavePath(dir, "g1"))
	if err != nil {
		t.Fatal(err)
	}
	for name, body := range map[string][]byte{"g2" + SaveExt: data, "g4" + SaveExt: []byte("{"), "g5.txt": data, "g6" + SaveExt + BadExt: data} {
		if err := os.WriteFile(filepath.Join(dir, name), body, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	var ids []string
	for _, l := range ListSaves(dir) {
		ids = append(ids, l.Save.Game)
		if l.ModTime.IsZero() {
			t.Errorf("%s: no file time", l.Save.Game)
		}
	}
	if want := []string{"g1", "g2", "g3"}; !slices.Equal(ids, want) {
		t.Errorf("listed %v, want %v", ids, want)
	}
	if !exists(SavePath(dir, "g4") + BadExt) {
		t.Error("the cut g4 was not set aside as .bad")
	}
}

// TestLastGameN: the highest "g<n>" of saves, restart files, lost and
// bad ones; other names do not count (GR-23).
func TestLastGameN(t *testing.T) {
	if LastGameN("") != 0 || LastGameN(filepath.Join(t.TempDir(), "none")) != 0 {
		t.Error("no folder has a game number")
	}
	dir := t.TempDir()
	for _, name := range []string{"g2" + SaveExt, "g9" + RestartExt + LostExt, "g4" + SaveExt + BadExt, "g99", "x100" + SaveExt, "g010" + SaveExt, RestartFolder} {
		if err := os.WriteFile(filepath.Join(dir, name), nil, 0o600); err != nil {
			t.Fatal(err)
		}
	}
	if n := LastGameN(dir); n != 99 {
		t.Errorf("LastGameN %d, want 99 (g99 is a game id with no extension)", n)
	}
}

// restart is a kept table n with one seat, for the tests.
func restart(n int, id string) *Restart {
	return &Restart{Save: Save{Game: id, Seats: []Seat{{Name: "Ann", Token: "ta"}}}, Kind: KindTable, N: n, Host: "Ann"}
}

// TestWriteRestart: a restart file gets this server's format and
// versions and the time it was written, and reads back.
func TestWriteRestart(t *testing.T) {
	dir := filepath.Join(t.TempDir(), RestartFolder)
	before := time.Now().UTC().Add(-time.Second)
	f := restart(3, "g3")
	f.App, f.Format = "old", 0
	if err := WriteRestart(dir, f); err != nil {
		t.Fatal(err)
	}
	v := version.Get()
	if f.Format != Format || f.App != v.App || f.Engine != v.Engine || f.Protocol != protocol.Version || f.Saved.Before(before) {
		t.Errorf("stamped %d %q %q %d %v", f.Format, f.App, f.Engine, f.Protocol, f.Saved)
	}
	if info, err := os.Stat(RestartPath(dir, "g3")); err != nil || info.Mode().Perm() != 0o600 {
		t.Fatalf("restart file: %v, %v; want 0600 (RP-05)", info, err)
	}
	files, bad := ReadRestarts(dir)
	if len(files) != 1 || len(bad) != 0 {
		t.Fatalf("%d files, %d bad", len(files), len(bad))
	}
	if got := files[0]; got.Game != "g3" || got.N != 3 || got.Kind != KindTable || !got.Saved.Equal(f.Saved) {
		t.Errorf("read back %+v", got)
	}
}

// TestReadRestarts: oldest game first; a cut file, another format, no
// game or no seats is bad, with what it still tells; other files are
// not read; no file changes (N-20, GR-26).
func TestReadRestarts(t *testing.T) {
	if files, bad := ReadRestarts(filepath.Join(t.TempDir(), "none")); files != nil || bad != nil {
		t.Error("a missing folder has restart files")
	}
	dir := t.TempDir()
	for _, f := range []*Restart{restart(12, "g12"), restart(3, "g3"), restart(7, "g7")} {
		if err := WriteRestart(dir, f); err != nil {
			t.Fatal(err)
		}
	}
	write := func(name, body string) {
		t.Helper()
		if err := os.WriteFile(filepath.Join(dir, name), []byte(body), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	write("g20"+RestartExt, `{"format":1,"game":"g20","seats":[{"name":"Bob","token":"tb"}],"kind":`)
	write("g21"+RestartExt, `{"format":2,"game":"g21","seats":[{"name":"Bob","token":"tb"}]}`)
	write("g22"+RestartExt, `{"format":1,"seats":[{"name":"Bob","token":"tb"}]}`)
	write("g23"+RestartExt, `{"format":1,"game":"g23"}`)
	write("g24"+RestartExt+LostExt, `{"format":1,"game":"g24","seats":[{"name":"Bob"}]}`)
	write("g25"+SaveExt, `{}`)
	files, bad := ReadRestarts(dir)
	var ns []int
	for _, f := range files {
		ns = append(ns, f.N)
	}
	if !slices.Equal(ns, []int{3, 7, 12}) {
		t.Errorf("files %v, want 3, 7, 12", ns)
	}
	var names []string
	for _, b := range bad {
		names = append(names, filepath.Base(b.Path))
		if b.Err == nil {
			t.Errorf("%s: bad with no error", b.Path)
		}
	}
	if want := []string{"g20" + RestartExt, "g21" + RestartExt, "g22" + RestartExt, "g23" + RestartExt}; !slices.Equal(names, want) {
		t.Errorf("bad %v, want %v", names, want)
	}
	// What a bad file still tells: the seats, for the lost notice.
	if len(bad) == 4 && (len(bad[1].File.Seats) != 1 || bad[1].File.Seats[0].Token != "tb") {
		t.Errorf("another format's file lost its seats: %+v", bad[1].File)
	}
	for _, name := range names {
		if !exists(filepath.Join(dir, name)) {
			t.Errorf("%s changed", name)
		}
	}
}

// TestMarkLost: a lost file becomes .lost; no start reads it again.
func TestMarkLost(t *testing.T) {
	dir := t.TempDir()
	if err := WriteRestart(dir, restart(1, "g1")); err != nil {
		t.Fatal(err)
	}
	path := RestartPath(dir, "g1")
	if err := MarkLost(path); err != nil {
		t.Fatal(err)
	}
	if exists(path) || !exists(path+LostExt) {
		t.Error("not renamed to .lost")
	}
	if files, bad := ReadRestarts(dir); len(files)+len(bad) != 0 {
		t.Errorf("a .lost file read: %d, %d", len(files), len(bad))
	}
	if err := MarkLost(path); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("a missing file: %v", err)
	}
}

func TestGameN(t *testing.T) {
	for id, want := range map[string]int{"g1": 1, "g10": 10, "g120": 120} {
		if n, ok := gameN(id); !ok || n != want {
			t.Errorf("gameN(%q) = %d, %v; want %d", id, n, ok, want)
		}
	}
	for _, id := range []string{"", "g", "g0", "g01", "g+1", "g-1", "x1", "g1a", "G1"} {
		if n, ok := gameN(id); ok {
			t.Errorf("gameN(%q) = %d, want none", id, n)
		}
	}
}
