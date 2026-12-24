package settings

import (
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"testing"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
)

// loadSeeds are settings files: good, wrong-typed, unknown keys, broken.
var loadSeeds = []string{
	`{"nickname":"Ann","recent":["10.0.0.2",{"address":"h:1","name":"Basement"}],"animation":"fast","volume":50,"scale":120}`,
	`{"nickname":"\u202eAnn","recent":[1,{"address":2}],"volume":"x","scale":-1,"mat":"../x","language":"zz-ZZ"}`,
	`{"host":{"seats":9,"sets":["b2","b2"],"response_timer":7,"draft_size":99,"mode":"x"},"rejoin":{"address":" a "},"lan_address":"\n"}`,
	`{"nickname":"\U000e0020\u200d\U0001f600","theme":"dark","future":{"a":1}}`,
	`{"recent":[" ", "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k"],"dice":"gold"}`,
	`[]`,
	`{`,
}

// FuzzLoad: any settings file loads without a panic (GR-73), into the
// values Load's doc promises: Recent never nil, a nickname CleanName
// takes or none, and each choice one Save takes (GR-53).
func FuzzLoad(f *testing.F) {
	for _, s := range loadSeeds {
		f.Add([]byte(s))
	}
	f.Fuzz(func(t *testing.T, data []byte) {
		path := filepath.Join(t.TempDir(), "settings.json")
		if err := os.WriteFile(path, data, 0o600); err != nil {
			t.Fatal(err)
		}
		s := Load(path)
		if s.Recent == nil {
			t.Error("Recent is nil; the frontend always gets a list")
		}
		if name, ok := protocol.CleanName(s.Nickname); s.Nickname != "" && (!ok || name != s.Nickname) {
			t.Errorf("nickname %q: CleanName refuses or changes it", s.Nickname)
		}
		if !slices.Contains(Speeds, s.Animation) || !slices.Contains(Dice, s.Dice) {
			t.Errorf("animation %q, dice %q: not a choice", s.Animation, s.Dice)
		}
		if s.Mat != "" && !ValidMat(s.Mat) || !ValidLanguage(s.Language) {
			t.Errorf("mat %q, language %q: not valid", s.Mat, s.Language)
		}
		if s.Volume < 0 || s.Volume > MaxVolume || s.Scale < MinScale || s.Scale > MaxScale {
			t.Errorf("volume %d, scale %d: out of range", s.Volume, s.Scale)
		}
	})
}

// TestLoadedSettingsSave: what Load gives from each seed file, Save
// takes as it is, and that loads back the same. Not in FuzzLoad: each
// Save syncs the disk, about 100 ms on macOS.
func TestLoadedSettingsSave(t *testing.T) {
	for _, seed := range loadSeeds {
		path := filepath.Join(t.TempDir(), "settings.json")
		if err := os.WriteFile(path, []byte(seed), 0o600); err != nil {
			t.Fatal(err)
		}
		saved, err := Save(path, Load(path))
		if err != nil {
			t.Errorf("file %s: Save refused what Load gave: %v", seed, err)
			continue
		}
		if again := Load(path); !reflect.DeepEqual(again, saved) {
			t.Errorf("file %s: saved %+v, loaded back %+v", seed, saved, again)
		}
	}
}
