package bot

import (
	"math"
	"math/rand/v2"
	"testing"

	engine "github.com/FourSoulsRepo/rules_engine"
)

// teamTable is a 2 vs 2 table of four plain seats (ADR 040, R-WIN-05)
// with teams per seat; seat ahead has souls souls. Nil teams is the
// same table free-for-all.
func teamTable(t *testing.T, teams []int, ahead, souls int) *engine.Game {
	t.Helper()
	seats := make([]engine.SituationPlayer, 4)
	for i := range seats {
		seats[i] = engine.SituationPlayer{Character: "isaac", Cents: 3}
	}
	for range souls {
		seats[ahead].Souls = append(seats[ahead].Souls, "monstro")
	}
	setup := engine.SituationSetup{Players: seats}
	if teams != nil {
		setup.Game = &engine.SituationGame{Type: engine.GameTeam, Teams: teams}
	}
	return table(t, setup)
}

// TestTeamGameScore: in a 2 vs 2 game the teammate's souls count for
// the seat, an opponent's against it (ADR 040 item 7.1). The source is
// R-WIN-07: when either player of a team wins, both win, so the
// teammate's soul is worth what the seat's own is, and an opponent's
// soul brings the other team's win nearer. Each level's score.
func TestTeamGameScore(t *testing.T) {
	teams := []int{0, 0, 1, 1} // aabb: seat 1 is seat 0's teammate
	levels := []struct {
		name string
		sc   scoring
	}{{"standard", scoring{}}, {"hard", scoring{lead: true}}, {"flat", scoring{flat: true}}}
	for _, l := range levels {
		mate := scoreAs(teamTable(t, teams, 1, 2), 0, l.sc)
		self := scoreAs(teamTable(t, teams, 0, 2), 0, l.sc)
		opp := scoreAs(teamTable(t, teams, 2, 2), 0, l.sc)
		even := scoreAs(teamTable(t, teams, 0, 0), 0, l.sc)
		// R-WIN-07: the teammate ahead is better for the seat than an
		// opponent ahead, and as good as the seat itself ahead.
		if mate <= opp {
			t.Errorf("%s: teammate 2 souls ahead %v, opponent 2 souls ahead %v; want the teammate better", l.name, mate, opp)
		}
		if math.Abs(mate-self) > 1e-9 {
			t.Errorf("%s: teammate 2 souls ahead %v, the seat itself %v; want equal (R-WIN-07)", l.name, mate, self)
		}
		if mate <= even || opp >= even {
			t.Errorf("%s: teammate ahead %v, opponent ahead %v, even %v; want above and below even", l.name, mate, opp, even)
		}
	}
	// R-WIN-07: the teammate's win is the seat's win.
	g := teamTable(t, teams, 1, 2)
	g.WinGame(1)
	if got := Score(g, 0); got != scoreWin {
		t.Errorf("teammate won: %v, want %v", got, scoreWin)
	}
	if got := Score(g, 2); got != -scoreWin {
		t.Errorf("the other team: %v, want %v", got, -scoreWin)
	}
}

// curseChoice puts a curse choice of seat 0 on g: every seat may get
// it (R-ABIL-20). It returns the allowed options, one per seat.
func curseChoice(g *engine.Game) []engine.Intent {
	slots := []int{0, 1, 2, 3}
	var opts []engine.Msg
	var allowed []engine.Intent
	for i := range slots {
		opts = append(opts, engine.PlayerOption(engine.PlayerID(i)))
		allowed = append(allowed, engine.Intent{Player: 0, Kind: engine.IntentChoose, Choice: i})
	}
	g.Choice = &engine.Choice{Purpose: engine.ChooseCursed, Player: 0, Slots: slots}
	g.Waiting = engine.Prompt{Kind: engine.PromptChoose, Player: 0, Purpose: engine.ChooseCursed, Options: opts}
	return allowed
}

// TestNoCurseOnTeammate: the seat's teammate leads by souls, yet the
// policy never picks it for a curse (ADR 040 item 7.2): a curse hurts
// the team (R-WIN-07). It weighs the teammate as the seat itself. The
// same table free-for-all curses the leader.
func TestNoCurseOnTeammate(t *testing.T) {
	teams := []int{0, 1, 0, 1} // abab: seat 2 is seat 0's teammate
	g := teamTable(t, teams, 2, 3)
	allowed := curseChoice(g)
	ws := policyWeights(g, 0, allowed)
	if ws[2] != ws[0] || ws[2] >= ws[1] || ws[2] >= ws[3] {
		t.Errorf("weights %v: the teammate (seat 2) weighs as the seat itself, under each opponent", ws)
	}
	for seed := range uint64(20) {
		in := policyBest(g, 0, allowed, rand.New(rand.NewPCG(seed, 1))) //nolint:gosec // test moves
		if in.Choice != 1 && in.Choice != 3 {
			t.Errorf("seed %d: curse on seat %d, want an opponent (1 or 3)", seed, in.Choice)
		}
	}
	g = teamTable(t, nil, 2, 3)
	if in := policyBest(g, 0, curseChoice(g), rand.New(rand.NewPCG(1, 1))); in.Choice != 2 { //nolint:gosec // test moves
		t.Errorf("free-for-all: curse on seat %d, want the leader, seat 2", in.Choice)
	}
}

// TestHardSparesTeammate: hard deals 1 damage with Razor Blade; its
// teammate and an opponent stand at 1 HP alike, the teammate with two
// souls. Free-for-all it hits the leader (TestHardHitsLeader); in 2 vs
// 2 it hits the opponent: a death costs the team (ADR 040 item 7.2,
// R-WIN-07).
func TestHardSparesTeammate(t *testing.T) {
	low := engine.SituationPlayer{Character: "isaac", Damage: 1, Cents: 5, Items: []engine.CardRef{"moms_purse"}}
	mate := low
	mate.Souls = []engine.CardRef{"monstro", "monstro"}
	for _, seed := range seeds {
		g := table(t, engine.SituationSetup{
			Players: []engine.SituationPlayer{
				{Character: "cain", Items: []engine.CardRef{"razor_blade"}},
				mate,
				low,
				{Character: "isaac", Cents: 5, Items: []engine.CardRef{"moms_purse"}},
			},
			Game: &engine.SituationGame{Type: engine.GameTeam, Teams: []int{0, 0, 1, 1}},
		})
		var use engine.Intent
		for _, in := range g.Allowed(0) {
			if answered(g, in, "razor_blade") {
				use = in
			}
		}
		if use.Kind != engine.IntentActivate {
			t.Fatal("Razor Blade is not usable")
		}
		if _, err := g.Apply(use); err != nil {
			t.Fatal(err)
		}
		if g.Prompt().Kind != engine.PromptChoose || g.Choice == nil || len(g.Choice.Targets) == 0 {
			t.Fatalf("no target choice: %+v", g.Prompt())
		}
		in := hardBest(t, g, 0, seed, hardPlayouts)
		if in.Kind != engine.IntentChoose || in.Choice >= len(g.Choice.Targets) || g.Choice.Targets[in.Choice].Player != 2 {
			t.Errorf("seed %d: %+v, want the opponent at 1 HP, seat 2", seed, in)
		}
	}
}
