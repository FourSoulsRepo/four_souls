package lan

import (
	"encoding/json"
	"net"
	"strconv"
	"testing"
)

// packetSeeds are UDP packets: a probe, an answer, and broken ones.
func packetSeeds(f *testing.F) {
	f.Helper()
	f.Add([]byte(`{"magic":"four-souls","kind":"probe"}`))
	f.Add([]byte(`{"magic":"four-souls","kind":"games","id":"s1","protocol":3,"app":"1.0.0","port":4774,"games":[{"id":"g1","host":"Ann","seats":2,"taken":1,"locked":true}]}`))
	f.Add([]byte(`{"magic":"four-souls","kind":"games","port":0,"games":null}`))
	f.Add([]byte(`{"magic":"four-souls","kind":"games","port":65536}`))
	f.Add([]byte(`{"magic":"four-souls"`))
	f.Add([]byte{})
}

// FuzzProbe: the host answers a packet from a LAN address only when it
// is a probe (GR-12); no packet panics it (GR-73).
func FuzzProbe(f *testing.F) {
	packetSeeds(f)
	f.Fuzz(func(t *testing.T, data []byte) {
		c := &fakeConn{reads: []read{{from: "192.168.1.5:1", data: data}}}
		newAnswerer(c, someGames).run()
		var p probe
		isProbe := json.Unmarshal(data, &p) == nil && p.Magic == magic && p.Kind == kindProbe
		if answered := len(c.wrote) == 1; answered != isProbe {
			t.Fatalf("a probe %v, answered %v", isProbe, answered)
		}
	})
}

// answerConn reads one packet from one address, then is closed.
type answerConn struct {
	net.PacketConn
	data []byte
	from *net.UDPAddr
	done bool
}

func (c *answerConn) ReadFrom(b []byte) (int, net.Addr, error) {
	if c.done {
		return 0, nil, net.ErrClosed
	}
	c.done = true
	return copy(b, c.data), c.from, nil
}

// FuzzAnswer: a joining app keeps only answers with the magic, the
// games kind and a TCP port (UC-16); each one found has a joinable
// address and a games list, never null (19.248).
func FuzzAnswer(f *testing.F) {
	packetSeeds(f)
	f.Fuzz(func(t *testing.T, data []byte) {
		from := &net.UDPAddr{IP: net.IPv4(192, 168, 1, 7), Port: 9}
		found := collect(&answerConn{data: data, from: from})
		if len(found) > 1 {
			t.Fatalf("%d found from one packet", len(found))
		}
		for _, fd := range found {
			host, port, err := net.SplitHostPort(fd.Address)
			n, perr := strconv.Atoi(port)
			if err != nil || perr != nil || host != "192.168.1.7" || n < 1 || n > 65535 {
				t.Errorf("address %q: not the sender at a TCP port", fd.Address)
			}
			if fd.Games == nil {
				t.Error("games is null")
			}
		}
	})
}
