package server

import (
	"fmt"
	"math/rand/v2"
	"testing"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards"
	"github.com/FourSoulsRepo/rules_engine/cards/b2"
	"github.com/FourSoulsRepo/rules_engine/cards/challenge"
	"github.com/FourSoulsRepo/rules_engine/cards/fsp2"
)

// owedDuty is an attack duty on Isaac's turn (seat 0), set up as the
// situation tests set it up (19.255).
type owedDuty struct {
	name  string
	setup engine.SituationSetup
	// first is the card the first forced attack goes to: the target
	// question's first option (19.255, Decision 1); "" for the deck.
	first engine.CardRef
	deck  bool
}

// sixes: every attack roll hits, so no player dies on the way.
var sixes = []int{6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6}

func owedDuties() []owedDuty {
	players := func() []engine.SituationPlayer {
		return []engine.SituationPlayer{{Character: "isaac"}, {Character: "cain"}}
	}
	return []owedDuty{
		// card krampus, R-ATK-03: Krampus is the only option.
		{name: "must_attack", first: "krampus", setup: engine.SituationSetup{
			Players: players(), Monsters: []engine.CardRef{"fly", "krampus"}, MustAttack: "krampus", Rolls: sixes,
		}},
		// card boss_rush, R-ATK-03: Monstro or Widow, in slot order.
		{name: "must_attack_one_of", first: "monstro", setup: engine.SituationSetup{
			Players: players(), Monsters: []engine.CardRef{"fatty", "monstro", "widow"},
			MustAttackOneOf: []engine.CardRef{"monstro", "widow"}, Rolls: sixes,
		}},
		// R-ATK-03: one more attack, at any target; the monsters come
		// first, in slot order (R-ATK-02).
		{name: "must_attacks", first: "fly", setup: engine.SituationSetup{
			Players: players(), Monsters: []engine.CardRef{"fly", "fatty"}, MustAttacks: 1, Rolls: sixes,
		}},
		// R-ATK-03: the owed attack goes to the monster deck.
		{name: "must_attack_deck", deck: true, setup: engine.SituationSetup{
			Players: players(), Monsters: []engine.CardRef{"fly", "fatty"}, MustAttacks: 1, MustAttackDeck: 1, Rolls: sixes,
			Decks: map[string][]engine.CardRef{"monster": {"leech"}},
		}},
		// card pilfering_krampus_norm, R-KRAMPUS-13, Q-31: the game picks
		// the minion at random; Random makes it the Dip.
		{name: "random_attack", first: "dip", setup: engine.SituationSetup{
			Game:    &engine.SituationGame{Type: "challenge", ID: "krampus", Difficulty: engine.DifficultyNormal},
			Players: players(), Monsters: []engine.CardRef{"leech", "fly"}, Minions: []engine.CardRef{"pooter", "dip"},
			Rolls: sixes, Random: []string{"dip"},
		}},
	}
}

func owedTable(t *testing.T, d owedDuty) *engine.Game {
	t.Helper()
	g, err := engine.BuildTable(d.setup, b2.Set, fsp2.Set, challenge.Set)
	if err != nil {
		t.Fatal(err)
	}
	for _, in := range g.Allowed(0) {
		if in.Kind == engine.IntentPass || in.Kind == engine.IntentEndTurn {
			t.Fatalf("Isaac may %v: no attack is owed", in.Kind)
		}
	}
	return g
}

// playOwed moves the game with step until Cain's turn (R-ATK-03: Isaac's
// turn ends only after the owed attack) and checks where the first
// attack went.
func playOwed(t *testing.T, g *engine.Game, d owedDuty, step func()) {
	t.Helper()
	checked := false
	for range 200 {
		if g.Turn.Active == 1 || g.Over {
			break
		}
		step()
		if checked || !g.Attack.On || (!g.Attack.Started && !g.Attack.Deck) {
			continue
		}
		checked = true
		if d.deck {
			if !g.Attack.Deck {
				t.Errorf("the attack %+v, want the monster deck", g.Attack)
			}
			continue
		}
		if got := g.Object(g.Attack.Target).Card; got != d.first {
			t.Errorf("the first attack went to %s, want %s", got, d.first)
		}
	}
	if !checked {
		t.Error("no attack was made")
	}
	if g.Turn.Active != 1 {
		t.Fatalf("Isaac's turn never ended: prompt %+v", g.Prompt())
	}
}

// TestTimerMakesOwedAttack: the response timer attacks for a player who
// owes an attack and can neither pass nor end the turn (19.255; N-07).
func TestTimerMakesOwedAttack(t *testing.T) {
	t.Parallel()
	for _, d := range owedDuties() {
		t.Run(d.name, func(t *testing.T) {
			g := owedTable(t, d)
			r := &Room{game: g, seats: []roomSeat{{client: &Client{}}, {client: &Client{}}}}
			playOwed(t, g, d, func() { r.timeUp(r.timerGen) })
		})
	}
}

// TestKickedSeatMakesOwedAttack: a kicked seat that owes an attack
// attacks at once; the game goes on (19.255; N-08).
func TestKickedSeatMakesOwedAttack(t *testing.T) {
	t.Parallel()
	for _, d := range owedDuties() {
		t.Run(d.name, func(t *testing.T) {
			g := owedTable(t, d)
			r := &Room{game: g, seats: []roomSeat{{kicked: true}, {client: &Client{}}}}
			playOwed(t, g, d, func() {
				r.after(nil, false)
				r.timeUp(r.timerGen) // Cain, if he may respond
			})
		})
	}
}

// TestTimerRestartsWithNoAnswer: when no forced answer goes, the timer
// starts again; it never stays at zero (19.255). A question with no
// options stands for a wait no forced answer fits.
func TestTimerRestartsWithNoAnswer(t *testing.T) {
	t.Parallel()
	g := owedTable(t, owedDuties()[0])
	r := &Room{game: g, seats: []roomSeat{{client: &Client{}}, {client: &Client{}}}, opts: protocol.Options{ResponseTimer: minResponseTimer}}
	r.rc.second = time.Hour // the timer never fires during the test
	g.Waiting = engine.Prompt{Kind: engine.PromptChoose, Player: 0}
	if in, ok := r.forcedIntent(0); ok {
		t.Fatalf("forced %+v, want none", in)
	}
	gen := r.timerGen
	r.timeUp(gen)
	if r.timerGen == gen || r.deadline.IsZero() {
		t.Errorf("timer %d, deadline %v; want it started again", r.timerGen, r.deadline)
	}
	if r.timer != nil {
		r.timer.Stop()
	}
}

// TestForcedAnswerEveryStep: in random games of every set and every
// challenge, each waiting player has a forced answer at every step
// (19.255; N-07, N-08), and the engine takes it.
func TestForcedAnswerEveryStep(t *testing.T) {
	t.Parallel()
	var codes []string
	for _, set := range cards.Sets() {
		codes = append(codes, set.Code)
	}
	games := []protocol.Options{{}, {}, {}}
	for _, c := range cards.Challenges() {
		for _, l := range c.Levels {
			games = append(games, protocol.Options{Challenge: c.ID, Difficulty: l.Difficulty})
		}
	}
	for i, o := range games {
		seed := uint64(i + 1)
		players := 2 + i%3
		if o.Challenge != "" {
			players = 2 // R-COOP-01
		}
		t.Run(fmt.Sprintf("%d-%s-%s-%dp", seed, o.Challenge, o.Difficulty, players), func(t *testing.T) {
			g, _, err := engine.NewGame(engineSetup(seed, players, codes, o))
			if err != nil {
				t.Fatal(err)
			}
			r := &Room{game: g}
			rng := rand.New(rand.NewPCG(seed, 253)) //nolint:gosec // test moves
			steps := 0
			for step := 0; step < 1500 && !g.Over; step++ {
				var forced []engine.Intent
				for _, p := range g.Prompt().Who() {
					in, ok := r.forcedIntent(p)
					if !ok {
						t.Fatalf("step %d: no forced answer for player %d at %+v; allowed %+v", step, p, g.PromptFor(p), g.Allowed(p))
					}
					forced = append(forced, in)
				}
				in := forced[0]
				if allowed := g.Allowed(in.Player); rng.IntN(3) > 0 && len(allowed) > 0 && allowed[0].Kind != engine.IntentDiscard {
					in = allowed[rng.IntN(len(allowed))]
					if in.Kind == engine.IntentGive {
						in = forced[0]
					}
				}
				if _, err := g.Apply(in); err != nil {
					t.Fatalf("step %d: %+v refused: %v", step, in, err)
				}
				steps = step
			}
			t.Logf("%d steps, over %v", steps+1, g.Over)
		})
	}
}
