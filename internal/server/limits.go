package server

import (
	"log"
	"slices"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
)

// Idle limits (N-20): a game nobody is connected to ends after a while,
// and every game ends a day after it started, so stuck and endless
// games do not live on the server forever.

// checkLimits ends the game when it ran into an idle limit.
func (r *Room) checkLimits() {
	now := r.rc.now()
	// Only players count: a bot has no client, so a game of bots alone
	// is empty (ADR 033, Decision 11.7).
	connected := slices.ContainsFunc(r.seats, func(s roomSeat) bool { return s.client != nil })
	if r.over.Load() {
		// A finished game stays while a player is on its end screen,
		// for the record download; then it closes (19.166).
		if !connected || r.rc.gameLimit > 0 && !r.born.IsZero() && now.Sub(r.born) >= r.rc.gameLimit {
			log.Printf("server: finished game %s closed", r.recInfo.game)
			r.stopped = true // the record stays on disk; Run sends everyone to the lobby
		}
		return
	}
	if connected {
		r.emptySince = time.Time{}
	} else if r.emptySince.IsZero() {
		r.emptySince = now
	}
	switch {
	case r.rc.gameLimit > 0 && !r.born.IsZero() && now.Sub(r.born) >= r.rc.gameLimit:
		r.endIdle(protocol.IdleLong)
	case r.rc.emptyLimit > 0 && !r.emptySince.IsZero() && now.Sub(r.emptySince) >= r.rc.emptyLimit:
		r.endIdle(protocol.IdleEmpty)
	}
}

// endIdle ends the game unfinished by an idle limit.
func (r *Room) endIdle(reason string) {
	n := protocol.Notice{Kind: protocol.NoticeIdle, Game: r.recInfo.game, Reason: reason}
	log.Printf("server: game %s ended by the %s limit", n.Game, reason)
	r.endWith(n)
}

// end stops the game unfinished for everyone: only the host (seat 1)
// ends it, at any moment before it is over (19.84).
func (r *Room) end(c *Client, env protocol.Envelope) {
	switch {
	case c.seat != 0:
		c.fail(env.ID, protocol.ErrNotHost, errHostEnds.Msg())
		return
	case r.over.Load() || r.game != nil && r.game.Over:
		c.fail(env.ID, protocol.ErrBadMessage, errNoRunningGame.Msg())
		return
	}
	n := protocol.Notice{Kind: protocol.NoticeEnded, Game: r.recInfo.game}
	log.Printf("server: game %s ended by its host", n.Game)
	r.endWith(n)
}

// endWith ends the game unfinished. Connected players hear why at once,
// the others when they come back; everyone goes back to the lobby.
func (r *Room) endWith(n protocol.Notice) {
	r.backToLobby() // before the notice: the next message reaches the lobby (19.198)
	var away []string
	for _, s := range r.seats {
		if s.client != nil {
			s.client.send(protocol.TypeNotice, 0, n)
		} else if !s.kicked && s.bot == "" { // a bot has nobody to tell
			away = append(away, s.token)
		}
	}
	if r.hub != nil {
		r.hub.post(hubRequest{run: func(h *Hub) { h.remember(n, away) }})
	}
	r.stopped = true // Run ends the record and sends everyone to the lobby
}

// checkTables closes a table nobody sat at for the empty limit: only a
// table kept over a restart can be empty. It closes a table whose game
// has not started tableLimit after it opened (GR-07): its players hear
// why and go back to the lobby. It also forgets old notices and old
// wrong passwords.
func (h *Hub) checkTables() {
	h.forgetLost()
	now := h.rc.now()
	closed := false
	h.tables = slices.DeleteFunc(h.tables, func(t *table) bool {
		if h.tableLimit > 0 && !t.born.IsZero() && now.Sub(t.born) >= h.tableLimit {
			log.Printf("server: table %s closed: its game did not start in %s", t.id, h.tableLimit)
			h.closeUnready(t)
			closed = true
			return true
		}
		if slices.ContainsFunc(t.seats, func(s tableSeat) bool { return s.client != nil }) {
			t.emptySince = time.Time{}
			return false
		}
		if t.emptySince.IsZero() {
			t.emptySince = now
		}
		if h.rc.emptyLimit > 0 && now.Sub(t.emptySince) >= h.rc.emptyLimit {
			log.Printf("server: table %s closed by the empty limit", t.id)
			closed = true
			return true
		}
		return false
	})
	h.guesses.forget(now, func(game string) bool {
		return slices.ContainsFunc(h.tables, func(t *table) bool { return t.id == game })
	})
	if closed {
		h.lobbyChanged()
	}
}

// closeUnready tells the players at t that it closed unstarted and
// takes them off it; the caller drops the table. A saved game's table
// leaves its save on disk.
func (h *Hub) closeUnready(t *table) {
	n := protocol.Notice{Kind: protocol.NoticeIdle, Game: t.id, Reason: protocol.IdleLobby}
	for _, s := range t.seats {
		if s.client != nil && s.client.table == t {
			s.client.table = nil
			s.client.send(protocol.TypeNotice, 0, n)
		}
	}
}
