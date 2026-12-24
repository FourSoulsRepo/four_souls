package server

import (
	"cmp"
	"log"
	"os"
	"slices"
	"strings"
	"time"

	"github.com/FourSoulsRepo/server/internal/store"
)

// The save limits of a dedicated server (owner answer 5 of step 35;
// GR-34). Anyone may make saves there, so they are bounded: by
// Config.SaveDays (config.DefaultSaveDays) and by this.
const (
	// savesPerToken is the most saves one player token holds a seat in.
	// A new save over it deletes that token's oldest.
	savesPerToken = 10
)

// The save index is the lobby's rows of the readable saves on disk,
// sorted by id (h.savedGames). The hub reads the folder once, when it
// starts (indexSaves); then it changes the index as a room saves, a
// room goes on from a save, a save goes or turns out bad. A list never
// reads a file (GR-34). Only the hub goroutine touches it.

// indexSaves reads the saves folder into the index, then applies the
// save limits.
func (h *Hub) indexSaves() {
	h.savedGames = listSaves(h.rc.saves)
	h.pruneSaves()
	h.capTotal("") // the cap may be lower than at the last run
}

func byID(s listedSave, id string) int { return strings.Compare(s.info.ID, id) }

// putSave adds a save a room just wrote, or replaces the one of its id
// (a loaded game saved again). Then the token cap holds for its players.
func (h *Hub) putSave(s listedSave) {
	if i, ok := slices.BinarySearchFunc(h.savedGames, s.info.ID, byID); ok {
		h.savedGames[i] = s
	} else {
		h.savedGames = slices.Insert(h.savedGames, i, s)
	}
	h.capSaves(s)
	h.capTotal(s.info.ID)
}

// dropSave takes a save off the index: its file is gone, bad, or a game
// goes on from it. It reports whether the index had it.
func (h *Hub) dropSave(id string) bool {
	i, ok := slices.BinarySearchFunc(h.savedGames, id, byID)
	if ok {
		h.savedGames = slices.Delete(h.savedGames, i, i+1)
	}
	return ok
}

// saveLimits reports whether the save limits hold here: on a dedicated
// server. On the app's host only its own player saves (N-17); those
// saves are theirs to keep (owner answer 20 of step 35: noLimits).
func (h *Hub) saveLimits() bool { return !h.hostOnly && !h.noLimits && h.rc.saves != "" }

// saveInUse reports whether a table here continues the save, or a game
// goes on from it: a limit never deletes that one.
func (h *Hub) saveInUse(id string) bool {
	return slices.ContainsFunc(h.tables, func(t *table) bool { return t.loaded != nil && t.loaded.Game == id }) ||
		slices.ContainsFunc(h.games, func(g started) bool { return g.info.ID == id })
}

// capSaves keeps at most savesPerToken saves for each player of s, the
// newest save: a player over it loses their oldest save. A save shared
// by four players counts for each of them, and it goes when any of them
// is over the cap, for all four: else one player could keep any number
// of saves by sharing each with a second token. A save in use counts,
// but it stays, and so does s itself.
func (h *Hub) capSaves(s listedSave) {
	if !h.saveLimits() {
		return
	}
	for _, token := range s.tokens {
		held := 0              // every save of token, s and those in use too
		var spare []listedSave // the ones that may go
		for _, x := range h.savedGames {
			if !slices.Contains(x.tokens, token) {
				continue
			}
			held++
			if x.info.ID != s.info.ID && !h.saveInUse(x.info.ID) {
				spare = append(spare, x)
			}
		}
		slices.SortFunc(spare, func(a, b listedSave) int {
			return cmp.Or(a.saved.Compare(b.saved), strings.Compare(a.info.ID, b.info.ID))
		})
		for ; held > savesPerToken && len(spare) > 0; held-- {
			h.deleteSave(spare[0].info.ID, "its player has more than 10 saves")
			spare = spare[1:]
		}
	}
}

// capTotal keeps at most maxSaves saves on the server (GR-92, owner
// answer 22): over it, the oldest go first, as in capSaves. A save in
// use counts but stays, and so does keep, the newest save. 0: no cap.
func (h *Hub) capTotal(keep string) {
	if !h.saveLimits() || h.maxSaves <= 0 || len(h.savedGames) <= h.maxSaves {
		return
	}
	var spare []listedSave
	for _, x := range h.savedGames {
		if x.info.ID != keep && !h.saveInUse(x.info.ID) {
			spare = append(spare, x)
		}
	}
	slices.SortFunc(spare, func(a, b listedSave) int {
		return cmp.Or(a.saved.Compare(b.saved), strings.Compare(a.info.ID, b.info.ID))
	})
	for over := len(h.savedGames) - h.maxSaves; over > 0 && len(spare) > 0; over-- {
		h.deleteSave(spare[0].info.ID, "the server has more than the max_saves setting")
		spare = spare[1:]
	}
}

// pruneSaves deletes the saves older than saveDays (owner answer 5); 0
// keeps them. The hub runs it at the start and at every table check.
func (h *Hub) pruneSaves() {
	if !h.saveLimits() || h.saveDays <= 0 {
		return
	}
	cutoff := h.rc.now().Add(-time.Duration(h.saveDays) * 24 * time.Hour)
	var old []string
	for _, s := range h.savedGames {
		if s.saved.Before(cutoff) && !h.saveInUse(s.info.ID) {
			old = append(old, s.info.ID)
		}
	}
	for _, id := range old {
		h.deleteSave(id, "it is older than the save_days setting")
	}
	if len(old) > 0 {
		h.lobbyChanged()
	}
}

// deleteSave deletes a save's file and takes it off the index. Its
// record is no longer kept for it: the records' retention may prune it
// (recordsInUse).
func (h *Hub) deleteSave(id, why string) {
	if err := os.Remove(store.SavePath(h.rc.saves, id)); err != nil && !os.IsNotExist(err) {
		log.Printf("server: save %s: %v", id, err)
		return // still on disk: still listed
	}
	log.Printf("server: save %s deleted: %s", id, why)
	h.dropSave(id)
}
