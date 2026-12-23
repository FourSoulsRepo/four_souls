package server

import (
	"log"
	"mime"
	"net/http"
	"path/filepath"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/version"
	"github.com/FourSoulsRepo/record"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// recordInfo is what a room needs to start its record.
type recordInfo struct {
	game   string
	server string // the server's name (N-18)
	sets   []string
	cards  []record.Card
}

// apply applies an intent and appends it to the record (RP-01, RP-03),
// with the judge view after it (ADR 031).
func (r *Room) apply(in engine.Intent) ([]engine.Event, error) {
	r.beforeStep(in) // a whole-state sum before a possible rollback target (EV-15)
	st, err := r.game.Step(in)
	if err != nil {
		// A refused step changes nothing, but a panic may leave the
		// state half changed with the same Applied: build the view anew.
		r.dropView()
		r.engineFailed(err)
		return nil, err //nolint:wrapcheck // the engine's RuleError is checked by the caller
	}
	r.steps++
	r.keepLive(st)
	r.remember(st.Events) // a hard bot's memory sees every step (ADR 033, Decision 19.17)
	if r.rec != nil {
		view := protocol.ViewJSON(r.game.ViewFor(r.viewBase(), engine.Viewer{Kind: engine.ViewJudge})) // the base the broadcast reuses (EV-41)
		if err := r.rec.Step(st.Intent, st.Events, view, st.Checksum); err != nil {
			log.Printf("server: record %s: %v; recording stops", r.path, err)
			r.rec = nil
		}
	}
	return st.Events, nil
}

// openRecord starts the match record when the game starts (A-12).
func (r *Room) openRecord(s engine.Setup) {
	if r.recDir == "" {
		return
	}
	chars := make([]string, len(s.Characters))
	for i, c := range s.Characters {
		chars[i] = string(c)
	}
	banned := make([]string, len(s.Banned))
	for i, c := range s.Banned {
		banned[i] = string(c)
	}
	seats := make([]record.Seat, len(r.seats))
	for i, st := range r.seats {
		seats[i] = record.Seat{Seat: i, Name: st.name, Bot: st.bot, BotN: st.botN} // a bot's level and number (ADR 033, Decision 16.5)
	}
	v := version.Get()
	now := time.Now()
	// GiveCents is the game's own: the engine turns it off in a
	// challenge (R-BARTER-10, ADR 041, item 1.5).
	h := record.Header{
		App: v.App, Engine: v.Engine, Protocol: protocol.Version, Game: r.recInfo.game, Server: r.recInfo.server, Started: now.UTC(),
		Setup: record.Setup{Seed: s.Seed, Players: s.Players, Sets: r.recInfo.sets, BonusSouls: s.BonusSouls, Characters: chars, Banned: banned, DeckRatios: s.DeckRatios, RoomDeck: s.Rooms, Challenge: r.opts.Challenge, Difficulty: r.opts.Difficulty, Teams: s.Teams, GiveCents: r.game.Giving},
		Seats: seats, Cards: r.recInfo.cards, Rollback: r.opts.Rollback,
	}
	w, err := record.Create(r.path, h)
	if err != nil {
		log.Printf("server: no record for %s: %v", r.recInfo.game, err)
		return
	}
	r.rec = w
}

// closeRecord ends the record: finished when the game is over, with its
// winners; a lost challenge has none (ADR 028). Unfinished when the
// server stops first (RP-08).
func (r *Room) closeRecord(finished bool) {
	if r.rec == nil {
		return
	}
	end := record.End{Ended: time.Now().UTC(), Finished: finished}
	if finished {
		for _, w := range r.game.Winners {
			end.Winners = append(end.Winners, int(w))
		}
	}
	if err := r.rec.Close(end); err != nil {
		log.Printf("server: record %s: %v", r.path, err)
	}
	r.rec = nil
}

// recordPath names a game's record: started time, game ID and the
// seats' nicknames, cleaned for file systems (record.FileName).
func recordPath(dir, game string, seats []roomSeat, now time.Time) string {
	names := make([]string, len(seats))
	for i, s := range seats {
		names[i] = s.name
	}
	return filepath.Join(dir, record.FileName(now, game, names))
}

// recordWait is how many hub seconds /record waits for the lobby.
const recordWait = 2

// findGame is the room of the started game with this ID, or nil.
func (h *Hub) findGame(id string) *Room {
	for _, g := range h.games {
		if g.info.ID == id {
			return g.room
		}
	}
	return nil
}

// downloadRecord serves a finished game's record to one of its players
// (RP-05): GET /record?game=g1&token=….
func (h *Hub) downloadRecord(w http.ResponseWriter, req *http.Request) {
	game, token := req.URL.Query().Get("game"), req.URL.Query().Get("token")
	room, ok := askHub(h, w, req, recordWait, func(h *Hub) *Room { return h.findGame(game) })
	if !ok {
		return
	}
	switch {
	case room == nil:
		http.Error(w, "no such game", http.StatusNotFound)
	case !room.hasToken(token):
		http.Error(w, "only the game's players get its record", http.StatusForbidden)
	case !room.over.Load():
		http.Error(w, "the record is ready when the game is over (RP-05)", http.StatusConflict)
	default:
		w.Header().Set("Content-Type", "application/octet-stream")
		w.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": filepath.Base(room.path)}))
		http.ServeFile(w, req, room.path)
	}
}

// pruneLoop deletes old records now and every hour (RP-07).
func pruneLoop(done <-chan struct{}, dir string, days int) {
	prune := func() {
		if n, err := record.Prune(dir, days, time.Now()); err != nil {
			log.Printf("server: pruning records: %v", err)
		} else if n > 0 {
			log.Printf("server: deleted %d records older than %d days", n, days)
		}
	}
	prune()
	t := time.NewTicker(time.Hour)
	defer t.Stop()
	for {
		select {
		case <-done:
			return
		case <-t.C:
			prune()
		}
	}
}
