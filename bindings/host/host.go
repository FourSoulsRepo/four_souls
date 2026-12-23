// Package host is the binding that hosts a game inside the app (N-01,
// ADR 030).
package host

import (
	"context"
	"errors"
	"sync"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/msgerr"
	"github.com/FourSoulsRepo/four_souls/internal/server"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// errHosting is ErrHosting in the player's words (ADR 021); its text
// is in frontend/src/locales/en.json.
var errHosting = engine.NewKey("error.hosting")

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
func (h *Host) Start() (Info, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.srv != nil {
		return h.info(), msgerr.New(errHosting.Msg(), ErrHosting)
	}
	cfg := server.DefaultConfig()
	cfg.Records, cfg.Retention = h.records, 0 // kept until the user deletes them (RP-07)
	cfg.Saves = h.saves
	cfg.Discovery = true // friends on the LAN find the game (N-13)
	cfg.HostOnly = true  // friends join; only this app opens games (N-17)
	cfg.TableMinutes = 0 // friends may take their time to come (GR-07)
	// TestSeeds stays off: no player picks the deal (ADR 032).
	srv, err := server.Start(context.Background(), cfg)
	if err != nil {
		return Info{}, err //nolint:wrapcheck // shown to the player as is
	}
	h.srv, h.cfg = srv, cfg
	return h.info(), nil
}

// Stop ends the hosted game within stopLimit. The app calls it when it
// closes too, beside StopTutorial.
func (h *Host) Stop() error {
	h.mu.Lock()
	srv := h.srv
	h.srv = nil
	h.mu.Unlock()
	return shutdown(srv)
}

// stopLimit is how long a stop waits for the server's games to stop.
const stopLimit = 10 * time.Second

// shutdown stops srv, if any, within stopLimit. The lock is not held:
// the friends' and the tutorial server stop side by side, and Info
// answers meanwhile (GR-25).
func shutdown(srv *server.Server) error {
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
func (h *Host) StartTutorial() (TutorialInfo, error) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.tut != nil {
		return TutorialInfo{Running: true, Address: h.tut.Addr()}, nil
	}
	cfg := server.DefaultConfig()
	cfg.Addr, cfg.Port = "127.0.0.1", 0 // loopback only, a free port
	cfg.Records, cfg.Saves = "", ""     // no record, no save (owner's answer 4)
	cfg.HostOnly = true
	cfg.Tutorials = true
	srv, err := server.Start(context.Background(), cfg)
	if err != nil {
		return TutorialInfo{}, err //nolint:wrapcheck // shown to the player as is
	}
	h.tut = srv
	return TutorialInfo{Running: true, Address: srv.Addr()}, nil
}

// StopTutorial ends the tutorial server within stopLimit; the app calls
// it when the player leaves the tutorial, and when it closes.
func (h *Host) StopTutorial() error {
	h.mu.Lock()
	srv := h.tut
	h.tut = nil
	h.mu.Unlock()
	return shutdown(srv)
}

// Info reports whether a game is hosted and where.
func (h *Host) Info() Info {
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
