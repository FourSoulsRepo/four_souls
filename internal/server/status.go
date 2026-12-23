package server

import (
	"encoding/json"
	"net/http"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
)

// serverStatus counts the tables with a free seat; a started game is
// no table. Run on the hub goroutine; /status reads storeStatus's copy.
func (h *Hub) serverStatus() protocol.ServerStatus {
	st := protocol.ServerStatus{}
	for _, t := range h.tables {
		for _, s := range t.seats {
			if !s.taken() {
				st.Open++
				break
			}
		}
	}
	return st
}

// storeStatus keeps the status for /status: the hub calls it after
// every piece of work and before it sends a table or a list. It stores
// only a changed status.
func (h *Hub) storeStatus() {
	st := h.serverStatus()
	if old := h.statusNow.Load(); old == nil || *old != st {
		h.statusNow.Store(&st)
	}
}

// status answers GET /status with a ServerStatus (15.100). The Online
// screen asks every Recent server when it opens. It tells only what the
// lobby lists to anyone who connects, so any page may ask. It reads the
// hub's last status: a request never waits on the hub (GR-35).
func (h *Hub) status(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Access-Control-Allow-Origin", "*")
	select {
	case <-h.done:
		http.Error(w, "server stopping", http.StatusServiceUnavailable)
		return
	default:
	}
	st := protocol.ServerStatus{}
	if p := h.statusNow.Load(); p != nil {
		st = *p
	}
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(st) //nolint:errcheck,errchkjson // the client may be gone
}
