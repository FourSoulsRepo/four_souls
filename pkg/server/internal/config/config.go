// Package config is the dedicated server's settings (6.3): their
// defaults, the JSON file, the flags and their ENV variables (N-19).
// One table binds each setting to its flag (Bind), so a flag can never
// miss its field (GR-66). The file refuses keys it does not know
// (GR-32). What only the app or a test server sets is in App, never in
// the file (GR-71).
package config

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"os"
	"time"

	botai "github.com/FourSoulsRepo/server/internal/bot"
	"github.com/FourSoulsRepo/server/protocol"
)

// Config is the server's settings, from flags or a JSON file (6.3).
type Config struct {
	Addr      string `json:"addr"`      // listen address; empty: all
	Port      int    `json:"port"`      // TCP port
	Records   string `json:"records"`   // folder for match records (6.9)
	Retention int    `json:"retention"` // days to keep records; 0 keeps them
	Saves     string `json:"saves"`     // folder for saved games (N-11)
	// Seed makes game seeds reproducible: game n gets Seed+n. 0 seeds
	// from crypto/rand (GR-01). For tests and bug reports; the file
	// only, no flag.
	Seed uint64 `json:"seed,omitempty"`
	// Presence relays live aiming and hover (15.35, ADR 016). An
	// operator short of CPU or bandwidth may turn it off.
	Presence bool `json:"presence"`
	// Name is shown in the app instead of the address (N-18); empty
	// shows the address. Up to protocol.MaxServerName characters.
	Name string `json:"name"`
	// EmptyMinutes ends a game with no player connected for that long;
	// GameHours ends a game that long after it started (N-20). 0: never.
	EmptyMinutes int `json:"empty_minutes"`
	GameHours    int `json:"game_hours"`
	// Bots is which bot levels a host may seat: BotsOff, BotsStandard or
	// BotsAll (ADR 033, Decision 17). An app's own host keeps BotsAll.
	Bots string `json:"bots"`
	// BotThink is the hard bot's time budget per move, a Go duration
	// such as "1.5s" (ADR 033, Decision 17.2.1): MinBotThink to
	// MaxBotThink. An app's own host keeps the default.
	BotThink string `json:"bot_think"`
	// WebPort also serves the help page, and nothing else, over plain
	// HTTP on this port, e.g. 80 (N-24). 0: off. Only with HelpPage.
	WebPort int `json:"web_port"`
	// MaxGames caps the tables and games at once; a create or load over
	// it is refused (EV-70). 0: no cap. The default fits the smallest
	// setup, 1 CPU and 1 GB (DefaultMaxGames).
	MaxGames int `json:"max_games"`
	// MaxConns caps the open WebSocket connections; one over it hears
	// the server is full and is closed (GR-04). 0: no cap. The default
	// fits the smallest setup, 1 CPU and 1 GB (DefaultMaxConns).
	MaxConns int `json:"max_conns"`
	// BehindProxy reads the client address of per-IP limits from the
	// last X-Forwarded-For entry when the peer is a private, loopback
	// or link-local address: a reverse proxy such as Caddy in the same
	// compose (clientIP; owner answer 4 of step 35). Off: the socket's
	// address.
	BehindProxy bool `json:"behind_proxy"`
	// IPConns caps one address's open connections (DefaultIPConns);
	// IPTables its open lobby tables (DefaultIPTables, GR-07). 0: no
	// cap. A client on this computer has no per-IP limit (ipKey).
	IPConns  int `json:"ip_conns"`
	IPTables int `json:"ip_tables"`
	// TableMinutes closes a lobby table whose game has not started that
	// many minutes after it opened (GR-07). 0: never. The app's host
	// sets 0: only its own player opens tables there.
	TableMinutes int `json:"table_minutes"`
	// KickSeconds is how long a seat must be away before the others may
	// vote to go on without it (GR-11, owner answer 6: 30). 0: at once.
	KickSeconds int `json:"kick_seconds"`
	// SaveDays deletes a saved game that many days after it was saved;
	// 0 keeps saves (owner answer 5 of step 35). A dedicated server also
	// keeps at most savesPerToken saves per player. The app's host keeps
	// its own player's saves: neither limit holds there.
	SaveDays int `json:"save_days"`
	// MaxSaves caps the saved games of a dedicated server, all players
	// together (GR-92, owner answer 22 of step 35). A new save over it
	// deletes the oldest that no table or game uses. 0, the default: no
	// cap. The app's host ignores it.
	MaxSaves int `json:"max_saves"`

	// App is what the app's own servers or the e2e test server set; the
	// config file never shows it (GR-71).
	App App `json:"-"`
}

// App is the settings a dedicated server's operator never writes in the
// config file: the app's hosted and tutorial servers set them, and the
// e2e test server two of them by flag (-test_seeds, -test_tutorials).
type App struct {
	// TestSeeds lets a create choose its game's seed (options.seed,
	// ADR 032). Only the e2e test server sets it, by flag or ENV: a
	// player on a real server could rig their own deal.
	TestSeeds bool
	// Tutorials lets a create ask for a tutorial game (options.tutorial,
	// ADR 043, Decision 1). Only the app's tutorial server sets it; a
	// dedicated server never does, but for the e2e tests'
	// -test_tutorials flag (30.4).
	Tutorials bool
	// Discovery answers LAN probes while a game waits (N-13, ADR 009).
	// Only the app's host sets it; a dedicated server never announces.
	Discovery bool
	// HostOnly lets only a client on this computer create or load a
	// game: the app's host. Friends join (N-17). A dedicated server
	// lets everyone create.
	HostOnly bool
	// KeepGames keeps the tables and games over a restart, in the saves
	// folder (N-20). The dedicated server sets it; an app's host does not.
	KeepGames bool
	// HelpPage serves a help page on "/" for a browser that opens the
	// server's address (N-24). Only the dedicated server sets it; an
	// app's host answers 404 there.
	HelpPage bool
	// Cards is the card data the app found with its own dev folder
	// (carddb.Locate), for the card text in records. Nil, as on a
	// dedicated server: the server finds it alone, with no dev folder
	// (GR-85).
	Cards fs.FS
	// NoLimits turns off the resource limits of step 35 (LimitsOff):
	// the app's hosted and tutorial servers set it (owner answer 20 of
	// step 35). Its player and their friends play there, nobody else;
	// a cap would only stand in their way.
	NoLimits bool
}

// LimitsOff turns off c's resource limits of step 35, for a server
// with App.NoLimits: the connection and game caps, the per-IP caps
// and behind_proxy, the unready-table close, and the save expiry and
// cap. The hub drops the password backoff and the per-player save cap
// too. Kept, as before step 35: kick_seconds, empty_minutes,
// game_hours, bots and bot_think; they shape the game, not the load.
func LimitsOff(c *Config) {
	c.MaxGames, c.MaxConns = 0, 0
	c.BehindProxy, c.IPConns, c.IPTables = false, 0, 0
	c.TableMinutes = 0
	c.SaveDays, c.MaxSaves = 0, 0
}

// DefaultMaxConns is Config.MaxConns by default. A connection that
// waits in the lobby holds about 40 KB (35.1, GR-04): 1,000 take about
// 40 MB. That is 10 a game at DefaultMaxGames: players, players coming
// back and the lobby.
const DefaultMaxConns = 1000

// DefaultMaxGames is Config.MaxGames by default. A room with rollback
// holds about 3.8 MB and its record writer about 0.73 MB (34.1, EV-69):
// 100 rooms take about 450 MB. That fits the smallest setup's
// GOMEMLIMIT, 576 MiB under systemd (ADR 018, item 7), with room left
// for a hard bot's garbage (about 50 MB a move) and the lobby.
const DefaultMaxGames = 100

// DefaultIPConns is Config.IPConns by default: open connections from
// one address. A home behind one router has its players, their
// reconnects (the old socket lingers until its read deadline) and
// spectators; 32 leaves room for that and for a carrier NAT, while 32
// silent sockets cost about 1.3 MB (GR-04, 40 KB each).
const DefaultIPConns = 32

// DefaultIPTables is Config.IPTables by default: lobby tables opened
// from one address at once (GR-07). One player opens one; a household
// may open a few. With it, 100 idle tables need 34 addresses.
const DefaultIPTables = 3

// DefaultTableMinutes is Config.TableMinutes by default: a lobby table
// whose game has not started closes after it (GR-07). A table of
// friends fills in minutes; one left open holds a max_games place.
const DefaultTableMinutes = 30

// DefaultKickSeconds is Config.KickSeconds by default: how long a seat
// must be away before the others may vote to kick it (GR-11; owner
// answer 6 of step 35). A short drop, a Wi-Fi switch or an app restart
// never costs the seat.
const DefaultKickSeconds = 30

// DefaultSaveDays is Config.SaveDays by default: a save older than that
// is deleted (owner answer 5 of step 35; GR-34).
const DefaultSaveDays = 30

// The bounds of Config.BotThink: below a tenth of a second hard is
// hardly more than standard; above ten seconds the table waits long.
const (
	MinBotThink = 100 * time.Millisecond
	MaxBotThink = 10 * time.Second
)

// Values of Config.Bots.
const (
	BotsOff      = "off"      // no bots
	BotsStandard = "standard" // standard bots only: hard ones cost CPU
	BotsAll      = "all"      // every level a player meets
)

// BotLevels returns the levels a Config.Bots value allows, and whether
// the value is known.
func BotLevels(mode string) ([]string, bool) {
	switch mode {
	case BotsOff:
		return nil, true
	case BotsStandard:
		return []string{protocol.BotStandard}, true
	case BotsAll:
		return protocol.BotLevels(), true
	}
	return nil, false
}

// Default is used for settings the flags and file leave out.
func Default() Config {
	return Config{
		Port: protocol.DefaultPort, Records: "records", Retention: 30, Saves: "saves", Presence: true,
		EmptyMinutes: 30, GameHours: 24, Bots: BotsAll, BotThink: botai.DefaultThink.String(),
		MaxGames: DefaultMaxGames, MaxConns: DefaultMaxConns, IPConns: DefaultIPConns, IPTables: DefaultIPTables,
		TableMinutes: DefaultTableMinutes, KickSeconds: DefaultKickSeconds, SaveDays: DefaultSaveDays,
	}
}

// Load reads a JSON config file over the defaults. A key the file
// does not know is refused, so a typo never keeps a default (GR-32).
func Load(path string) (Config, error) {
	c := Default()
	data, err := os.ReadFile(path) //nolint:gosec // the operator names the file
	if err != nil {
		return c, fmt.Errorf("server: config: %w", err)
	}
	if err := decode(data, &c); err != nil {
		return c, fmt.Errorf("server: config %s: %w", path, err)
	}
	return c, c.Check()
}

// decode reads one JSON object into c, as json.Unmarshal does, but an
// unknown key is an error that names it.
func decode(data []byte, c *Config) error {
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.DisallowUnknownFields()
	if err := dec.Decode(c); err != nil {
		return err //nolint:wrapcheck // Load names the file
	}
	// json.Unmarshal refuses anything after the value; so does this.
	if _, err := dec.Token(); !errors.Is(err, io.EOF) {
		return errors.New("invalid data after the top-level value")
	}
	return nil
}

// Parsed is a checked Config's values in the server's own types.
type Parsed struct {
	Bots     []string      // the levels a host may seat (BotLevels)
	BotThink time.Duration // the hard bot's budget per move
	Name     string        // the cleaned server name
}

// Parse checks c and returns its values the server uses as parsed:
// Start reads them once, so no error is dropped (GR-66).
func (c Config) Parse() (Parsed, error) {
	if err := c.checkNumbers(); err != nil {
		return Parsed{}, err
	}
	var p Parsed
	var ok bool
	if c.Name != "" {
		if p.Name, ok = protocol.CleanServerName(c.Name); !ok {
			return Parsed{}, fmt.Errorf("server: name must be 1–%d characters, without control characters", protocol.MaxServerName)
		}
	}
	if p.Bots, ok = BotLevels(c.Bots); !ok {
		return Parsed{}, fmt.Errorf("server: bots %q is not %s, %s or %s", c.Bots, BotsOff, BotsStandard, BotsAll)
	}
	d, err := time.ParseDuration(c.BotThink)
	if err != nil || d < MinBotThink || d > MaxBotThink {
		return Parsed{}, fmt.Errorf("server: bot_think %q is not a duration from %s to %s", c.BotThink, MinBotThink, MaxBotThink)
	}
	p.BotThink = d
	return p, nil
}

// Check reports settings that cannot work.
func (c Config) Check() error {
	_, err := c.Parse()
	return err
}

// checkNumbers reports a port, limit or count out of its range.
func (c Config) checkNumbers() error {
	// The app's tutorial server takes a free port, 0 (ADR 043, Decision 1.2).
	if (c.Port < 1 && (c.Port != 0 || !c.App.Tutorials)) || c.Port > 65535 {
		return fmt.Errorf("server: port %d is not 1 to 65535", c.Port)
	}
	switch {
	case c.WebPort < 0 || c.WebPort > 65535:
		return fmt.Errorf("server: web_port %d is not 0 to 65535", c.WebPort)
	case c.WebPort != 0 && c.WebPort == c.Port:
		return fmt.Errorf("server: web_port %d is the game port", c.WebPort)
	case c.Retention < 0:
		return errors.New("server: retention is days, 0 or more")
	case c.EmptyMinutes < 0 || c.GameHours < 0:
		return errors.New("server: empty_minutes and game_hours are 0 or more")
	case c.MaxGames < 0:
		return errors.New("server: max_games is 0 (no cap) or more")
	case c.MaxConns < 0:
		return errors.New("server: max_conns is 0 (no cap) or more")
	case c.IPConns < 0 || c.IPTables < 0:
		return errors.New("server: ip_conns and ip_tables are 0 (no cap) or more")
	case c.TableMinutes < 0:
		return errors.New("server: table_minutes is 0 (never) or more")
	case c.KickSeconds < 0:
		return errors.New("server: kick_seconds is 0 (at once) or more")
	case c.SaveDays < 0:
		return errors.New("server: save_days is 0 (keep saves) or more")
	case c.MaxSaves < 0:
		return errors.New("server: max_saves is 0 (no cap) or more")
	}
	return nil
}
