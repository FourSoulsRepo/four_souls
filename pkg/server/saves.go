package server

import (
	"errors"
	"log"
	"os"
	"slices"
	"time"

	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/server/internal/store"
	"github.com/FourSoulsRepo/server/protocol"
	"github.com/FourSoulsRepo/server/version"
)

// save writes the game to the saves folder and stops the room: only
// the host (seat 1) saves, at any moment of a running game (N-11).
func (r *Room) save(c *Client, env protocol.Envelope) {
	switch {
	case c.seat != 0:
		c.fail(env.ID, protocol.ErrNotHost, errHostSaves.Msg())
		return
	case r.game == nil || r.game.Over:
		c.fail(env.ID, protocol.ErrBadMessage, errNoRunningGame.Msg())
		return
	case r.rc.saves == "":
		c.fail(env.ID, protocol.ErrBadMessage, errNoSaves.Msg())
		return
	}
	state, err := r.game.Save()
	if err != nil {
		c.failErr(env.ID, err)
		return
	}
	v := version.Get()
	f := store.Save{
		Format: store.Format, App: v.App, Engine: v.Engine, Protocol: protocol.Version,
		Game: r.recInfo.game, Saved: time.Now().UTC(), Sets: r.recInfo.sets, Options: r.opts,
		Step: r.step, Steps: r.steps, State: state,
	}
	for _, s := range r.seats {
		f.Seats = append(f.Seats, store.Seat{Name: s.name, Token: s.token, Bot: s.bot, BotN: s.botN})
	}
	// The record ends before the save names it: a load appends a part to
	// it, which needs its last part closed. Saved first, a kill or a
	// failed close between would leave a save that cuts its record off
	// at the load (GR-28). A record that did not close is not named: the
	// loaded game goes on without one.
	recorded := r.closeRecord(false)
	if recorded {
		f.Record = r.path
	}
	if err := store.WriteSave(r.rc.saves, &f); err != nil {
		if recorded {
			r.appendRecord(r.path) // the game goes on, and so does its record
		}
		c.failErr(env.ID, err)
		return
	}
	if r.hub != nil {
		s := listedOf(&f, f.Saved) // before backToLobby's list (GR-34)
		r.hub.post(hubRequest{run: func(h *Hub) { h.putSave(s) }})
	}
	r.backToLobby() // before saved: a load sent at once reaches the lobby (19.198)
	for _, x := range r.clients {
		x.send(protocol.TypeSaved, 0, protocol.Saved{Save: f.Game})
	}
	r.stopped = true // Run ends; everyone goes back to the lobby
}

// listedSave is a saved game's row in the lobby, and its players'
// tokens: on a dedicated server only they see the row (GR-02). saved is
// when it was saved, for the save limits.
type listedSave struct {
	info   protocol.SaveInfo
	tokens []string
	saved  time.Time
}

// listedOf is the lobby's row of save f. A save without its time
// counts from its file's (fileTime).
func listedOf(f *store.Save, fileTime time.Time) listedSave {
	s := listedSave{info: protocol.SaveInfo{ID: f.Game, Saved: f.Saved.UnixMilli(), Engine: f.Engine}, saved: f.Saved}
	if s.saved.IsZero() {
		s.saved = fileTime
	}
	for _, seat := range f.Seats {
		s.info.Seats = append(s.info.Seats, seat.Name)
		if seat.Token != "" { // a bot's seat has none
			s.tokens = append(s.tokens, seat.Token)
		}
	}
	if len(s.info.Seats) > 0 {
		s.info.Host = s.info.Seats[0]
	}
	return s
}

// listSaves reads the saved games for the lobby, sorted by id: the
// hub's save index starts from it (GR-34).
func listSaves(dir string) []listedSave {
	var out []listedSave
	for _, l := range store.ListSaves(dir) {
		out = append(out, listedOf(l.Save, l.ModTime))
	}
	return out
}

// errNoSuchSave is the one answer, on a dedicated server, to loading a
// save that is not there or has no seat of the caller's (GR-90).
var errNoSuchSave = errors.New("no such save")

// load opens a saved game's table: its seats wait for their players,
// who come back by token, or on the app's host by nickname (N-11,
// GR-02).
func (h *Hub) load(c *Client, env protocol.Envelope) {
	var m protocol.Load
	if err := env.Unpack(&m); err != nil {
		c.failErr(env.ID, err)
		return
	}
	if c.table != nil {
		c.fail(env.ID, protocol.ErrAtTable, errAtTable.Msg())
		return
	}
	noSave := func() { c.fail(env.ID, protocol.ErrNoSave, errMsg(errNoSuchSave)) }
	if slices.ContainsFunc(h.tables, func(t *table) bool { return t.loaded != nil && t.loaded.Game == m.Save }) {
		h.joinLoaded(c, env, m.Save, noSave)
		return
	}
	if slices.ContainsFunc(h.tables, func(t *table) bool { return t.id == m.Save }) ||
		slices.ContainsFunc(h.games, func(g started) bool { return g.info.ID == m.Save }) {
		// Its game goes on already, or its save was not removed: one id,
		// one game (GR-23).
		c.fail(env.ID, protocol.ErrStarted, errStarted.Msg())
		return
	}
	if !h.mayCreate(c) {
		c.fail(env.ID, protocol.ErrNotHost, errHostLoads.Msg())
		return
	}
	if h.full(c, env) {
		return
	}
	f, err := store.ReadSave(h.rc.saves, m.Save)
	if err != nil {
		if h.dropSave(m.Save) { // gone or bad since it was listed
			h.lobbyChanged()
		}
		if !h.nameClaims() {
			err = errNoSuchSave // the file's error names the folder
		}
		c.fail(env.ID, protocol.ErrNoSave, errMsg(err))
		return
	}
	if !h.nameClaims() && !slices.ContainsFunc(f.Seats, func(s store.Seat) bool { return s.Bot == "" && s.Token != "" && s.Token == c.token }) {
		// A save with no seat of the caller's is refused as one that
		// does not exist, before any check that reads it: its id is no
		// oracle (GR-90).
		noSave()
		return
	}
	if f.Engine != engine.Version {
		c.fail(env.ID, protocol.ErrSaveVersion, errSaveVersion.Msg(engine.Str("saved", f.Engine), engine.Str("engine", engine.Version)))
		return
	}
	if missing := lacks(c.sets, f.Sets); missing != "" {
		c.fail(env.ID, protocol.ErrMissingSets, errMissingSets.Msg(engine.Str("sets", missing)))
		return
	}
	if reason, ok := h.botsAllowed(f.Seats); !ok {
		c.fail(env.ID, protocol.ErrBadSetup, reason.Msg())
		return
	}
	if h.ipFull(c, env) {
		return
	}
	t := &table{id: f.Game, host: f.Seats[0].Name, sets: f.Sets, opts: f.Options, loaded: f, seats: make([]tableSeat, len(f.Seats)), ip: c.ip, born: h.rc.now()}
	for i, s := range f.Seats {
		t.seats[i] = tableSeat{name: s.Name, token: s.Token}
		if s.Bot != "" {
			// A bot sits down at once; only the players come back (ADR
			// 033, Decision 16.2).
			t.seats[i] = tableSeat{name: s.Name, bot: s.Bot, botN: s.BotN, ready: true}
		}
	}
	i := t.claim(c, h.nameClaims())
	if i < 0 {
		c.fail(env.ID, protocol.ErrNotInSave, errNotInSave.Msg())
		return
	}
	h.tables = append(h.tables, t)
	h.seatLoaded(c, t, i)
}

// joinLoaded seats a player of a saved game at its open table. On a
// dedicated server a caller with no seat there gets missing: the answer
// to an id that is not there, as the lobby hides the table from them
// (GR-90).
func (h *Hub) joinLoaded(c *Client, env protocol.Envelope, id string, missing func()) {
	i := slices.IndexFunc(h.tables, func(t *table) bool { return t.loaded != nil && t.loaded.Game == id })
	t := h.tables[i]
	if !h.nameClaims() && t.claim(c, false) < 0 {
		missing()
		return
	}
	if missing := lacks(c.sets, t.sets); missing != "" {
		c.fail(env.ID, protocol.ErrMissingSets, errMissingSets.Msg(engine.Str("sets", missing)))
		return
	}
	seat := t.claim(c, h.nameClaims())
	if seat < 0 {
		c.fail(env.ID, protocol.ErrNotInSave, errNoSeatInSave.Msg())
		return
	}
	h.seatLoaded(c, t, seat)
}

func (h *Hub) seatLoaded(c *Client, t *table, i int) {
	t.seats[i].client, t.seats[i].ready = c, false
	t.seats[i].token = c.token // the seat now answers to this connection's token
	c.table = t
	h.tableChanged(t)
	h.lobbyChanged()
}

// claim finds the seat of a saved game that is c's: its token, or else,
// with byName, a free seat with c's nickname (Hub.nameClaims). A bot's
// seat is never anyone's, not even a player's called "Bot 1". -1: none.
func (t *table) claim(c *Client, byName bool) int {
	for i, s := range t.seats {
		if s.client == nil && s.bot == "" && s.token != "" && s.token == c.token {
			return i
		}
	}
	if !byName {
		return -1
	}
	for i, s := range t.seats {
		if s.client == nil && s.bot == "" && s.name == c.name {
			return i
		}
	}
	return -1
}

// botsAllowed checks a save's bots against the levels this server
// allows (ADR 033, Decision 17.1): loading seats them, as a host would.
// Else it gives the refusal.
func (h *Hub) botsAllowed(seats []store.Seat) (engine.Key, bool) {
	for _, s := range seats {
		switch {
		case s.Bot == "":
		case len(h.bots) == 0:
			return errBotsOff, false
		case !slices.Contains(h.bots, s.Bot):
			return errBotLevel, false
		}
	}
	return engine.Key{}, true
}

// resumeLoaded starts a room from a save instead of a new game. The
// room lets go of the save at once, as of a restart file (GR-47).
func (r *Room) resumeLoaded() {
	f := r.loaded
	r.loaded = nil
	g, err := engine.Load(f.State, r.setup.Sets...)
	if err != nil {
		log.Printf("server: load %s: %v", f.Game, err)
		r.stopped = true
		return
	}
	r.game, r.step, r.steps, r.path = g, f.Step, f.Steps, f.Record
	r.setBase() // a loaded game is a new base: no rollback behind it
	r.resetMemory()
	if r.rc.records != "" && f.Record != "" {
		r.appendRecord(f.Record)
	}
	r.crashKeep(true) // the save goes; a crash from now on keeps the game (GR-27)
	if err := os.Remove(store.SavePath(r.rc.saves, f.Game)); err != nil {
		log.Printf("server: save %s: %v", f.Game, err)
	}
	if r.hub != nil {
		r.hub.post(hubRequest{run: func(h *Hub) {
			if h.dropSave(f.Game) {
				h.lobbyChanged()
			}
		}})
	}
	r.after(nil, false)
}
