package server

import (
	"errors"
	"log"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/server/wsconn"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// sendQueue is how many messages wait for a slow client before it is
// disconnected; it reconnects and resyncs (ADR 006). It holds what a
// client gets while one write may block (wsconn.WriteWait): in a 4-player game
// where the three others point all the time and a move comes every
// 0.3 s, 142 messages in 10 s at most (35.12). Each slot costs 24 bytes
// up front, so 160, not the old 256 (GR-51).
const sendQueue = 160

// connConfig is how the hub's WebSocket connections are paced and
// timed (Hub.conn). Tests change it per hub (GR-70).
type connConfig struct {
	// pingEvery is how often the server pings each connection, so a
	// reverse proxy never sees an idle socket and drops it (19.148, ADR
	// 017). Nginx drops one after 60 s by default.
	pingEvery time.Duration
	// A client's messages are paced by a token bucket per connection
	// (EV-71): msgBurst at once, then msgRate a second. The app sends
	// far fewer: a presence at most every 0.25 s, an intent or an
	// explain per click, a resync after a refusal or a reconnect. A
	// connection over the limit is read more slowly, so nothing it sent
	// is lost; TCP slows its sender.
	msgRate, msgBurst float64
	// helloWait is how long a new connection may stay silent: a socket
	// that sends nothing in that time is closed (GR-04). The app says
	// hello at once.
	helloWait time.Duration
}

// defaultConn is every new hub's connConfig. Only TestMain changes it,
// before any test runs.
var defaultConn = connConfig{pingEvery: 30 * time.Second, msgRate: 20, msgBurst: 50, helloWait: 10 * time.Second}

// readWait is how long a connection may send nothing after its first
// message. The server pings every pingEvery and a client answers each
// ping with a pong, so two missed pings mean the peer is gone (GR-04):
// 75 s by default, so a half-open peer no longer stays for minutes.
func readWait(pingEvery time.Duration) time.Duration { return 2*pingEvery + pingEvery/2 }

// Errors of the connection itself, before the hub sees it (GR-03,
// GR-04). The other keys are in keys.go.
var (
	errTooManySets = engine.NewKey("error.too_many_sets")
	errConnsFull   = engine.NewKey("error.server_conns")
	errIPConns     = engine.NewKey("error.ip_conns")
)

// upgrader keeps no write buffer per connection (GR-51): the writer
// puts its frames on the socket itself (wsconn), and pings
// and pongs build their own. Only a refused connection's one message
// takes a buffer, from the pool, and gives it back.
var upgrader = websocket.Upgrader{
	ReadBufferSize:  4096,
	WriteBufferPool: &sync.Pool{},
	CheckOrigin:     allowedOrigin,
}

// allowedOrigin reports whether a WebSocket's Origin may connect
// (GR-10). The app's pages and tools may; a web page on another site,
// open in the host's browser, may not drive the host's server as a
// local client. Allowed:
//   - no Origin: the Go clients and tools, which are not browsers;
//   - "null": a webview may send it for the app's own scheme (WebKitGTK
//     is not checked); a sandboxed frame sends it too;
//   - the Wails app: wails://wails on macOS and Linux,
//     http://wails.localhost on Windows, with a port in dev builds;
//   - a page on this computer: localhost, *.localhost or a loopback IP,
//     as wails dev, Vite and the e2e tests serve it;
//   - a page from this server's own host.
func allowedOrigin(req *http.Request) bool {
	origin := req.Header.Get("Origin")
	if origin == "" || origin == "null" {
		return true
	}
	u, err := url.Parse(origin)
	if err != nil {
		return false
	}
	host := u.Hostname()
	switch {
	case u.Scheme == "wails":
		return true
	case host == "localhost" || strings.HasSuffix(host, ".localhost"):
		return true
	case strings.EqualFold(u.Host, req.Host):
		return true
	}
	ip := net.ParseIP(host)
	return ip != nil && ip.IsLoopback()
}

// Handler serves the hub over WebSocket at any path it is mounted on.
// A connection over the hub's maxConns, or over maxIPConns from one
// address, is refused with an error message the app shows, then closed
// (GR-04; 35.8).
func Handler(h *Hub) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		ip := clientIP(req, h.behindProxy)
		key := ipKey(ip)
		n := h.conns.Add(1)
		defer h.conns.Add(-1)
		perIP := h.ipConns.add(key)
		defer h.ipConns.done(key)
		ws, err := upgrader.Upgrade(w, req, nil)
		if err != nil {
			return // the upgrader already answered with an error
		}
		if h.maxConns > 0 && n > int64(h.maxConns) {
			if !h.connsLogged.Swap(true) {
				log.Printf("server: %d connections, the max_conns cap: new ones are refused", h.maxConns)
			}
			refuseConn(ws, errConnsFull.Msg(engine.N("n", h.maxConns)))
			return
		}
		if h.maxIPConns > 0 && perIP > h.maxIPConns {
			if perIP == h.maxIPConns+1 { // once each time the address reaches the cap
				log.Printf("server: %s has %d connections, the ip_conns cap: new ones from it are refused", key, h.maxIPConns) //nolint:gosec // key is a parsed netip.Addr, no free text
			}
			refuseConn(ws, errIPConns.Msg(engine.N("n", h.maxIPConns)))
			return
		}
		h.connsLogged.Store(false)
		serveWS(h, ws, ip)
	})
}

// refuseConn tells a client over a connection cap why (m), and closes.
func refuseConn(ws *websocket.Conn, m engine.Msg) {
	defer func() { _ = ws.Close() }() //nolint:errcheck // closing; nothing to do on failure
	msg, err := protocol.Encode(protocol.TypeError, 0, protocol.Error{Code: protocol.ErrServerFull, Message: m.String(), Text: &m})
	if err != nil {
		return
	}
	deadline := time.Now().Add(wsconn.WriteWait)
	closing := websocket.FormatCloseMessage(websocket.CloseTryAgainLater, "server full")
	// The client may be gone; a failed write leaves nothing to do.
	_ = errors.Join( //nolint:errcheck // see above
		ws.SetWriteDeadline(deadline),
		ws.WriteMessage(websocket.TextMessage, msg),
		ws.WriteControl(websocket.CloseMessage, closing, deadline),
	)
}

// serveWS runs one client's connection with the server's limits; the
// hub gets its messages (wsconn).
func serveWS(h *Hub, ws *websocket.Conn, ip netip.Addr) {
	cc := h.conn
	o := wsconn.Options{
		Rate: cc.msgRate, Burst: cc.msgBurst, Ping: cc.pingEvery, Queue: sendQueue,
		HelloWait: cc.helloWait, ReadWait: readWait(cc.pingEvery),
		ReadLimit: protocol.MaxClientMessage, IP: ip,
	}
	wsconn.Serve(ws, o, func(c wsconn.Conn) wsconn.Peer { return h.Connect(c) })
}
