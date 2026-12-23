package server

import (
	"encoding/binary"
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
	engine "github.com/FourSoulsRepo/rules_engine"
)

// sendQueue is how many messages wait for a slow client before it is
// disconnected; it reconnects and resyncs (ADR 006). It holds what a
// client gets while one write may block (writeWait): in a 4-player game
// where the three others point all the time and a move comes every
// 0.3 s, 142 messages in 10 s at most (35.12). Each slot costs 24 bytes
// up front, so 160, not the old 256 (GR-51).
const sendQueue = 160

// writeWait bounds one write to a client.
const writeWait = 10 * time.Second

// batchBytes is how many bytes of queued messages one write sends at
// most. Each message is still its own frame; the writes are fewer (18.17).
const batchBytes = 64 << 10

// pingEvery is how often the server pings each connection, so a reverse
// proxy never sees an idle socket and drops it (19.148, ADR 017). Nginx
// drops one after 60 s by default. A var so tests can shorten it.
var pingEvery = 30 * time.Second

// A client's messages are paced by a token bucket per connection
// (EV-71): msgBurst at once, then msgRate a second. The app sends far
// fewer: a presence at most every 0.25 s, an intent or an explain per
// click, a resync after a refusal or a reconnect. A connection over the
// limit is read more slowly, so nothing it sent is lost; TCP slows its
// sender. Vars so tests can change them.
var (
	msgRate  = 20.0
	msgBurst = 50.0
)

// bucket is a token bucket: up to burst tokens, rate more a second.
type bucket struct {
	rate, burst, tokens float64
	last                time.Time
}

func newBucket(rate, burst float64, now time.Time) bucket {
	return bucket{rate: rate, burst: burst, tokens: burst, last: now}
}

// take spends a token and returns how long to wait before the message
// it pays for may go on: 0 while tokens are left. A wait leaves a debt
// that the time waited pays back.
func (b *bucket) take(now time.Time) time.Duration {
	b.tokens = min(b.burst, b.tokens+now.Sub(b.last).Seconds()*b.rate)
	b.last = now
	b.tokens--
	if b.tokens >= 0 {
		return 0
	}
	return time.Duration(-b.tokens / b.rate * float64(time.Second))
}

// helloWait is how long a new connection may stay silent: a socket that
// sends nothing in that time is closed (GR-04). The app says hello at
// once. A var so tests can shorten it.
var helloWait = 10 * time.Second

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
// puts its frames on the socket itself (appendFrame, flush), and pings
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
	deadline := time.Now().Add(writeWait)
	closing := websocket.FormatCloseMessage(websocket.CloseTryAgainLater, "server full")
	// The client may be gone; a failed write leaves nothing to do.
	_ = errors.Join( //nolint:errcheck // see above
		ws.SetWriteDeadline(deadline),
		ws.WriteMessage(websocket.TextMessage, msg),
		ws.WriteControl(websocket.CloseMessage, closing, deadline),
	)
}

// wsConn is a Conn over one WebSocket: a queue and a writer goroutine.
// The writer puts frames on the socket itself, in batches; pongs take the
// same lock so the two never interleave (18.17).
type wsConn struct {
	ws    *websocket.Conn
	conn  net.Conn // the socket under ws
	out   chan []byte
	once  sync.Once
	close chan struct{}
	local bool       // the peer is on this computer
	ip    netip.Addr // the client's address (clientIP)
	wmu   sync.Mutex
	// pingEvery is read once per connection, so a test may change the
	// package var between connections.
	pingEvery time.Duration
}

func serveWS(h *Hub, ws *websocket.Conn, ip netip.Addr) {
	c := &wsConn{ws: ws, conn: ws.UnderlyingConn(), out: make(chan []byte, sendQueue), close: make(chan struct{}), local: loopback(ws.RemoteAddr()), ip: ip, pingEvery: pingEvery}
	// A silent socket is closed after helloWait; once it speaks, each
	// message and pong gives it readWait more (GR-04). Errors of
	// SetReadDeadline show in the next read. The handlers run on this
	// goroutine, inside ReadMessage, so spoke needs no lock.
	_ = ws.SetReadDeadline(time.Now().Add(helloWait)) //nolint:errcheck // see above
	idle := readWait(c.pingEvery)
	spoke := false
	// Pings and pongs pay the same bucket as messages, so a ping flood
	// is read slowly and gets one pong per paid ping (GR-05).
	limit := newBucket(msgRate, msgBurst, time.Now())
	paced := false
	pace := func() bool {
		if d := limit.take(time.Now()); d > 0 {
			if !paced {
				paced = true // once per connection
				log.Printf("server: a client at %s sends over %g messages a second; its reads are paced (EV-71)", ws.RemoteAddr(), msgRate)
			}
			return c.wait(d)
		}
		return true
	}
	ws.SetPingHandler(func(data string) error {
		if !pace() {
			return net.ErrClosed
		}
		return c.pong(data)
	})
	ws.SetPongHandler(func(string) error {
		if !pace() {
			return net.ErrClosed
		}
		if !spoke {
			return nil // a pong is no hello
		}
		return ws.SetReadDeadline(time.Now().Add(idle))
	})
	go c.write()
	client := h.Connect(c)
	defer client.Leave()
	defer c.Close()
	ws.SetReadLimit(protocol.MaxClientMessage)
	for {
		typ, msg, err := ws.ReadMessage()
		if err != nil {
			if !websocket.IsCloseError(err, websocket.CloseNormalClosure, websocket.CloseGoingAway) {
				log.Printf("server: read from a client ended: %v", err) // 18.17: each close has a cause
			}
			return
		}
		if !pace() {
			return
		}
		spoke = true
		if err := ws.SetReadDeadline(time.Now().Add(idle)); err != nil {
			return
		}
		if typ == websocket.TextMessage {
			client.Receive(msg)
		}
	}
}

// wait waits d, or less when the connection closes; it reports whether
// the connection is still open.
func (c *wsConn) wait(d time.Duration) bool {
	t := time.NewTimer(d)
	defer t.Stop()
	select {
	case <-t.C:
		return true
	case <-c.close:
		return false
	}
}

// Send queues a message; a full queue means the client is too slow.
func (c *wsConn) Send(msg []byte) bool {
	select {
	case <-c.close:
		return false
	default:
	}
	select {
	case c.out <- msg:
		return true
	default:
		log.Printf("server: a client's send queue is full (%d messages); it is cut off", sendQueue)
		return false
	}
}

// Local reports whether the peer is on this computer.
func (c *wsConn) Local() bool { return c.local }

// IP is the client's address, as per-IP limits count it.
func (c *wsConn) IP() netip.Addr { return c.ip }

// loopback reports whether a is a loopback address.
func loopback(a net.Addr) bool {
	t, ok := a.(*net.TCPAddr)
	return ok && t.IP.IsLoopback()
}

// Close ends the connection once.
func (c *wsConn) Close() {
	c.once.Do(func() {
		close(c.close)
		_ = c.ws.Close() //nolint:errcheck // closing; nothing to do on failure
	})
}

// pong answers a ping. It takes the writer's lock, since both write to
// the socket.
func (c *wsConn) pong(data string) error {
	c.wmu.Lock()
	defer c.wmu.Unlock()
	return c.ws.WriteControl(websocket.PongMessage, []byte(data), time.Now().Add(writeWait))
}

// ping sends a ping control frame under the writer's lock.
func (c *wsConn) ping() error {
	c.wmu.Lock()
	defer c.wmu.Unlock()
	return c.ws.WriteControl(websocket.PingMessage, nil, time.Now().Add(writeWait))
}

// write sends the queued messages. It takes every message already queued,
// up to batchBytes, and sends them in one write. It also pings the client
// every pingEvery, so an idle connection keeps traffic (19.148).
func (c *wsConn) write() {
	var batch []byte
	ping := time.NewTicker(c.pingEvery)
	defer ping.Stop()
	for {
		select {
		case <-c.close:
			return
		case <-ping.C:
			if err := c.ping(); err != nil {
				select {
				case <-c.close: // closed meanwhile; nothing to report
				default:
					log.Printf("server: ping to a client failed: %v", err)
					c.Close()
				}
				return
			}
		case msg := <-c.out:
			batch = appendFrame(batch[:0], msg)
			batch = c.takeQueued(batch)
			if err := c.flush(batch); err != nil {
				c.Close()
				return
			}
		}
	}
}

// takeQueued appends the messages waiting in the queue to batch.
func (c *wsConn) takeQueued(batch []byte) []byte {
	for len(batch) < batchBytes {
		select {
		case msg := <-c.out:
			batch = appendFrame(batch, msg)
		default:
			return batch
		}
	}
	return batch
}

// flush writes the frames to the socket.
func (c *wsConn) flush(batch []byte) error {
	c.wmu.Lock()
	defer c.wmu.Unlock()
	if err := c.conn.SetWriteDeadline(time.Now().Add(writeWait)); err != nil {
		return err
	}
	_, err := c.conn.Write(batch)
	if err != nil {
		log.Printf("server: write to a client failed: %v", err)
	}
	return err
}

// appendFrame appends msg as one final text frame from the server, not
// masked (RFC 6455, section 5.2).
func appendFrame(b, msg []byte) []byte {
	b = append(b, 0x80|byte(websocket.TextMessage))
	switch n := len(msg); {
	case n < 126:
		b = append(b, byte(n))
	case n <= 0xffff:
		b = append(b, 126)
		b = binary.BigEndian.AppendUint16(b, uint16(n))
	default:
		b = append(b, 127)
		b = binary.BigEndian.AppendUint64(b, uint64(n))
	}
	return append(b, msg...)
}
