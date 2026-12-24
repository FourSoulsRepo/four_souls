// Package join is the binding of the Join and Online screens: games on
// the local network and what a game server says (ADR 009, ADR 030).
package join

import (
	"context"
	"errors"

	"github.com/FourSoulsRepo/four_souls/internal/msgerr"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/server/lan"
)

// LAN errors the player reads in their own language (ADR 021); their
// words are in frontend/src/locales/en.json.
var (
	errLanNoNetwork = engine.NewKey("error.lan_no_network")
	errLanSearch    = engine.NewKey("error.lan_search") // any other search error (GR-95)
)

// api is what the binding needs from the app (ADR 030, item 3).
type api interface {
	// Context is the Wails context; it ends when the app shuts down,
	// which stops a running search or question.
	Context() context.Context
}

// Join finds games to join and asks game servers about them.
type Join struct {
	api api
}

// New makes the binding.
func New(a api) *Join {
	return &Join{api: a}
}

// lanError turns a LAN error into the player's words; an OS or
// network error, in English, reads as one search line, its cause in
// the log (GR-95).
func lanError(err error) error {
	if errors.Is(err, lan.ErrNoNetwork) {
		return msgerr.New(errLanNoNetwork.Msg(), err)
	}
	return msgerr.Logged(errLanSearch.Msg(), err)
}
