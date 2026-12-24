package records

import (
	"bytes"
	"compress/gzip"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/msgerr"
	"github.com/FourSoulsRepo/four_souls/internal/replay"
	"github.com/FourSoulsRepo/record"
)

func header(game string, started time.Time) record.Header {
	return record.Header{
		App: "1.0.0", Engine: "1.0.0", Protocol: 1, Game: game, Started: started,
		Setup: record.Setup{Seed: 7, Players: 2, Sets: []string{"b2"}},
		Seats: []record.Seat{{Seat: 0, Name: "Ann"}, {Seat: 1, Name: "Bo"}},
		Cards: []record.Card{{Ref: "the_d6", Name: "The D6", Effects: []string{"Reroll a dice roll."}}, {Ref: "blank", Name: "Blank"}},
	}
}

// writeRecord writes a format 2 record of turns, two steps each; end
// nil leaves the game unfinished.
func writeRecord(t *testing.T, path string, h record.Header, turns int, end *record.End) {
	t.Helper()
	w, err := record.Create(path, h)
	if err != nil {
		t.Fatal(err)
	}
	for i := range 2 * turns {
		view := json.RawMessage(fmt.Sprintf(`{"turn":{"number":%d,"active":%d}}`, i/2+1, i/2%2))
		if serr := w.Step(map[string]int{"i": i}, []string{}, view, 1); serr != nil {
			t.Fatal(serr)
		}
	}
	if end == nil {
		err = w.Stop()
	} else {
		err = w.Close(*end)
	}
	if err != nil {
		t.Fatal(err)
	}
}

// writeFormat writes a record of format n by hand, with one step.
func writeFormat(t *testing.T, path string, n int) {
	t.Helper()
	var buf bytes.Buffer
	gz := gzip.NewWriter(&buf)
	h := header("old", time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC))
	h.Kind, h.Format = "header", n
	enc := json.NewEncoder(gz)
	if err := enc.Encode(h); err != nil {
		t.Fatal(err)
	}
	if err := enc.Encode(record.Step{Kind: "step", N: 1, Intent: json.RawMessage(`{}`), Events: json.RawMessage(`[]`)}); err != nil {
		t.Fatal(err)
	}
	if err := gz.Close(); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, buf.Bytes(), 0o600); err != nil {
		t.Fatal(err)
	}
}

// TestList: newest first, with players, winners and live steps; a
// newer and a broken record say why they can't play; format 1 is
// unreadable (step 34, owner answer 9).
func TestList(t *testing.T) {
	dir := t.TempDir()
	day := time.Date(2026, 11, 16, 12, 0, 0, 0, time.UTC)
	writeRecord(t, filepath.Join(dir, "won"+record.Ext), header("g1", day), 2, &record.End{Ended: day.Add(time.Hour), Finished: true, Winners: []int{1}})
	writeRecord(t, filepath.Join(dir, "going"+record.Ext), header("g2", day.Add(time.Hour)), 1, nil)
	writeFormat(t, filepath.Join(dir, "old"+record.Ext), 1)
	writeFormat(t, filepath.Join(dir, "new"+record.Ext), record.Format+1)
	for name, data := range map[string]string{"broken" + record.Ext: "hello", "notes.txt": "skip me"} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(data), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.Mkdir(filepath.Join(dir, "dir"+record.Ext), 0o750); err != nil {
		t.Fatal(err)
	}
	list, err := New(background{}, dir).List()
	if err != nil {
		t.Fatal(err)
	}
	var got []string
	for _, e := range list {
		var names []string
		for _, p := range e.Players {
			names = append(names, p.Name)
		}
		got = append(got, fmt.Sprintf("%s %s %v %v %d %v", e.Name, e.Why, names, e.Finished, e.Steps, e.Winners))
	}
	want := []string{
		"going.fsrec  [Ann Bo] false 2 []",
		"won.fsrec  [Ann Bo] true 4 [1]",
		"broken.fsrec unreadable [] false 0 []",
		"new.fsrec newer [] false 0 []",
		"old.fsrec unreadable [] false 0 []",
	}
	if strings.Join(got, "\n") != strings.Join(want, "\n") {
		t.Errorf("list:\n%s\nwant:\n%s", strings.Join(got, "\n"), strings.Join(want, "\n"))
	}
	if list[1].Path != filepath.Join(dir, "won"+record.Ext) || list[1].Started != day.UnixMilli() {
		t.Errorf("entry %+v", list[1])
	}
	empty, err := New(background{}, filepath.Join(dir, "none")).List()
	if err != nil || empty == nil || len(empty) != 0 {
		t.Errorf("a missing folder: %v, %v", empty, err)
	}
}

// TestBotSeats: a bot seat keeps its level and number in the list and
// in an opened record, so the app names it "Bot N (level)" with its
// robot (19.216); a player's seat has neither.
func TestBotSeats(t *testing.T) {
	dir := t.TempDir()
	day := time.Date(2026, 11, 17, 12, 0, 0, 0, time.UTC)
	h := header("g1", day)
	h.Seats[1] = record.Seat{Seat: 1, Name: "Bot 1", Bot: "hard", BotN: 1}
	path := filepath.Join(dir, "bots"+record.Ext)
	writeRecord(t, path, h, 1, &record.End{Ended: day.Add(time.Hour), Finished: true, Winners: []int{1}})
	r := New(background{}, dir)
	list, err := r.List()
	if err != nil || len(list) != 1 {
		t.Fatalf("list %v, %v", list, err)
	}
	want := []Seat{{Seat: 0, Name: "Ann"}, {Seat: 1, Name: "Bot 1", Bot: "hard", BotN: 1}}
	if e := list[0]; fmt.Sprint(e.Players) != fmt.Sprint(want) || fmt.Sprint(e.Winners) != "[1]" {
		t.Errorf("entry players %+v, winners %v", e.Players, e.Winners)
	}
	s, err := r.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	if fmt.Sprint(s.Seats) != fmt.Sprint(want) {
		t.Errorf("summary seats %+v, want %+v", s.Seats, want)
	}
}

// TestTeams: a 2 vs 2 record gives its teams in the list and in an
// opened record, so the app names the winning team (ADR 040, item
// 8.4); a free-for-all record gives none.
func TestTeams(t *testing.T) {
	dir := t.TempDir()
	day := time.Date(2026, 12, 14, 12, 0, 0, 0, time.UTC)
	h := header("g1", day)
	h.Setup.Players = 4
	h.Setup.Teams = []int{0, 1, 0, 1}
	h.Seats = append(h.Seats, record.Seat{Seat: 2, Name: "Cid"}, record.Seat{Seat: 3, Name: "Dee"})
	team := filepath.Join(dir, "team"+record.Ext)
	writeRecord(t, team, h, 1, &record.End{Ended: day.Add(time.Hour), Finished: true, Winners: []int{1, 3}})
	writeRecord(t, filepath.Join(dir, "free"+record.Ext), header("g2", day.Add(-time.Hour)), 1, nil)
	r := New(background{}, dir)
	list, err := r.List()
	if err != nil || len(list) != 2 {
		t.Fatalf("list %v, %v", list, err)
	}
	if got := fmt.Sprint(list[0].Teams); got != "[0 1 0 1]" {
		t.Errorf("team entry: teams %s", got)
	}
	if list[1].Teams != nil {
		t.Errorf("free-for-all entry: teams %v", list[1].Teams)
	}
	s, err := r.Open(team)
	if err != nil {
		t.Fatal(err)
	}
	if got := fmt.Sprint(s.Teams); got != "[0 1 0 1]" {
		t.Errorf("summary teams %s", got)
	}
}

// TestOpen: a summary of seats, cards, steps, turns and the end; the
// binding keeps the record. Old, newer and broken records give the
// player's message.
func TestOpen(t *testing.T) {
	dir := t.TempDir()
	day := time.Date(2026, 11, 16, 12, 0, 0, 0, time.UTC)
	path := filepath.Join(dir, "won"+record.Ext)
	writeRecord(t, path, header("g1", day), 3, &record.End{Ended: day.Add(time.Hour), Finished: true, Winners: []int{1}})
	r := New(background{}, dir)
	s, err := r.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	if s.Game != "g1" || s.Steps != 6 || len(s.Seats) != 2 || s.Seats[1].Name != "Bo" || s.Cards[0].Name != "The D6" || s.Sets[0] != "b2" {
		t.Errorf("summary %+v", s)
	}
	// A card with no effects still sends a list: the client reads it as is.
	if c := s.Cards[1]; c.Effects == nil {
		t.Errorf("card %+v: effects are nil", c)
	}
	if fmt.Sprint(s.Turns) != "[{1 0 0} {2 1 2} {3 0 4}]" {
		t.Errorf("turns %v", s.Turns)
	}
	if s.End == nil || !s.End.Finished || s.End.Winners[0] != 1 || s.End.Ended != day.Add(time.Hour).UnixMilli() {
		t.Errorf("end %+v", s.End)
	}
	if r.open == nil || len(r.open.Steps) != 6 {
		t.Error("the binding did not keep the record")
	}

	writeFormat(t, filepath.Join(dir, "old"+record.Ext), 1)
	writeFormat(t, filepath.Join(dir, "new"+record.Ext), record.Format+1)
	writeFormat(t, filepath.Join(dir, "noview"+record.Ext), record.Format)
	if err := os.WriteFile(filepath.Join(dir, "broken"+record.Ext), []byte("hello"), 0o600); err != nil {
		t.Fatal(err)
	}
	for name, c := range map[string]struct {
		key   string
		cause error
	}{
		"old":    {"error.record_unreadable", record.ErrFormat},
		"new":    {"error.record_newer", replay.ErrNewer},
		"noview": {"error.record_unreadable", replay.ErrNoView},
		"broken": {"error.record_unreadable", record.ErrFormat},
	} {
		_, err := r.Open(filepath.Join(dir, name+record.Ext))
		var m msgerr.Error
		if !errors.As(err, &m) || m.Msg.Key.String() != c.key || !errors.Is(err, c.cause) {
			t.Errorf("%s: %v, want %s", name, err, c.key)
		}
	}
	// The disk's own error reads as the disk line (GR-59).
	if _, err := r.Open(filepath.Join(dir, "gone"+record.Ext)); !isDisk(err) || !errors.Is(err, os.ErrNotExist) {
		t.Errorf("a missing file: %v", err)
	}
}

// TestDelete deletes records only.
func TestDelete(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "g1"+record.Ext)
	writeRecord(t, path, header("g1", time.Now()), 1, nil)
	other := filepath.Join(dir, "notes.txt")
	if err := os.WriteFile(other, []byte("keep"), 0o600); err != nil {
		t.Fatal(err)
	}
	r := New(background{}, dir)
	if err := r.Delete(other); !errors.Is(err, ErrNotRecord) {
		t.Errorf("a text file: %v", err)
	}
	if _, err := os.Stat(other); err != nil {
		t.Errorf("the text file is gone: %v", err)
	}
	if err := r.Delete(path); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(path); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("the record is still there: %v", err)
	}
	if err := r.Delete(path); !isDisk(err) {
		t.Errorf("deleting a missing record: %v", err)
	}
}

// isDisk tells whether err is the disk line (GR-59).
func isDisk(err error) bool {
	m, ok := msgerr.MsgOf(err)
	return ok && m.Key.String() == "error.disk"
}

// TestDeleteOnlyInFolder: Delete removes a record only right in the
// records folder (owner answer 14, GR-61): not one elsewhere, not
// through "..", and not through a link out of it.
func TestDeleteOnlyInFolder(t *testing.T) {
	base := t.TempDir()
	dir, away := filepath.Join(base, "records"), filepath.Join(base, "away")
	for _, d := range []string{dir, filepath.Join(dir, "sub"), away} {
		if err := os.MkdirAll(d, 0o750); err != nil {
			t.Fatal(err)
		}
	}
	outside := filepath.Join(away, "g1"+record.Ext)
	writeRecord(t, outside, header("g1", time.Now()), 1, nil)
	nested := filepath.Join(dir, "sub", "g2"+record.Ext)
	writeRecord(t, nested, header("g2", time.Now()), 1, nil)
	if err := os.Symlink(away, filepath.Join(dir, "link")); err != nil {
		t.Skipf("no symbolic links here: %v", err)
	}
	r := New(background{}, dir)
	for _, path := range []string{
		outside,
		filepath.Join(dir, "..", "away", "g1"+record.Ext),
		filepath.Join(dir, "link", "g1"+record.Ext),
		nested,
	} {
		err := r.Delete(path)
		if m, ok := msgerr.MsgOf(err); !ok || m.Key.String() != "error.record_outside" || !errors.Is(err, ErrOutside) {
			t.Errorf("%s: %v", path, err)
		}
	}
	for _, path := range []string{outside, nested} {
		if _, err := os.Stat(path); err != nil {
			t.Errorf("%s is gone: %v", path, err)
		}
	}
	// A link in the folder that is named as a record: only the link goes.
	if err := os.Symlink(outside, filepath.Join(dir, "alias"+record.Ext)); err != nil {
		t.Fatal(err)
	}
	if err := r.Delete(filepath.Join(dir, "alias"+record.Ext)); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(outside); err != nil {
		t.Errorf("the record the link named is gone: %v", err)
	}
}

// TestClose: Close forgets the open record, so its steps leave memory
// (GR-61); a step after it says no record is open. A late Close of an
// earlier opening leaves the newer one open: Wails may run it after the
// next Open.
func TestClose(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "g1"+record.Ext)
	writeRecord(t, path, header("g1", time.Now()), 1, nil)
	r := New(background{}, dir)
	first, err := r.Open(path)
	if err != nil {
		t.Fatal(err)
	}
	second, err := r.Open(path) // the same record again
	if err != nil {
		t.Fatal(err)
	}
	if first.Handle == second.Handle {
		t.Fatalf("two openings share handle %d", first.Handle)
	}
	r.Close(first.Handle)
	if _, serr := r.Step(0); serr != nil {
		t.Errorf("a late Close forgot the newer opening: %v", serr)
	}
	r.Close(second.Handle)
	if r.open != nil {
		t.Error("the record is still kept")
	}
	if _, serr := r.Step(0); !errors.Is(serr, ErrNotOpen) {
		t.Errorf("a step after Close: %v", serr)
	}
	r.Close(second.Handle) // twice is fine
}

// TestListCache: List reads a file again only when its size or time
// changed, and forgets a deleted one (GR-61; the 35.1 probe: 300
// records took 120 to 137 ms a list).
func TestListCache(t *testing.T) {
	dir := t.TempDir()
	day := time.Date(2026, 11, 16, 12, 0, 0, 0, time.UTC)
	a, b := filepath.Join(dir, "a"+record.Ext), filepath.Join(dir, "b"+record.Ext)
	writeRecord(t, a, header("a", day), 1, nil)
	writeRecord(t, b, header("b", day.Add(time.Hour)), 1, nil)
	r := New(background{}, dir)
	if first, lerr := r.List(); lerr != nil || len(first) != 2 {
		t.Fatalf("list %v, %v", first, lerr)
	}
	// The same size and time: the cached entry, though the bytes changed.
	info, err := os.Stat(a)
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(a, bytes.Repeat([]byte{'x'}, int(info.Size())), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.Chtimes(a, info.ModTime(), info.ModTime()); err != nil {
		t.Fatal(err)
	}
	again, lerr := r.List()
	if lerr != nil || len(again) != 2 || again[1].Why != "" || again[1].Steps != 2 {
		t.Fatalf("cached list %+v, %v", again, lerr)
	}
	// A list the client got is its own: changing it changes no cache.
	again[0].Players[0].Name = "changed"
	// A new time: read again, now broken.
	if err := os.Chtimes(a, day, day); err != nil {
		t.Fatal(err)
	}
	third, lerr := r.List()
	if lerr != nil || len(third) != 2 || third[1].Why != whyUnreadable {
		t.Fatalf("after a change %+v, %v", third, lerr)
	}
	if third[0].Players[0].Name != "Ann" {
		t.Errorf("the cache shares its lists: %+v", third[0].Players)
	}
	if err := r.Delete(b); err != nil {
		t.Fatal(err)
	}
	last, lerr := r.List()
	if lerr != nil || len(last) != 1 || len(r.listed) != 1 {
		t.Errorf("after a delete %+v (cache %d), %v", last, len(r.listed), lerr)
	}
}

// TestExport copies a record; only records, and never onto itself.
func TestExport(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "g1"+record.Ext)
	writeRecord(t, path, header("g1", time.Now()), 1, nil)
	to := filepath.Join(dir, "copy"+record.Ext)
	if err := copyFile(path, to); err != nil {
		t.Fatal(err)
	}
	a, b := readFile(t, path), readFile(t, to)
	if len(a) == 0 || !bytes.Equal(a, b) {
		t.Errorf("the copy differs: %d and %d bytes", len(a), len(b))
	}
	if err := copyFile(path, path); err != nil {
		t.Errorf("a copy onto itself: %v", err)
	}
	if !bytes.Equal(a, readFile(t, path)) {
		t.Error("a copy onto itself changed the record")
	}
	if _, err := New(background{}, dir).Export(filepath.Join(dir, "notes.txt")); !errors.Is(err, ErrNotRecord) {
		t.Errorf("a text file: %v", err)
	}
}

// readFile reads a test file.
func readFile(t *testing.T, path string) []byte {
	t.Helper()
	data, err := os.ReadFile(path) //nolint:gosec // a test file
	if err != nil {
		t.Fatal(err)
	}
	return data
}
