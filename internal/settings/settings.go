// Package settings keeps the player's app settings in a JSON file in
// the user's config folder, so they survive a restart.
package settings

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"sync"

	"github.com/FourSoulsRepo/four_souls/internal/atomicfile"
	"github.com/FourSoulsRepo/four_souls/internal/protocol"
)

// Settings are the player's app settings.
type Settings struct {
	// Nickname is sent when joining a game (ST-06); "" until set.
	Nickname string `json:"nickname"`
	// Recent are the last servers joined, newest first.
	Recent []RecentServer `json:"recent"`
	// Animation is the animation speed (ST-05): one of Speeds.
	Animation string `json:"animation"`
	// Fullscreen starts the window fullscreen (ST-01).
	Fullscreen bool `json:"fullscreen"`
	// An older file's "theme" is ignored: the app has one theme (ST-07).
	// Mat is the game mat under the table (ST-03, V-24): a mat image
	// name or one of ColorMats; see ValidMat. "" is the default: the
	// first mat image, or the first color mat without images.
	Mat string `json:"mat"`
	// Dice is the look of the player's dice (V-19): one of Dice.
	Dice string `json:"dice"`
	// NoEndTurnAsk ends the turn at once, without asking while plays are
	// left (V-46); false, the default, asks.
	NoEndTurnAsk bool `json:"no_end_turn_ask"`
	// Rejoin is the last game joined, so a restarted app takes its seat
	// back (N-08).
	Rejoin Rejoin `json:"rejoin"`
	// Host is the last game setup the player hosted, for the next one.
	// The password is never kept (N-14).
	Host HostSetup `json:"host"`
	// LanAddress is the address last typed on the LAN screen (15.97);
	// the LAN screen keeps no list.
	LanAddress string `json:"lan_address"`
	// Language is the interface language (ADR 021): an ISO 639-1 code,
	// or "qps" for the test language. "" follows the OS language; the
	// frontend knows which languages it has, so Go checks the form only.
	Language string `json:"language"`
	// Volume is the sound volume in percent, 0–100 (ADR 022 levels the
	// sounds; this is the player's own level). 0 is mute.
	Volume int `json:"volume"`
	// Scale is the interface scale in percent (ST-10): the root font
	// size, so every rem in the frontend follows it. 0 is the default.
	Scale int `json:"scale"`
	// TutorialOffered: the first start offered the controls tutorial
	// (ADR 043, Decision 6), whatever the answer; it never asks again.
	TutorialOffered bool `json:"tutorial_offered"`
}

// RecentServer is a server joined lately (N-18).
type RecentServer struct {
	Address string `json:"address"`
	// Name is the server's name from its welcome; "" shows the address.
	Name string `json:"name"`
}

// UnmarshalJSON also reads a bare address, as older files keep them. A
// field of the wrong type is left empty and the rest is kept (GR-53):
// an error here would stop the whole file's decode.
func (r *RecentServer) UnmarshalJSON(data []byte) error {
	var address string
	if json.Unmarshal(data, &address) == nil {
		*r = RecentServer{Address: address}
		return nil
	}
	type plain RecentServer
	var p plain
	if err := json.Unmarshal(data, &p); err != nil && !typeError(err) {
		return fmt.Errorf("recent server: %w", err)
	}
	*r = RecentServer(p)
	return nil
}

// typeError reports a JSON value of the wrong type for its field. The
// decoder skips such a field, keeps its default, and still fills every
// other field before it returns the error.
func typeError(err error) bool {
	var te *json.UnmarshalTypeError
	return errors.As(err, &te)
}

// HostSetup is a remembered host screen.
type HostSetup struct {
	Seats int `json:"seats"` // 2–4; 0: not set yet
	// Sets are the chosen card set codes; nil: not set yet (all sets).
	Sets          []string `json:"sets"`
	Detailed      bool     `json:"detailed"`
	ResponseTimer int      `json:"response_timer"` // seconds, one of ResponseTimers
	NoBonusSouls  bool     `json:"no_bonus_souls"`
	NoDeckRatios  bool     `json:"no_deck_ratios"`
	RoomDeck      bool     `json:"room_deck"`
	// RandomSeats seats the players in a random order at the start.
	RandomSeats bool `json:"random_seats"`
	// Rollback is the rollback mode (ADR 020); "": Disabled.
	Rollback string `json:"rollback"`
	// Picking is how characters are dealt (GS-01): "" is one random
	// each, protocol.PickDraft a draft.
	Picking string `json:"picking"`
	// DraftSize is the characters a draft offers each player; 0: the
	// default.
	DraftSize int `json:"draft_size"`
	// Mode is the game mode (ADR 028, ADR 040): "" a regular game,
	// ModeChallenge a co-op challenge, protocol.TeamsAABB or TeamsABAB
	// a 2 vs 2 game. An older file without it loads a regular game.
	Mode string `json:"mode"`
	// Challenge and Difficulty are the last challenge and its difficulty,
	// e.g. "krampus" and "hard"; "": not set yet. The host screen checks
	// them against the challenges the app knows.
	Challenge  string `json:"challenge"`
	Difficulty string `json:"difficulty"`
	// NoGiveCents: players may not give ¢ (ADR 041, item 1.6). An
	// older file without it loads giving on, the default.
	NoGiveCents bool `json:"no_give_cents"`
}

// ModeChallenge is the host screen's challenge mode (ADR 028).
const ModeChallenge = "challenge"

// ResponseTimers are the host screen's response timer choices; 0 is off.
var ResponseTimers = []int{0, 60, 90, 120, 180}

// MinDraft and MaxDraft bound a draft's offers, as the server does.
const (
	MinDraft = 2
	MaxDraft = 5
)

// maxHostSets caps the remembered card sets.
const maxHostSets = 20

// clean drops values a host screen can't show.
func (h HostSetup) clean() HostSetup {
	if h.Seats < 2 || h.Seats > 4 {
		h.Seats = 0
	}
	if !slices.Contains(ResponseTimers, h.ResponseTimer) {
		h.ResponseTimer = 0
	}
	if h.Rollback != protocol.RollbackSoft && h.Rollback != protocol.RollbackGod {
		h.Rollback = ""
	}
	if h.Picking != protocol.PickDraft {
		h.Picking = ""
	}
	if h.DraftSize < MinDraft || h.DraftSize > MaxDraft {
		h.DraftSize = 0
	}
	if !slices.Contains([]string{ModeChallenge, protocol.TeamsAABB, protocol.TeamsABAB}, h.Mode) {
		h.Mode = ""
	}
	if !setCode.MatchString(h.Challenge) {
		h.Challenge = ""
	}
	if !setCode.MatchString(h.Difficulty) {
		h.Difficulty = ""
	}
	if h.Sets != nil {
		sets := []string{}
		for _, code := range h.Sets {
			if setCode.MatchString(code) && !slices.Contains(sets, code) && len(sets) < maxHostSets {
				sets = append(sets, code)
			}
		}
		h.Sets = sets
	}
	return h
}

// setCode is a card set code, e.g. "fsp2".
var setCode = regexp.MustCompile(`^[a-z0-9]{1,20}$`)

// Rejoin is where the last game ran and the token that holds its seat.
type Rejoin struct {
	Address string `json:"address"`
	Token   string `json:"token"`
	Game    string `json:"game"`
	// Via is the Play path it was joined by, for the menu's Rejoin
	// button (15.99): one of Paths, or "" from an older app.
	Via string `json:"via"`
}

// Paths are the main menu's ways to play (M-03).
var Paths = []string{"lan", "online"}

// clean drops a path the menu does not know.
func (r Rejoin) clean() Rejoin {
	if !slices.Contains(Paths, r.Via) {
		r.Via = ""
	}
	return r
}

// The choices of the settings that take one of a list; the first is
// the default.
var (
	Speeds = []string{"normal", "fast", "slow", "off"}
	Dice   = []string{
		"tear", "blue_fly", "cent", "moms_knife", "the_bible",
		"brimstone", "guppy_paw", "pentagram", "poop", "tinted_rock",
	}
)

// ColorMats are the mats drawn without images; the first is the default
// when there are no mat images.
// Image mats come from the files, so any ValidMat name is kept: a mat
// whose image is missing shows as colors.
var ColorMats = []string{"basement", "cathedral", "halloween", "christmas"}

// droppedMat was a color mat (Green felt) until ST-08; a file that still
// names it gets the default mat.
const droppedMat = "felt"

// matName is a mat file name without its extension.
var matName = regexp.MustCompile(`^[a-z0-9_-]{1,40}$`)

// ValidMat reports whether name can name a mat.
func ValidMat(name string) bool {
	return matName.MatchString(name)
}

// langCode is a language code: two letters, or three for "qps".
var langCode = regexp.MustCompile(`^[a-z]{2,3}$`)

// ValidLanguage reports whether code can name a language; "" is the
// OS language.
func ValidLanguage(code string) bool {
	return code == "" || langCode.MatchString(code)
}

// MaxRecent is how many recent servers are kept.
const MaxRecent = 5

// maxAddress caps a kept address; a longer one is not kept.
const maxAddress = 255

// ErrChoice means a setting is not one of its choices.
var ErrChoice = errors.New("unknown setting value")

// MaxVolume is the loudest sound volume in percent.
const MaxVolume = 100

// The interface scale's bounds and default, in percent (ST-10).
const (
	MinScale     = 75
	MaxScale     = 200
	DefaultScale = 100
)

// ErrNickname means the nickname is empty after trimming, too long, or
// has control characters.
var ErrNickname = fmt.Errorf("nickname must be 1–%d characters", protocol.MaxName)

// choices pairs each one-of-a-list setting with its choices.
func (s *Settings) choices() []struct {
	value   *string
	allowed []string
} {
	return []struct {
		value   *string
		allowed []string
	}{{&s.Animation, Speeds}, {&s.Dice, Dice}}
}

// Load reads the settings. A missing file, or one that is not JSON,
// gives the defaults; a field of the wrong type reads as its default
// and the others are kept (GR-53). Recent is never nil, so the frontend
// always gets a list; an unknown choice reads as its default.
func Load(path string) Settings {
	def := Settings{Recent: []RecentServer{}, Animation: Speeds[0], Dice: Dice[0], Volume: MaxVolume, Scale: DefaultScale}
	data, err := os.ReadFile(path) //nolint:gosec // the app names the file
	if err != nil {
		return def
	}
	s := def
	if err := json.Unmarshal(data, &s); err != nil && !typeError(err) {
		return def
	}
	recent := []RecentServer{}
	for _, r := range s.Recent {
		// A wrong-typed entry decodes empty; it names no server.
		if r.Address != "" {
			recent = append(recent, r)
		}
	}
	s.Recent = recent
	s.Nickname = loadedNickname(s.Nickname)
	s.Host = s.Host.clean()
	s.Rejoin = s.Rejoin.clean()
	s.LanAddress = cleanAddress(s.LanAddress)
	for _, c := range s.choices() {
		if !slices.Contains(c.allowed, *c.value) {
			*c.value = c.allowed[0]
		}
	}
	if s.Mat == droppedMat || (s.Mat != "" && !ValidMat(s.Mat)) {
		s.Mat = ""
	}
	if !ValidLanguage(s.Language) {
		s.Language = ""
	}
	if s.Volume < 0 || s.Volume > MaxVolume {
		s.Volume = MaxVolume
	}
	if s.Scale < MinScale || s.Scale > MaxScale {
		s.Scale = DefaultScale
	}
	return s
}

// loadedNickname keeps a saved nickname that Save would still take. One
// saved before names refused hiding format characters (GR-13) loses
// them; one still refused is dropped, so the app asks for a new one
// instead of failing every later Save.
func loadedNickname(name string) string {
	if name == "" {
		return ""
	}
	if clean, ok := protocol.CleanName(name); ok {
		return clean
	}
	if clean, ok := protocol.CleanName(protocol.DropFormat(name)); ok {
		return clean
	}
	return ""
}

// saving lets one Save at a time read and replace a settings file:
// Wails runs each binding call in its own goroutine (GR-52).
var saving sync.Mutex

// retired are keys an older app wrote that this one dropped on purpose;
// Save does not keep them as unknown keys.
var retired = []string{"theme"} // ST-07: the app has one theme

// Save checks and writes the settings, and returns what was stored.
// The file is replaced in one step (internal/atomicfile), so a crash or
// a parallel Save never leaves half of it. Keys the file has that this
// app does not know, e.g. from a newer app, are kept (GR-62). A file
// that is not a JSON object is first copied to path+".bad" (GR-53).
func Save(path string, s Settings) (Settings, error) {
	if s.Nickname != "" {
		name, ok := protocol.CleanName(s.Nickname)
		if !ok {
			return Settings{}, ErrNickname
		}
		s.Nickname = name
	}
	for _, c := range s.choices() {
		if *c.value == "" {
			*c.value = c.allowed[0]
		}
		if !slices.Contains(c.allowed, *c.value) {
			return Settings{}, fmt.Errorf("%w: %q", ErrChoice, *c.value)
		}
	}
	if s.Mat != "" && !ValidMat(s.Mat) {
		return Settings{}, fmt.Errorf("%w: %q", ErrChoice, s.Mat)
	}
	if !ValidLanguage(s.Language) {
		return Settings{}, fmt.Errorf("%w: %q", ErrChoice, s.Language)
	}
	if s.Volume < 0 || s.Volume > MaxVolume {
		return Settings{}, fmt.Errorf("%w: volume %d", ErrChoice, s.Volume)
	}
	if s.Scale == 0 {
		s.Scale = DefaultScale
	}
	if s.Scale < MinScale || s.Scale > MaxScale {
		return Settings{}, fmt.Errorf("%w: scale %d", ErrChoice, s.Scale)
	}
	recent := []RecentServer{}
	for _, r := range s.Recent {
		r.Address = strings.TrimSpace(r.Address)
		// A name that fails the check shows the address instead.
		r.Name, _ = protocol.CleanServerName(r.Name)
		if r.Address != "" && len(recent) < MaxRecent {
			recent = append(recent, r)
		}
	}
	s.Recent = recent
	s.Host = s.Host.clean()
	s.Rejoin = s.Rejoin.clean()
	s.LanAddress = cleanAddress(s.LanAddress)
	if err := write(path, s); err != nil {
		return Settings{}, fmt.Errorf("settings: %w", err)
	}
	return s, nil
}

// write stores s at path, with the unknown keys of the file there now.
func write(path string, s Settings) error {
	known, err := json.Marshal(s)
	if err != nil {
		return err //nolint:wrapcheck // Save wraps it
	}
	var fields map[string]json.RawMessage
	if err = json.Unmarshal(known, &fields); err != nil {
		return err //nolint:wrapcheck // Save wraps it
	}
	if err = os.MkdirAll(filepath.Dir(path), 0o750); err != nil {
		return err //nolint:wrapcheck // Save wraps it
	}
	saving.Lock()
	defer saving.Unlock()
	old, err := oldFields(path)
	if err != nil {
		return err
	}
	for key, value := range old {
		if _, ok := fields[key]; !ok && !slices.Contains(retired, key) {
			fields[key] = value
		}
	}
	data, err := json.MarshalIndent(fields, "", "  ")
	if err != nil {
		return err //nolint:wrapcheck // Save wraps it
	}
	return atomicfile.Write(path, data, 0o600) //nolint:wrapcheck // Save wraps it
}

// oldFields reads the top-level keys of the file at path; a missing or
// empty file has none. A file that is not a JSON object is copied to
// path+".bad" first, so a hand edit gone wrong is not lost.
func oldFields(path string) (map[string]json.RawMessage, error) {
	data, err := os.ReadFile(path) //nolint:gosec // the app names the file
	none := map[string]json.RawMessage{}
	if errors.Is(err, os.ErrNotExist) {
		return none, nil
	}
	if err != nil {
		return nil, err //nolint:wrapcheck // Save wraps it
	}
	if len(bytes.TrimSpace(data)) == 0 {
		return none, nil
	}
	var fields map[string]json.RawMessage
	if json.Unmarshal(data, &fields) != nil {
		return nil, atomicfile.Write(path+".bad", data, 0o600) //nolint:wrapcheck // Save wraps it
	}
	return fields, nil
}

// cleanAddress trims a typed address; one too long is dropped.
func cleanAddress(a string) string {
	a = strings.TrimSpace(a)
	if len(a) > maxAddress {
		return ""
	}
	return a
}
