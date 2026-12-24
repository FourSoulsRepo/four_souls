package server

import (
	"slices"
	"testing"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
)

// teamTable creates a team table of mode with its host Ann.
func teamTable(t *testing.T, h *Hub, o protocol.Options) (*player, protocol.Table) {
	t.Helper()
	ann, _ := arrive(t, h, "Ann", "")
	ann.say(protocol.TypeCreate, protocol.Create{Seats: protocol.TeamSeats, Options: &o})
	var tb protocol.Table
	ann.next(protocol.TypeTable, &tb)
	return ann, tb
}

// seatNames are the names of seats, in order.
func seatNames(seats []protocol.Seat) []string {
	out := make([]string, len(seats))
	for i, s := range seats {
		out[i] = s.Name
	}
	return out
}

// TestTeamsSeatOrder: the game seats a team table's lobby seats in its
// team order, and the engine's teams match. ADR 040, item 3: lobby
// seats 0 and 1 are team A, 2 and 3 team B; A A B B plays lobby seats
// 0, 1, 2, 3 with teams [0,0,1,1]; A B A B plays 0, 2, 1, 3 with teams
// [0,1,0,1]. R-WIN-05: two teams of two.
func TestTeamsSeatOrder(t *testing.T) {
	t.Parallel()
	for _, tc := range []struct {
		mode  string
		names []string
		teams []int
	}{
		{protocol.TeamsAABB, []string{"P0", "P1", "P2", "P3"}, []int{0, 0, 1, 1}},
		{protocol.TeamsABAB, []string{"P0", "P2", "P1", "P3"}, []int{0, 1, 0, 1}},
	} {
		t.Run(tc.mode, func(t *testing.T) {
			h := startHub(t)
			players := startTableWith(t, h, protocol.Create{Seats: 4, Options: &protocol.Options{Teams: tc.mode}})
			var u protocol.Update
			players[0].next(protocol.TypeUpdate, &u)
			if got := seatNames(u.Seats); !slices.Equal(got, tc.names) {
				t.Errorf("game seats %q, want %q", got, tc.names)
			}
			if !slices.Equal(u.View.Teams, tc.teams) {
				t.Errorf("engine teams %v, want %v", u.View.Teams, tc.teams)
			}
			var games protocol.Games
			look, _ := arrive(t, h, "Look", "")
			look.next(protocol.TypeGames, &games)
			if len(games.Games) != 1 || games.Games[0].Teams != tc.mode {
				t.Errorf("game list %+v: it names the team mode (ADR 040, item 1.3)", games.Games)
			}
		})
	}
}

// TestTeamsRandomSeats: Random seats shuffles the lobby seats first,
// then the team order applies (ADR 040, items 3.1 to 3.4). Seat 0 stays
// a human (ADR 033, 10.12); the teams are two pairs (R-WIN-05); the
// shuffle makes the teams, so the host's teammate varies by seed.
func TestTeamsRandomSeats(t *testing.T) {
	t.Parallel()
	for _, mode := range []string{protocol.TeamsAABB, protocol.TeamsABAB} {
		mates := map[string]bool{}
		for seed := uint64(1); seed <= 200; seed++ {
			tb := &table{opts: protocol.Options{Teams: mode, RandomSeats: true}, seats: []tableSeat{
				{name: "Ann", token: "a"},
				{name: "Bot 1", bot: protocol.BotStandard, botN: 1},
				{name: "Bo", token: "b"},
				{name: "Bot 2", bot: protocol.BotHard, botN: 2},
			}}
			seats := tb.gameSeats(seed)
			if seats[0].bot != "" {
				t.Fatalf("%s seed %d: a bot in seat 0: %v", mode, seed, seats)
			}
			if !slices.Equal(seats, tb.gameSeats(seed)) {
				t.Fatalf("%s seed %d: the same seed seats differently", mode, seed)
			}
			teams := protocol.TeamsOf(mode)
			per := [2]int{}
			for _, team := range teams {
				per[team]++
			}
			if per != [2]int{2, 2} {
				t.Fatalf("%s: teams %v are not two pairs", mode, teams)
			}
			ann := slices.IndexFunc(seats, func(s roomSeat) bool { return s.name == "Ann" })
			for i, s := range seats {
				if i != ann && teams[i] == teams[ann] {
					mates[s.name] = true
				}
			}
		}
		if len(mates) != 3 {
			t.Errorf("%s: Ann's teammates over 200 seeds %v; want each of the other three", mode, mates)
		}
	}
}

// TestTeamsRandomSeatsStart: a random-seats team game starts with a
// human in seat 0 and the engine teams of its mode (ADR 040, item 3).
func TestTeamsRandomSeatsStart(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	ann, _ := teamTable(t, h, protocol.Options{Teams: protocol.TeamsABAB, RandomSeats: true})
	for i := 1; i < 4; i++ {
		ann.seatBot(i, protocol.BotStandard)
	}
	ann.say(protocol.TypeReady, protocol.Ready{Ready: true})
	var u protocol.Update
	ann.next(protocol.TypeUpdate, &u)
	if u.Seats[0].Name != "Ann" || u.Seats[0].Bot != "" {
		t.Errorf("seat 0 %+v: the host, the only human, keeps it", u.Seats[0])
	}
	if !slices.Equal(u.View.Teams, []int{0, 1, 0, 1}) {
		t.Errorf("engine teams %v, want [0 1 0 1]", u.View.Teams)
	}
}

// TestTeamsSwap: the host swaps two of lobby seats 1 to 3; people,
// bots and free seats move alike, and each player learns their new
// seat (ADR 040, items 2.3 and 2.4).
func TestTeamsSwap(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	ann, tb := teamTable(t, h, protocol.Options{Teams: protocol.TeamsAABB})
	bo, _ := arrive(t, h, "Bo", "")
	bo.say(protocol.TypeJoin, protocol.Join{Game: tb.Game})
	bo.next(protocol.TypeTable, nil)
	ann.next(protocol.TypeTable, nil)
	ann.seatBot(2, protocol.BotStandard)
	bo.next(protocol.TypeTable, nil)

	ann.say(protocol.TypeSwap, protocol.Swap{A: 1, B: 2}) // Bo to team B, the bot to team A
	tb = protocol.Table{}                                 // a new one each time: omitted fields stay zero
	ann.next(protocol.TypeTable, &tb)
	if got := seatNames(tb.Seats); !slices.Equal(got, []string{"Ann", "Bot 1", "Bo", ""}) || tb.Seats[1].Bot != protocol.BotStandard {
		t.Fatalf("after swapping a bot and a person: %+v", tb.Seats)
	}
	bo.next(protocol.TypeTable, &tb)
	if tb.You != 2 {
		t.Errorf("Bo's table says seat %d, want 2", tb.You)
	}

	ann.say(protocol.TypeSwap, protocol.Swap{A: 3, B: 2}) // Bo to the free seat
	tb = protocol.Table{}
	ann.next(protocol.TypeTable, &tb)
	if got := seatNames(tb.Seats); !slices.Equal(got, []string{"Ann", "Bot 1", "", "Bo"}) {
		t.Fatalf("after swapping a person and a free seat: %q", got)
	}
	bo.next(protocol.TypeTable, &tb)
	if tb.You != 3 {
		t.Errorf("Bo's table says seat %d, want 3", tb.You)
	}

	// The swapped seats play as the lobby shows them (ADR 040, item 3.3).
	ann.seatBot(2, protocol.BotHard)
	ann.say(protocol.TypeReady, protocol.Ready{Ready: true})
	bo.say(protocol.TypeReady, protocol.Ready{Ready: true})
	var u protocol.Update
	bo.next(protocol.TypeUpdate, &u)
	if got := seatNames(u.Seats); !slices.Equal(got, []string{"Ann", "Bot 1", "Bot 2", "Bo"}) {
		t.Errorf("game seats %q", got)
	}
	if !slices.Equal(u.View.Teams, []int{0, 0, 1, 1}) {
		t.Errorf("engine teams %v, want [0 0 1 1]", u.View.Teams)
	}

	// A started game refuses a swap: the lobby is gone (ADR 040, 2.3).
	ann.say(protocol.TypeSwap, protocol.Swap{A: 1, B: 2})
	if code, key := ann.refusal(); code != protocol.ErrBadMessage || key != "error.not_during_game" {
		t.Errorf("a swap in a started game: %s %s", code, key)
	}
}

// TestTeamsSwapRefusals: a swap is the host's, for two different seats
// of 1 to 3, at a team table only (ADR 040, item 2.3).
func TestTeamsSwapRefusals(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	lone, _ := arrive(t, h, "Lone", "")
	lone.say(protocol.TypeSwap, protocol.Swap{A: 1, B: 2})
	if code, key := lone.refusal(); code != protocol.ErrNotSeated || key != "error.sit_first" {
		t.Errorf("a swap from the lobby: %s %s", code, key)
	}

	ann, tb := teamTable(t, h, protocol.Options{Teams: protocol.TeamsABAB})
	bo, _ := arrive(t, h, "Bo", "")
	bo.say(protocol.TypeJoin, protocol.Join{Game: tb.Game})
	bo.next(protocol.TypeTable, nil)
	bo.say(protocol.TypeSwap, protocol.Swap{A: 2, B: 3})
	if code, key := bo.refusal(); code != protocol.ErrNotHost || key != "error.host_swaps" {
		t.Errorf("a swap from a guest: %s %s", code, key)
	}
	for _, m := range []protocol.Swap{{A: 0, B: 1}, {A: 2, B: 0}, {A: 1, B: 1}, {A: 1, B: 4}, {A: -1, B: 2}} {
		ann.say(protocol.TypeSwap, m)
		if code, key := ann.refusal(); code != protocol.ErrBadSetup || key != "error.swap_seat" {
			t.Errorf("swap %+v: %s %s", m, code, key)
		}
	}

	cy, _ := arrive(t, h, "Cy", "")
	cy.say(protocol.TypeCreate, protocol.Create{Seats: 4})
	cy.next(protocol.TypeTable, nil)
	cy.say(protocol.TypeSwap, protocol.Swap{A: 1, B: 2})
	if code, key := cy.refusal(); code != protocol.ErrBadSetup || key != "error.swap_teams" {
		t.Errorf("a swap at a free-for-all table: %s %s", code, key)
	}
}

// TestTeamsCreateRefusals: teams need exactly 4 seats and no challenge;
// an unknown mode is refused (ADR 040, item 1.2; R-WIN-05).
func TestTeamsCreateRefusals(t *testing.T) {
	t.Parallel()
	h := startHub(t)
	ann, _ := arrive(t, h, "Ann", "")
	for _, tc := range []struct {
		seats int
		o     protocol.Options
		key   string
	}{
		{2, protocol.Options{Teams: protocol.TeamsAABB}, "error.teams_seats"},
		{3, protocol.Options{Teams: protocol.TeamsABAB}, "error.teams_seats"},
		{2, protocol.Options{Teams: protocol.TeamsAABB, Challenge: "krampus", Difficulty: "normal"}, "error.teams_challenge"},
		{4, protocol.Options{Teams: "abba"}, "error.teams_mode"},
	} {
		ann.say(protocol.TypeCreate, protocol.Create{Seats: tc.seats, Options: &tc.o})
		if code, key := ann.refusal(); code != protocol.ErrBadSetup || key != tc.key {
			t.Errorf("%d seats, %+v: %s %s, want %s", tc.seats, tc.o, code, key, tc.key)
		}
	}
	// A 4-seat challenge fails on its seats first (ADR 028); the teams
	// check never sees it.
	ann.say(protocol.TypeCreate, protocol.Create{Seats: 4, Options: &protocol.Options{Teams: protocol.TeamsAABB, Challenge: "krampus", Difficulty: "normal"}})
	if code, key := ann.refusal(); code != protocol.ErrBadSetup || key != "error.challenge_seats" {
		t.Errorf("a 4-seat team challenge: %s %s", code, key)
	}
}

// TestTeamsLoadedGame: a saved team game comes back in its saved game
// seats and teams; its table refuses a swap (ADR 040, item 2.5).
func TestTeamsLoadedGame(t *testing.T) {
	t.Parallel()
	h := startHubWithSaves(t, t.TempDir())
	players := startTableWith(t, h, protocol.Create{Seats: 4, Options: &protocol.Options{Teams: protocol.TeamsABAB}})
	var u protocol.Update
	players[0].next(protocol.TypeUpdate, &u)
	before := seatNames(u.Seats)
	players[0].say(protocol.TypeSave, struct{}{})
	var saved protocol.Saved
	players[0].next(protocol.TypeSaved, &saved)
	players[0].say(protocol.TypeLoad, protocol.Load(saved))
	var tb protocol.Table
	players[0].next(protocol.TypeTable, &tb)
	if got := seatNames(tb.Seats); !slices.Equal(got, before) {
		t.Fatalf("loaded table seats %q, want the game seats %q", got, before)
	}
	players[0].say(protocol.TypeSwap, protocol.Swap{A: 1, B: 2})
	if code, key := players[0].refusal(); code != protocol.ErrBadSetup || key != "error.swap_saved" {
		t.Errorf("a swap at a saved game's table: %s %s", code, key)
	}
	for _, p := range players[1:] {
		p.say(protocol.TypeJoin, protocol.Join{Game: saved.Save})
		p.next(protocol.TypeTable, nil)
	}
	for _, p := range players {
		p.say(protocol.TypeReady, protocol.Ready{Ready: true})
	}
	u = protocol.Update{}
	players[0].next(protocol.TypeUpdate, &u)
	if got := seatNames(u.Seats); !slices.Equal(got, before) {
		t.Errorf("continued game seats %q, want %q", got, before)
	}
	if !slices.Equal(u.View.Teams, []int{0, 1, 0, 1}) {
		t.Errorf("continued game teams %v, want [0 1 0 1]", u.View.Teams)
	}
}
