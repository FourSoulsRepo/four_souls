package wsconn

import (
	"bytes"
	"net"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/gorilla/websocket"
)

// TestAppendFrame checks the frame header of each length class (RFC 6455,
// section 5.2): a short text frame, a 16-bit and a 64-bit length.
func TestAppendFrame(t *testing.T) {
	cases := []struct {
		n      int
		header []byte
	}{
		{0, []byte{0x81, 0}},
		{125, []byte{0x81, 125}},
		{126, []byte{0x81, 126, 0, 126}},
		{65535, []byte{0x81, 126, 0xff, 0xff}},
		{65536, []byte{0x81, 127, 0, 0, 0, 0, 0, 1, 0, 0}},
	}
	for _, c := range cases {
		msg := bytes.Repeat([]byte{'x'}, c.n)
		got := appendFrame(nil, msg)
		want := append(append([]byte{}, c.header...), msg...)
		if !bytes.Equal(got, want) {
			t.Errorf("length %d: got % x, want the header % x and the payload", c.n, got[:min(len(got), len(c.header))], c.header)
		}
	}
}

// TestBucket: a bucket lets burst messages through at once, then one
// every 1/rate; an idle time refills it up to burst (EV-71).
func TestBucket(t *testing.T) {
	t0 := time.Unix(0, 0)
	b := newBucket(10, 3, t0)
	for i := range 3 {
		if d := b.take(t0); d != 0 {
			t.Fatalf("message %d of the burst waits %v", i+1, d)
		}
	}
	if d := b.take(t0); d != 100*time.Millisecond {
		t.Errorf("the 4th waits %v, want 100ms", d)
	}
	if d := b.take(t0.Add(100 * time.Millisecond)); d != 100*time.Millisecond {
		t.Errorf("the 5th waits %v, want 100ms after the 4th", d)
	}
	if d := b.take(t0.Add(time.Hour)); d != 0 {
		t.Errorf("after an hour: %v, want none", d)
	}
	if b.tokens != 2 {
		t.Errorf("%v tokens after an hour's refill and one message, want burst less one", b.tokens)
	}
}

// TestLoopback: only a TCP peer on a loopback address is local.
func TestLoopback(t *testing.T) {
	for _, c := range []struct {
		addr net.Addr
		want bool
	}{
		{&net.TCPAddr{IP: net.IPv4(127, 0, 0, 1)}, true},
		{&net.TCPAddr{IP: net.IPv6loopback}, true},
		{&net.TCPAddr{IP: net.IPv4(192, 168, 1, 5)}, false},
		{&net.UnixAddr{Name: "x"}, false},
	} {
		if got := loopback(c.addr); got != c.want {
			t.Errorf("%v: %v", c.addr, got)
		}
	}
}

// TestBucketDebt: a message over the limit leaves a debt; the next
// waits for it too, and a refill never goes past burst (EV-71).
func TestBucketDebt(t *testing.T) {
	t0 := time.Unix(0, 0)
	b := newBucket(4, 1, t0)
	if d := b.take(t0); d != 0 {
		t.Fatalf("the burst's one message waits %v", d)
	}
	if d := b.take(t0); d != 250*time.Millisecond {
		t.Errorf("the 2nd waits %v, want 1/rate = 250ms", d)
	}
	if d := b.take(t0); d != 500*time.Millisecond {
		t.Errorf("the 3rd, with no time passed, waits %v, want 500ms", d)
	}
	if d := b.take(t0.Add(time.Minute)); d != 0 || b.tokens != 0 {
		t.Errorf("after a minute: wait %v, %v tokens; want none and burst less one", d, b.tokens)
	}
}

// TestTakeQueued: one write takes every queued message, each its own
// frame, and stops once the batch reaches batchBytes (18.17).
func TestTakeQueued(t *testing.T) {
	c := &conn{out: make(chan []byte, 8)}
	for _, m := range []string{"a", "bb", "ccc"} {
		c.out <- []byte(m)
	}
	got := c.takeQueued(appendFrame(nil, []byte("first")))
	var want []byte
	for _, m := range []string{"first", "a", "bb", "ccc"} {
		want = appendFrame(want, []byte(m))
	}
	if !bytes.Equal(got, want) || len(c.out) != 0 {
		t.Fatalf("batch % x, %d left; want four frames and none left", got, len(c.out))
	}

	// A batch takes one more message while it is below batchBytes. Two
	// frames of just under half stay below it: a third goes too. Two of
	// half and their headers reach it: the third waits.
	for _, c2 := range []struct{ size, frames int }{{batchBytes/2 - 10, 3}, {batchBytes / 2, 2}} {
		big := bytes.Repeat([]byte{'x'}, c2.size)
		for range 4 {
			c.out <- big
		}
		got = c.takeQueued(nil)
		frame := len(appendFrame(nil, big))
		if len(got) != c2.frames*frame || len(c.out) != 4-c2.frames {
			t.Errorf("messages of %d bytes: a batch of %d bytes, %d left; want %d frames", c2.size, len(got), len(c.out), c2.frames)
		}
		for len(c.out) > 0 {
			<-c.out
		}
	}
}

// TestSendQueueFull: Send queues up to Queue messages; one more means
// the client is too slow; a closed connection takes none (ADR 006).
func TestSendQueueFull(t *testing.T) {
	c := &conn{out: make(chan []byte, 2), close: make(chan struct{})}
	if !c.Send([]byte("1")) || !c.Send([]byte("2")) {
		t.Fatal("a message within the queue was refused")
	}
	if c.Send([]byte("3")) {
		t.Error("a full queue took a third message")
	}
	<-c.out
	close(c.close)
	if c.Send([]byte("4")) {
		t.Error("a closed connection took a message")
	}
}

// peer records what Serve hands it.
type peer struct {
	mu   sync.Mutex
	got  []string
	conn Conn
	left chan struct{}
}

func (p *peer) Receive(msg []byte) {
	p.mu.Lock()
	defer p.mu.Unlock()
	p.got = append(p.got, string(msg))
}

func (p *peer) Leave() { close(p.left) }

func (p *peer) messages() []string {
	p.mu.Lock()
	defer p.mu.Unlock()
	return append([]string(nil), p.got...)
}

// options are quick limits for tests; each test changes what it checks.
func options() Options {
	return Options{
		Rate: 1e6, Burst: 1e6, Ping: time.Hour, Queue: 16,
		HelloWait: 5 * time.Second, ReadWait: 5 * time.Second,
		ReadLimit: 1 << 16, IP: netip.MustParseAddr("192.0.2.7"),
	}
}

// serve starts Serve behind a test server and dials it.
func serve(t *testing.T, o Options) (*websocket.Conn, *peer) {
	t.Helper()
	p := &peer{left: make(chan struct{})}
	conns := make(chan Conn, 1)
	upgrader := websocket.Upgrader{}
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		ws, err := upgrader.Upgrade(w, req, nil)
		if err != nil {
			return
		}
		Serve(ws, o, func(c Conn) Peer {
			p.conn = c
			conns <- c
			return p
		})
	}))
	t.Cleanup(srv.Close)
	ws, resp, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(srv.URL, "http"), nil)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()                //nolint:errcheck // test
	t.Cleanup(func() { _ = ws.Close() }) //nolint:errcheck // test
	select {
	case <-conns:
	case <-time.After(5 * time.Second):
		t.Fatal("connect was not called")
	}
	return ws, p
}

// left waits for the peer's Leave.
func left(t *testing.T, p *peer, within time.Duration) {
	t.Helper()
	select {
	case <-p.left:
	case <-time.After(within):
		t.Fatalf("no Leave within %v", within)
	}
}

// TestServe: the peer gets each text message in order, never a binary
// one; Send reaches the client in order; the Conn knows its address.
func TestServe(t *testing.T) {
	ws, p := serve(t, options())
	if !p.conn.Local() || p.conn.IP() != netip.MustParseAddr("192.0.2.7") {
		t.Errorf("Local %v, IP %v; want a local peer with Options.IP", p.conn.Local(), p.conn.IP())
	}
	for _, m := range []string{"one", "two"} {
		if err := ws.WriteMessage(websocket.TextMessage, []byte(m)); err != nil {
			t.Fatal(err)
		}
	}
	if err := ws.WriteMessage(websocket.BinaryMessage, []byte("bin")); err != nil {
		t.Fatal(err)
	}
	if err := ws.WriteMessage(websocket.TextMessage, []byte("three")); err != nil {
		t.Fatal(err)
	}
	for _, m := range []string{"a", "b", "c"} {
		if !p.conn.Send([]byte(m)) {
			t.Fatalf("Send %q refused", m)
		}
	}
	_ = ws.SetReadDeadline(time.Now().Add(5 * time.Second)) //nolint:errcheck // test
	for _, want := range []string{"a", "b", "c"} {
		typ, msg, err := ws.ReadMessage()
		if err != nil || typ != websocket.TextMessage || string(msg) != want {
			t.Fatalf("read %d %q %v; want the text %q", typ, msg, err, want)
		}
	}
	deadline := time.Now().Add(5 * time.Second)
	for len(p.messages()) < 3 && time.Now().Before(deadline) {
		time.Sleep(5 * time.Millisecond)
	}
	if got := strings.Join(p.messages(), " "); got != "one two three" {
		t.Errorf("the peer got %q, want the three text messages", got)
	}
	p.conn.Close()
	p.conn.Close() // a second Close does nothing
	left(t, p, 5*time.Second)
	if p.conn.Send([]byte("late")) {
		t.Error("a closed Conn took a message")
	}
}

// TestServeHelloWait: a socket that sends nothing is closed after
// HelloWait; the server's pongs to its pings do not count as a hello
// (GR-04).
func TestServeHelloWait(t *testing.T) {
	o := options()
	o.HelloWait, o.Ping = 150*time.Millisecond, 20*time.Millisecond
	ws, p := serve(t, o)
	go func() { // answers each ping with a pong, as a browser does
		for {
			if _, _, err := ws.ReadMessage(); err != nil {
				return
			}
		}
	}()
	start := time.Now()
	left(t, p, 5*time.Second)
	if took := time.Since(start); took < 100*time.Millisecond {
		t.Errorf("closed after %v, before HelloWait", took)
	}
}

// TestServeReadWait: after its first message, a connection that sends
// nothing more is closed after ReadWait (GR-04).
func TestServeReadWait(t *testing.T) {
	o := options()
	o.HelloWait, o.ReadWait = 5*time.Second, 150*time.Millisecond
	ws, p := serve(t, o)
	if err := ws.WriteMessage(websocket.TextMessage, []byte("hello")); err != nil {
		t.Fatal(err)
	}
	start := time.Now()
	left(t, p, 3*time.Second)
	if took := time.Since(start); took < 100*time.Millisecond {
		t.Errorf("closed after %v, before ReadWait", took)
	}
}

// TestServePong: the server answers a client's ping with a pong of the
// same data (GR-74: pong had no test).
func TestServePong(t *testing.T) {
	ws, _ := serve(t, options())
	pongs := make(chan string, 1)
	ws.SetPongHandler(func(data string) error {
		pongs <- data
		return nil
	})
	go func() {
		for {
			if _, _, err := ws.ReadMessage(); err != nil {
				return
			}
		}
	}()
	if err := ws.WriteControl(websocket.PingMessage, []byte("p1"), time.Now().Add(time.Second)); err != nil {
		t.Fatal(err)
	}
	select {
	case got := <-pongs:
		if got != "p1" {
			t.Errorf("pong %q, want p1", got)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("no pong")
	}
}

// TestServePaced: messages over the bucket are read more slowly, none
// lost (EV-71): 10 messages at burst 2 and 50 a second take 160 ms.
func TestServePaced(t *testing.T) {
	o := options()
	o.Rate, o.Burst = 50, 2
	ws, p := serve(t, o)
	start := time.Now()
	for range 10 {
		if err := ws.WriteMessage(websocket.TextMessage, []byte("m")); err != nil {
			t.Fatal(err)
		}
	}
	deadline := time.Now().Add(5 * time.Second)
	for len(p.messages()) < 10 && time.Now().Before(deadline) {
		time.Sleep(2 * time.Millisecond)
	}
	took := time.Since(start)
	if n := len(p.messages()); n != 10 {
		t.Fatalf("the peer got %d of 10", n)
	}
	if want := 8 * time.Second / 50; took < want-20*time.Millisecond {
		t.Errorf("10 messages took %v, want about %v", took, want)
	}
}

// TestServeReadLimit: a message over ReadLimit ends the connection.
func TestServeReadLimit(t *testing.T) {
	o := options()
	o.ReadLimit = 8
	ws, p := serve(t, o)
	if err := ws.WriteMessage(websocket.TextMessage, []byte("far too long")); err != nil {
		t.Fatal(err)
	}
	left(t, p, 5*time.Second)
	if got := p.messages(); len(got) != 0 {
		t.Errorf("the peer got %q", got)
	}
}

// TestFinishSendsTheQueue: every message queued before Finish reaches
// the client, then the connection closes. A refusal sent with Close was
// lost most of the time, so the app never knew why (step 37, FR-01).
func TestFinishSendsTheQueue(t *testing.T) {
	for i := range 50 {
		ws, p := serve(t, options())
		for _, m := range []string{"welcome", "refusal"} {
			if !p.conn.Send([]byte(m)) {
				t.Fatalf("run %d: Send(%q) refused", i, m)
			}
		}
		p.conn.Finish()
		p.conn.Finish() // a second one does nothing
		if p.conn.Send([]byte("late")) {
			t.Errorf("run %d: Send after Finish was taken", i)
		}
		for _, want := range []string{"welcome", "refusal"} {
			_, got, err := ws.ReadMessage()
			if err != nil || string(got) != want {
				t.Fatalf("run %d: read %q, %v; want %q", i, got, err, want)
			}
		}
		if _, got, err := ws.ReadMessage(); err == nil {
			t.Fatalf("run %d: read %q after the queue; want the close", i, got)
		}
		left(t, p, 5*time.Second)
	}
}
