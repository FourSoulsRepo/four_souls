package server

import (
	"encoding/json"
	"net/http"
	"net/url"
	"strconv"
	"testing"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
)

// getSeat asks srv's /seat about token.
func getSeat(t *testing.T, srv *Server, token string) protocol.SeatInfo {
	t.Helper()
	resp, err := http.Get("http://" + srv.Addr() + "/seat?token=" + url.QueryEscape(token)) //nolint:noctx // test
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close() //nolint:errcheck // test
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status %d", resp.StatusCode)
	}
	if resp.Header.Get("Access-Control-Allow-Origin") != "*" {
		t.Errorf("no CORS header: %v", resp.Header)
	}
	var info protocol.SeatInfo
	if err := json.NewDecoder(resp.Body).Decode(&info); err != nil {
		t.Fatal(err)
	}
	return info
}

// /seat tells a restarted app whether its token still holds a seat
// (15.99): at a table, in a running game, never in a finished one.
func TestSeatTellsALiveSeat(t *testing.T) {
	t.Parallel()
	srv, _ := startLAN(t, false)
	url := "ws://" + srv.Addr() + "/ws"
	ann, bo := dialBot(t, url, "Ann", 1), dialBot(t, url, "Bo", 2)
	if got := getSeat(t, srv, ann.token); got.Live {
		t.Errorf("a token in the lobby: %+v, want not live", got)
	}
	ann.send(protocol.TypeCreate, protocol.Create{Seats: 2})
	var tb protocol.Table
	ann.expect(protocol.TypeTable, &tb)
	if got := getSeat(t, srv, ann.token); got != (protocol.SeatInfo{Live: true, Game: tb.Game, Host: "Ann"}) {
		t.Errorf("at the table: %+v", got)
	}
	bo.send(protocol.TypeJoin, protocol.Join{Game: tb.Game})
	bo.expect(protocol.TypeTable, nil)
	for _, b := range []*bot{ann, bo} {
		b.send(protocol.TypeReady, protocol.Ready{Ready: true})
	}
	bo.expect(protocol.TypeUpdate, nil)
	if got := getSeat(t, srv, bo.token); got != (protocol.SeatInfo{Live: true, Game: tb.Game, Host: "Ann", Started: true}) {
		t.Errorf("in the game: %+v", got)
	}
	for _, token := range []string{"", "not-a-token", newToken()} {
		if got := getSeat(t, srv, token); got.Live {
			t.Errorf("token %q: %+v, want not live", token, got)
		}
	}
	srv.h.send(hubRequest{run: func(h *Hub) {
		for _, g := range h.games {
			g.room.over.Store(true)
		}
	}})
	if got := getSeat(t, srv, bo.token); got.Live {
		t.Errorf("after the end: %+v, want not live", got)
	}
}

// Random seats (UC-37): a shuffle keeps every player, the same seed
// gives the same order, and over many seeds each player gets seat 0.
func TestShuffleSeats(t *testing.T) {
	t.Parallel()
	names := []string{"A", "B", "C", "D"}
	first := map[string]bool{}
	for seed := uint64(1); seed <= 200; seed++ {
		seats := make([]roomSeat, len(names))
		for i, n := range names {
			seats[i] = roomSeat{name: n}
		}
		again := make([]roomSeat, len(seats))
		copy(again, seats)
		shuffleSeats(seats, seed)
		shuffleSeats(again, seed)
		seen := map[string]bool{}
		for i, s := range seats {
			if again[i].name != s.name {
				t.Fatalf("seed %d: orders differ: %v and %v", seed, seats, again)
			}
			seen[s.name] = true
		}
		if len(seen) != len(names) {
			t.Fatalf("seed %d: order %v lost a player", seed, seats)
		}
		first[seats[0].name] = true
	}
	if len(first) != len(names) {
		t.Errorf("seat 0 went to %v; want every player", first)
	}
}

// TestShuffleSeatsKeepsBotOffSeat0: Random seats never put a bot on
// seat 0, the host's; the swap is the seed's, so equal seeds seat alike
// (ADR 033, Decision 10.12; 19.205).
func TestShuffleSeatsKeepsBotOffSeat0(t *testing.T) {
	t.Parallel()
	for seed := uint64(1); seed <= 200; seed++ {
		seats := []roomSeat{{name: "P"}, {name: "Bot 1", bot: "standard"}, {name: "Bot 2", bot: "hard"}, {name: "Bot 3", bot: "standard"}}
		again := append([]roomSeat(nil), seats...)
		shuffleSeats(seats, seed)
		shuffleSeats(again, seed)
		if seats[0].bot != "" {
			t.Fatalf("seed %d: a bot on seat 0: %v", seed, seats)
		}
		if names(seats) != names(again) {
			t.Fatalf("seed %d: orders differ: %v and %v", seed, seats, again)
		}
	}
	if _, err := NewRoom(engineSetup(1, 2, []string{"b2"}, protocol.Options{}), protocol.Options{}, []roomSeat{{name: "Bot 1", bot: "standard"}, {name: "P"}}); err == nil {
		t.Error("NewRoom took a bot on seat 0")
	}
}

// names lists the seats' names in order.
func names(seats []roomSeat) string {
	out := ""
	for _, s := range seats {
		out += s.name + ","
	}
	return out
}

// movingSeed is a seed whose Random seats shuffle moves lobby seat 1 of
// a 3-seat table to seat 2: the test needs a guest who changes seats,
// to one that no zero value names.
func movingSeed(t *testing.T) uint64 {
	t.Helper()
	for seed := uint64(1); seed <= 100; seed++ {
		tb := &table{opts: protocol.Options{RandomSeats: true}, seats: []tableSeat{{name: "P0", token: "a"}, {name: "P1", token: "b"}, {name: "P2", token: "c"}}}
		if tb.gameSeats(seed)[2].name == "P1" {
			return seed
		}
	}
	t.Fatal("no seed moves the guest")
	return 0
}

// TestGameSeatSent: every client learns its game seat from the setup
// and every update, at the start and after a rejoin (19.254). Random
// seats moves a guest (UC-37 step 5); A B A B plays lobby seats 0, 2,
// 1, 3, so lobby seat 1 plays game seat 2 (ADR 040, item 3.4). The
// seat whose hand the update shows is the client's own (A-07).
func TestGameSeatSent(t *testing.T) {
	t.Parallel()
	type tc struct {
		name string
		opts protocol.Options
		n    int
		want int // lobby seat 1's game seat; -1: not fixed by a rule
	}
	h := startHub(t)
	done := make(chan struct{})
	h.send(hubRequest{run: func(h *Hub) { h.testSeeds = true; close(done) }})
	<-done
	for _, c := range []tc{
		{"random seats", protocol.Options{RandomSeats: true, Seed: movingSeed(t)}, 3, -1},
		{"abab", protocol.Options{Teams: protocol.TeamsABAB}, 4, 2},
		{"abab draft", protocol.Options{Teams: protocol.TeamsABAB, Picking: protocol.PickDraft, DraftSize: 2}, 4, 2},
	} {
		t.Run(c.name, func(t *testing.T) {
			host, _ := arrive(t, h, "P0", "")
			host.say(protocol.TypeCreate, protocol.Create{Seats: c.n, Options: &c.opts})
			var tb protocol.Table
			host.next(protocol.TypeTable, &tb)
			players := []*player{host}
			tokens := []string{""}
			for i := 1; i < c.n; i++ {
				p, w := arrive(t, h, "P"+strconv.Itoa(i), "")
				p.say(protocol.TypeJoin, protocol.Join{Game: tb.Game})
				var mine protocol.Table
				p.next(protocol.TypeTable, &mine)
				if mine.You != i {
					t.Fatalf("P%d took lobby seat %d", i, mine.You)
				}
				players, tokens = append(players, p), append(tokens, w.Token)
			}
			for _, p := range players {
				p.say(protocol.TypeReady, protocol.Ready{Ready: true})
			}
			guest := players[1]
			if c.opts.Picking == protocol.PickDraft {
				var s protocol.Setup
				guest.next(protocol.TypeSetup, &s)
				if s.You != c.want {
					t.Fatalf("setup names seat %d, want %d", s.You, c.want)
				}
				// Each picks the first offer; the game then starts.
				for _, p := range players {
					offers := s.Offers
					if p != guest {
						var mine protocol.Setup
						p.next(protocol.TypeSetup, &mine)
						offers = mine.Offers
					}
					p.say(protocol.TypePick, protocol.PickCard{Card: offers[0]})
				}
			}
			var u protocol.Update
			guest.next(protocol.TypeUpdate, &u)
			own := ownSeat(t, u)
			if u.You != own || u.Seats[own].Name != "P1" {
				t.Fatalf("update names seat %d; P1's hand is at seat %d, named %q", u.You, own, u.Seats[own].Name)
			}
			if own == 1 || (c.want >= 0 && own != c.want) {
				t.Fatalf("P1 plays game seat %d; want a moved seat (%d)", own, c.want)
			}
			// A rejoin: the welcome and the update name the same seat.
			back, w := arrive(t, h, "P1", tokens[1])
			var again protocol.Update
			back.next(protocol.TypeUpdate, &again)
			if w.Seat != own || again.You != own {
				t.Fatalf("after a rejoin: welcome seat %d, update seat %d; want %d", w.Seat, again.You, own)
			}
		})
	}
}
