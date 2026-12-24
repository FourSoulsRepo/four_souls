package server

import (
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/server/store"
	"github.com/FourSoulsRepo/record"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// A server that stops keeps its tables and games in restart files; the
// next start brings them back and their players reconnect by token
// (N-20, ADR 019).

// restartWarning is how long the clients get to read the restarting
// message before their connections close.
const restartWarning = 300 * time.Millisecond

// crashKeepEvery is how often a running room writes its restart file
// while its game changes, so a crash, an OOM kill or a power loss
// loses at most about this much of it (GR-27, owner 2026-12-23).
const crashKeepEvery = time.Minute

// crashKeepKey is what a checkpoint held: a new one is written only
// when the game moved on since.
type crashKeepKey struct {
	playing bool // past bans and picks
	steps   int  // every step and rollback counts
}

// voteGrace is how many seconds a game kept over a restart takes no kick
// vote: its players are still reconnecting.
const voteGrace = 60

// lostFor is how long the players of a game that could not go on after
// a restart are told so when they reconnect.
const lostFor = 30 * time.Minute

// lostGame is a game that ended while its players were away: the new
// server could not go on with it, or it ran into an idle limit. They
// hear why when they come back (N-20).
type lostGame struct {
	notice protocol.Notice
	tokens []string // the players not told yet
	until  time.Time
}

// warnRestart tells every client the server restarts; the app then
// reconnects by itself (N-20).
func (h *Hub) warnRestart() {
	for _, c := range h.clients {
		if c.hello {
			c.send(protocol.TypeRestarting, 0, struct{}{})
		}
	}
}

// keepTables writes the lobby tables to restart files. A saved game's
// table is not kept: its save is still there to load (N-11).
func (h *Hub) keepTables() {
	for _, t := range h.tables {
		if t.loaded != nil {
			continue
		}
		f := &store.Restart{
			Save: store.Save{Game: t.id, Sets: t.sets, Options: t.opts},
			Kind: store.KindTable, N: t.n, Host: t.host, Password: t.password,
		}
		for _, s := range t.seats {
			f.Seats = append(f.Seats, store.Seat{Name: s.name, Token: s.token, Bot: s.bot, BotN: s.botN})
		}
		if err := store.WriteRestart(h.restart, f); err != nil {
			log.Printf("server: keep table %s: %v", t.id, err)
		}
	}
}

// restore brings back the tables and games of the restart files. Their
// seats wait for their players' tokens.
//
// A file whose restore panics, as an engine bug in Resume, is lost like
// one the engine refuses; the others still come back (34.3).
//
// A file it cannot read is lost at once: it becomes .lost, so it is
// logged once, not at every start, and its players hear of it when its
// seats can be read (GR-26). Its record is left as it is: the file
// cannot say where it stood.
func (h *Hub) restore() {
	files, bad := store.ReadRestarts(h.restart)
	for _, b := range bad {
		log.Printf("server: restart file %s: %v", filepath.Base(b.Path), b.Err)
		if b.File.Game == "" {
			b.File.Game = strings.TrimSuffix(filepath.Base(b.Path), store.RestartExt)
		}
		h.dropLost(b.Path, &b.File)
	}
	for _, f := range files {
		h.seq = max(h.seq, f.N)
		if h.safely(nil, "the restore of "+f.Game, func() { h.restoreFile(f) }) {
			h.safely(nil, "the loss of "+f.Game, func() { h.lose(f, errRestorePanic) })
		}
	}
}

// errRestorePanic is why a kept game whose restore panicked is lost; the
// panic itself is logged with its stack.
var errRestorePanic = errors.New("its restore panicked")

// resumeGame is engine.Resume; a test makes it panic (34.3).
var resumeGame = engine.Resume

func (h *Hub) restoreFile(f *store.Restart) {
	switch f.Kind {
	case store.KindTable:
		h.restoreTable(f)
	case store.KindSetup, store.KindGame:
		h.restoreRoom(f)
	default:
		h.lose(f, fmt.Errorf("a kind this server does not know: %q", f.Kind)) // GR-26
	}
}

func (h *Hub) restoreTable(f *store.Restart) {
	t := &table{n: f.N, id: f.Game, host: f.Host, sets: f.Sets, opts: f.Options, password: f.Password, seats: make([]tableSeat, len(f.Seats))}
	t.emptySince = f.Saved // the downtime counts (N-20)
	t.born = h.now()       // the unready limit starts again (GR-07)
	for i, s := range f.Seats {
		switch {
		case s.Bot == "":
			t.seats[i] = tableSeat{name: s.Name, token: s.Token}
		case slices.Contains(h.bots, s.Bot):
			t.seats[i] = tableSeat{name: s.Name, bot: s.Bot, botN: s.BotN, ready: true}
		default:
			// The server allows that level no more (-bots): the seat is free.
			log.Printf("server: table %s: a %s bot left; this server does not allow it", f.Game, s.Bot)
		}
	}
	h.tables = append(h.tables, t)
	if h.restart == "" {
		return
	}
	if err := os.Remove(store.RestartPath(h.restart, f.Game)); err != nil {
		log.Printf("server: restart file %s: %v", f.Game, err)
	}
}

func (h *Hub) restoreRoom(f *store.Restart) {
	var g *engine.Game
	if f.Kind == store.KindGame {
		var err error
		if g, err = resumeGame(f.State, f.Meaning, gameSets(f.Sets, f.Options)...); err != nil {
			h.lose(f, err)
			return
		}
	}
	seats := make([]roomSeat, len(f.Seats))
	for i, s := range f.Seats {
		// A game keeps its bots whatever -bots says now: the flag is for
		// seating new ones, and the game cannot go on without them. They
		// think again once the players are back (ADR 033, Decision 16.4).
		seats[i] = roomSeat{name: s.Name, token: s.Token, kicked: s.Kicked, dice: s.Dice, bot: s.Bot, botN: s.BotN}
	}
	setup := engineSetup(f.Seed, len(seats), f.Sets, f.Options)
	room, err := NewRoom(setup, f.Options, seats)
	if err != nil {
		h.lose(f, err) // e.g. a set this server lacks now (GR-26)
		return
	}
	h.setUpRoom(room, f.N, f.Game, f.Host, f.Sets)
	room.kept, room.path, room.born, room.game = f, f.Record, f.Started, g
	room.emptySince = f.Saved // the downtime counts toward the empty limit
	if g != nil && f.Engine != engine.Version {
		room.notice = protocol.NoticeEngine // the rules may have changed
	}
	h.run(room, gameInfo(f.Game, f.Host, len(seats), len(seats), f.Sets, f.Options))
}

// keep writes the room to a restart file instead of ending its record;
// a finished game is not kept.
//
// The record is stopped first, and the file names it only when that
// worked (GR-28). A file with no record mark says its record's last
// part is closed, and the next start appends to it as it is; so that
// file must never exist while the part is still open. In this order a
// failed Stop leaves a file with no record: the game goes on without
// one, and the record reads up to where it stopped. A kill between the
// two writes leaves the last crash checkpoint, whose mark cuts the
// record where that checkpoint's game stood (GR-27).
func (r *Room) keep() {
	if r.hub == nil || r.hub.restart == "" || r.over.Load() {
		return
	}
	recorded := false
	if r.rec != nil {
		err := r.rec.Stop()
		if err != nil {
			log.Printf("server: record %s: %v; the game goes on without it", r.path, err)
		}
		r.rec, recorded = nil, err == nil // no end line: the game goes on
	}
	f, err := r.restartFile()
	if err != nil {
		log.Printf("server: keep %s: %v", r.recInfo.game, err)
		return
	}
	if recorded {
		f.Record = r.path
	}
	if err := store.WriteRestart(r.hub.restart, f); err != nil {
		log.Printf("server: keep %s: %v", f.Game, err)
	}
}

// restartFile is what a restart file keeps of the room now. It names no
// record: the caller names one only when the file may append to it
// (GR-28).
func (r *Room) restartFile() (*store.Restart, error) {
	f := &store.Restart{
		Save: store.Save{Game: r.recInfo.game, Sets: r.recInfo.sets, Options: r.opts},
		N:    r.n, Host: r.host, Started: r.born, Seed: r.setup.Seed,
	}
	for _, s := range r.seats {
		f.Seats = append(f.Seats, store.Seat{Name: s.name, Token: s.token, Kicked: s.kicked, Dice: s.dice, Bot: s.bot, BotN: s.botN})
	}
	if r.game == nil {
		f.Kind = store.KindSetup
		return f, nil
	}
	state, err := r.game.Save()
	if err != nil {
		return nil, err //nolint:wrapcheck // the caller names the game
	}
	f.Kind, f.State, f.Meaning, f.Step, f.Steps = store.KindGame, state, engine.StateMeaning, r.step, r.steps
	if err := r.hist.Export(f); err != nil {
		log.Printf("server: keep %s: %v; its rollback history ends here", f.Game, err)
		f.Base, f.BaseStep, f.Live = nil, 0, nil
	}
	return f, nil
}

// crashKeep writes the room's restart file while it runs, so a crash
// keeps the game too (GR-27). It writes only when the game moved on
// since the last one, unless now. The record is flushed and synced
// first; the file holds where it stood, for the next start to cut it
// there. The file stays until the game ends cleanly (dropCrashKeep).
func (r *Room) crashKeep(now bool) {
	if r.crashKeepEvery <= 0 || r.over.Load() || r.stopped {
		return
	}
	key := crashKeepKey{playing: r.game != nil, steps: r.steps}
	if !now && r.crashKept && key == r.crashKeepKey {
		return
	}
	f, err := r.restartFile()
	if err != nil {
		log.Printf("server: checkpoint %s: %v", r.recInfo.game, err)
		return
	}
	if r.rec != nil { // a game with no working record goes on without one
		if mark, err := r.rec.Mark(); err == nil {
			f.Record, f.RecordMark = r.path, &mark
		} else {
			r.dropRecord(err) // GR-29
		}
	}
	if err := store.WriteRestart(r.hub.restart, f); err != nil {
		log.Printf("server: checkpoint %s: %v", f.Game, err)
		return
	}
	r.crashKept, r.crashKeepKey = true, key
}

// dropCrashKeep deletes the room's restart file at a clean end: a
// save, a finished game, a limit or the host's end (GR-27).
func (r *Room) dropCrashKeep() {
	if r.crashKeepEvery <= 0 {
		return
	}
	err := os.Remove(store.RestartPath(r.hub.restart, r.recInfo.game))
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		log.Printf("server: restart file %s: %v", r.recInfo.game, err)
	}
	r.crashKept = false
}

// cutRecord gives a record its end where a crash checkpoint left it
// (GR-27, GR-28): the steps after the mark belong to the game the crash
// lost. It reports whether the record can go on.
func cutRecord(f *store.Restart) bool {
	if f.RecordMark == nil {
		return true // stopped cleanly: its last part has its end
	}
	if err := record.Cut(f.Record, *f.RecordMark); err != nil {
		log.Printf("server: record %s: %v; the game goes on without it", f.Record, err)
		return false
	}
	return true
}

// resumeKept starts a room from its restart file; the hub has loaded its
// game. Bans and picks start over once every player is back; a game
// waits paused for them. The room lets go of the file at once: it holds
// the whole history, and nothing reads it later (GR-47).
func (r *Room) resumeKept() {
	f := r.kept
	r.kept = nil
	r.noticed = make([]bool, len(r.seats))
	if f.Kind == store.KindSetup {
		r.setupWait = true
		r.forgetKept()
		return
	}
	r.step, r.steps = f.Step, f.Steps
	r.restoreHistory(f)
	r.resetMemory() // no memory is kept over a restart (ADR 033, Decision 19.12)
	r.grace = time.Now().Add(voteGrace * r.second)
	if r.recDir != "" && f.Record != "" && cutRecord(f) {
		r.appendRecord(f.Record)
	}
	r.forgetKept()
	r.after(nil, false)
}

// lose ends a kept game the new server cannot go on with. Its record
// gets its end; the restart file stays for the operator as .lost. Its
// players get an apology when they come back.
func (h *Hub) lose(f *store.Restart, why error) {
	log.Printf("server: game %s cannot go on after the restart: %v", f.Game, why)
	// Only a running game has a record; a table or bans and picks none.
	if h.records != "" && f.Kind == store.KindGame && f.Record != "" && cutRecord(f) {
		now := time.Now().UTC()
		w, err := record.Append(f.Record, f.Steps, now)
		if err == nil {
			err = w.Close(record.End{Ended: now, Finished: false})
		}
		if err != nil {
			log.Printf("server: record %s: %v", f.Record, err)
		}
	}
	h.dropLost(store.RestartPath(h.restart, f.Game), f)
}

// dropLost renames a lost game's restart file at path to .lost, for the
// operator, and keeps the apology for its players (N-20, GR-26).
func (h *Hub) dropLost(path string, f *store.Restart) {
	if err := store.MarkLost(path); err != nil {
		log.Printf("server: restart file %s: %v", f.Game, err)
	}
	var tokens []string
	for _, s := range f.Seats {
		if s.Bot == "" && s.Token != "" { // a bot has no token and nobody to tell
			tokens = append(tokens, s.Token)
		}
	}
	h.remember(protocol.Notice{Kind: protocol.NoticeLost, Game: f.Game}, tokens)
}

// remember keeps a notice for the players of tokens until they come back.
func (h *Hub) remember(n protocol.Notice, tokens []string) {
	if len(tokens) > 0 {
		h.lost = append(h.lost, lostGame{notice: n, tokens: tokens, until: h.now().Add(lostFor)})
	}
}

// tellLost tells a returning player, once, why their game ended.
func (h *Hub) tellLost(c *Client) {
	h.forgetLost()
	for i := range h.lost {
		l := &h.lost[i]
		if j := slices.Index(l.tokens, c.token); j >= 0 {
			l.tokens = slices.Delete(l.tokens, j, j+1)
			c.send(protocol.TypeNotice, 0, l.notice)
		}
	}
}

// forgetLost drops the notices everyone heard or nobody came for.
func (h *Hub) forgetLost() {
	now := h.now()
	h.lost = slices.DeleteFunc(h.lost, func(l lostGame) bool { return now.After(l.until) || len(l.tokens) == 0 })
}

// tellEngine tells a returning player, once, that the game went on
// with a newer engine.
func (r *Room) tellEngine(c *Client) {
	if r.notice == "" || c.seat < 0 || r.noticed[c.seat] {
		return
	}
	r.noticed[c.seat] = true
	c.send(protocol.TypeNotice, 0, protocol.Notice{Kind: r.notice, Game: r.recInfo.game})
}

// forgetKept replaces the room's restart file once it runs again: a
// checkpoint at once, so a crash right after the start still brings
// the game back, with the record cut at its new part (GR-27).
func (r *Room) forgetKept() {
	r.crashKeep(true)
}

// everyoneBack: every seat has its player again; bots never leave.
func (r *Room) everyoneBack() bool {
	return !slices.ContainsFunc(r.seats, func(s roomSeat) bool { return s.client == nil && s.bot == "" })
}
