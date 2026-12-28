package records

import (
	"cmp"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"time"

	"github.com/wailsapp/wails/v2/pkg/runtime"

	carddb "github.com/FourSoulsRepo/card_db"
	"github.com/FourSoulsRepo/four_souls/internal/msgerr"
	"github.com/FourSoulsRepo/four_souls/internal/replay"
	"github.com/FourSoulsRepo/record"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// Record errors the player reads in their own language (ADR 021);
// their words are in frontend/src/locales/en.json.
var (
	errNewer      = engine.NewKey("error.record_newer")
	errUnreadable = engine.NewKey("error.record_unreadable")
	errNotRecord  = engine.NewKey("error.record_not_a_record")
	errOutside    = engine.NewKey("error.record_outside")
	// GR-95: a bad link, a failed download, an oversized file, and a
	// step asked with no record open or out of range.
	errLink      = engine.NewKey("error.record_link")
	errDownload  = engine.NewKey("error.record_download")
	errTooLarge  = engine.NewKey("error.record_too_large")
	errNotOpen   = engine.NewKey("error.record_not_open")
	errStepRange = engine.NewKey("error.record_no_step")
)

// ErrNotRecord means a file without the record extension: Delete and
// Export refuse it.
var ErrNotRecord = errors.New("records: not a record file")

// ErrOutside means a file outside the records folder: Delete refuses
// it (owner answer 14, GR-61).
var ErrOutside = errors.New("records: not in the records folder")

// Why a listed record cannot be watched; "" when it can.
const (
	whyNewer      = "newer"      // a newer app made it (ADR 031, 1.6)
	whyUnreadable = "unreadable" // not a record, broken, or format 1
)

// Entry is one record of the list.
type Entry struct {
	Path      string `json:"path"`
	Name      string `json:"name"`    // the file name
	Started   int64  `json:"started"` // Unix ms; 0 when the header is unreadable
	Players   []Seat `json:"players"` // in seat order
	Finished  bool   `json:"finished"`
	Winners   []int  `json:"winners"` // seats
	Steps     int    `json:"steps"`   // live steps
	Challenge string `json:"challenge"`
	// Teams is the team, 0 or 1, of each seat of a 2 vs 2 game (ADR
	// 040, item 8.4); none in a free-for-all.
	Teams []int `json:"teams,omitempty"`
	// Why is "" when the record can be watched, else newer or
	// unreadable.
	Why string `json:"why"`
}

// Seat is one player of a record. Bot is a bot seat's level and BotN
// its number, as in the record (ADR 033, 16.5): the app names a bot
// "Bot N (level)" in its own language, with its robot, as in the game.
type Seat struct {
	Seat int    `json:"seat"`
	Name string `json:"name"`
	Bot  string `json:"bot,omitempty"`
	BotN int    `json:"bot_n,omitempty"`
}

// seatOf is a record seat as the app reads it.
func seatOf(s record.Seat) Seat {
	return Seat{Seat: s.Seat, Name: s.Name, Bot: s.Bot, BotN: s.BotN}
}

// Card is the text of one card a record holds (RP-10).
type Card struct {
	Ref     string   `json:"ref"`
	Name    string   `json:"name"`
	Type    string   `json:"type"`
	Kind    string   `json:"kind"` // of Type, as in Assets.Cards; "" if this app does not know it
	Effects []string `json:"effects"`
}

// Turn is where a turn starts: the index of its first live step.
type Turn struct {
	Number int `json:"number"`
	Active int `json:"active"` // the active player's seat
	Step   int `json:"step"`
}

// End is how a record ends.
type End struct {
	Ended    int64 `json:"ended"` // Unix ms
	Finished bool  `json:"finished"`
	Winners  []int `json:"winners"` // seats
}

// Summary is an opened record: what the player shows before its steps.
type Summary struct {
	Path       string   `json:"path"`
	Game       string   `json:"game"`
	Server     string   `json:"server"`
	Started    int64    `json:"started"` // Unix ms
	Seats      []Seat   `json:"seats"`
	Sets       []string `json:"sets"`
	Challenge  string   `json:"challenge"`
	Teams      []int    `json:"teams,omitempty"` // as Entry.Teams
	Difficulty string   `json:"difficulty"`
	Cards      []Card   `json:"cards"`
	Steps      int      `json:"steps"` // live steps
	Turns      []Turn   `json:"turns"`
	End        *End     `json:"end"` // nil when the game never ended
	// Handle names this opening of the record; Close takes it, so a
	// late Close never forgets a record opened after it (GR-61).
	Handle int `json:"handle"`
}

// List gives the records in the records folder, newest first: the
// hosted games' records and the saved ones (M-01). A file it cannot
// read is listed with why; a missing folder lists nothing. A file whose
// size and time are as at the last List is not read again (GR-61).
func (r *Records) List() (out []Entry, err error) {
	defer msgerr.Recover("Records.List", &err)
	files, err := os.ReadDir(r.dir)
	if errors.Is(err, os.ErrNotExist) {
		return []Entry{}, nil
	}
	if err != nil {
		return nil, msgerr.Disk(fmt.Errorf("records: %w", err))
	}
	r.listMu.Lock()
	defer r.listMu.Unlock()
	seen := make(map[string]listed, len(files))
	out = []Entry{}
	for _, f := range files {
		if f.IsDir() || filepath.Ext(f.Name()) != record.Ext {
			continue
		}
		info, err := f.Info()
		if err != nil {
			continue // gone since ReadDir
		}
		l, ok := r.listed[f.Name()]
		if !ok || l.size != info.Size() || !l.mod.Equal(info.ModTime()) {
			l = listed{size: info.Size(), mod: info.ModTime(), entry: entry(filepath.Join(r.dir, f.Name()))}
		}
		seen[f.Name()] = l
		out = append(out, l.entry.clone())
	}
	r.listed = seen // a deleted file leaves the cache
	slices.SortStableFunc(out, func(a, b Entry) int {
		return cmp.Or(cmp.Compare(b.Started, a.Started), cmp.Compare(a.Name, b.Name))
	})
	return out, nil
}

// listed is a file's entry as List last read it, with the size and time
// it had then.
type listed struct {
	size  int64
	mod   time.Time
	entry Entry
}

// clone is a copy of e that shares no list with it.
func (e Entry) clone() Entry {
	e.Players, e.Winners, e.Teams = slices.Clone(e.Players), slices.Clone(e.Winners), slices.Clone(e.Teams)
	return e
}

// entry reads one record's header and end, without its steps'
// contents (record.ReadBrief), so a long list stays fast.
func entry(path string) Entry {
	e := Entry{Path: path, Name: filepath.Base(path), Players: []Seat{}, Winners: []int{}}
	f, err := os.Open(path) //nolint:gosec // a file of the records folder
	if err != nil {
		e.Why = whyUnreadable
		return e
	}
	defer f.Close() //nolint:errcheck // reading only
	rec, err := record.ReadBrief(f)
	switch {
	case errors.Is(err, record.ErrNewer):
		e.Why = whyNewer
		return e
	case err != nil || rec == nil:
		e.Why = whyUnreadable
		return e
	}
	h := rec.Header
	e.Started, e.Challenge, e.Steps = h.Started.UnixMilli(), h.Setup.Challenge, len(rec.Live())
	e.Teams = slices.Clone(h.Setup.Teams)
	for _, s := range h.Seats {
		e.Players = append(e.Players, seatOf(s))
	}
	if rec.End != nil && rec.End.Finished {
		e.Finished = true
		e.Winners = append(e.Winners, rec.End.Winners...)
	}
	return e
}

// Open opens a record for watching and keeps it for the player, which
// asks for its steps by number (ADR 031, 3.3). It never runs the rules
// engine.
func (r *Records) Open(path string) (s Summary, err error) {
	defer msgerr.Recover("Records.Open", &err)
	rp, err := replay.Open(path)
	if err != nil {
		return Summary{}, playerError(err)
	}
	r.mu.Lock()
	r.opened++
	r.open = rp
	handle := r.opened
	r.mu.Unlock()
	s = summary(path, rp)
	s.Handle = handle
	return s, nil
}

// Close forgets the record Open opened with this handle, so its steps
// leave memory (GR-61). The player calls it when it leaves a record.
// Wails runs each call on its own goroutine: a Close may come after
// the next Open, which it then leaves open.
func (r *Records) Close(handle int) {
	r.mu.Lock()
	if handle == r.opened {
		r.open = nil
	}
	r.mu.Unlock()
}

// playerError gives a record error the player's words; any other
// error is the disk's (GR-59).
func playerError(err error) error {
	var key engine.Key
	switch {
	case errors.Is(err, replay.ErrNewer):
		key = errNewer
	case errors.Is(err, record.ErrFormat), errors.Is(err, replay.ErrNoView):
		key = errUnreadable
	case errors.Is(err, ErrNotRecord):
		key = errNotRecord
	case errors.Is(err, ErrOutside):
		key = errOutside
	default:
		return msgerr.Disk(err)
	}
	return msgerr.New(key.Msg(), err)
}

// summary is what the player needs of an opened record before its
// steps.
func summary(path string, rp *replay.Replay) Summary {
	h := rp.Header
	s := Summary{
		Path: path, Game: h.Game, Server: h.Server, Started: h.Started.UnixMilli(),
		Seats: []Seat{}, Sets: append([]string{}, h.Setup.Sets...), Cards: []Card{}, Turns: []Turn{},
		Challenge: h.Setup.Challenge, Teams: slices.Clone(h.Setup.Teams), Difficulty: h.Setup.Difficulty, Steps: len(rp.Steps),
	}
	for _, seat := range h.Seats {
		s.Seats = append(s.Seats, seatOf(seat))
	}
	for _, c := range h.Cards {
		kind, _ := carddb.KindOf(c.Type)
		s.Cards = append(s.Cards, Card{Ref: c.Ref, Name: c.Name, Type: c.Type, Kind: kind.Pile(), Effects: append([]string{}, c.Effects...)})
	}
	for _, t := range rp.Turns() {
		s.Turns = append(s.Turns, Turn{Number: t.Number, Active: t.Active, Step: t.Step})
	}
	if e := rp.End; e != nil {
		s.End = &End{Ended: e.Ended.UnixMilli(), Finished: e.Finished, Winners: append([]int{}, e.Winners...)}
	}
	return s
}

// Delete deletes a record file; the screen asks the player first. It
// deletes only files with the record extension, and only right in the
// records folder (owner answer 14, GR-61): the file is removed through
// an os.Root of the folder, so no link leads it out.
func (r *Records) Delete(path string) (err error) {
	defer msgerr.Recover("Records.Delete", &err)
	if filepath.Ext(path) != record.Ext {
		return playerError(ErrNotRecord)
	}
	name := filepath.Base(path)
	if filepath.Dir(filepath.Clean(path)) != filepath.Clean(r.dir) || !filepath.IsLocal(name) {
		return playerError(fmt.Errorf("%w: %s", ErrOutside, path))
	}
	root, err := os.OpenRoot(r.dir)
	if err != nil {
		return playerError(fmt.Errorf("records: %w", err))
	}
	defer root.Close() //nolint:errcheck // nothing written through it
	if err := root.Remove(name); err != nil {
		return playerError(fmt.Errorf("records: %w", err))
	}
	return nil
}

// Export asks where to save a copy of a record and copies it there.
// The result is the copy, or "" when the player cancelled.
func (r *Records) Export(path string) (to string, err error) {
	defer msgerr.Recover("Records.Export", &err)
	if filepath.Ext(path) != record.Ext {
		return "", playerError(ErrNotRecord)
	}
	to, err = runtime.SaveFileDialog(r.api.Context(), runtime.SaveDialogOptions{
		Title:           "Export the match record",
		DefaultFilename: filepath.Base(path),
		Filters:         []runtime.FileFilter{{DisplayName: "Four Souls records", Pattern: "*" + record.Ext}},
	})
	if err != nil || to == "" {
		return "", msgerr.Disk(err)
	}
	return to, msgerr.Disk(copyFile(path, to))
}

// copyFile copies a record; a copy onto itself does nothing.
func copyFile(from, to string) error {
	if same(from, to) {
		return nil
	}
	data, err := os.ReadFile(from) //nolint:gosec // a record the player picked
	if err != nil {
		return fmt.Errorf("records: %w", err)
	}
	if err := os.WriteFile(to, data, 0o600); err != nil { //nolint:gosec // where the player chose to save
		return fmt.Errorf("records: %w", err)
	}
	return nil
}

// same tells whether two paths name one file.
func same(a, b string) bool {
	ia, err := os.Stat(a)
	if err != nil {
		return false
	}
	ib, err := os.Stat(b)
	return err == nil && os.SameFile(ia, ib)
}

// PickFile asks for a record anywhere on the computer (M-01); the
// screen then opens it. "" when the player cancelled.
func (r *Records) PickFile() (string, error) {
	path, err := runtime.OpenFileDialog(r.api.Context(), runtime.OpenDialogOptions{
		Title:   "Open a match record",
		Filters: []runtime.FileFilter{{DisplayName: "Four Souls records", Pattern: "*" + record.Ext}},
	})
	return path, msgerr.Disk(err)
}
