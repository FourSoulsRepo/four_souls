package server

import (
	"fmt"
	"sync/atomic"
	"testing"

	engine "github.com/FourSoulsRepo/rules_engine"
)

// countConn is a Conn that only counts what it is sent.
type countConn struct{ bytes atomic.Int64 }

func (c *countConn) Send(msg []byte) bool { c.bytes.Add(int64(len(msg))); return true }
func (c *countConn) Close()               {}
func (c *countConn) Finish()              {}

// BenchmarkListSaves is the lobby list with 200 saves in the folder
// (GR-34): the 35.1 probe took 28 ms and 26.6 MB a call. 35.7 on an
// M4, GOMAXPROCS=1: 16.9 to 20.6 ms and 13.5 MB before, after the
// numbers in its Done item.
func BenchmarkListSaves(b *testing.B) {
	dir := b.TempDir()
	for i := range 200 {
		writeSave(b, dir, fmt.Sprintf("g%d", i+1), engine.Version)
	}
	h := NewHub()
	h.rc.saves = dir
	benchIndex(h)
	b.ReportAllocs()
	for b.Loop() {
		if l := h.list(); len(l.Saves) != 200 {
			b.Fatalf("%d saves listed", len(l.Saves))
		}
	}
}

// lobbyBenchHub is a dedicated server's lobby of 100 open tables and
// 300 clients in the lobby (GR-35).
func lobbyBenchHub(b *testing.B) (*Hub, []*countConn) {
	b.Helper()
	h := NewHub()
	for i := range 100 {
		t := &table{n: i + 1, id: fmt.Sprintf("g%d", i+1), host: "Host", sets: []string{"b2"}, seats: make([]tableSeat, 4)}
		t.seats[0] = tableSeat{name: "Host", token: newToken()}
		h.tables = append(h.tables, t)
	}
	conns := make([]*countConn, 300)
	for i := range conns {
		conns[i] = &countConn{}
		h.clients = append(h.clients, &Client{hub: h, conn: conns[i], hello: true, name: "P", token: newToken(), seat: -1})
	}
	return h, conns
}

// BenchmarkLobbyChanged is one lobby broadcast: 100 tables to 300
// lobby clients (GR-35). The 35.1 probe: 38.6 µs and 60 KB per encode,
// once per client.
func BenchmarkLobbyChanged(b *testing.B) {
	for _, host := range []bool{false, true} {
		b.Run(fmt.Sprintf("app_host=%v", host), func(b *testing.B) {
			h, conns := lobbyBenchHub(b)
			h.hostOnly = host
			b.ReportAllocs()
			for b.Loop() {
				benchBroadcast(h)
			}
			var sent int64
			for _, c := range conns {
				sent += c.bytes.Load()
			}
			b.ReportMetric(float64(sent)/float64(b.N), "B_out/op")
		})
	}
}

// benchIndex builds the save index, as Run does at the start. Before
// 35.7 there was none: list read the folder.
func benchIndex(h *Hub) { h.indexSaves() }

// benchBroadcast is one lobby list to everyone: sendLobby, which
// lobbyChanged calls at most once per lobbyGap. Before 35.7 it was
// lobbyChanged itself, with no gap.
func benchBroadcast(h *Hub) { h.sendLobby() }
