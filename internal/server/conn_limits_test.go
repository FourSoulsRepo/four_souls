package server

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
)

// Connection hygiene (35.3): each test turns a 35.1 probe into a check.

// rawSocket opens a WebSocket by hand, so a test can send any frame and
// read the bytes the server sends back.
func rawSocket(t *testing.T, addr string) (net.Conn, *bufio.Reader) {
	t.Helper()
	c, err := dialTCP(t, addr)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = c.Close() }) //nolint:errcheck // test
	if _, err = fmt.Fprintf(c, "GET /ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n"); err != nil {
		t.Fatal(err)
	}
	br := bufio.NewReader(c)
	res, err := http.ReadResponse(br, nil)
	if err != nil {
		t.Fatal(err)
	}
	_ = res.Body.Close() //nolint:errcheck // a 101 has no body
	if res.StatusCode != http.StatusSwitchingProtocols {
		t.Fatalf("upgrade: %s", res.Status)
	}
	return c, br
}

// dialTCP opens a TCP connection for the test.
func dialTCP(t *testing.T, addr string) (net.Conn, error) {
	t.Helper()
	var d net.Dialer
	return d.DialContext(t.Context(), "tcp", addr)
}

// maskedFrame is one client frame of the given opcode, with a zero mask.
func maskedFrame(op byte, payload []byte) []byte {
	b := []byte{0x80 | op}
	switch n := len(payload); {
	case n < 126:
		b = append(b, 0x80|byte(n))
	default:
		b = append(b, 0x80|126, byte(n>>8), byte(n&0xff)) //nolint:gosec // n < 1<<16 here
	}
	b = append(b, 0, 0, 0, 0)
	return append(b, payload...)
}

// closedWithin reports whether the server closes c within d: a read
// ends with EOF or a reset, not with the test's own timeout.
func closedWithin(t *testing.T, c net.Conn, br *bufio.Reader, d time.Duration) bool {
	t.Helper()
	if err := c.SetReadDeadline(time.Now().Add(d)); err != nil {
		t.Fatal(err)
	}
	_, err := io.Copy(io.Discard, br)
	var ne net.Error
	return !errors.As(err, &ne) || !ne.Timeout()
}

// TestSilentSocketClosed: a socket that never says anything is closed
// after the hello deadline (GR-04; probe H3, TestProbeIdleConns).
func TestSilentSocketClosed(t *testing.T) {
	old := helloWait
	helloWait = 200 * time.Millisecond
	t.Cleanup(func() { helloWait = old })
	h := startHub(t)
	srv := httptest.NewServer(Handler(h))
	defer srv.Close()
	c, br := rawSocket(t, strings.TrimPrefix(srv.URL, "http://"))
	if !closedWithin(t, c, br, 3*time.Second) {
		t.Error("a silent socket is still open 3 s after a 0.2 s hello deadline")
	}
}

// TestQuietPeerClosed: after its hello a peer that answers no ping is
// closed after readWait, two pings and a half (GR-04: a half-open peer).
// A peer that answers pings stays.
func TestQuietPeerClosed(t *testing.T) {
	old := pingEvery
	pingEvery = 100 * time.Millisecond
	t.Cleanup(func() { pingEvery = old })
	h := startHub(t)
	srv := httptest.NewServer(Handler(h))
	defer srv.Close()
	hello, err := protocol.Encode(protocol.TypeHello, 1, protocol.Hello{Protocol: protocol.Version, Name: "Quiet", Sets: []string{"b2"}})
	if err != nil {
		t.Fatal(err)
	}
	// The raw socket reads but never answers the server's pings.
	c, br := rawSocket(t, strings.TrimPrefix(srv.URL, "http://"))
	if _, err = c.Write(maskedFrame(websocket.TextMessage, hello)); err != nil {
		t.Fatal(err)
	}
	if !closedWithin(t, c, br, 3*time.Second) {
		t.Error("a peer that answers no ping is open 3 s after a 0.25 s read deadline")
	}
	// A gorilla client answers each ping while it reads.
	ws, resp, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(srv.URL, "http"), nil)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close() //nolint:errcheck // test
	defer ws.Close()      //nolint:errcheck // test
	if err = ws.WriteMessage(websocket.TextMessage, hello); err != nil {
		t.Fatal(err)
	}
	if err = ws.SetReadDeadline(time.Now().Add(time.Second)); err != nil {
		t.Fatal(err)
	}
	for {
		if _, _, err = ws.ReadMessage(); err != nil {
			break
		}
	}
	var ne net.Error
	if !errors.As(err, &ne) || !ne.Timeout() {
		t.Errorf("a peer that answers pings was closed within 1 s (4 read deadlines): %v", err)
	}
}

// TestFatHello: a hello or a create with more than MaxSets set codes is
// refused before the hub loops over them; a hello keeps only the sets
// the server knows (GR-03, GR-04; probes H3 and H8).
func TestFatHello(t *testing.T) {
	h := startHub(t)
	many := make([]string, protocol.MaxSets+1)
	for i := range many {
		many[i] = fmt.Sprintf("x%d", i)
	}
	p := &player{t: t, conn: newMemConn()}
	p.c = h.Connect(p.conn)
	p.say(protocol.TypeHello, protocol.Hello{Protocol: protocol.Version, Name: "Fat", Sets: many})
	if code := p.failure(); code != protocol.ErrBadMessage {
		t.Errorf("a hello with %d sets: %q, want %q", len(many), code, protocol.ErrBadMessage)
	}
	// At the cap it is a hello; the unknown codes are not kept.
	p.say(protocol.TypeHello, protocol.Hello{Protocol: protocol.Version, Name: "Fat", Sets: append([]string{"b2"}, many[:protocol.MaxSets-1]...)})
	p.next(protocol.TypeWelcome, nil)
	kept := make(chan []string, 1)
	h.send(hubRequest{run: func(*Hub) { kept <- p.c.sets }})
	if got := <-kept; len(got) != 1 || got[0] != "b2" {
		t.Errorf("the hello's sets kept: %q, want only b2", got)
	}
	ann, _ := arrive(t, h, "Ann", "")
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 2, Sets: many})
	if code := ann.failure(); code != protocol.ErrBadSetup {
		t.Errorf("a create with %d sets: %q, want %q", len(many), code, protocol.ErrBadSetup)
	}
}

// TestPingFlood: pings pay the message bucket, so a flood gets about one
// pong per paid ping, not one per ping (GR-05; probe H6).
func TestPingFlood(t *testing.T) {
	// The real bucket (EV-71, ADR 018 item 9): TestMain lifts it.
	oldRate, oldBurst := msgRate, msgBurst
	msgRate, msgBurst = 20, 50
	t.Cleanup(func() { msgRate, msgBurst = oldRate, oldBurst })
	h := startHub(t)
	srv := httptest.NewServer(Handler(h))
	defer srv.Close()
	c, br := rawSocket(t, strings.TrimPrefix(srv.URL, "http://"))
	ping := maskedFrame(websocket.PingMessage, make([]byte, 125))
	flood := make([]byte, 0, len(ping)*2000)
	for range 2000 {
		flood = append(flood, ping...)
	}
	go func() { _, _ = c.Write(flood) }() //nolint:errcheck // the server reads it slowly
	const window = time.Second
	if err := c.SetReadDeadline(time.Now().Add(window)); err != nil {
		t.Fatal(err)
	}
	got, _ := io.Copy(io.Discard, br) //nolint:errcheck // ends at the deadline
	pongs := got / int64(len(ping)-4) // a pong is the ping's frame, not masked
	// 50 at once, then 20 a second; twice the rate as slack for the
	// time the test takes to start reading.
	if most := int64(50 + 2*20*window.Seconds()); pongs > most {
		t.Errorf("2,000 pings got %d pongs in %v; the bucket allows about %d", pongs, window, most)
	}
	if pongs == 0 {
		t.Error("no pong at all: a ping within the bucket gets one")
	}
}

// TestHTTPIdleSocketClosed: a keep-alive socket with no next request is
// closed after httpIdle; a header over httpHeaders is refused (GR-09;
// probe H5).
func TestHTTPIdleSocketClosed(t *testing.T) {
	old := httpIdle
	httpIdle = 200 * time.Millisecond
	t.Cleanup(func() { httpIdle = old })
	h := startHub(t)
	mux := http.NewServeMux()
	mux.HandleFunc("/healthz", h.healthz)
	var lc net.ListenConfig
	ln, err := lc.Listen(t.Context(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	s := newHTTPServer(mux)
	go func() { _ = s.Serve(ln) }() //nolint:errcheck // ends with ErrServerClosed
	defer s.Close()                 //nolint:errcheck // test
	c, err := dialTCP(t, ln.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	defer c.Close() //nolint:errcheck // test
	if _, err = fmt.Fprintf(c, "GET /healthz HTTP/1.1\r\nHost: x\r\n\r\n"); err != nil {
		t.Fatal(err)
	}
	br := bufio.NewReader(c)
	res, err := http.ReadResponse(br, nil)
	if err != nil {
		t.Fatal(err)
	}
	_, _ = io.Copy(io.Discard, res.Body) //nolint:errcheck // test
	_ = res.Body.Close()                 //nolint:errcheck // test
	if !closedWithin(t, c, br, 3*time.Second) {
		t.Error("an idle keep-alive socket is open 3 s after a 0.2 s idle timeout")
	}
	big := fmt.Sprintf("GET /healthz HTTP/1.1\r\nHost: x\r\nX-Big: %s\r\n\r\n", strings.Repeat("a", 2*httpHeaders))
	c2, err := dialTCP(t, ln.Addr().String())
	if err != nil {
		t.Fatal(err)
	}
	defer c2.Close() //nolint:errcheck // test
	if _, err = io.WriteString(c2, big); err != nil {
		t.Fatal(err)
	}
	res, err = http.ReadResponse(bufio.NewReader(c2), nil)
	if err != nil {
		t.Fatal(err)
	}
	_ = res.Body.Close() //nolint:errcheck // test
	if res.StatusCode != http.StatusRequestHeaderFieldsTooLarge {
		t.Errorf("a %d KB header: status %d, want 431", 2*httpHeaders>>10, res.StatusCode)
	}
}

// TestRecordDownloadNotCut: the HTTP limits are no read or write
// timeout, so a download slower than httpIdle still ends whole (GR-09).
func TestRecordDownloadNotCut(t *testing.T) {
	old := httpIdle
	httpIdle = 100 * time.Millisecond
	t.Cleanup(func() { httpIdle = old })
	const parts = 5
	slow := http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		for range parts {
			_, _ = io.WriteString(w, "part\n")    //nolint:errcheck // test
			http.NewResponseController(w).Flush() //nolint:errcheck,gosec // test
			time.Sleep(httpIdle)
		}
	})
	srv := httptest.NewUnstartedServer(slow)
	srv.Config = newHTTPServer(slow)
	srv.Start()
	defer srv.Close()
	res, err := http.Get(srv.URL) //nolint:noctx // test
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close() //nolint:errcheck // test
	body, err := io.ReadAll(res.Body)
	if err != nil || strings.Count(string(body), "part") != parts {
		t.Errorf("a %v download got %q, %v", parts*httpIdle, body, err)
	}
}

// TestOrigins: the WebSocket takes the app's own origins and pages on
// this computer, and refuses another site's page (GR-10).
func TestOrigins(t *testing.T) {
	allowed := []string{
		"",                              // a Go client or tool
		"null",                          // a webview may send it for its own scheme
		"wails://wails",                 // the app on macOS and Linux
		"wails://wails.localhost:34115", // macOS with a dev asset server port
		"http://wails.localhost",        // the app on Windows
		"http://localhost:34115",        // wails dev
		"http://127.0.0.1:5199",         // the e2e build (e2e/playwright.config.ts)
		"http://[::1]:5173",             // Vite on IPv6 loopback
		"http://games.example.com",      // a page of this server's own host
	}
	for _, o := range allowed {
		if !allowedOrigin(originRequest(o)) {
			t.Errorf("origin %q refused", o)
		}
	}
	for _, o := range []string{"https://evil.example", "http://192.168.1.5:8000", "http://localhost.evil.example", "%zz"} {
		if allowedOrigin(originRequest(o)) {
			t.Errorf("origin %q allowed", o)
		}
	}
	h := startHub(t)
	srv := httptest.NewServer(Handler(h))
	defer srv.Close()
	ws, resp, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(srv.URL, "http"), http.Header{"Origin": {"https://evil.example"}})
	if resp != nil {
		_ = resp.Body.Close() //nolint:errcheck // test
	}
	if err == nil {
		_ = ws.Close() //nolint:errcheck // test
		t.Fatal("a page of another site connected")
	}
	if resp == nil || resp.StatusCode != http.StatusForbidden {
		t.Errorf("another site's page: %v, want 403", resp)
	}
}

// originRequest is a WebSocket request to games.example.com from origin.
func originRequest(origin string) *http.Request {
	req := httptest.NewRequestWithContext(context.Background(), http.MethodGet, "http://games.example.com/ws", http.NoBody)
	if origin != "" {
		req.Header.Set("Origin", origin)
	}
	return req
}

// TestConnCap: a connection over maxConns hears why and is closed; one
// that closes makes room (GR-04).
func TestConnCap(t *testing.T) {
	h := startHub(t)
	h.maxConns = 2
	srv := httptest.NewServer(Handler(h))
	defer srv.Close()
	url := "ws" + strings.TrimPrefix(srv.URL, "http")
	dial := func() *websocket.Conn {
		ws, resp, err := websocket.DefaultDialer.Dial(url, nil)
		if err != nil {
			t.Fatal(err)
		}
		_ = resp.Body.Close() //nolint:errcheck // test
		return ws
	}
	first, second := dial(), dial()
	defer second.Close() //nolint:errcheck // test
	third := dial()
	defer third.Close() //nolint:errcheck // test
	if err := third.SetReadDeadline(time.Now().Add(3 * time.Second)); err != nil {
		t.Fatal(err)
	}
	_, msg, err := third.ReadMessage()
	if err != nil {
		t.Fatalf("over the cap: no error message: %v", err)
	}
	env, err := protocol.Decode(msg)
	var e protocol.Error
	if err == nil {
		err = env.Unpack(&e)
	}
	if err != nil || env.Type != protocol.TypeError || e.Code != protocol.ErrServerFull || e.Text == nil || e.Text.Key != errConnsFull {
		t.Errorf("over the cap: %s %+v, %v; want %s with %s", env.Type, e, err, protocol.ErrServerFull, errConnsFull)
	}
	if _, _, err = third.ReadMessage(); !websocket.IsCloseError(err, websocket.CloseTryAgainLater) {
		t.Errorf("over the cap: %v, want close %d", err, websocket.CloseTryAgainLater)
	}
	_ = first.Close() //nolint:errcheck // test
	deadline := time.Now().Add(3 * time.Second)
	for h.conns.Load() > 1 {
		if time.Now().After(deadline) {
			t.Fatalf("%d connections counted after the others closed", h.conns.Load())
		}
		time.Sleep(10 * time.Millisecond)
	}
	fourth := dial()
	defer fourth.Close()                                           //nolint:errcheck // test
	fourth.SetReadDeadline(time.Now().Add(300 * time.Millisecond)) //nolint:errcheck,gosec // test
	if _, _, err = fourth.ReadMessage(); err == nil {
		t.Error("under the cap again, a connection was refused")
	}
}
