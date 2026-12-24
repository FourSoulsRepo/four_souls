package store

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/atomicfile"
	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/version"
	"github.com/FourSoulsRepo/record"
)

// RestartFolder is the folder in the saves folder for restart files.
const RestartFolder = "restart"

// RestartExt is the extension of restart files.
const RestartExt = ".fsrestart"

// LostExt is added to the restart file of a game that could not go on.
const LostExt = ".lost"

// What a restart file keeps (Restart.Kind).
const (
	KindTable = "table" // a lobby table, before its game started
	KindSetup = "setup" // bans and picks; they start over
	KindGame  = "game"  // a running game
)

// Restart is one table or game kept over a restart. It holds every
// hand, so it stays on the server (RP-05).
type Restart struct {
	Save

	Kind    string    `json:"kind"`
	N       int       `json:"n"` // the game's number on the server
	Host    string    `json:"host"`
	Started time.Time `json:"started"` // when the game left the lobby
	// Seed is the setup's: bans and picks deal the same offers again.
	Seed uint64 `json:"seed,omitempty"`
	// Password of a lobby table (N-14); the file is deleted on load.
	Password string `json:"password,omitempty"`
	// Meaning is the saving engine's StateMeaning (engine.Resume).
	Meaning int `json:"meaning,omitempty"`
	// The rollback history (ADR 020, item 10): the base state, its step
	// number, and the live steps since. None: no history to keep; the
	// kept state becomes the base.
	Base     json.RawMessage `json:"base,omitempty"`
	BaseStep int             `json:"base_step,omitempty"`
	Live     []KeptStep      `json:"live,omitempty"`
	// RecordMark is where the record stood when a crash checkpoint was
	// written (GR-27). A start after a crash cuts the record there
	// before it goes on. None: the record was stopped cleanly (keep).
	RecordMark *record.Mark `json:"record_mark,omitempty"`
}

// KeptStep is a live step in a restart file. The intent stays raw: one
// a new engine cannot read ends the history, not the game.
type KeptStep struct {
	N        int             `json:"n"`
	Intent   json.RawMessage `json:"intent"`
	Checksum uint64          `json:"checksum"`
	Barrier  bool            `json:"barrier,omitempty"`
}

// RestartPath names the restart file of a game in dir.
func RestartPath(dir, game string) string { return filepath.Join(dir, game+RestartExt) }

// WriteRestart writes f to dir, with this server's format and versions
// and the time now.
func WriteRestart(dir string, f *Restart) error {
	v := version.Get()
	f.Format, f.App, f.Engine, f.Protocol, f.Saved = Format, v.App, v.Engine, protocol.Version, time.Now().UTC()
	data, err := json.Marshal(f) //nolint:gosec // G117: the table's password goes on with it; the file is 0600 on the server
	if err != nil {
		return fmt.Errorf("restart file: %w", err)
	}
	if err := os.MkdirAll(dir, 0o750); err != nil {
		return fmt.Errorf("restart file: %w", err)
	}
	// A crash during the write keeps the last whole file (GR-26, GR-27).
	if err := atomicfile.Write(RestartPath(dir, f.Game), data, 0o600); err != nil {
		return fmt.Errorf("restart file: %w", err)
	}
	return nil
}

// BadRestart is a restart file this server cannot read: cut, of
// another format, or with no game. File holds what it still tells; its
// seats only when its JSON reads.
type BadRestart struct {
	Path string
	File Restart
	Err  error
}

// ReadRestarts reads every restart file of dir, oldest game first; bad
// are the files it cannot read. It changes no file.
func ReadRestarts(dir string) (out []*Restart, bad []BadRestart) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, nil
	}
	for _, e := range entries {
		if !strings.HasSuffix(e.Name(), RestartExt) {
			continue
		}
		path := filepath.Join(dir, e.Name())
		data, err := os.ReadFile(path) //nolint:gosec // a file of the server's own folder
		var f Restart
		if err == nil {
			err = json.Unmarshal(data, &f)
		}
		if err == nil && (f.Format != Format || f.Game == "" || len(f.Seats) == 0) {
			err = errors.New("not a restart file this server can read")
		}
		if err != nil {
			bad = append(bad, BadRestart{Path: path, File: f, Err: err})
			continue
		}
		out = append(out, &f)
	}
	slices.SortFunc(out, func(a, b *Restart) int { return a.N - b.N })
	return out, bad
}

// MarkLost renames the restart file at path to .lost (LostExt), for
// the operator: no start reads it again (N-20, GR-26).
func MarkLost(path string) error {
	return os.Rename(path, path+LostExt)
}
