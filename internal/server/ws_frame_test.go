package server

import (
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

// TestIdleConnectionGetsPings checks that the server pings a connection
// that sends and gets nothing, so a proxy keeps it open (19.148).
func TestIdleConnectionGetsPings(t *testing.T) {
	t.Parallel()
	h := startHubSet(t, func(h *Hub) { h.conn.pingEvery = 20 * time.Millisecond })
	srv := httptest.NewServer(Handler(h))
	defer srv.Close()
	url := "ws" + strings.TrimPrefix(srv.URL, "http")
	ws, resp, err := websocket.DefaultDialer.Dial(url, nil)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close() //nolint:errcheck // test
	defer ws.Close()      //nolint:errcheck // test
	pings := make(chan struct{}, 16)
	ws.SetPingHandler(func(string) error {
		select {
		case pings <- struct{}{}:
		default:
		}
		return nil
	})
	// Reading runs the ping handler; the client sends nothing.
	go func() {
		for {
			if _, _, rerr := ws.ReadMessage(); rerr != nil {
				return
			}
		}
	}()
	deadline := time.After(5 * time.Second)
	for range 3 {
		select {
		case <-pings:
		case <-deadline:
			t.Fatal("an idle connection got fewer than 3 pings")
		}
	}
}
