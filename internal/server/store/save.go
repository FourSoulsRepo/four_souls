// Package store is the server's files on disk: saved games (N-11) and
// restart files (N-20, ADR 019), their formats and folders. Each file
// is written whole or not at all (atomicfile, GR-26); one it cannot
// read is renamed, never read again (.bad, .lost). The hub's save
// index and what the rooms do with the files stay in the server.
package store

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/atomicfile"
	"github.com/FourSoulsRepo/four_souls/internal/protocol"
)

// SaveExt is the extension of saved games (N-11).
const SaveExt = ".fssave"

// Format is the saved game format version; restart files share it.
const Format = 1

// BadExt is added to a save that is not JSON: cut or broken. Renamed,
// it is logged once and listed nowhere; the operator keeps it (GR-26).
const BadExt = ".bad"

// Save is an unfinished game kept to continue later (N-11). It holds
// every hand, so it stays on the server (RP-05).
type Save struct {
	Format   int              `json:"format"`
	App      string           `json:"app"`
	Engine   string           `json:"engine"`
	Protocol int              `json:"protocol"`
	Game     string           `json:"game"`
	Saved    time.Time        `json:"saved"`
	Sets     []string         `json:"sets"`
	Options  protocol.Options `json:"options"`
	Seats    []Seat           `json:"seats"`
	Step     int              `json:"step"`   // the step number to go on from
	Steps    int              `json:"steps"`  // steps in the record so far
	Record   string           `json:"record"` // the record file to append to
	State    json.RawMessage  `json:"state"`  // the engine's Save
}

// Seat is one seat of a saved or kept game.
type Seat struct {
	Name   string `json:"name"`
	Token  string `json:"token"`
	Kicked bool   `json:"kicked,omitempty"` // kept over a restart (N-20)
	Dice   string `json:"dice,omitempty"`   // kept over a restart (N-20)
	// Bot and BotN are a bot seat's level and number (ADR 033,
	// Decision 16.1): a lobby table and a game keep them over a restart,
	// a saved game until it is loaded (23.7, 23.9). A bot seat has no
	// token.
	Bot  string `json:"bot,omitempty"`
	BotN int    `json:"bot_n,omitempty"`
}

// SavePath names the save of a game in dir.
func SavePath(dir, game string) string { return filepath.Join(dir, game+SaveExt) }

// WriteSave writes f to the saves folder dir, never as a cut file
// (GR-26).
func WriteSave(dir string, f *Save) error {
	data, err := json.Marshal(f)
	if err != nil {
		return fmt.Errorf("save: %w", err)
	}
	if err := os.MkdirAll(dir, 0o750); err != nil {
		return fmt.Errorf("save: %w", err)
	}
	return atomicfile.Write(SavePath(dir, f.Game), data, 0o600) //nolint:wrapcheck // atomicfile names itself
}

// ReadSave reads a saved game by ID. A file that is not JSON becomes
// .bad (BadExt); one of another format stays, for that server.
func ReadSave(dir, id string) (*Save, error) {
	if id == "" || strings.ContainsAny(id, `/\.`) {
		return nil, errors.New("no such save")
	}
	data, err := os.ReadFile(SavePath(dir, id)) //nolint:gosec // the ID has no path separators
	if err != nil {
		return nil, fmt.Errorf("no such save: %w", err)
	}
	var f Save
	if err := json.Unmarshal(data, &f); err != nil {
		path := SavePath(dir, id)
		log.Printf("server: save %s: %v; it becomes %s", id, err, filepath.Base(path)+BadExt)
		if rerr := os.Rename(path, path+BadExt); rerr != nil {
			log.Printf("server: save %s: %v", id, rerr)
		}
		return nil, errors.New("not a save this server can read")
	}
	if f.Format != Format {
		// Another server's format: left as it is, for that server.
		return nil, errors.New("not a save this server can read")
	}
	return &f, nil
}

// Listed is a readable save of the folder, and its file's time.
type Listed struct {
	Save    *Save
	ModTime time.Time
}

// ListSaves reads the saves of dir that ReadSave reads, sorted by id.
// Each one's Game is its file's name, as a load reads it.
func ListSaves(dir string) []Listed {
	if dir == "" {
		return nil
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil
	}
	var out []Listed
	for _, e := range entries {
		id, ok := strings.CutSuffix(e.Name(), SaveExt)
		if !ok {
			continue
		}
		f, err := ReadSave(dir, id)
		if err != nil {
			continue
		}
		var fileTime time.Time
		if info, err := e.Info(); err == nil {
			fileTime = info.ModTime()
		}
		f.Game = id
		out = append(out, Listed{Save: f, ModTime: fileTime})
	}
	return out
}

// LastGameN is the highest game number n of the files "g<n>.…" in dir:
// saves, restart files and lost restart files. 0: none (GR-23).
func LastGameN(dir string) int {
	if dir == "" {
		return 0
	}
	entries, err := os.ReadDir(dir)
	if err != nil {
		return 0
	}
	last := 0
	for _, e := range entries {
		id, _, _ := strings.Cut(e.Name(), ".")
		if n, ok := gameN(id); ok {
			last = max(last, n)
		}
	}
	return last
}

// gameN is the number of a game id "g<n>" as the hub makes them.
func gameN(id string) (int, bool) {
	digits, ok := strings.CutPrefix(id, "g")
	if !ok || digits == "" || digits[0] == '0' || strings.Trim(digits, "0123456789") != "" {
		return 0, false
	}
	n, err := strconv.Atoi(digits)
	return n, err == nil
}
