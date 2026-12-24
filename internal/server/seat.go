package server

import (
	"context"
	"encoding/json"
	"errors"
	"math/rand/v2"
	"net/http"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
)

// seatWait is how many hub seconds /seat waits for the lobby.
const seatWait = 2

// shuffleSeats puts a game's seats in a random order (Random seats),
// drawn from the game's seed.
func shuffleSeats(seats []roomSeat, seed uint64) {
	rng := rand.New(rand.NewPCG(seed, seed^0x5ea7)) //nolint:gosec // seating, not security
	rng.Shuffle(len(seats), func(i, j int) { seats[i], seats[j] = seats[j], seats[i] })
	if seats[0].bot == "" {
		return
	}
	// Seat 0 is the host's: a bot never sits there (ADR 033, Decision
	// 10.12; 19.205). It swaps with a human the same seed picks.
	var humans []int
	for i, s := range seats {
		if s.bot == "" {
			humans = append(humans, i)
		}
	}
	if len(humans) > 0 {
		h := humans[rng.IntN(len(humans))]
		seats[0], seats[h] = seats[h], seats[0]
	}
}

// seatInfo tells whether token holds a seat here: at a table, or in a
// game that has not finished. Run on the hub goroutine.
func (h *Hub) seatInfo(token string) protocol.SeatInfo {
	if t, _ := h.tableSeat(token); t != nil {
		return protocol.SeatInfo{Live: true, Game: t.id, Host: t.host}
	}
	for _, g := range h.games {
		if g.room.hasToken(token) && !g.room.over.Load() {
			return protocol.SeatInfo{Live: true, Game: g.info.ID, Host: g.info.Host, Started: true}
		}
	}
	return protocol.SeatInfo{}
}

// seat answers GET /seat?token=… with a SeatInfo (15.99). A restarted
// app asks before it offers Rejoin; any page may ask, as the app's
// frontend is a page of its own origin, so the answer allows any.
func (h *Hub) seat(w http.ResponseWriter, req *http.Request) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	token := req.URL.Query().Get("token")
	info := protocol.SeatInfo{}
	if validToken(token) {
		var ok bool
		if info, ok = askHub(h, w, req, seatWait, func(h *Hub) protocol.SeatInfo { return h.seatInfo(token) }); !ok {
			return
		}
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(info) //nolint:errcheck,errchkjson // the client may be gone
}

// askHub runs run on the hub goroutine and returns its answer. It waits
// at most wait hub seconds; else it answers 503 itself and returns
// false, as it does when the server stops or the client is gone.
func askHub[T any](h *Hub, w http.ResponseWriter, req *http.Request, wait int, run func(*Hub) T) (T, bool) {
	v, err := ask(req.Context(), h, wait, run)
	switch {
	case err == nil:
		return v, true
	case errors.Is(err, errHubStopped):
		http.Error(w, "server stopping", http.StatusServiceUnavailable)
	case req.Context().Err() != nil:
		// the client is gone: nobody reads an answer
	default:
		http.Error(w, "lobby not answering", http.StatusServiceUnavailable)
	}
	return v, false
}

// errHubStopped and errHubBusy say why ask got no answer.
var (
	errHubStopped = errors.New("server: the lobby stopped")
	errHubBusy    = errors.New("server: the lobby is not answering")
)

// ask runs run on the hub goroutine and returns its answer. It gives up
// after wait hub seconds (errHubBusy), when the hub stops
// (errHubStopped) or when ctx ends (its error), so a stalled hub never
// pins the caller (GR-19). Every caller outside the hub's own goroutines
// asks this way; never from the hub or a room goroutine.
func ask[T any](ctx context.Context, h *Hub, wait int, run func(*Hub) T) (T, error) {
	var none T
	reply := make(chan T, 1) // the hub never blocks on a caller that gave up
	timeout := time.NewTimer(time.Duration(wait) * h.rc.second)
	defer timeout.Stop()
	// A stopped hub's queue may still have room: select picks either
	// ready case, so done is looked at first, and again below (19.314).
	select {
	case <-h.done:
		return none, errHubStopped
	default:
	}
	select {
	case h.in <- hubRequest{run: func(h *Hub) { reply <- run(h) }}:
	case <-h.done:
		return none, errHubStopped
	case <-timeout.C:
		return none, errHubBusy
	case <-ctx.Done():
		return none, ctx.Err()
	}
	// The hub took it: it answers unless run panics (Hub.safely), or it
	// stops first.
	select {
	case v := <-reply:
		return v, nil
	case <-h.done:
		select {
		case v := <-reply: // it answered just before it stopped
			return v, nil
		default:
			return none, errHubStopped
		}
	case <-timeout.C:
		return none, errHubBusy
	case <-ctx.Done():
		return none, ctx.Err()
	}
}
