package server

import (
	"context"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"

	carddb "github.com/FourSoulsRepo/card_db"
	"github.com/FourSoulsRepo/record"
	"github.com/FourSoulsRepo/server/internal/config"
	"github.com/FourSoulsRepo/server/internal/helppage"
	"github.com/FourSoulsRepo/server/internal/store"
	"github.com/FourSoulsRepo/server/lan"
	"github.com/FourSoulsRepo/server/protocol"
	"github.com/FourSoulsRepo/server/version"
)

// Config is the server's settings (package config). The app's hosted
// and tutorial servers fill in Config.App.
type Config = config.Config

// DefaultConfig is used for settings the flags and file leave out.
func DefaultConfig() Config { return config.Default() }

// Values of Config.Bots.
const (
	BotsOff      = config.BotsOff
	BotsStandard = config.BotsStandard
	BotsAll      = config.BotsAll
)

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
	// failed gets each HTTP server's error when it stops serving for
	// any reason but Shutdown (GR-33); room for both, so none blocks.
	failed chan error
}

// Start listens and runs the lobby and its games until Shutdown or
// until ctx ends.
func Start(ctx context.Context, cfg Config) (*Server, error) {
	return start(ctx, cfg, nil)
}

// start is Start; tune, if not nil, changes the hub before it runs: a
// test's seams (GR-70).
func start(ctx context.Context, cfg Config, tune func(*Hub)) (*Server, error) {
	p, err := cfg.Parse()
	if err != nil {
		return nil, err
	}
	var lc net.ListenConfig
	ln, err := lc.Listen(ctx, "tcp", net.JoinHostPort(cfg.Addr, strconv.Itoa(cfg.Port)))
	if err != nil {
		return nil, fmt.Errorf("server: %w", err)
	}
	var webLn net.Listener
	if cfg.App.HelpPage && cfg.WebPort != 0 {
		if webLn, err = lc.Listen(ctx, "tcp", net.JoinHostPort(cfg.Addr, strconv.Itoa(cfg.WebPort))); err != nil {
			_ = ln.Close() //nolint:errcheck // the listen error is the one to report
			return nil, fmt.Errorf("server: web_port: %w", err)
		}
	}
	ctx, cancel := context.WithCancel(ctx)
	s := &Server{cfg: cfg, ln: ln, webLn: webLn, cancel: cancel, failed: make(chan error, 2)}
	hub := NewHub()
	hub.configure(cfg, p)
	if tune != nil {
		tune(hub)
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
	if cfg.App.Discovery {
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
	if cfg.App.HelpPage {
		help := helppage.Handler(hub.rc.name, cfg.Port)
		mux.Handle("/", help)
		if webLn != nil {
			s.web = newHTTPServer(help)
			go s.serve("the help page", s.web, webLn)
		}
	}
	s.http = newHTTPServer(mux)
	go s.serve("the game port", s.http, ln)
	return s, nil
}

// serve runs srv on ln. Ended by anything but Shutdown, the port is
// deaf: that is logged and sent to Failed, so a dedicated server stops
// instead of staying up (GR-33).
func (s *Server) serve(what string, srv *http.Server, ln net.Listener) {
	err := srv.Serve(ln)
	if errors.Is(err, http.ErrServerClosed) {
		return
	}
	log.Printf("server: %s stopped serving: %v", what, err)
	s.failed <- fmt.Errorf("server: %s: %w", what, err)
}

// Failed gets an error when the game port or the help page stopped
// serving while the server runs; it is not closed by Shutdown.
func (s *Server) Failed() <-chan error { return s.failed }

// configure gives a new hub the server's settings, from cfg and its
// parsed values p, once: rooms get them from the hub (GR-66).
func (h *Hub) configure(cfg Config, p config.Parsed) {
	if cfg.App.NoLimits { // the app's own servers (owner answer 20 of step 35)
		config.LimitsOff(&cfg)
		h.noLimits = true
	}
	h.rc.records, h.rc.saves, h.seed = cfg.Records, cfg.Saves, cfg.Seed
	if cfg.Records != "" { // only records carry card text; the tutorial server has none
		h.rc.cards = readCardTexts(cfg.App.Cards)
	}
	h.hostOnly, h.rc.presence, h.testSeeds, h.tutorials = cfg.App.HostOnly, cfg.Presence, cfg.App.TestSeeds, cfg.App.Tutorials
	h.bots, h.rc.botThink, h.rc.name = p.Bots, p.BotThink, p.Name
	h.rc.emptyLimit = time.Duration(cfg.EmptyMinutes) * time.Minute
	h.rc.gameLimit = time.Duration(cfg.GameHours) * time.Hour
	h.maxGames = cfg.MaxGames
	h.maxConns = cfg.MaxConns
	h.behindProxy, h.maxIPConns, h.maxIPTables = cfg.BehindProxy, cfg.IPConns, cfg.IPTables
	if cfg.BehindProxy {
		h.gateways = defaultGateways()
		if len(h.gateways) > 0 {
			log.Printf("server: behind_proxy: X-Forwarded-For counts from private peers, never from the gateway %v (GR-91)", h.gateways)
		}
	}
	h.tableLimit = time.Duration(cfg.TableMinutes) * time.Minute
	h.rc.kickAway = time.Duration(cfg.KickSeconds) * time.Second
	h.saveDays = cfg.SaveDays
	h.maxSaves = cfg.MaxSaves
	if cfg.App.KeepGames && cfg.Saves != "" {
		h.restart = filepath.Join(cfg.Saves, store.RestartFolder)
	}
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
var cardTexts struct {
	once  sync.Once
	cards []record.Card
}

// readCardTexts reads cardTexts from fsys on the first call; later
// calls get the same copy. A nil fsys is the dedicated server's case:
// the card data is then found by carddb.Locate without a dev folder, so
// the server never guesses a path from the working folder (GR-85).
func readCardTexts(fsys fs.FS) []record.Card {
	cardTexts.once.Do(func() {
		if fsys == nil {
			var ok bool
			if fsys, ok = carddb.Locate(""); !ok {
				log.Printf("server: no card data (build with -tags embed or set %s): records carry no card text", carddb.EnvCardsDir)
				return
			}
		}
		cardTexts.cards = loadCardTexts(fsys)
	})
	return cardTexts.cards
}

// loadCardTexts reads the card data for cardTexts.
func loadCardTexts(fsys fs.FS) []record.Card {
	db, err := carddb.Load(fsys)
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
