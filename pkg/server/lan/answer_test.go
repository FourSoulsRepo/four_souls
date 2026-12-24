package lan

import (
	"encoding/json"
	"errors"
	"net"
	"net/netip"
	"slices"
	"testing"
	"time"
)

// read is one ReadFrom result of a fakeConn.
type read struct {
	from string // "ip:port"
	err  error
	data []byte // the packet; nil: a probe
}

// fakeConn plays reads in order, then ErrClosed; it keeps the writes.
type fakeConn struct {
	net.PacketConn
	reads  []read
	wrote  []string // the address of each answer
	onRead func()   // called before each read
}

func (c *fakeConn) ReadFrom(b []byte) (int, net.Addr, error) {
	if c.onRead != nil {
		c.onRead()
	}
	if len(c.reads) == 0 {
		return 0, nil, net.ErrClosed
	}
	r := c.reads[0]
	c.reads = c.reads[1:]
	if r.err != nil {
		return 0, nil, r.err
	}
	msg, err := json.Marshal(probe{Magic: magic, Kind: kindProbe})
	if err != nil {
		panic(err)
	}
	if r.data != nil {
		msg = r.data
	}
	return copy(b, msg), net.UDPAddrFromAddrPort(netip.MustParseAddrPort(r.from)), nil
}

func (c *fakeConn) WriteTo(_ []byte, to net.Addr) (int, error) {
	c.wrote = append(c.wrote, to.String())
	return 0, nil
}

func someGames() (Answer, bool) {
	return Answer{ID: "s1", Port: 4774, Games: []Game{{Host: "Ann", Seats: 2, Taken: 1}}}, true
}

// TestAnswersOnlyLANSources: a probe from a private, loopback,
// link-local or carrier-grade NAT (Tailscale) address is answered; one
// from a public address never is, so the host reflects nothing at a
// stranger (GR-12).
func TestAnswersOnlyLANSources(t *testing.T) {
	lan := []string{"192.168.1.5:1", "10.0.0.2:1", "172.16.3.4:1", "127.0.0.1:1", "169.254.1.1:1", "100.100.1.1:1", "[fd00::1]:1", "[fe80::1]:1", "[::ffff:192.168.1.5]:1"}
	public := []string{"8.8.8.8:1", "100.128.0.1:1", "[2001:db8::1]:1", "203.0.113.9:1"}
	var reads []read
	for _, a := range append(slices.Clone(lan), public...) {
		reads = append(reads, read{from: a})
	}
	c := &fakeConn{reads: reads}
	a := newAnswerer(c, someGames)
	clock := time.Unix(0, 0)
	a.now = func() time.Time { clock = clock.Add(time.Second); return clock } // no rate limit
	a.run()
	if len(c.wrote) != len(lan) {
		t.Fatalf("answered %v, want only the LAN sources %v", c.wrote, lan)
	}
}

// TestAnswerRate: probes faster than answerRate a second get no more
// than the burst; a second later the rate allows answerRate more (GR-12).
func TestAnswerRate(t *testing.T) {
	var reads []read
	for range 50 {
		reads = append(reads, read{from: "192.168.1.5:1"})
	}
	c := &fakeConn{reads: reads}
	a := newAnswerer(c, someGames)
	clock := time.Unix(100, 0)
	a.now = func() time.Time { return clock }
	n := 0
	c.onRead = func() {
		n++
		if n == 26 {
			clock = clock.Add(time.Second) // half the probes a second later
		}
	}
	a.run()
	if want := 2 * answerRate; len(c.wrote) != want {
		t.Errorf("%d answers to 50 probes in two instants a second apart, want %d", len(c.wrote), want)
	}
}

// TestReadErrorBackoff: read errors in a row wait longer each time, up
// to errorWaitMax; a good read starts over (GR-21).
func TestReadErrorBackoff(t *testing.T) {
	fail := read{err: errors.New("connection reset")}
	var reads []read
	for range 9 {
		reads = append(reads, fail)
	}
	reads = append(reads, read{from: "192.168.1.5:1"}, fail)
	c := &fakeConn{reads: reads}
	a := newAnswerer(c, someGames)
	var slept []time.Duration
	a.sleep = func(d time.Duration) { slept = append(slept, d) }
	a.run()
	ms := time.Millisecond
	want := []time.Duration{10 * ms, 20 * ms, 40 * ms, 80 * ms, 160 * ms, 320 * ms, 640 * ms, 1000 * ms, 1000 * ms, 10 * ms}
	if !slices.Equal(slept, want) {
		t.Errorf("waits %v, want %v", slept, want)
	}
	if len(c.wrote) != 1 {
		t.Errorf("answers %v, want the one good probe answered", c.wrote)
	}
}
