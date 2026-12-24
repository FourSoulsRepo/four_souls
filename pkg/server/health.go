package server

import "net/http"

// healthWait is how many hub seconds /healthz waits for the lobby.
const healthWait = 2

// healthz answers GET /healthz for Docker's healthcheck (8.19): 200
// while the lobby goroutine answers, 503 when it is stuck or stopped.
// It tells nothing about games, so anyone may ask.
func (h *Hub) healthz(w http.ResponseWriter, req *http.Request) {
	_, err := ask(req.Context(), h, healthWait, func(*Hub) struct{} { return struct{}{} })
	ok := err == nil
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	if !ok {
		http.Error(w, "lobby not answering", http.StatusServiceUnavailable)
		return
	}
	_, _ = w.Write([]byte("ok\n")) //nolint:errcheck // the client may be gone
}
