package server

import (
	"encoding/binary"
	"math"
	"net/http"
	"net/netip"
	"os"
	"slices"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Per-IP limits (35.8; owner answer 4 of step 35): connections, open
// lobby tables and password guesses count per client address.

// clientIP is the client address of r that per-IP limits count. It is
// the socket's peer address, unless behindProxy is on and the peer is a
// private, loopback or link-local address (the Docker network, or a
// proxy on this computer): then it is the last X-Forwarded-For entry,
// the one the proxy added. Caddy's reverse_proxy ignores a client's own
// X-Forwarded-For when no trusted_proxies are set, and sends the
// client's address. A public peer is never trusted, and neither is a
// default gateway of this computer (gateways): in a container, a player
// who comes straight to a published port through Docker's port proxy
// comes from the network's gateway, never from Caddy (GR-91). The zero
// Addr: no address known.
func clientIP(r *http.Request, behindProxy bool, gateways []netip.Addr) netip.Addr {
	peer, err := netip.ParseAddrPort(r.RemoteAddr)
	if err != nil {
		return netip.Addr{}
	}
	ip := peer.Addr().Unmap().WithZone("")
	if !behindProxy || !trustedPeer(ip) || slices.Contains(gateways, ip) {
		return ip
	}
	values := r.Header.Values("X-Forwarded-For")
	if len(values) == 0 {
		return ip
	}
	last := values[len(values)-1]
	if i := strings.LastIndexByte(last, ','); i >= 0 {
		last = last[i+1:]
	}
	fwd, err := netip.ParseAddr(strings.TrimSpace(last))
	if err != nil {
		return ip
	}
	return fwd.Unmap().WithZone("")
}

// trustedPeer reports whether a proxy at ip may name the client: only
// an address no stranger on the internet can have.
func trustedPeer(ip netip.Addr) bool {
	return ip.IsPrivate() || ip.IsLoopback() || ip.IsLinkLocalUnicast()
}

// routeFile is Linux's IPv4 routing table; other systems have none, and
// then no gateway is known.
const routeFile = "/proc/net/route"

// defaultGateways reads this computer's IPv4 default gateways from
// routeFile; none when it cannot be read (GR-91).
func defaultGateways() []netip.Addr {
	data, err := os.ReadFile(routeFile)
	if err != nil {
		return nil
	}
	return parseGateways(data)
}

// parseGateways picks the gateways of the default routes from the text
// of /proc/net/route: destination and mask 0, the gateway flag set. The
// gateway is hex, in the kernel's (little-endian) byte order.
func parseGateways(data []byte) []netip.Addr {
	var out []netip.Addr
	for line := range strings.Lines(string(data)) {
		f := strings.Fields(line)
		if len(f) < 8 || f[1] != "00000000" || f[7] != "00000000" {
			continue
		}
		flags, err := strconv.ParseUint(f[3], 16, 32)
		if err != nil || flags&0x2 == 0 { // RTF_GATEWAY
			continue
		}
		gw, err := strconv.ParseUint(f[2], 16, 32)
		if err != nil || gw == 0 {
			continue
		}
		var b [4]byte
		binary.LittleEndian.PutUint32(b[:], uint32(gw)) //nolint:gosec // parsed with bitSize 32
		ip := netip.AddrFrom4(b)
		if !slices.Contains(out, ip) {
			out = append(out, ip)
		}
	}
	return out
}

// ipKey is what per-IP limits count ip as: an IPv4 address, or the /64
// of an IPv6 one, since one home or VPS gets a whole /64. The zero Addr
// and loopback give the zero key: no per-IP limit. A client on this
// computer is the operator, the app's own host or a proxy without
// behind_proxy; the global caps still hold for it.
func ipKey(ip netip.Addr) netip.Addr {
	if !ip.IsValid() || ip.IsLoopback() {
		return netip.Addr{}
	}
	if ip.Is6() {
		p, err := ip.Prefix(64)
		if err == nil {
			return p.Addr()
		}
	}
	return ip
}

// ipCount counts open connections per key; any goroutine.
type ipCount struct {
	mu sync.Mutex
	n  map[netip.Addr]int
}

// add counts one more connection of key and returns the count now. The
// zero key is not counted: 0.
func (c *ipCount) add(key netip.Addr) int {
	if !key.IsValid() {
		return 0
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.n == nil {
		c.n = map[netip.Addr]int{}
	}
	c.n[key]++
	return c.n[key]
}

// done counts one connection of key less.
func (c *ipCount) done(key netip.Addr) {
	if !key.IsValid() {
		return
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.n[key]--; c.n[key] <= 0 {
		delete(c.n, key)
	}
}

// Password guesses (GR-06). Wrong passwords count per address and per
// table. The first guessFree failures cost nothing (typos); then each
// try waits guessDelay after the last failure; from guessLock failures
// on, guessLockFor. A key with no failure for guessForget starts over.
// The table's count stops only addresses that failed at that table
// before: a player who knows the password still joins at once, even
// while someone else guesses.
const (
	guessFree    = 5
	guessDelay   = 5 * time.Second
	guessLock    = 20
	guessLockFor = time.Minute
	guessForget  = 10 * time.Minute
)

// strikes are the failed guesses of one key.
type strikes struct {
	n    int
	last time.Time
}

// wait is how long a try must still wait at now.
func (s strikes) wait(now time.Time) time.Duration {
	switch {
	case s.n >= guessLock:
		return s.last.Add(guessLockFor).Sub(now)
	case s.n >= guessFree:
		return s.last.Add(guessDelay).Sub(now)
	}
	return 0
}

// guessAt is an address that failed at a table.
type guessAt struct {
	game string
	ip   netip.Addr
}

// guesses holds the failed password guesses; hub goroutine only.
type guesses struct {
	byIP    map[netip.Addr]strikes
	byTable map[string]strikes
	tried   map[guessAt]bool
}

// wait is how long key must wait before its next guess at game; 0: it
// may guess now. The zero key never waits.
func (g *guesses) wait(key netip.Addr, game string, now time.Time) time.Duration {
	if !key.IsValid() {
		return 0
	}
	d := g.byIP[key].wait(now)
	if g.tried[guessAt{game, key}] {
		d = max(d, g.byTable[game].wait(now))
	}
	return max(d, 0)
}

// fail counts a wrong guess of key at game.
func (g *guesses) fail(key netip.Addr, game string, now time.Time) {
	if !key.IsValid() {
		return
	}
	if g.byIP == nil {
		g.byIP, g.byTable, g.tried = map[netip.Addr]strikes{}, map[string]strikes{}, map[guessAt]bool{}
	}
	bump := func(s strikes) strikes {
		if now.Sub(s.last) >= guessForget {
			s.n = 0
		}
		return strikes{n: s.n + 1, last: now}
	}
	g.byIP[key] = bump(g.byIP[key])
	g.byTable[game] = bump(g.byTable[game])
	g.tried[guessAt{game, key}] = true
}

// forget drops the counts older than guessForget, and those of tables
// that are gone (open reports whether a table still is).
func (g *guesses) forget(now time.Time, open func(game string) bool) {
	for k, s := range g.byIP {
		if now.Sub(s.last) >= guessForget {
			delete(g.byIP, k)
		}
	}
	for k, s := range g.byTable {
		if now.Sub(s.last) >= guessForget || !open(k) {
			delete(g.byTable, k)
		}
	}
	for k := range g.tried {
		if _, ok := g.byTable[k.game]; !ok {
			delete(g.tried, k)
		}
	}
}

// seconds is d in whole seconds, rounded up, for a player to read.
func seconds(d time.Duration) int {
	return int(math.Ceil(d.Seconds()))
}
