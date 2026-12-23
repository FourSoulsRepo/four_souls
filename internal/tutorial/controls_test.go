package tutorial

import (
	"context"
	"math/rand/v2"
	"slices"
	"testing"

	"github.com/FourSoulsRepo/four_souls/internal/bot"
	"github.com/FourSoulsRepo/four_souls/internal/world"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// table drives a tutorial game as the server does: Judas's seat by the
// scripted bot on its imagined worlds, Isaac's by the test.
type table struct {
	t   *testing.T
	g   *engine.Game
	tut Tutorial
	rng *rand.Rand
}

func newTable(t *testing.T, tut Tutorial, seed uint64) *table {
	t.Helper()
	g, _, err := engine.NewGame(tut.Setup(seed))
	if err != nil {
		t.Fatal(err)
	}
	return &table{t: t, g: g, tut: tut, rng: rand.New(rand.NewPCG(seed, 1))} //nolint:gosec // test
}

// apply applies Isaac's intent.
func (tb *table) apply(in engine.Intent) {
	tb.t.Helper()
	in.Player = isaacSeat
	if _, err := tb.g.Apply(in); err != nil {
		tb.t.Fatalf("Isaac %+v: %v", in, err)
	}
}

// botMove makes the scripted bot's move for seat p.
func (tb *table) botMove(p engine.PlayerID) {
	tb.t.Helper()
	worlds, err := world.For(tb.g, p, engine.Known{}, tb.rng.Uint64())
	if err != nil {
		tb.t.Fatal(err)
	}
	in, err := bot.Choose(context.Background(), bot.Input{Seat: p, Level: bot.Scripted, Rand: tb.rng, World: bot.World(worlds), Script: tb.tut.Script})
	if err != nil {
		tb.t.Fatal(err)
	}
	in.Player = p
	if _, err := tb.g.Apply(in); err != nil {
		tb.t.Fatalf("bot %d %+v: %v", p, in, err)
	}
}

// run lets Judas play and Isaac pass or throw until stop holds while
// Isaac is asked.
func (tb *table) run(stop func() bool) {
	tb.t.Helper()
	for range 500 {
		w := tb.g.Prompt()
		if who := w.Who(); slices.Contains(who, judasSeat) {
			tb.botMove(judasSeat)
			continue
		}
		if stop() {
			return
		}
		switch w.Kind { //nolint:exhaustive // Isaac only passes and throws here
		case engine.PromptPriority:
			tb.apply(engine.Intent{Kind: engine.IntentPass})
		case engine.PromptThrow:
			tb.apply(engine.Intent{Kind: engine.IntentThrow})
		default:
			tb.t.Fatalf("Isaac is asked %+v (options %v)", w, tb.g.PlainOptions())
		}
	}
	tb.t.Fatal("the game never got there")
}

// isaacAction: Isaac holds priority in his open action phase.
func (tb *table) isaacAction() bool {
	g := tb.g
	w := g.Prompt()
	return g.Turn.Active == isaacSeat && g.Turn.Step == engine.StepAction && len(g.Stack) == 0 && !g.Attack.On && !g.Purchase.On && w.Kind == engine.PromptPriority && w.Player == isaacSeat
}

// cards names the cards of ids.
func (tb *table) cards(ids []engine.ObjectID) []engine.CardRef {
	out := make([]engine.CardRef, len(ids))
	for i, id := range ids {
		out[i] = tb.g.Object(id).Card
	}
	return out
}

// handCard is the first card ref in p's hand, or fails.
func (tb *table) handCard(p engine.PlayerID, ref engine.CardRef) engine.ObjectID {
	tb.t.Helper()
	for _, id := range tb.g.Players[p].Hand {
		if tb.g.Object(id).Card == ref {
			return id
		}
	}
	tb.t.Fatalf("player %d holds no %s: %v", p, ref, tb.cards(tb.g.Players[p].Hand))
	return 0
}

// choose picks the option of the open prompt whose plain form is label.
func (tb *table) choose(label string) {
	tb.t.Helper()
	i := tb.g.OptionIndex(label)
	if i < 0 {
		tb.t.Fatalf("no option %q in %v", label, tb.g.PlainOptions())
	}
	tb.apply(engine.Intent{Kind: engine.IntentChoose, Choice: i})
}

// in reports whether p controls a card ref in the role.
func (tb *table) in(p engine.PlayerID, ref engine.CardRef, role engine.Role) bool {
	return slices.ContainsFunc(tb.g.Players[p].InPlay, func(id engine.ObjectID) bool {
		o := tb.g.Object(id)
		return o.Card == ref && o.Role == role
	})
}

// slotCards are the top cards of slots.
func (tb *table) slotCards(slots []engine.Slot) []engine.CardRef {
	var out []engine.CardRef
	for _, s := range slots {
		if id, ok := s.TopOf(); ok {
			out = append(out, tb.g.Object(id).Card)
		}
	}
	slices.Sort(out)
	return out
}

func sorted(refs ...engine.CardRef) []engine.CardRef {
	out := slices.Clone(refs)
	slices.Sort(out)
	return out
}

// play plays the controls tutorial's whole script (step 30, "Script
// (30.1)") and checks each step; it returns the table at its end.
func play(t *testing.T, seed uint64) *table {
	t.Helper()
	tb := newTable(t, controls, seed)
	g := tb.g

	// The deal: 3 loot each from the deck top, seat 0 first (R-SETUP-10);
	// Isaac with The D6, Judas with Book of Belial (their character cards).
	if got, want := tb.cards(g.Players[isaacSeat].Hand), []engine.CardRef{"a_dime", "butter_bean", "two_cents"}; !slices.Equal(got, want) {
		t.Fatalf("Isaac's hand %v, want %v (Script 2.3.1)", got, want)
	}
	if got, want := sorted(tb.cards(g.Players[judasSeat].Hand)...), sorted("bomb", "two_cents", "a_penny"); !slices.Equal(got, want) {
		t.Fatalf("Judas's hand %v, want %v (Script 2.3.2)", got, want)
	}
	if !tb.in(isaacSeat, "the_d6", engine.RoleItem) || !tb.in(judasSeat, "book_of_belial", engine.RoleItem) {
		t.Fatal("the starting items are not dealt (R-SETUP-08)")
	}
	// Slots fill from the deck tops (R-SETUP-03 to R-SETUP-05, Script 2.1 – 2.2).
	if got, want := tb.slotCards(g.Shop), sorted("breakfast", "synthoil"); !slices.Equal(got, want) {
		t.Fatalf("shop %v, want %v", got, want)
	}
	if got, want := tb.slotCards(g.Monsters), sorted("little_horn", "pooter"); !slices.Equal(got, want) {
		t.Fatalf("monsters %v, want %v", got, want)
	}
	if len(g.BonusSouls) != 0 || len(g.Rooms) != 0 || g.Giving {
		t.Fatal("bonus souls, a room or giving ¢ in the tutorial (ADR 043, Decision 2.3)")
	}

	// First-player roll: Isaac throws 1, Judas 6; the lowest goes first (R-SETUP-11).
	if w := g.Prompt(); w.Kind != engine.PromptThrow || w.Player != isaacSeat {
		t.Fatalf("first prompt %+v, want Isaac's first-player throw", w)
	}
	tb.run(tb.isaacAction)
	if g.Turn.Number != 1 || g.Turn.Active != isaacSeat {
		t.Fatalf("turn %d of %d, want Isaac's turn 1 (R-SETUP-11)", g.Turn.Number, g.Turn.Active)
	}
	// Loot step: Isaac draws a_penny (R-TURN-04); 3¢ (R-SETUP-10).
	if got, want := tb.cards(g.Players[isaacSeat].Hand), []engine.CardRef{"a_dime", "butter_bean", "two_cents", "a_penny"}; !slices.Equal(got, want) {
		t.Fatalf("Isaac's hand %v, want %v (R-TURN-04)", got, want)
	}
	if g.Players[isaacSeat].Cents != 3 {
		t.Fatalf("Isaac has %d¢, want 3 (R-SETUP-10)", g.Players[isaacSeat].Cents)
	}

	// A Dime!!: "Gain 10¢." 3 + 10 = 13 (card text).
	tb.apply(engine.Intent{Kind: engine.IntentPlayLoot, Objects: []engine.ObjectID{tb.handCard(isaacSeat, "a_dime")}})
	tb.run(tb.isaacAction)
	if g.Players[isaacSeat].Cents != 13 {
		t.Fatalf("Isaac has %d¢ after A Dime!!, want 13 (card text)", g.Players[isaacSeat].Cents)
	}
	// 2 Cents! is refused: one loot play a turn (R-TURN-05).
	if _, err := g.Apply(engine.Intent{Player: isaacSeat, Kind: engine.IntentPlayLoot, Objects: []engine.ObjectID{tb.handCard(isaacSeat, "two_cents")}}); err == nil {
		t.Fatal("a second loot play was taken (R-TURN-05)")
	}

	// Buy Breakfast: 10¢ (R-SHOP-03), 13 - 10 = 3; "+1 HP" (card text):
	// Isaac's 2 HP become 3. The shop refills from the top: dinner (R-SHOP-06).
	tb.apply(engine.Intent{Kind: engine.IntentPurchase})
	tb.run(func() bool { return g.Prompt().Purpose == engine.ChoosePurchase })
	tb.choose("breakfast")
	tb.run(tb.isaacAction)
	if g.Players[isaacSeat].Cents != 3 || !tb.in(isaacSeat, "breakfast", engine.RoleItem) {
		t.Fatalf("after the buy: %d¢, items %v; want 3¢ and Breakfast (R-SHOP-03, R-SHOP-04)", g.Players[isaacSeat].Cents, tb.cards(g.Players[isaacSeat].InPlay))
	}
	if g.PlayerHP(isaacSeat) != 3 {
		t.Fatalf("Isaac's HP %d, want 2 + 1 (Isaac, Breakfast)", g.PlayerHP(isaacSeat))
	}
	if got, want := tb.slotCards(g.Shop), sorted("dinner", "synthoil"); !slices.Equal(got, want) {
		t.Fatalf("shop %v, want %v (R-SHOP-06)", got, want)
	}

	// Attack Little Horn (2 HP, DC 6): 6 hits for Isaac's 1 ATK (R-ATK-12),
	// twice; it dies. Its soul goes to Isaac (R-DEATH-06, R-CARD-18), its
	// "2 loot" reward draws three_cents and four_cents, and the slot
	// refills from the top: fly (R-SHOP-06).
	tb.apply(engine.Intent{Kind: engine.IntentAttack})
	tb.run(func() bool { return g.Prompt().Purpose == engine.ChooseAttackTarget })
	tb.choose("little_horn")
	tb.run(tb.isaacAction)
	if !tb.in(isaacSeat, "little_horn", engine.RoleSoul) {
		t.Fatalf("Isaac's souls lack Little Horn: %v (R-DEATH-06)", tb.cards(g.Players[isaacSeat].InPlay))
	}
	if got, want := tb.cards(g.Players[isaacSeat].Hand), []engine.CardRef{"butter_bean", "two_cents", "a_penny", "three_cents", "four_cents"}; !slices.Equal(got, want) {
		t.Fatalf("Isaac's hand %v, want %v (Little Horn's 2 loot)", got, want)
	}
	if got, want := tb.slotCards(g.Monsters), sorted("fly", "pooter"); !slices.Equal(got, want) {
		t.Fatalf("monsters %v, want %v (R-SHOP-06)", got, want)
	}

	// End turn (R-TURN-06); Judas's turn 2 starts. In its action phase she
	// plays Bomb! at Isaac (Script 4.1); it waits on the stack.
	tb.apply(engine.Intent{Kind: engine.IntentEndTurn})
	bombOnTop := func() bool {
		n := len(g.Stack)
		return n > 0 && g.Stack[n-1].Card == "bomb" && g.Prompt().Kind == engine.PromptPriority && g.Prompt().Player == isaacSeat
	}
	tb.run(bombOnTop)
	if g.Turn.Number != 2 || g.Turn.Active != judasSeat || g.Turn.Step != engine.StepAction {
		t.Fatalf("turn %d of %d, step %v; want Bomb! in Judas's action phase of turn 2", g.Turn.Number, g.Turn.Active, g.Turn.Step)
	}
	bomb := g.Stack[len(g.Stack)-1]
	if len(bomb.Targets) != 1 || bomb.Targets[0].Kind != engine.TargetPlayer || bomb.Targets[0].Player != isaacSeat {
		t.Fatalf("Bomb! targets %+v, want Isaac (Script 4.1)", bomb.Targets)
	}
	// Judas's loot step drew a_nickel (R-TURN-04); she played only Bomb!.
	if got, want := sorted(tb.cards(g.Players[judasSeat].Hand)...), sorted("two_cents", "a_penny", "a_nickel"); !slices.Equal(got, want) {
		t.Fatalf("Judas's hand %v, want %v", got, want)
	}

	// On Judas's turn Isaac has no loot play (R-TURN-05, R-CARD-08): Butter
	// Bean! is refused. Isaac's ↷ "Play an additional loot card this turn"
	// (card text) gives one.
	bean := tb.handCard(isaacSeat, "butter_bean")
	if _, err := g.Apply(engine.Intent{Player: isaacSeat, Kind: engine.IntentPlayLoot, Objects: []engine.ObjectID{bean}}); err == nil {
		t.Fatal("Isaac played loot on Judas's turn without a loot play (R-TURN-05)")
	}
	tb.apply(engine.Intent{Kind: engine.IntentActivate, Objects: []engine.ObjectID{g.Players[isaacSeat].Character}})
	tb.run(func() bool { return bombOnTop() && len(g.Stack) == 1 })

	// Butter Bean!: "Cancel the ↷ or $ ability of an item or a loot being
	// played" (card text), aimed at Bomb!. Bomb! does nothing: Isaac keeps
	// his 3 HP.
	tb.apply(engine.Intent{Kind: engine.IntentPlayLoot, Objects: []engine.ObjectID{bean}})
	c := g.Choice
	if c == nil || c.Purpose != engine.ChooseTarget {
		t.Fatalf("no target choice for Butter Bean!: %+v", g.Prompt())
	}
	at := slices.IndexFunc(c.Targets, func(x engine.Chosen) bool { return x.StackID == bomb.ID })
	if at < 0 {
		t.Fatalf("Bomb! is not a target of Butter Bean!: %+v", c.Targets)
	}
	tb.apply(engine.Intent{Kind: engine.IntentChoose, Choice: at})
	tb.run(func() bool { return len(g.Stack) == 0 })
	if g.PlayerHP(isaacSeat) != 3 || g.Players[isaacSeat].Damage != 0 {
		t.Fatalf("Isaac's HP %d, want 3: Bomb! was cancelled (Butter Bean!)", g.PlayerHP(isaacSeat))
	}
	if !slices.Contains(tb.cards(g.Discards[engine.LootDeck]), "bomb") {
		t.Fatal("Bomb! is not in the loot discard")
	}
	return tb
}

// TestControlsScript plays the controls tutorial to its end (30.2, Done
// when 1).
func TestControlsScript(t *testing.T) {
	play(t, 1)
}

// state is what the script shows: each seat's hand, items, souls, ¢ and
// HP, the shop and the monsters.
type state struct {
	hands, inPlay  [2][]engine.CardRef
	cents, hp      [2]int
	shop, monsters []engine.CardRef
	turn           int
}

func stateOf(tb *table) state {
	var s state
	for p := range 2 {
		id := engine.PlayerID(p)
		s.hands[p] = sorted(tb.cards(tb.g.Players[p].Hand)...)
		s.inPlay[p] = sorted(tb.cards(tb.g.Players[p].InPlay)...)
		s.cents[p], s.hp[p] = tb.g.Players[p].Cents, tb.g.PlayerHP(id)
	}
	s.shop, s.monsters, s.turn = tb.slotCards(tb.g.Shop), tb.slotCards(tb.g.Monsters), tb.g.Turn.Number
	return s
}

func equalState(a, b state) bool {
	for p := range 2 {
		if !slices.Equal(a.hands[p], b.hands[p]) || !slices.Equal(a.inPlay[p], b.inPlay[p]) {
			return false
		}
	}
	return a.cents == b.cents && a.hp == b.hp && slices.Equal(a.shop, b.shop) && slices.Equal(a.monsters, b.monsters) && a.turn == b.turn
}

// TestControlsSameEveryRun: the script ends in the same state on every
// run (30.2, Done when 2). The server picks a new seed for each game
// (ADR 032), so seeds differ; one seed twice gives the same checksum.
func TestControlsSameEveryRun(t *testing.T) {
	want := stateOf(play(t, 1))
	for seed := uint64(2); seed <= 8; seed++ {
		if got := stateOf(play(t, seed)); !equalState(got, want) {
			t.Fatalf("seed %d ends in %+v, seed 1 in %+v", seed, got, want)
		}
	}
	a, errA := play(t, 5).g.Checksum()
	b, errB := play(t, 5).g.Checksum()
	if errA != nil || errB != nil || a != b {
		t.Fatalf("seed 5 twice: checksums %d, %d (%v, %v)", a, b, errA, errB)
	}
}

// TestFind: only known tutorials are found.
func TestFind(t *testing.T) {
	if tut, ok := Find("controls"); !ok || tut.Seats() != 2 {
		t.Fatalf("Find(controls) = %+v, %v", tut, ok)
	}
	if _, ok := Find("nope"); ok {
		t.Fatal("found an unknown tutorial")
	}
}
