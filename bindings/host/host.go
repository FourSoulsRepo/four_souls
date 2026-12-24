// Package host is the binding that hosts a game inside the app (N-01,
// ADR 030).
package host

import (
	"context"
	"errors"
	"io/fs"
	"slices"
	"sync"
	"syscall"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/assets"
	"github.com/FourSoulsRepo/four_souls/internal/msgerr"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/server"
)

// Host errors in the player's words (ADR 021); their text is in
// frontend/src/locales/en.json. errPortBusy: another program, or
// another copy of the app, listens on the port (GR-59).
var (
	errHosting  = engine.NewKey("error.hosting")
	errPortBusy = engine.NewKey("error.host_port_busy")
	// GR-95: the OS refuses the port, the address is not this
	// computer's, or any other start error (the cause goes to the log).
	errPortDenied = engine.NewKey("error.host_port_denied")
	errNoAddress  = engine.NewKey("error.host_address")
	errHostStart  = engine.NewKey("error.host_start")
)

// Host runs the game server inside the app, so a player can host a
// game for friends (N-01). The host joins it as a normal client.
type Host struct {
	records, saves string // the server's folders

	mu  sync.Mutex
	srv *server.Server
	cfg server.Config
	// tut is the tutorial server, apart from the friends' one (ADR 043,
	// Decision 1).
	tut *server.Server
}

// New makes the binding; the hosted server keeps its match records
// and saved games in these folders.
func New(records, saves string) *Host {
	return &Host{records: records, saves: saves}
}

// Info tells the host how friends reach the game.
type Info struct {
	Running   bool     `json:"running"`
	Port      int      `json:"port"`
	Addresses []string `json:"addresses"` // give one of these to friends
}

// ErrHosting means a game is hosted already.
var ErrHosting = errors.New("a game is hosted already")

// Start runs the server on the default port; the host then creates a
// game in the lobby like any player.
func (h *Host) Start() (info Info, err error) {
	defer msgerr.Recover("Host.Start", &err)
	return h.startOn(server.DefaultConfig().Port)
}

// startOn is Start on a given port; tests take one that is in use.
func (h *Host) startOn(port int) (Info, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.srv != nil {
		return h.info(), msgerr.New(errHosting.Msg(), ErrHosting)
	}
	cfg := h.hostConfig(port)
	srv, err := server.Start(context.Background(), cfg)
	if err != nil {
		return Info{}, startError(err, port)
	}
	h.srv, h.cfg = srv, cfg
	return h.info(), nil
}

// hostConfig is the friends' server's settings on port.
func (h *Host) hostConfig(port int) server.Config {
	cfg := server.DefaultConfig()
	cfg.Port = port
	cfg.Records, cfg.Retention = h.records, 0 // kept until the user deletes them (RP-07)
	cfg.Saves = h.saves
	cfg.App.Discovery = true            // friends on the LAN find the game (N-13)
	cfg.App.HostOnly = true             // friends join; only this app opens games (N-17)
	cfg.App.NoLimits = true             // no step 35 caps for friends (owner answer 20)
	cfg.App.Cards = assets.CardDataFS() // the app's own card data, for records (GR-85)
	// TestSeeds stays off: no player picks the deal (ADR 032).
	return cfg
}

// startError gives a start error the player's words: a busy port, a
// refused port and an address not on this computer their own lines, a
// file error the disk line (GR-59), anything else the generic start
// line with the cause in the log (GR-95).
func startError(err error, port int) error {
	var pathErr *fs.PathError
	switch {
	case isErrno(err, syscall.EADDRINUSE, wsaeAddrInUse):
		return msgerr.New(errPortBusy.Msg(engine.N("port", port)), err)
	case isErrno(err, syscall.EACCES, wsaeAccess):
		return msgerr.Logged(errPortDenied.Msg(engine.N("port", port)), err)
	case isErrno(err, syscall.EADDRNOTAVAIL, wsaeAddrNotAvail):
		return msgerr.Logged(errNoAddress.Msg(), err)
	case errors.As(err, &pathErr):
		return msgerr.Disk(err)
	}
	return msgerr.Logged(errHostStart.Msg(), err)
}

// Windows' socket errors: syscall.EADDRINUSE and the others there are
// made-up numbers that the network code never returns. No Unix errno
// is that large.
const (
	wsaeAccess       = 10013 // WSAEACCES: the port is reserved or taken exclusively
	wsaeAddrInUse    = 10048 // WSAEADDRINUSE
	wsaeAddrNotAvail = 10049 // WSAEADDRNOTAVAIL
)

// isErrno tells whether err is one of these OS error numbers.
func isErrno(err error, nums ...syscall.Errno) bool {
	var errno syscall.Errno
	return errors.As(err, &errno) && slices.Contains(nums, errno)
}

// Stop ends the hosted game within stopLimit. The app calls it when it
// closes too, beside StopTutorial.
func (h *Host) Stop() (err error) {
	defer msgerr.Recover("Host.Stop", &err)
	return h.stop(&h.srv)
}

// stopLimit is how long a stop waits for the server's games to stop.
const stopLimit = 10 * time.Second

// stop takes the server in slot (h.srv or h.tut) under the lock and
// stops it, if any, within stopLimit, with the lock not held: the
// friends' and the tutorial server stop side by side, and Info answers
// meanwhile (GR-25, GR-67).
func (h *Host) stop(slot **server.Server) error {
	h.mu.Lock()
	srv := *slot
	*slot = nil
	h.mu.Unlock()
	if srv == nil {
		return nil
	}
	ctx, cancel := context.WithTimeout(context.Background(), stopLimit)
	defer cancel()
	return srv.Shutdown(ctx) //nolint:wrapcheck // shown to the player as is
}

// TutorialInfo tells the app where its tutorial server listens.
type TutorialInfo struct {
	Running bool   `json:"running"`
	Address string `json:"address"` // host:port on 127.0.0.1
}

// StartTutorial runs the tutorial server (ADR 043, Decision 1): on
// 127.0.0.1 only, on a free port; no LAN discovery, no records, no
// saves, and only this app creates. Its create option tutorial starts
// a tutorial game. If it runs already, its info is returned. It may run
// beside the friends' server.
func (h *Host) StartTutorial() (ti TutorialInfo, err error) {
	defer msgerr.Recover("Host.StartTutorial", &err)
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.tut != nil {
		return TutorialInfo{Running: true, Address: h.tut.Addr()}, nil
	}
	srv, err := server.Start(context.Background(), tutorialConfig())
	if err != nil {
		return TutorialInfo{}, startError(err, 0)
	}
	h.tut = srv
	return TutorialInfo{Running: true, Address: srv.Addr()}, nil
}

// tutorialConfig is the tutorial server's settings.
func tutorialConfig() server.Config {
	cfg := server.DefaultConfig()
	cfg.Addr, cfg.Port = "127.0.0.1", 0 // loopback only, a free port
	cfg.Records, cfg.Saves = "", ""     // no record, no save (owner's answer 4)
	cfg.App.HostOnly = true
	cfg.App.Tutorials = true
	cfg.App.NoLimits = true // the app's own server (owner answer 20 of step 35)
	return cfg
}

// StopTutorial ends the tutorial server within stopLimit; the app calls
// it when the player leaves the tutorial, and when it closes.
func (h *Host) StopTutorial() (err error) {
	defer msgerr.Recover("Host.StopTutorial", &err)
	return h.stop(&h.tut)
}

// Info reports whether a game is hosted and where.
func (h *Host) Info() Info {
	defer msgerr.Recover("Host.Info", nil)
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.info()
}

// info never sends the address list as null: the client reads it as a
// list (19.248).
func (h *Host) info() Info {
	if h.srv == nil {
		return Info{Addresses: []string{}}
	}
	return Info{Running: true, Port: h.cfg.Port, Addresses: server.LocalAddresses()}
}

// othersWait is how long OthersPlaying waits for the lobby.
const othersWait = 2 * time.Second

// OthersPlaying tells whether friends play a game this app hosts:
// closing the app would end it for them, so it asks first (owner
// answer 13, 35.15). False when nothing is hosted, and when the lobby
// does not answer: the app then closes as before.
func (h *Host) OthersPlaying() (others bool) {
	defer msgerr.Recover("Host.OthersPlaying", nil)
	h.mu.Lock()
	srv := h.srv
	h.mu.Unlock()
	if srv == nil {
		return false
	}
	ctx, cancel := context.WithTimeout(context.Background(), othersWait)
	defer cancel()
	others, _ = srv.OthersPlaying(ctx) //nolint:errcheck // no answer: close as before
	return others
}
