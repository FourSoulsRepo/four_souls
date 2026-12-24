package store

import (
	"encoding/json"
	"os"
	"path/filepath"
	"testing"
)

// seedFiles are a save and a restart file as the server writes them.
func seedFiles(f *testing.F) {
	f.Helper()
	s, err := json.Marshal(save("g1"))
	if err != nil {
		f.Fatal(err)
	}
	r := restart(3, "g3")
	r.Format, r.Kind, r.Live = Format, KindGame, []KeptStep{{N: 1, Intent: json.RawMessage(`{"kind":1}`)}}
	rs, err := json.Marshal(r) //nolint:gosec // G117: a test file's password
	if err != nil {
		f.Fatal(err)
	}
	f.Add(s)
	f.Add(rs)
	f.Add([]byte(`{"format":1,"game":"g1","seats":[{}]}`))
	f.Add([]byte(`{"format":1,"game":"g1","seats":[]`))
	f.Add([]byte(`null`))
	f.Add([]byte{})
}

// FuzzReadSave: any save file reads, stays for another server, or
// becomes .bad; none panics (GR-73). A save that reads has this
// server's format; one that does not decode is renamed, never read
// again.
func FuzzReadSave(f *testing.F) {
	seedFiles(f)
	f.Fuzz(func(t *testing.T, data []byte) {
		dir := t.TempDir()
		path := SavePath(dir, "g1")
		if err := os.WriteFile(path, data, 0o600); err != nil {
			t.Fatal(err)
		}
		s, err := ReadSave(dir, "g1")
		if err == nil {
			if s == nil || s.Format != Format {
				t.Fatalf("read a save of format %v", s)
			}
			return
		}
		var v Save
		decodes := json.Unmarshal(data, &v) == nil
		if renamed := exists(path + BadExt); renamed == decodes {
			t.Fatalf("decodes %v, renamed to %s %v: only a file that is no save is renamed", decodes, BadExt, renamed)
		}
	})
}

// FuzzReadRestarts: any restart file is read or listed bad, once, and
// none panics (GR-73); a file read names a game and its seats.
func FuzzReadRestarts(f *testing.F) {
	seedFiles(f)
	f.Fuzz(func(t *testing.T, data []byte) {
		dir := t.TempDir()
		if err := os.WriteFile(filepath.Join(dir, "g3"+RestartExt), data, 0o600); err != nil {
			t.Fatal(err)
		}
		out, bad := ReadRestarts(dir)
		if len(out)+len(bad) != 1 {
			t.Fatalf("%d read, %d bad: want the one file in one list", len(out), len(bad))
		}
		for _, r := range out {
			if r.Format != Format || r.Game == "" || len(r.Seats) == 0 {
				t.Fatalf("read a restart file with format %d, game %q, %d seats", r.Format, r.Game, len(r.Seats))
			}
		}
	})
}
