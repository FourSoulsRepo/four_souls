package server

import (
	"context"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"

	"github.com/FourSoulsRepo/server/protocol"
)

// Abuse limits (35.8): each test checks one limit of GR-06, GR-07,
// GR-11 and the per-IP caps of owner answer 4 of step 35.

// startAbuseHub runs a hub on a fake clock, checked every few
// milliseconds, with no idle limits; set changes it before it runs.
func startAbuseHub(t *testing.T, set func(*Hub)) (*Hub, *fakeClock) {
	t.Helper()
	clock := &fakeClock{t: time.Date(2026, 12, 23, 12, 0, 0, 0, time.UTC)}
	h := NewHub()
	h.rc.now, h.rc.limitTick = clock.Now, 5*time.Millisecond
	if set != nil {
		set(h)
	}
	ctx, cancel := context.WithCancel(context.Background())
	go h.Run(ctx)
	t.Cleanup(cancel)
	return h, clock
}

// ipMemConn is a memConn whose client has an address (ipConn).
type ipMemConn struct {
	*memConn
	ip netip.Addr
}

func (c ipMemConn) IP() netip.Addr { return c.ip }

// arriveFrom connects a player from address ip and says hello.
func arriveFrom(t *testing.T, h *Hub, name, ip string) *player {
	t.Helper()
	p := &player{t: t, conn: newMemConn()}
	p.c = h.Connect(ipMemConn{p.conn, netip.MustParseAddr(ip)})
	p.say(protocol.TypeHello, protocol.Hello{Protocol: protocol.Version, Name: name, Role: protocol.RolePlayer, Sets: []string{"b2"}})
	p.next(protocol.TypeWelcome, nil)
	return p
}

// TestClientIP: the address per-IP limits count (owner answer 4 of
// step 35): the socket's peer, unless behind_proxy is on and the peer
// is private, loopback or link-local; then the last X-Forwarded-For
// entry, the one the proxy added. A public peer is never trusted.
func TestClientIP(t *testing.T) {
	t.Parallel()
	cases := []struct {
		name, peer string
		xff        []string
		proxy      bool
		want       string
	}{
		{"no proxy: the peer", "203.0.113.7:5000", nil, false, "203.0.113.7"},
		{"no proxy: the header is ignored", "172.18.0.3:5000", []string{"198.51.100.1"}, false, "172.18.0.3"},
		{"proxy on the Docker network", "172.18.0.3:5000", []string{"198.51.100.1"}, true, "198.51.100.1"},
		{"proxy on this computer", "127.0.0.1:5000", []string{"198.51.100.1"}, true, "198.51.100.1"},
		{"proxy on IPv6 loopback", "[::1]:5000", []string{"2001:db8::5"}, true, "2001:db8::5"},
		{"link-local proxy", "[fe80::1%eth0]:5000", []string{"198.51.100.1"}, true, "198.51.100.1"},
		{"the last entry counts", "10.0.0.2:5000", []string{"1.2.3.4, 198.51.100.1"}, true, "198.51.100.1"},
		{"the last header counts", "10.0.0.2:5000", []string{"1.2.3.4", "198.51.100.1"}, true, "198.51.100.1"},
		{"spaces around the entry", "10.0.0.2:5000", []string{"1.2.3.4 ,  198.51.100.1 "}, true, "198.51.100.1"},
		{"a public peer is never trusted", "203.0.113.7:5000", []string{"198.51.100.1"}, true, "203.0.113.7"},
		{"no header: the peer", "172.18.0.3:5000", nil, true, "172.18.0.3"},
		{"a bad entry: the peer", "172.18.0.3:5000", []string{"1.2.3.4, unknown"}, true, "172.18.0.3"},
		{"an IPv4 entry in IPv6 form", "172.18.0.3:5000", []string{"::ffff:198.51.100.1"}, true, "198.51.100.1"},
		{"an IPv4 peer in IPv6 form", "[::ffff:203.0.113.7]:5000", nil, false, "203.0.113.7"},
		// Docker's port proxy brings a player of a published port from
		// the network's gateway: its header never counts (GR-91).
		{"the gateway is no proxy", "172.18.0.1:5000", []string{"198.51.100.1"}, true, "172.18.0.1"},
		{"the gateway in IPv6 form", "[::ffff:172.18.0.1]:5000", []string{"198.51.100.1"}, true, "172.18.0.1"},
	}
	gateways := []netip.Addr{netip.MustParseAddr("172.18.0.1")}
	for _, c := range cases {
		r := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/ws", nil)
		r.RemoteAddr = c.peer
		for _, v := range c.xff {
			r.Header.Add("X-Forwarded-For", v)
		}
		if got := clientIP(r, c.proxy, gateways); got != netip.MustParseAddr(c.want) {
			t.Errorf("%s: %v, want %s", c.name, got, c.want)
		}
	}
	r := httptest.NewRequestWithContext(t.Context(), http.MethodGet, "/ws", nil)
	r.RemoteAddr = "pipe"
	if got := clientIP(r, true, nil); got.IsValid() {
		t.Errorf("no address: %v, want none", got)
	}
}

// TestIPKey: IPv4 counts as itself, IPv6 by its /64; loopback and no
// address have no per-IP limit.
func TestIPKey(t *testing.T) {
	t.Parallel()
	for ip, want := range map[string]string{
		"198.51.100.1":          "198.51.100.1",
		"2001:db8:1:2:aaaa::1":  "2001:db8:1:2::",
		"2001:db8:1:2:bbbb::99": "2001:db8:1:2::",
	} {
		if got := ipKey(netip.MustParseAddr(ip)); got != netip.MustParseAddr(want) {
			t.Errorf("%s: %v, want %s", ip, got, want)
		}
	}
	for _, ip := range []netip.Addr{{}, netip.MustParseAddr("127.0.0.1"), netip.MustParseAddr("::1")} {
		if got := ipKey(ip); got.IsValid() {
			t.Errorf("%v: %v, want no key", ip, got)
		}
	}
}

// TestIPConnCap: behind a proxy, a third connection from one client
// address with ip_conns 2 hears why and is closed; another address
// still connects. Without behind_proxy the header counts for nothing,
// and the test's loopback clients have no per-IP cap.
func TestIPConnCap(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	h.maxIPConns, h.behindProxy = 2, true
	srv := httptest.NewServer(Handler(h))
	defer srv.Close()
	url := "ws" + strings.TrimPrefix(srv.URL, "http")
	dial := func(from string) *websocket.Conn {
		t.Helper()
		header := http.Header{}
		if from != "" {
			header.Set("X-Forwarded-For", from)
		}
		ws, resp, err := websocket.DefaultDialer.Dial(url, header)
		if err != nil {
			t.Fatal(err)
		}
		_ = resp.Body.Close()                //nolint:errcheck // test
		t.Cleanup(func() { _ = ws.Close() }) //nolint:errcheck // test
		return ws
	}
	refused := func(ws *websocket.Conn) bool {
		t.Helper()
		ws.SetReadDeadline(time.Now().Add(300 * time.Millisecond)) //nolint:errcheck,gosec // test
		_, msg, err := ws.ReadMessage()
		if err != nil {
			return false // nothing came: it waits for its hello
		}
		env, err := protocol.Decode(msg)
		var e protocol.Error
		if err == nil {
			err = env.Unpack(&e)
		}
		if err != nil || e.Code != protocol.ErrServerFull || e.Text == nil || e.Text.Key != errIPConns {
			t.Errorf("refusal %s %+v, %v; want %s with %s", env.Type, e, err, protocol.ErrServerFull, errIPConns)
		}
		return true
	}
	dial("198.51.100.1")
	dial("198.51.100.1")
	if !refused(dial("198.51.100.1")) {
		t.Error("a third connection from one address was let in")
	}
	if refused(dial("198.51.100.2")) {
		t.Error("another address was refused")
	}
	h2 := startHub(t)
	h2.maxIPConns = 2
	srv2 := httptest.NewServer(Handler(h2))
	defer srv2.Close()
	url = "ws" + strings.TrimPrefix(srv2.URL, "http")
	for i := range 4 {
		if refused(dial("198.51.100.1")) {
			t.Errorf("no behind_proxy, loopback: connection %d refused", i+1)
		}
	}
}

// TestIPTableCap: with ip_tables 3, a fourth lobby table from one
// address is refused, another address still opens one, and a closed
// table makes room (GR-07).
func TestIPTableCap(t *testing.T) {
	t.Parallel()
	h, _ := startAbuseHub(t, func(h *Hub) { h.maxIPTables = 3 })
	var hosts []*player
	for range 3 {
		p := arriveFrom(t, h, "Host", "198.51.100.1")
		p.say(protocol.TypeCreate, protocol.Create{Seats: 2})
		p.next(protocol.TypeTable, nil)
		hosts = append(hosts, p)
	}
	fourth := arriveFrom(t, h, "Host", "198.51.100.1")
	fourth.say(protocol.TypeCreate, protocol.Create{Seats: 2})
	if code, key := fourth.refusal(); code != protocol.ErrServerFull || key != errIPTables.String() {
		t.Fatalf("a fourth table from one address: %s %s, want %s %s", code, key, protocol.ErrServerFull, errIPTables)
	}
	other := arriveFrom(t, h, "Other", "198.51.100.2")
	other.say(protocol.TypeCreate, protocol.Create{Seats: 2})
	other.next(protocol.TypeTable, nil)
	hosts[0].say(protocol.TypeLeave, struct{}{}) // its table closes: nobody else sat
	hosts[0].next(protocol.TypeGames, nil)
	fourth.say(protocol.TypeCreate, protocol.Create{Seats: 2})
	fourth.next(protocol.TypeTable, nil)
}

// TestPasswordBackoff: wrong passwords from one address (GR-06): the
// first 5 are checked at once; then a try waits 5 s after the last
// failure; from 20 failures on, a minute. A player who knows the
// password still joins at once from another address; a fresh address
// gets its guess checked, then waits too, as the table is under attack.
// The numbers are the rule of 35.8 (iplimits.go guess* constants).
func TestPasswordBackoff(t *testing.T) {
	t.Parallel()
	h, clock := startAbuseHub(t, nil)
	host := arriveFrom(t, h, "Host", "198.51.100.9")
	host.say(protocol.TypeCreate, protocol.Create{Seats: 4, Password: "secret"})
	var tb protocol.Table
	host.next(protocol.TypeTable, &tb)
	guesser := arriveFrom(t, h, "Guess", "203.0.113.7")
	guess := func(p *player, password string) string {
		t.Helper()
		p.say(protocol.TypeJoin, protocol.Join{Game: tb.Game, Password: password})
		code, key := p.refusal()
		if code != protocol.ErrPassword {
			t.Fatalf("guess: %s %s, want %s", code, key, protocol.ErrPassword)
		}
		return key
	}
	for i := range 5 {
		if key := guess(guesser, "wrong"); key != errPasswordWrong.String() {
			t.Fatalf("guess %d: %s, want it checked", i+1, key)
		}
	}
	if key := guess(guesser, "wrong"); key != errPasswordWait.String() {
		t.Fatalf("guess 6 at once: %s, want %s", key, errPasswordWait)
	}
	for i := 6; i <= 20; i++ {
		clock.Add(5 * time.Second)
		if key := guess(guesser, "wrong"); key != errPasswordWrong.String() {
			t.Fatalf("guess %d 5 s later: %s, want it checked", i, key)
		}
	}
	clock.Add(30 * time.Second)
	if key := guess(guesser, "wrong"); key != errPasswordWait.String() {
		t.Fatalf("30 s after 20 failures: %s, want %s", key, errPasswordWait)
	}
	if key := guess(guesser, "secret"); key != errPasswordWait.String() {
		t.Fatalf("the right password during the lock: %s, want %s unchecked", key, errPasswordWait)
	}

	fresh := arriveFrom(t, h, "Fresh", "198.51.100.50")
	if key := guess(fresh, "wrong"); key != errPasswordWrong.String() {
		t.Fatalf("a fresh address's first guess: %s, want it checked", key)
	}
	if key := guess(fresh, "wrong"); key != errPasswordWait.String() {
		t.Fatalf("a fresh address again at a locked table: %s, want %s", key, errPasswordWait)
	}

	friend := arriveFrom(t, h, "Friend", "198.51.100.20")
	friend.say(protocol.TypeJoin, protocol.Join{Game: tb.Game, Password: "secret"})
	friend.next(protocol.TypeTable, nil)

	clock.Add(30 * time.Second) // a minute after the guesser's 20th failure
	if key := guess(guesser, "secret"); key != errPasswordWait.String() {
		t.Fatalf("the table's lock holds a minute after its last failure, the fresh one's: %s", key)
	}
	clock.Add(30 * time.Second) // a minute after the table's last failure
	guesser.say(protocol.TypeJoin, protocol.Join{Game: tb.Game, Password: "secret"})
	guesser.next(protocol.TypeTable, nil)
}

// TestUnreadyTableCloses: a lobby table whose game has not started
// closes 30 minutes after it opened; its players hear why and are back
// in the lobby. A game that started is not touched (GR-07).
func TestUnreadyTableCloses(t *testing.T) {
	t.Parallel()
	h, clock := startAbuseHub(t, func(h *Hub) { h.tableLimit = 30 * time.Minute })
	seatedTwo(t, h) // a game that runs
	ann := arriveFrom(t, h, "Ann", "198.51.100.1")
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 3})
	var tb protocol.Table
	ann.next(protocol.TypeTable, &tb)
	bo := arriveFrom(t, h, "Bo", "198.51.100.2")
	bo.say(protocol.TypeJoin, protocol.Join{Game: tb.Game})
	bo.next(protocol.TypeTable, nil)

	clock.Add(29 * time.Minute)
	time.Sleep(50 * time.Millisecond) // a few table checks
	if n := gamesLeft(t, h); n != 2 {
		t.Fatalf("%d games listed after 29 minutes, want the game and the table", n)
	}
	clock.Add(time.Minute)
	for _, p := range []*player{ann, bo} {
		var n protocol.Notice
		p.noticeAndLobby(&n)
		if n.Kind != protocol.NoticeIdle || n.Reason != protocol.IdleLobby || n.Game != tb.Game {
			t.Errorf("notice %+v, want %s %s for %s", n, protocol.NoticeIdle, protocol.IdleLobby, tb.Game)
		}
	}
	if n := gamesLeft(t, h); n != 1 {
		t.Errorf("%d games listed after 30 minutes, want the running game only", n)
	}
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 2}) // back in the lobby: may open one
	ann.next(protocol.TypeTable, nil)
}

// TestKickVoteWaitsAway: a kick vote opens only once the missing
// player has been away 30 s (GR-11; owner answer 6 of step 35), even
// in a game of two, where the one left would win the vote alone.
func TestKickVoteWaitsAway(t *testing.T) {
	t.Parallel()
	h, clock := startAbuseHub(t, nil)
	players, _ := seatedTwo(t, h)
	ann, bo := players[0], players[1]
	bo.c.Leave()
	ann.untilUpdate(func(u protocol.Update) bool { return u.Pause != nil })
	ann.say(protocol.TypeVote, protocol.Vote{Kick: true})
	if code, key := ann.refusal(); code != protocol.ErrBadMessage || key != errKickWait.String() {
		t.Fatalf("a kick at once: %s %s, want %s %s", code, key, protocol.ErrBadMessage, errKickWait)
	}
	clock.Add(29 * time.Second)
	ann.say(protocol.TypeVote, protocol.Vote{Kick: true})
	if _, key := ann.refusal(); key != errKickWait.String() {
		t.Fatalf("a kick after 29 s: %s, want %s", key, errKickWait)
	}
	clock.Add(time.Second)
	ann.say(protocol.TypeVote, protocol.Vote{Kick: true})
	u := ann.untilUpdate(func(u protocol.Update) bool { return u.Pause == nil })
	if !u.Seats[1].Kicked {
		t.Errorf("after 30 s away the vote did not kick: %+v", u.Seats)
	}
}

// TestParseGateways: the default routes' gateways of /proc/net/route,
// as a Docker container has them (172.18.0.1 is 010012AC in the
// kernel's byte order); a route that is not the default, or has no
// gateway, gives none (GR-91).
func TestParseGateways(t *testing.T) {
	t.Parallel()
	table := "Iface\tDestination\tGateway \tFlags\tRefCnt\tUse\tMetric\tMask\t\tMTU\tWindow\tIRTT\n" +
		"eth0\t00000000\t010012AC\t0003\t0\t0\t0\t00000000\t0\t0\t0\n" +
		"eth0\t000012AC\t00000000\t0001\t0\t0\t0\t0000FFFF\t0\t0\t0\n" +
		"eth1\t00000000\t00000000\t0001\t0\t0\t0\t00000000\t0\t0\t0\n" +
		"eth2\t00000000\t0100000A\t0003\t0\t0\t100\t00000000\t0\t0\t0\n"
	got := parseGateways([]byte(table))
	want := []netip.Addr{netip.MustParseAddr("172.18.0.1"), netip.MustParseAddr("10.0.0.1")}
	if !slices.Equal(got, want) {
		t.Errorf("gateways %v, want %v", got, want)
	}
	if got := parseGateways([]byte("garbage\n")); len(got) != 0 {
		t.Errorf("gateways of garbage: %v", got)
	}
}
