// Package record reads and writes match records (ADR 007): a .fsrec
// file is gzip-compressed JSON lines, a header, one line per applied
// step or rollback and, for a game that ended, an end line. Intents,
// events and views are kept as raw JSON, so the package needs no engine
// and old records stay readable.
package record

import (
	"bufio"
	"bytes"
	"compress/gzip"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"sync"
	"time"
)

// Format is the record format version. Format 2 keeps the judge view
// in every step (ADR 031).
const Format = 2

// oldestFormat is the oldest format Read reads. Format 1 kept no views
// and is refused like any other unknown file (step 34, owner answer 9).
const oldestFormat = 2

// Ext is the file extension of records (RP-09).
const Ext = ".fsrec"

// Header opens a record.
type Header struct {
	Kind     string    `json:"kind"` // "header"
	Format   int       `json:"format"`
	App      string    `json:"app"`
	Engine   string    `json:"engine"`
	Protocol int       `json:"protocol"`
	Game     string    `json:"game"`
	Server   string    `json:"server,omitempty"` // the server's name; none on an app's own host (N-18)
	Started  time.Time `json:"started"`
	Setup    Setup     `json:"setup"`
	Seats    []Seat    `json:"seats"`
	// Cards holds the text of the cards, so outdated clients can show
	// them (RP-10).
	Cards []Card `json:"cards,omitempty"`
	// Rollback is the game's rollback mode: "", "soft" or "god" (ADR 020).
	Rollback string `json:"rollback,omitempty"`
}

// Setup is what is needed to rebuild the game: the engine's setup
// without card definitions.
type Setup struct {
	Seed       uint64   `json:"seed"`
	Players    int      `json:"players"`
	Sets       []string `json:"sets"`
	BonusSouls bool     `json:"bonus_souls"`
	Characters []string `json:"characters,omitempty"`
	Banned     []string `json:"banned,omitempty"`      // left out of the game (GS-13)
	DeckRatios bool     `json:"deck_ratios,omitempty"` // decks built from the deck ratios (GS-07)
	RoomDeck   bool     `json:"room_deck,omitempty"`   // played with the room deck (R-SETUP-16)
	// Challenge is the co-op challenge's ID, e.g. "krampus"; its card
	// set is not among Sets: the challenge brings it (ADR 028).
	Challenge  string `json:"challenge,omitempty"`
	Difficulty string `json:"difficulty,omitempty"` // the challenge's: normal, hard, ultra
	// Teams is the team, 0 or 1, of each seat of a 2 vs 2 game (ADR
	// 040, item 6); none in a free-for-all game. Readers that do not
	// know it skip it: Format stays.
	Teams []int `json:"teams,omitempty"`
	// GiveCents: the players could give each other ¢ (ADR 041, item
	// 1.5). Records from before it leave it out: off, and no offers.
	GiveCents bool `json:"give_cents,omitempty"`
}

// Seat is one player of the match.
type Seat struct {
	Seat int    `json:"seat"`
	Name string `json:"name"`
	// Bot is a bot seat's level ("standard", "hard") and BotN its
	// number, from 1; both are left out for a human (ADR 033, Decision
	// 16.5). Readers that do not know them skip them: Format stays 1.
	Bot  string `json:"bot,omitempty"`
	BotN int    `json:"bot_n,omitempty"`
}

// Card is the text of one card.
type Card struct {
	Ref     string   `json:"ref"`
	Name    string   `json:"name"`
	Type    string   `json:"type,omitempty"`
	Effects []string `json:"effects,omitempty"`
}

// Step is one applied step: the intent, every event (hands too, RP-04),
// the state checksum after it (RP-12) and, from format 2, the judge
// view after it (ADR 031).
type Step struct {
	Kind     string          `json:"kind"` // "step"
	N        int             `json:"n"`
	Intent   json.RawMessage `json:"intent"`
	Events   json.RawMessage `json:"events"`
	Checksum uint64          `json:"checksum"`
	View     json.RawMessage `json:"view,omitempty"`
}

// Rollback undid the live steps from step To on (ADR 020, item 9).
// Undone steps stay in the record. N is the rollback's own number:
// step numbers never repeat, so the next step is N+1.
type Rollback struct {
	Kind  string `json:"kind"` // "rollback"
	N     int    `json:"n"`
	To    int    `json:"to"`    // the first undone step
	Seat  int    `json:"seat"`  // who rolled back
	Undid int    `json:"undid"` // how many live steps it undid
}

// End closes a record.
type End struct {
	Kind     string    `json:"kind"` // "end"
	Ended    time.Time `json:"ended"`
	Finished bool      `json:"finished"` // false: stopped before the end (RP-08); a lost challenge has no winners
	Winners  []int     `json:"winners,omitempty"`
}

// Writer appends to a record file. Each line is queued and written by
// one goroutine. The goroutine flushes the file every flushEvery while
// lines wait, or at once when flushSize bytes wait, so a record of a
// game that never ended is readable up to that flush (RP-08, 18.17).
// Flush and Mark wait for a flush; Close and Stop wait for the queue to
// drain and close the file, which writes every line.
type Writer struct {
	f     *os.File
	gz    *stream // keeps no compressor between flushes (34.18)
	enc   *json.Encoder
	steps int

	jobs chan any // Step, Rollback, End or a flushMark, in order
	done chan struct{}

	mu  sync.Mutex
	err error // the first write error; later lines are dropped
}

// flushMark asks the writer to close the channel once everything queued
// before it is flushed.
type flushMark chan struct{}

// Create starts a record file with its header.
func Create(path string, h Header) (*Writer, error) {
	if err := os.MkdirAll(filepath.Dir(path), 0o750); err != nil {
		return nil, fmt.Errorf("record: %w", err)
	}
	f, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o600) //nolint:gosec // the server names the file
	if err != nil {
		return nil, fmt.Errorf("record: %w", err)
	}
	w := &Writer{f: f, gz: newStream(f)}
	w.enc = json.NewEncoder(w.gz)
	h.Kind, h.Format = "header", Format
	if err := w.write(h); err != nil {
		_ = f.Close() //nolint:errcheck // the write error matters
		return nil, err
	}
	if err := w.flush(); err != nil {
		_ = f.Close() //nolint:errcheck // the write error matters
		return nil, err
	}
	w.start()
	return w, nil
}

// queueSize is how many lines may wait for the writer goroutine; a full
// queue makes Step wait for it.
const queueSize = 256

// flushEvery is how often waiting lines are flushed to the file. A crash
// loses at most this much; a graceful stop loses nothing (18.17). Each
// flush compresses the primed bytes again, so a rare flush is cheaper
// (owner answer 8, GR-39). A var so tests can lower it.
var flushEvery = 5 * time.Second

// flushSize flushes the waiting lines before flushEvery once this many
// bytes wait: a burst holds no more than this (GR-51).
const flushSize = 64 << 10

// start runs the writer goroutine. Header and resume lines are written
// before it starts, so only it touches the file after this.
func (w *Writer) start() {
	w.jobs = make(chan any, queueSize)
	w.done = make(chan struct{})
	go w.run()
}

// run writes the queued lines in order until the queue is closed. It
// flushes the file every flushEvery while lines wait, and when
// flushSize bytes wait.
func (w *Writer) run() {
	defer close(w.done)
	tick := time.NewTicker(flushEvery)
	defer tick.Stop()
	dirty := false
	for {
		select {
		case job, ok := <-w.jobs:
			if !ok {
				return
			}
			if mark, isMark := job.(flushMark); isMark {
				w.flushWaiting(&dirty)
				close(mark)
				continue
			}
			if w.failure() != nil {
				continue // the file is broken; nothing more is written
			}
			if err := w.write(job); err != nil {
				w.fail(err)
			}
			dirty = true
			if w.gz.waiting() >= flushSize {
				w.flushWaiting(&dirty)
			}
		case <-tick.C:
			w.flushWaiting(&dirty)
		}
	}
}

// flushWaiting flushes the file when lines were written since the last
// flush.
func (w *Writer) flushWaiting(dirty *bool) {
	if !*dirty || w.failure() != nil {
		return
	}
	*dirty = false
	if err := w.flush(); err != nil {
		w.fail(err)
	}
}

// Step queues one applied step. view is the judge view after it, as
// JSON (ADR 031); the caller encodes it. It returns an error the writer
// hit on an earlier line.
func (w *Writer) Step(intent, events any, view json.RawMessage, checksum uint64) error {
	if err := w.failure(); err != nil {
		return err
	}
	in, err := json.Marshal(intent)
	if err != nil {
		return fmt.Errorf("record: %w", err)
	}
	ev, err := json.Marshal(events)
	if err != nil {
		return fmt.Errorf("record: %w", err)
	}
	w.steps++
	w.jobs <- Step{Kind: "step", N: w.steps, Intent: in, Events: ev, Checksum: checksum, View: view}
	return nil
}

// Rollback queues a rollback to before step to; it takes the next step
// number.
func (w *Writer) Rollback(to, seat, undid int) error {
	if err := w.failure(); err != nil {
		return err
	}
	w.steps++
	w.jobs <- Rollback{Kind: "rollback", N: w.steps, To: to, Seat: seat, Undid: undid}
	return nil
}

// Flush waits until every queued line is written and flushed.
func (w *Writer) Flush() error {
	mark := make(flushMark)
	w.jobs <- mark
	<-mark
	return w.failure()
}

// Close queues the end line, waits for the queue to drain, and closes
// the file.
func (w *Writer) Close(end End) error {
	end.Kind = "end"
	w.jobs <- end
	return w.finish()
}

// Stop waits for the queue to drain and closes the file without an end
// line: the game goes on after a server restart, and Append continues
// the record (N-20).
func (w *Writer) Stop() error {
	return w.finish()
}

// finish closes the queue, waits for the writer goroutine, then closes
// the file.
func (w *Writer) finish() error {
	close(w.jobs)
	<-w.done
	err := w.failure()
	if cerr := w.gz.Close(); err == nil && cerr != nil {
		err = cerr
	}
	if cerr := w.f.Close(); err == nil && cerr != nil {
		err = fmt.Errorf("record: %w", cerr)
	}
	return err
}

// failure is the first error the writer hit, if any.
func (w *Writer) failure() error {
	w.mu.Lock()
	defer w.mu.Unlock()
	return w.err
}

// fail keeps the first write error.
func (w *Writer) fail(err error) {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.err == nil {
		w.err = err
	}
}

// write encodes one line; flush puts it in the file. A step line is
// written by hand, as the encoder writes it (GR-38).
func (w *Writer) write(v any) error {
	if s, ok := v.(Step); ok {
		if line, ok := appendStep(w.gz.buf, s); ok {
			w.gz.buf = line
			return nil
		}
	}
	if err := w.enc.Encode(v); err != nil {
		return fmt.Errorf("record: %w", err)
	}
	return nil
}

// flush writes the lines the compressor holds to the file.
func (w *Writer) flush() error {
	return w.gz.Flush()
}

// Record is a read record. End is nil when the game never ended or the
// file was cut off.
type Record struct {
	Header Header
	Steps  []Step
	// Rollbacks are the rollback lines, in order; Live applies them.
	Rollbacks []Rollback
	End       *End
	// Resumes counts how often the game was saved and loaded again.
	Resumes int
}

// ErrFormat means a file is not a record this package can read.
var ErrFormat = errors.New("record: not a record of a known format")

// ErrNewer means a record has a newer format than this package: a
// newer app made it. It is an ErrFormat too.
var ErrNewer = fmt.Errorf("%w: made by a newer app", ErrFormat)

// ErrTooLarge means a record holds more steps or bytes than any real
// game makes (maxSteps, maxBytes): a gzip bomb, not a match (GR-14).
// It is an ErrFormat too.
var ErrTooLarge = fmt.Errorf("%w: larger than any real game", ErrFormat)

// The reader's caps (GR-14). A server ends every game game_hours after
// it started (24 by default, N-20). The fastest real games on record
// are the e2e test games, whose scripted players click at once: about
// 4 steps a second at about 400 bytes a step, unpacked. A day at that
// pace is about 350,000 steps and 140 MB; the caps allow five times
// that, so a record of a server with no game limit, or of a game saved
// and loaded over several days, still reads. Records are kept forever:
// a cap is only raised, never lowered. Vars so tests can lower them.
var (
	maxSteps       = 2_000_000 // step and rollback lines
	maxBytes int64 = 1 << 30   // unpacked bytes
)

// Read reads a whole record. A file cut off in the middle (a crash) is
// read up to its last complete line, even when the cut is inside a line
// (GR-30).
func Read(r io.Reader) (*Record, error) {
	return read(r, false)
}

// ReadBrief reads a record as Read does, but each Step holds only its
// N: no intent, events or view. It skips decoding the steps, so a list
// of many records stays fast; Live still works on it.
func ReadBrief(r io.Reader) (*Record, error) {
	return read(r, true)
}

// stepStart is how the encoder starts every step line: Kind, then N;
// appendStep starts it so too.
var stepStart = []byte(`{"kind":"step","n":`)

// stepNumber is the N of a step line the encoder wrote, without
// decoding the rest of it; false for any other line.
func stepNumber(line []byte) (int, bool) {
	rest, ok := bytes.CutPrefix(line, stepStart)
	if !ok {
		return 0, false
	}
	end := bytes.IndexByte(rest, ',')
	if end < 0 {
		return 0, false
	}
	n, err := strconv.Atoi(string(rest[:end]))
	return n, err == nil
}

// read reads a record; brief keeps only each step's N (ReadBrief).
func read(r io.Reader, brief bool) (*Record, error) {
	gz, err := gzip.NewReader(r)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", ErrFormat, err)
	}
	defer gz.Close() //nolint:errcheck // reading only
	sc := bufio.NewScanner(&capped{r: gz, left: maxBytes})
	sc.Buffer(make([]byte, 64<<10), 16<<20)
	sc.Split(wholeLines)
	var rec Record
	first := true
	for sc.Scan() {
		var kind struct {
			Kind string `json:"kind"`
		}
		if len(rec.Steps)+len(rec.Rollbacks) > maxSteps {
			return nil, ErrTooLarge
		}
		line := sc.Bytes()
		if n, ok := stepNumber(line); brief && !first && ok {
			rec.Steps = append(rec.Steps, Step{Kind: "step", N: n})
			continue
		}
		if err := json.Unmarshal(line, &kind); err != nil {
			return &rec, fmt.Errorf("%w: %w", ErrFormat, err)
		}
		switch {
		case first && kind.Kind != "header":
			return nil, ErrFormat
		case kind.Kind == "header":
			if err := json.Unmarshal(line, &rec.Header); err != nil || rec.Header.Format < oldestFormat {
				return nil, ErrFormat
			}
			if rec.Header.Format > Format {
				return nil, ErrNewer
			}
		case kind.Kind == "step":
			var s Step
			if err := json.Unmarshal(line, &s); err != nil {
				return &rec, fmt.Errorf("%w: %w", ErrFormat, err)
			}
			rec.Steps = append(rec.Steps, s)
		case kind.Kind == "rollback":
			var b Rollback
			if err := json.Unmarshal(line, &b); err != nil {
				return &rec, fmt.Errorf("%w: %w", ErrFormat, err)
			}
			rec.Rollbacks = append(rec.Rollbacks, b)
		case kind.Kind == "end":
			var e End
			if err := json.Unmarshal(line, &e); err != nil {
				return &rec, fmt.Errorf("%w: %w", ErrFormat, err)
			}
			rec.End = &e
		case kind.Kind == "resume":
			rec.End = nil // the game went on after a save (N-11)
			rec.Resumes++
		}
		first = false
	}
	switch serr := sc.Err(); {
	case errors.Is(serr, ErrTooLarge) || len(rec.Steps)+len(rec.Rollbacks) > maxSteps:
		return nil, ErrTooLarge
	case serr != nil && !errors.Is(serr, io.ErrUnexpectedEOF):
		return &rec, fmt.Errorf("record: %w", serr)
	case first:
		return nil, ErrFormat
	}
	return &rec, nil
}

// wholeLines splits as bufio.ScanLines, but drops a last piece with no
// newline: the file was cut inside that line. Every line the writer
// makes ends with one, so the piece is a line that never reached the
// disk whole; the steps before it still read (GR-30).
func wholeLines(data []byte, atEOF bool) (int, []byte, error) {
	if atEOF && len(data) > 0 && bytes.IndexByte(data, '\n') < 0 {
		return len(data), nil, nil
	}
	return bufio.ScanLines(data, atEOF)
}

// capped reads at most left bytes from r; past that it fails with
// ErrTooLarge (GR-14).
type capped struct {
	r    io.Reader
	left int64
}

func (c *capped) Read(p []byte) (int, error) {
	if c.left < 0 {
		return 0, ErrTooLarge
	}
	// One byte past the cap tells a file of exactly maxBytes from a
	// larger one.
	if int64(len(p)) > c.left+1 {
		p = p[:c.left+1]
	}
	n, err := c.r.Read(p)
	c.left -= int64(n)
	if c.left < 0 {
		return n, ErrTooLarge
	}
	return n, err //nolint:wrapcheck // the gzip reader's own error
}

// Live is the steps a replay applies: every step, less those a
// rollback undid (ADR 020, item 9). A rollback never reaches behind a
// loaded save; behind a restart only when the history replayed there
// (item 10). So a replay from the start with these steps rebuilds the
// game.
func (r *Record) Live() []Step {
	var out []Step
	b := r.Rollbacks
	undo := func(before int) {
		for len(b) > 0 && b[0].N < before {
			to := b[0].To
			out = slices.DeleteFunc(out, func(s Step) bool { return s.N >= to })
			b = b[1:]
		}
	}
	for _, s := range r.Steps {
		undo(s.N)
		out = append(out, s)
	}
	undo(math.MaxInt)
	return out
}

// ReadFile reads a record file.
func ReadFile(path string) (*Record, error) {
	f, err := os.Open(path) //nolint:gosec // the caller names the file
	if err != nil {
		return nil, fmt.Errorf("record: %w", err)
	}
	defer f.Close() //nolint:errcheck // reading only
	return Read(f)
}

// Prune deletes records in dir older than days (RP-07); 0 keeps them
// all. A file named in keep stays, whatever its age: the record of a
// game that still runs or waits in a save (GR-31). It returns how many
// it deleted.
func Prune(dir string, days int, now time.Time, keep map[string]bool) (int, error) {
	if days <= 0 {
		return 0, nil
	}
	entries, err := os.ReadDir(dir)
	if errors.Is(err, os.ErrNotExist) {
		return 0, nil
	}
	if err != nil {
		return 0, fmt.Errorf("record: %w", err)
	}
	cutoff := now.AddDate(0, 0, -days)
	n := 0
	for _, e := range entries {
		if e.IsDir() || filepath.Ext(e.Name()) != Ext || keep[e.Name()] {
			continue
		}
		info, err := e.Info()
		if err != nil || !info.ModTime().Before(cutoff) {
			continue
		}
		if err := os.Remove(filepath.Join(dir, e.Name())); err == nil {
			n++
		}
	}
	return n, nil
}

// Resume marks where a saved game was loaded again (N-11), or where a
// game went on after a server restart (N-20).
type Resume struct {
	Kind    string    `json:"kind"` // "resume"
	Resumed time.Time `json:"resumed"`
}

// Append continues a record after a saved game was loaded: a new gzip
// part at the end of the same file (gzip readers read every part), a
// resume line, then the next steps from step steps+1.
func Append(path string, steps int, at time.Time) (*Writer, error) {
	f, err := os.OpenFile(path, os.O_APPEND|os.O_WRONLY, 0o600) //nolint:gosec // the server names the file
	if err != nil {
		return nil, fmt.Errorf("record: %w", err)
	}
	w := &Writer{f: f, gz: newStream(f), steps: steps}
	w.enc = json.NewEncoder(w.gz)
	if err := w.write(Resume{Kind: "resume", Resumed: at}); err != nil {
		_ = f.Close() //nolint:errcheck // the write error matters
		return nil, err
	}
	if err := w.flush(); err != nil {
		_ = f.Close() //nolint:errcheck // the write error matters
		return nil, err
	}
	w.start()
	return w, nil
}
