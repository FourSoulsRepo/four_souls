// Package wsconn serves one client's WebSocket for the server: a send
// queue with a writer goroutine that batches frames, a token bucket on
// reads, the hello and read deadlines, pings and pongs (ADR 006, 18.17,
// EV-71, GR-04, GR-05). Who may connect (Origin, connection caps,
// per-IP counts) is the server's HTTP handler's job.
package wsconn

import (
	"encoding/binary"
	"log"
	"net"
	"net/netip"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

// WriteWait bounds one write to a client.
const WriteWait = 10 * time.Second

// batchBytes is how many bytes of queued messages one write sends at
// most. Each message is still its own frame; the writes are fewer (18.17).
const batchBytes = 64 << 10

// Options are one connection's limits; every one must be above 0.
type Options struct {
	// Rate and Burst pace the client's messages, pings and pongs: Burst
	// at once, then Rate a second (EV-71, GR-05). A client over the
	// limit is read more slowly, so nothing it sent is lost.
	Rate, Burst float64
	// Ping is how often the server pings the client, so a proxy never
	// sees an idle socket (19.148, ADR 017).
	Ping time.Duration
	// Queue is how many messages wait for a slow client before it is
	// cut off (Send).
	Queue int
	// HelloWait is how long a new connection may stay silent; ReadWait
	// how long it may send nothing after its first message (GR-04).
	HelloWait, ReadWait time.Duration
	// ReadLimit is the largest message the client may send.
	ReadLimit int64
	// IP is the client's address as the caller counts it (Conn.IP).
	IP netip.Addr
}

// Conn is the server's side of a connection.
type Conn interface {
	// Send queues a message; false: the connection is closed, or its
	// queue is full and the client too slow.
	Send(msg []byte) bool
	// Close ends the connection; more calls do nothing. Messages still
	// in the queue are lost.
	Close()
	// Finish sends what is queued, then closes; it does not wait. A
	// refusal goes this way, or the client never reads why (FR-01).
	Finish()
	// Local reports whether the peer is on this computer.
	Local() bool
	// IP is Options.IP.
	IP() netip.Addr
}

// Peer takes what the client sends: each text message, then one Leave
// when the connection ends.
type Peer interface {
	Receive(msg []byte)
	Leave()
}

// conn is a Conn over one WebSocket: a queue and a writer goroutine.
// The writer puts frames on the socket itself, in batches; pongs take the
// same lock so the two never interleave (18.17).
type conn struct {
	ws    *websocket.Conn
	conn  net.Conn // the socket under ws
	out   chan []byte
	once  sync.Once
	close chan struct{}
	// finish asks the writer to close once the queue is sent.
	finishOnce sync.Once
	finish     chan struct{}
	local      bool       // the peer is on this computer
	ip         netip.Addr // the client's address (Options.IP)
	wmu        sync.Mutex
	ping       time.Duration
}

// Serve runs the connection until it ends: connect gets its Conn once,
// and the Peer it returns gets the client's messages. Serve returns
// after the Peer's Leave.
func Serve(ws *websocket.Conn, o Options, connect func(Conn) Peer) {
	c := &conn{ws: ws, conn: ws.UnderlyingConn(), out: make(chan []byte, o.Queue), close: make(chan struct{}), finish: make(chan struct{}), local: loopback(ws.RemoteAddr()), ip: o.IP, ping: o.Ping}
	// A silent socket is closed after HelloWait; once it speaks, each
	// message and pong gives it ReadWait more (GR-04). Errors of
	// SetReadDeadline show in the next read. The handlers run on this
	// goroutine, inside ReadMessage, so spoke needs no lock.
	_ = ws.SetReadDeadline(time.Now().Add(o.HelloWait)) //nolint:errcheck // see above
	idle := o.ReadWait
	spoke := false
	// Pings and pongs pay the same bucket as messages, so a ping flood
	// is read slowly and gets one pong per paid ping (GR-05).
	limit := newBucket(o.Rate, o.Burst, time.Now())
	paced := false
	pace := func() bool {
		if d := limit.take(time.Now()); d > 0 {
			if !paced {
				paced = true // once per connection
				log.Printf("server: a client at %s sends over %g messages a second; its reads are paced (EV-71)", ws.RemoteAddr(), o.Rate)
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
	peer := connect(c)
	defer peer.Leave()
	defer c.Close()
	ws.SetReadLimit(o.ReadLimit)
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
			peer.Receive(msg)
		}
	}
}

// wait waits d, or less when the connection closes; it reports whether
// the connection is still open.
func (c *conn) wait(d time.Duration) bool {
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
func (c *conn) Send(msg []byte) bool {
	select {
	case <-c.close:
		return false
	case <-c.finish:
		return false
	default:
	}
	select {
	case c.out <- msg:
		return true
	default:
		log.Printf("server: a client's send queue is full (%d messages); it is cut off", cap(c.out))
		return false
	}
}

// Local reports whether the peer is on this computer.
func (c *conn) Local() bool { return c.local }

// IP is the client's address, as per-IP limits count it.
func (c *conn) IP() netip.Addr { return c.ip }

// loopback reports whether a is a loopback address.
func loopback(a net.Addr) bool {
	t, ok := a.(*net.TCPAddr)
	return ok && t.IP.IsLoopback()
}

// Close ends the connection once.
func (c *conn) Close() {
	c.once.Do(func() {
		close(c.close)
		_ = c.ws.Close() //nolint:errcheck // closing; nothing to do on failure
	})
}

// Finish lets the writer send what is queued and then close.
func (c *conn) Finish() {
	c.finishOnce.Do(func() { close(c.finish) })
}

// pong answers a ping. It takes the writer's lock, since both write to
// the socket.
func (c *conn) pong(data string) error {
	c.wmu.Lock()
	defer c.wmu.Unlock()
	return c.ws.WriteControl(websocket.PongMessage, []byte(data), time.Now().Add(WriteWait))
}

// sendPing sends a ping control frame under the writer's lock.
func (c *conn) sendPing() error {
	c.wmu.Lock()
	defer c.wmu.Unlock()
	return c.ws.WriteControl(websocket.PingMessage, nil, time.Now().Add(WriteWait))
}

// write sends the queued messages. It takes every message already queued,
// up to batchBytes, and sends them in one write. It also pings the client
// every Options.Ping, so an idle connection keeps traffic (19.148).
func (c *conn) write() {
	var batch []byte
	ping := time.NewTicker(c.ping)
	defer ping.Stop()
	for {
		select {
		case <-c.close:
			return
		case <-c.finish:
			for batch = c.takeQueued(batch[:0]); len(batch) > 0; batch = c.takeQueued(batch[:0]) {
				if err := c.flush(batch); err != nil {
					break
				}
			}
			c.Close()
			return
		case <-ping.C:
			if err := c.sendPing(); err != nil {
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
func (c *conn) takeQueued(batch []byte) []byte {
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
func (c *conn) flush(batch []byte) error {
	c.wmu.Lock()
	defer c.wmu.Unlock()
	if err := c.conn.SetWriteDeadline(time.Now().Add(WriteWait)); err != nil {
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
