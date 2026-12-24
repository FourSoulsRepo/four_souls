package server

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	carddb "github.com/FourSoulsRepo/card_db"
	"github.com/FourSoulsRepo/four_souls/internal/assets"
	"github.com/FourSoulsRepo/four_souls/internal/lan"
	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/server/helppage"
	"github.com/FourSoulsRepo/four_souls/internal/server/store"
	"github.com/FourSoulsRepo/four_souls/internal/version"
	"github.com/FourSoulsRepo/record"
)

// Config is the server's settings, from flags or a JSON file (6.3).
type Config struct {
	Addr      string `json:"addr"`      // listen address; empty: all
	Port      int    `json:"port"`      // TCP port
	Records   string `json:"records"`   // folder for match records (6.9)
	Retention int    `json:"retention"` // days to keep records; 0 keeps them
	Saves     string `json:"saves"`     // folder for saved games (N-11)
	// Seed makes game seeds reproducible: game n gets Seed+n. 0 seeds
	// from crypto/rand (GR-01). For tests and bug reports.
	Seed uint64 `json:"seed,omitempty"`
	// TestSeeds lets a create choose its game's seed (options.seed,
	// ADR 032). Only the e2e test server sets it, by flag or ENV: a
	// player on a real server could rig their own deal.
	TestSeeds bool `json:"-"`
	// Discovery answers LAN probes while a game waits (N-13, ADR 009).
	// Only the app's host sets it; a dedicated server never announces.
	Discovery bool `json:"-"`
	// HostOnly lets only a client on this computer create or load a
	// game: the app's host. Friends join (N-17). A dedicated server
	// lets everyone create.
	HostOnly bool `json:"-"`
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
	// KeepGames keeps the tables and games over a restart, in the saves
	// folder (N-20). The dedicated server sets it; an app's host does not.
	KeepGames bool `json:"-"`
	// Bots is which bot levels a host may seat: BotsOff, BotsStandard or
	// BotsAll (ADR 033, Decision 17). An app's own host keeps BotsAll.
	Bots string `json:"bots"`
	// BotThink is the hard bot's time budget per move, a Go duration
	// such as "1.5s" (ADR 033, Decision 17.2.1): minBotThink to
	// maxBotThink. An app's own host keeps the default.
	BotThink string `json:"bot_think"`
	// HelpPage serves a help page on "/" for a browser that opens the
	// server's address (N-24). Only the dedicated server sets it; an
	// app's host answers 404 there.
	HelpPage bool `json:"-"`
	// WebPort also serves the help page, and nothing else, over plain
	// HTTP on this port, e.g. 80 (N-24). 0: off. Only with HelpPage.
	WebPort int `json:"web_port"`
	// Tutorials lets a create ask for a tutorial game (options.tutorial,
	// ADR 043, Decision 1). Only the app's tutorial server sets it; a
	// dedicated server never does, but for the e2e tests'
	// -test_tutorials flag (30.4).
	Tutorials bool `json:"-"`
	// MaxGames caps the tables and games at once; a create or load over
	// it is refused (EV-70). 0: no cap. The default fits the smallest
	// setup, 1 CPU and 1 GB (defaultMaxGames).
	MaxGames int `json:"max_games"`
	// MaxConns caps the open WebSocket connections; one over it hears
	// the server is full and is closed (GR-04). 0: no cap. The default
	// fits the smallest setup, 1 CPU and 1 GB (defaultMaxConns).
	MaxConns int `json:"max_conns"`
	// BehindProxy reads the client address of per-IP limits from the
	// last X-Forwarded-For entry when the peer is a private, loopback
	// or link-local address: a reverse proxy such as Caddy in the same
	// compose (clientIP; owner answer 4 of step 35). Off: the socket's
	// address.
	BehindProxy bool `json:"behind_proxy"`
	// IPConns caps one address's open connections (defaultIPConns);
	// IPTables its open lobby tables (defaultIPTables, GR-07). 0: no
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
}

// defaultMaxConns is Config.MaxConns by default. A connection that
// waits in the lobby holds about 40 KB (35.1, GR-04): 1,000 take about
// 40 MB. That is 10 a game at defaultMaxGames: players, players coming
// back and the lobby.
const defaultMaxConns = 1000

// defaultMaxGames is Config.MaxGames by default. A room with rollback
// holds about 3.8 MB and its record writer about 0.73 MB (34.1, EV-69):
// 100 rooms take about 450 MB. That fits the smallest setup's
// GOMEMLIMIT, 576 MiB under systemd (ADR 018, item 7), with room left
// for a hard bot's garbage (about 50 MB a move) and the lobby.
const defaultMaxGames = 100

// The bounds of Config.BotThink: below a tenth of a second hard is
// hardly more than standard; above ten seconds the table waits long.
const (
	minBotThink = 100 * time.Millisecond
	maxBotThink = 10 * time.Second
)

// botThink is the duration of a Config.BotThink value, and whether it
// is one within the bounds.
func botThink(s string) (time.Duration, bool) {
	d, err := time.ParseDuration(s)
	return d, err == nil && d >= minBotThink && d <= maxBotThink
}

// Values of Config.Bots.
const (
	BotsOff      = "off"      // no bots
	BotsStandard = "standard" // standard bots only: hard ones cost CPU
	BotsAll      = "all"      // every level a player meets
)

// botLevels returns the levels a Config.Bots value allows, and whether
// the value is known.
func botLevels(mode string) ([]string, bool) {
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

// DefaultConfig is used for settings the flags and file leave out.
func DefaultConfig() Config {
	return Config{Port: protocol.DefaultPort, Records: "records", Retention: 30, Saves: "saves", Presence: true, EmptyMinutes: 30, GameHours: 24, Bots: BotsAll, BotThink: hardThink.String(), MaxGames: defaultMaxGames, MaxConns: defaultMaxConns, IPConns: defaultIPConns, IPTables: defaultIPTables, TableMinutes: defaultTableMinutes, KickSeconds: int(kickAwayDefault / time.Second), SaveDays: defaultSaveDays}
}

// LoadConfig reads a JSON config file over the defaults.
func LoadConfig(path string) (Config, error) {
	c := DefaultConfig()
	data, err := os.ReadFile(path) //nolint:gosec // the operator names the file
	if err != nil {
		return c, fmt.Errorf("server: config: %w", err)
	}
	if err := json.Unmarshal(data, &c); err != nil {
		return c, fmt.Errorf("server: config %s: %w", path, err)
	}
	return c, c.Check()
}

// Check reports settings that cannot work.
func (c Config) Check() error {
	// The app's tutorial server takes a free port, 0 (ADR 043, Decision 1.2).
	if (c.Port < 1 && (c.Port != 0 || !c.Tutorials)) || c.Port > 65535 {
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
	case c.Name != "" && !validName(c.Name):
		return fmt.Errorf("server: name must be 1–%d characters, without control characters", protocol.MaxServerName)
	case c.SaveDays < 0:
		return errors.New("server: save_days is 0 (keep saves) or more")
	}
	if _, ok := botLevels(c.Bots); !ok {
		return fmt.Errorf("server: bots %q is not %s, %s or %s", c.Bots, BotsOff, BotsStandard, BotsAll)
	}
	if _, ok := botThink(c.BotThink); !ok {
		return fmt.Errorf("server: bot_think %q is not a duration from %s to %s", c.BotThink, minBotThink, maxBotThink)
	}
	return nil
}

// validName reports whether a server name passes CleanServerName.
func validName(name string) bool {
	_, ok := protocol.CleanServerName(name)
	return ok
}

// Server listens for clients and runs their rooms.
type Server struct {
	cfg    Config
	h      *Hub
	http   *http.Server
	ln     net.Listener
	web    *http.Server // the help page's own port, or nil (N-24)
	webLn  net.Listener
	cancel context.CancelFunc
	hub    sync.WaitGroup
}

// Start listens and runs the lobby and its games until Shutdown or
// until ctx ends.
func Start(ctx context.Context, cfg Config) (*Server, error) {
	if err := cfg.Check(); err != nil {
		return nil, err
	}
	var lc net.ListenConfig
	ln, err := lc.Listen(ctx, "tcp", net.JoinHostPort(cfg.Addr, strconv.Itoa(cfg.Port)))
	if err != nil {
		return nil, fmt.Errorf("server: %w", err)
	}
	var webLn net.Listener
	if cfg.HelpPage && cfg.WebPort != 0 {
		if webLn, err = lc.Listen(ctx, "tcp", net.JoinHostPort(cfg.Addr, strconv.Itoa(cfg.WebPort))); err != nil {
			_ = ln.Close() //nolint:errcheck // the listen error is the one to report
			return nil, fmt.Errorf("server: web_port: %w", err)
		}
	}
	ctx, cancel := context.WithCancel(ctx)
	s := &Server{cfg: cfg, ln: ln, webLn: webLn, cancel: cancel}
	hub := NewHub()
	hub.records, hub.seed, hub.saves = cfg.Records, cfg.Seed, cfg.Saves
	if cfg.Records != "" { // only records carry card text; the tutorial server has none
		hub.cards = cardTexts()
	}
	hub.hostOnly, hub.presence, hub.testSeeds, hub.tutorials = cfg.HostOnly, cfg.Presence, cfg.TestSeeds, cfg.Tutorials
	hub.bots, _ = botLevels(cfg.Bots)
	hub.botThink, _ = botThink(cfg.BotThink)
	hub.name, _ = protocol.CleanServerName(cfg.Name)
	hub.emptyLimit = time.Duration(cfg.EmptyMinutes) * time.Minute
	hub.gameLimit = time.Duration(cfg.GameHours) * time.Hour
	hub.maxGames = cfg.MaxGames
	hub.maxConns = cfg.MaxConns
	hub.behindProxy, hub.maxIPConns, hub.maxIPTables = cfg.BehindProxy, cfg.IPConns, cfg.IPTables
	hub.tableLimit = time.Duration(cfg.TableMinutes) * time.Minute
	hub.kickAway = time.Duration(cfg.KickSeconds) * time.Second
	hub.saveDays = cfg.SaveDays
	if cfg.KeepGames && cfg.Saves != "" {
		hub.restart = filepath.Join(cfg.Saves, store.RestartFolder)
	}
	s.h = hub
	s.hub.Add(2)
	go func() {
		defer s.hub.Done()
		pruneLoop(ctx, hub, cfg.Records, cfg.Retention)
	}()
	go func() {
		defer s.hub.Done()
		hub.Run(ctx)
	}()
	if cfg.Discovery {
		port := cfg.Port
		if a, ok := ln.Addr().(*net.TCPAddr); ok {
			port = a.Port // the real one when cfg.Port is 0
		}
		if err := lan.Listen(ctx, port, lanGames(ctx, hub, port)); err != nil {
			log.Printf("server: LAN discovery is off: %v", err) // joining by address still works
		}
	}
	mux := http.NewServeMux()
	mux.Handle("/ws", Handler(hub))
	mux.HandleFunc("/record", hub.downloadRecord)
	mux.HandleFunc("/healthz", hub.healthz)
	mux.HandleFunc("/seat", hub.seat)
	mux.HandleFunc("/status", hub.status)
	if cfg.HelpPage {
		help := helppage.Handler(hub.name, cfg.Port)
		mux.Handle("/", help)
		if webLn != nil {
			s.web = newHTTPServer(help)
			go func() { _ = s.web.Serve(webLn) }() //nolint:errcheck // ends with ErrServerClosed on Shutdown
		}
	}
	s.http = newHTTPServer(mux)
	go func() { _ = s.http.Serve(ln) }() //nolint:errcheck // ends with ErrServerClosed on Shutdown
	return s, nil
}

// HTTP limits of both servers (GR-09). A keep-alive socket with no
// request is closed after httpIdle; headers are capped at httpHeaders.
// No read or write timeout: a WebSocket leaves the server's care once
// upgraded, but a slow /record download must not be cut. Vars so tests
// can shorten them.
var (
	httpIdle    = 60 * time.Second
	httpHeaders = 16 << 10
)

// newHTTPServer is an HTTP server for h with the limits above.
func newHTTPServer(h http.Handler) *http.Server {
	return &http.Server{Handler: h, ReadHeaderTimeout: 10 * time.Second, IdleTimeout: httpIdle, MaxHeaderBytes: httpHeaders}
}

// Addr is the address the server listens on.
func (s *Server) Addr() string { return s.ln.Addr().String() }

// WebAddr is the help page's own address, or "" when WebPort is off.
func (s *Server) WebAddr() string {
	if s.webLn == nil {
		return ""
	}
	return s.webLn.Addr().String()
}

// httpGrace is how long Shutdown lets open HTTP requests finish before
// it closes them. The games are kept meanwhile, not after: a stalled
// request must not use up the stop's time (GR-24).
const httpGrace = 2 * time.Second

// Shutdown stops accepting clients and stops the lobby and every game.
// With KeepGames they wait in restart files for the next start (N-20).
// The games are kept at once, while open HTTP requests get httpGrace to
// finish. Shutdown returns when ctx ends even if something still runs,
// and logs what (GR-25).
func (s *Server) Shutdown(ctx context.Context) error {
	httpDone := make(chan error, 1)
	go func() { httpDone <- s.stopHTTP(ctx) }() // closes the listeners first
	if s.h.restart != "" {
		select { // a stalled hub must not hold the stop
		case s.h.in <- hubRequest{run: (*Hub).warnRestart}:
			select {
			case <-time.After(restartWarning):
			case <-ctx.Done():
			}
		case <-s.h.done:
		case <-ctx.Done():
		}
	}
	s.cancel()
	stopped := make(chan struct{})
	go func() {
		s.hub.Wait()
		close(stopped)
	}()
	var err error
	select {
	case <-stopped:
	case <-ctx.Done():
		log.Printf("server: shutdown: out of time; still running: %s", s.h.stillRunning())
		err = ctx.Err()
	}
	select {
	case herr := <-httpDone:
		err = errors.Join(err, herr)
	case <-ctx.Done():
		err = errors.Join(err, ctx.Err())
	}
	if err != nil {
		return fmt.Errorf("server: shutdown: %w", err)
	}
	return nil
}

// stopHTTP stops the HTTP servers: requests get httpGrace, within ctx,
// then they are closed. WebSockets are the hub's to close.
func (s *Server) stopHTTP(ctx context.Context) error {
	ctx, cancel := context.WithTimeout(ctx, httpGrace)
	defer cancel()
	servers := []*http.Server{s.http}
	if s.web != nil {
		servers = append(servers, s.web)
	}
	var err error
	for _, srv := range servers {
		if serr := srv.Shutdown(ctx); serr != nil && !errors.Is(serr, http.ErrServerClosed) {
			if errors.Is(serr, context.DeadlineExceeded) || errors.Is(serr, context.Canceled) {
				serr = srv.Close() // a stalled request is cut, not waited for
			}
			err = errors.Join(err, serr)
		}
	}
	return err
}

// stillRunning names what a shutdown that ran out of time left: the
// lobby and the games whose rooms have not stopped.
func (h *Hub) stillRunning() string {
	var games []string
	h.running.Range(func(_, id any) bool {
		games = append(games, fmt.Sprint(id))
		return true
	})
	slices.Sort(games)
	out := "the lobby"
	if len(games) > 0 {
		out += ", games " + strings.Join(games, ", ")
	}
	return out
}

// LocalAddresses lists this computer's IPv4 addresses that friends may
// reach: LAN and virtual LAN (Tailscale, ZeroTier, …), not loopback.
// With no network the list is empty, never nil: Wails would send nil as
// null, and the Table screen crashed on it (19.248).
func LocalAddresses() []string {
	ifaces, err := net.Interfaces()
	if err != nil {
		return []string{}
	}
	return lanAddresses(ifaces, (*net.Interface).Addrs)
}

// lanAddresses picks the friends' addresses from the interfaces; addrs
// reads one interface's addresses. The list is never nil.
func lanAddresses(ifaces []net.Interface, addrs func(*net.Interface) ([]net.Addr, error)) []string {
	out := []string{}
	for i := range ifaces {
		iface := &ifaces[i]
		if iface.Flags&net.FlagUp == 0 || iface.Flags&net.FlagLoopback != 0 {
			continue
		}
		list, err := addrs(iface)
		if err != nil {
			continue
		}
		for _, a := range list {
			if ipn, ok := a.(*net.IPNet); ok {
				if ip4 := ipn.IP.To4(); ip4 != nil && !ip4.IsLinkLocalUnicast() {
					out = append(out, ip4.String())
				}
			}
		}
	}
	return out
}

// cardTexts is the card data for records, read once per process: the
// app's hosted and tutorial servers, and every later Start, share it
// (GR-46). Without it records carry no card text (RP-10). Records only
// read it.
var cardTexts = sync.OnceValue(loadCardTexts)

// loadCardTexts reads the card data for cardTexts.
func loadCardTexts() []record.Card {
	db, err := carddb.Load(assets.CardDataFS())
	if err != nil {
		return nil
	}
	var out []record.Card
	for _, ref := range db.Refs() {
		c, _ := db.Get(ref)
		faces := []carddb.Card{c}
		if b, ok := c.BackCard(); ok {
			faces = append(faces, b) // a flipped card's ref (ADR 023)
		}
		for _, f := range faces {
			en := f.Text[carddb.English]
			out = append(out, record.Card{Ref: f.Ref().String(), Name: en.Name, Type: f.Type, Effects: en.Effects})
		}
	}
	return out
}

// lanWait is how many hub seconds a LAN probe waits for the lobby.
const lanWait = 1

// lanGames answers a LAN probe with the games here: the waiting ones,
// and the started ones, so a player who held a seat finds the game
// again (15.97). A finished game is left out; none means no answer
// (ADR 009).
func lanGames(ctx context.Context, hub *Hub, port int) func() (lan.Answer, bool) {
	id := newToken()
	return func() (lan.Answer, bool) {
		// A lobby that does not answer in time gets no answer out:
		// the probe goes unanswered, as from a stopped server (GR-19).
		games, _ := ask(ctx, hub, lanWait, func(h *Hub) []lan.Game { //nolint:errcheck // no answer is the answer
			var out []lan.Game
			for _, g := range h.list().Games { // a finished game is not listed
				out = append(out, lan.Game{ID: g.ID, Host: g.Host, Seats: g.Seats, Taken: g.Taken, Locked: g.Locked, Started: g.Started})
			}
			return out
		})
		v := version.Get()
		return lan.Answer{ID: id, Protocol: protocol.Version, App: v.App, Port: port, Games: games}, len(games) > 0
	}
}
