package server

import (
	"errors"
	"net"
	"slices"
	"testing"
)

// TestLocalAddressesNeverNil: the list is empty, not nil, so Wails sends
// [] and never null (19.248).
func TestLocalAddressesNeverNil(t *testing.T) {
	t.Parallel()
	if LocalAddresses() == nil {
		t.Error("LocalAddresses is nil")
	}
}

// TestLanAddresses: friends get up, non-loopback IPv4 addresses, not
// link-local ones; with none the list is empty, not nil (19.248).
func TestLanAddresses(t *testing.T) {
	t.Parallel()
	ipnet := func(s string) net.Addr { return &net.IPNet{IP: net.ParseIP(s), Mask: net.CIDRMask(24, 32)} }
	byName := map[string][]net.Addr{
		"lo0": {ipnet("127.0.0.1")},
		"en0": {ipnet("192.168.1.5"), ipnet("169.254.3.4"), &net.IPNet{IP: net.ParseIP("fe80::1"), Mask: net.CIDRMask(64, 128)}},
		"en1": {ipnet("10.0.0.7")}, // down
		"ts0": {ipnet("100.64.0.2")},
	}
	addrs := func(i *net.Interface) ([]net.Addr, error) {
		if i.Name == "bad" {
			return nil, errors.New("no addresses")
		}
		return byName[i.Name], nil
	}
	up := net.FlagUp
	all := []net.Interface{
		{Name: "lo0", Flags: up | net.FlagLoopback},
		{Name: "en0", Flags: up},
		{Name: "en1"},
		{Name: "bad", Flags: up},
		{Name: "ts0", Flags: up},
	}
	if got, want := lanAddresses(all, addrs), []string{"192.168.1.5", "100.64.0.2"}; !slices.Equal(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
	// Wi-Fi off: only loopback is up, or nothing at all.
	for _, ifaces := range [][]net.Interface{nil, all[:1], all[2:4]} {
		if got := lanAddresses(ifaces, addrs); got == nil || len(got) != 0 {
			t.Errorf("%v: got %#v, want an empty list", ifaces, got)
		}
	}
}
