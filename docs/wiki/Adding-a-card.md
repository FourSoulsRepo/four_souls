# Adding a card

This guide takes you from nothing to a working, tested card. Cards live in the rules engine's repo, [FourSoulsRepo/rules_engine](https://github.com/FourSoulsRepo/rules_engine); their names and texts, and the stub generator, live in this one. So first set both up side by side and link them: [Work on the modules side by side](Developer-setup#work-on-the-modules-side-by-side). Card images are not needed.

Below, `four_souls/` is this repo and `rules_engine/` the engine's clone next to it. Paths such as `cards/b2/` and `docs/rules/` are in the engine. `mise exec -- go` is the repo's Go with the link; plain `go` in `four_souls/` ignores the link.

Work in a branch of the engine:

```sh
cd ../rules_engine
git switch -c my-card
```

Cards are Go values. Each card is one short file built from the blocks listed on [Effect blocks](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Effect-blocks.md); a card the blocks cannot express gets a small Go function.

## 1. Find or make the stub

Base Game cards live in `cards/b2/`, one file per card, named after the card ID: `the_d6.go`, `a_nickel.go`. Gold Box is `cards/g2/`, Four Souls+ is `cards/fsp2/`. Challenge cards are `cards/challenge/` (ADR 028): the boss is a `MonsterCard` with `Outside`, a rule card a `ChallengeCard`; that set is not in `cards.Sets()`. A two-sided card (ADR 023) gets its back face in the same file: the front's `Back` names it, and the set list ends with the backs (Requiem's The Revenant, Trick or Treat's `treat_normhardultra`). Pieces many cards share (a character's extra loot play, "recharge an item", "deal 1 damage to a monster or player", …) live in `cards/cardkit/`; each set's `common.go` gives them short local names.

A card that an older set already has (a reprint, ADR 010) is not written again: the generator lists it under the set's `Reprints`, which only adds that set's copies to the decks.

If the card exists in `card_db`, the generator writes its stub into your engine clone, or has done so already:

```sh
cd ../four_souls
mise exec -- go run ./cmd/cardgen -set b2
```

A stub has the printed text as a comment, the game data (kind, copies, HP, ATK, DC, soul, rewards, keywords) and a `TODO(card):` line:

```go
// Bomb! (Bomb Card)
//
//	Deal 1 damage to a monster or player.
//
// TODO(card): implement the text above, then delete this line.
// Until then `go run ./cmd/cardgen` rewrites this file from card_db.
var bomb = engine.CardDef{
	Ref:    "bomb",
	Kind:   engine.LootCard,
	Copies: 4,
}
```

While the `TODO(card):` line is there the generator rewrites the file. Delete it when you start: from then on the file is yours. Keep the variable name; the set list (`set_gen.go`) refers to it.

## 2. Write the card

A zoomed card shows its full text:

![Zoomed card](images/screen-card-zoom.png)

Add what the text does. Most cards are a few blocks.

A loot card: its loot ability happens when it resolves; targets are chosen when it is played.

```go
var bomb = engine.CardDef{
	Ref:    "bomb",
	Kind:   engine.LootCard,
	Copies: 4,
	Abilities: []engine.Ability{{
		Kind:    engine.LootAbility,
		Text:    "Deal 1 damage to a monster or player.",
		Targets: []engine.TargetSpec{engine.Choose(engine.TargetMonsterOrPlayer)},
		Effects: []engine.Effect{engine.DealDamage(1, 0)},
	}},
}
```

An item with a ↷ ability and a trigger:

```go
var theD6 = engine.CardDef{
	Ref: "the_d6", Kind: engine.TreasureCard, Copies: 1, Eternal: true, Outside: true, Tap: true,
	Abilities: []engine.Ability{
		{
			Kind:    engine.Activated,
			Text:    "↷: Choose a dice roll. Its controller rerolls it.",
			Costs:   []engine.Cost{engine.Tap()},
			Targets: []engine.TargetSpec{engine.Choose(engine.TargetDiceRoll)},
			Effects: []engine.Effect{engine.RerollRoll(0)},
		},
		{
			Kind:    engine.Triggered,
			Text:    "At the end of your turn, recharge this.",
			Trigger: engine.AtEndOfYourTurn(),
			Effects: []engine.Effect{engine.RechargeSelf()},
		},
	},
}
```

A monster: stats and rewards come from the stub; "when this dies" is a trigger. On a monster card, "you" is the active player.

```go
var boomFly = engine.CardDef{
	Ref: "boom_fly", Kind: engine.MonsterCard, Copies: 1, HP: 1, DC: 4, ATK: 1,
	Rewards: []engine.Reward{{Kind: engine.RewardCents, Amount: 4}},
	Abilities: []engine.Ability{{
		Kind:    engine.Triggered,
		Text:    "When this dies, it deals 1 damage to each player.",
		Trigger: engine.WhenThisDies(),
		Effects: []engine.Effect{engine.EachPlayer(engine.DealDamage(1, engine.You))},
	}},
}
```

A custom hook, when no block fits: `EffectFunc` gets the context (`c.G` is the game, `c.Controller` the player, `c.Targets` the chosen targets) and may call the game's exported methods.

```go
Effects: []engine.Effect{engine.EffectFunc(func(c *engine.Ctx) {
	c.G.Players[c.Controller].Cents = 0
})},
```

Things decided while the card resolves ("choose a deck", "a card from your hand") are questions: see "Questions on resolution" on [Effect blocks](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Effect-blocks.md). Targets and "choose one-" are chosen when the card is played, never on resolution (R-ABIL-04).

A question and its options are never English in Go: each is a key, and its words live in `frontend/src/locales/en.json` (ADR 021). Declare a card's own keys at the top of its file and add each one to `en.json`, in its sorted place, with the words and a note that says where it shows and what each value is:

```go
// The card's own lines; their words are in en.json (ADR 021).
var (
	cheeseGraterPutBack = engine.NewKey("card.cheese_grater.put_back")
	cheeseGraterDiscard = engine.NewKey("card.cheese_grater.discard")
)
```

```json
"card.cheese_grater.put_back": {
  "text": "put it back",
  "note": "Option of Cheese Grater's question: put the revealed card back on its deck."
},
```

Questions many cards ask are shared: `cardkit.AskDiscardWhich`, `cardkit.May(key, …)` with yes and no, `engine.DeckQuestion(key)`, card and player options (`c.G.Labels`, `cardkit.PlayerLabels`). Then run `mise exec -- go test . -run TestServerKeys -update` in `four_souls/`: it lists every key in `frontend/src/locales/server-keys.json`, and fails while a key has no line in `en.json`.

A card that takes from a player no target names sets `Takes` on that ability: it steals, or makes a player discard, lose ¢, or destroy an item or soul, and picks that player only as it resolves (XV. The Devil, Joker, "each player discards their hand"). `TakesOthers` means any player but its controller; `TakesEventPlayer` means the player of the triggering event, e.g. Dead Bird's "a player rolls a 3". The server then stops "Wait for my turn" for those players while the card is on the stack, so they can still answer it (15.85). Add the card to `TestTakes` in `cards/cards_test.go`. A card whose targets name every victim (Jawbone) and damage need no `Takes`: the server sees them already.

A card whose effect acts on the attack in progress sets `Attack` on that ability, or on that "choose one-" mode: `NeedsAnAttack` ("Cancel an attack.", Lord of the Pit), `NeedsYourAttack` (The Bible), `NeedsAttackOnMonster` (Emergency Contact), `NeedsYourAttackOnMonster` (IBS). The attack counts as its target: with no such attack the card can't be played or used, and a mode is not offered (R-ABIL-40, Q-55, 19.237). An attack is in progress from its declaration till it ends; it is on a monster once its target is one. The effect checks the same on resolution with `c.G.AttackFor(need, c.Controller)`. A triggered ability needs no `Attack`: it is never played.

A condition for using an ability that is not before its colon is no cost (R-ABIL-07); it goes in `Needs`. A limit the card states ("This can't be activated during an attack.", Red Key) is `OnlyIf(say, ok)`, refused by R-ABIL-08; ? Card's copy keeps it too (19.243). A thing it acts on that no target spec names ("a monster from under this", Friendly Ball) is `ActsOn(ok)`: with none it has no valid target (R-ABIL-40), and ? Card does not offer it (19.242).

"Counter" in a card text means a counter of any kind; a named kind ("a gold counter", "levels") means only that kind (R-MECH-12, S-DCR #74, 19.270). Putting "a counter" on a card puts a general one: `engine.AddCounters(n)`, `c.G.AddCountersTo`. Counting "counters on this" reads `o.AnyCounters()`, never `o.CountersOf("")`; a named kind reads `o.CountersOf(name)`, levels `engine.LevelCounter`. Removing them: the cost `engine.RemoveCounters(n)` and the effect `engine.RemoveCountersFromThis(n)` ask the player which kind each counter is, only while the choice matters; "remove all counters" is `c.G.RemoveAllCounters`. A number the card keeps for itself among the counters, which its text names no counter (Lemegeton's owed items, a bonus soul's "the first time"), is registered with `engine.Mark(name)`: no counter, so "any counter" leaves it out.

Every number in the effect text is one Magic Marker may change (ADR 046, [Effect blocks](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Effect-blocks.md)). The shared blocks and statics list and read theirs. A number the card's own code uses is read with `c.Num(engine.NumText, 3)` (or `NumLoot`, `NumCents`, `NumDamage`, `NumRoll` when it is one of those) every time, never a plain `3`, and listed in `CardDef.Numbers: []engine.Number{{Kind: engine.NumText, Value: 3}}`. A block that prints no number ("an additional loot card") is `engine.Unprinted(…)`, a roll table "equal to the result" `engine.EqualToRoll(…)`, and the cost "Remove a counter" `engine.RemoveACounter()`. A cost "Destroy 2 items you control" or "Discard 2 loot cards" is `engine.DestroyItems(2)` or `engine.DiscardLoot(2)`: its picks come before the ability's own targets, so the effect reads those from the end of `c.Targets`. `TestMarkerNumbersMatchCardDB` (`mise exec -- go test ./cmd/cardgen` in `four_souls/`) fails until the listed numbers match the printed ones; a digit that is no number of the text gets a line with its reason in `cmd/cardgen/testdata/marker/<set>.txt`. Shared helpers in `cardkit` list and read their numbers for you: `cardkit.May` and `cardkit.ForRoller` list the numbers of the blocks they run, `cardkit.MayArgs(key, cardkit.NumArg(kind, n), blocks…)` is `May` whose question names a number as it reads now, `cardkit.DamageAnotherThanEvent(n)` is "deal n damage to another monster or player", `cardkit.Listing(e, blocks…)` does the same for a card's own closure, `cardkit.DiscardLoot(n)` is a printed "discard n loot cards" (`DiscardOne` is "a loot card", `DiscardX(x)` an unprinted count), `cardkit.PickQuestions` asks for n cards one at a time as n reads now, and `cardkit.Additional(stat)` or `cardkit.UnprintedStatic(s)` is a static written in words ("an additional time"). A question or option that prints such a number never holds the digit: its line takes `{n}` and the card passes the same `c.Num` value (`Question.Args`, or `key.Msg(engine.N("n", …))` for an option), so a marked number shows in the prompt too (32.11). A line that once held the digit keeps its key, declared with `_ = engine.NewKey(…)`, so match records still show it; the new key ends in `_n` instead of the digit.

Rules follow our rules text in `docs/rules/`; each rule has an ID such as `R-DEATH-14`. When the card text and a rule seem to disagree, add the case to `open-questions.md` instead of guessing.

## 3. Test it

A card's tests start as situation files: small JSON files that build a table, play, and say what must be true afterwards (ADR 034). The format is on [Situation payload](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md). A test the format can't say is Go. One card may have both: files for its simple cases, a `<card>_test.go` for the rest.

### Simple or complicated

A test is **simple**, so a file, when the format states its setup, its steps and its checks, and no engine state is set by hand outside `setup`. Most card tests are: play the card or use it, attack, end the turn, answer the questions; then check cents, damage, HP, items, hands, decks and discards, monsters, counters, the open question, the resolve order, events and dice values. A table of fixed cases ("Roll-: 1-2 …, 3-4 …, 5-6 …") is one file per case, not one test with a loop.

A test is **complicated**, so Go, when it needs:

* a loop that computes values;
* a check against a value read earlier in the test: `TestRulingDamageToDeadPlayer` compares the damage with the damage before the play;
* views, hidden cards, records, replay, save and load, or undo;
* helpers and engine APIs that are no game action (`cardkit.DieFaces`, `CheckInvariants`);
* random runs: whole games, fuzz, sims; or a real game start (a starting item, the first player).

A setup field or check the format lacks is added to the format first, with its line on [Situation payload](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md). A test stays Go only when that field would serve no other test, as an event's `Amount` or a question's text key.

### Where the file goes

Paths are relative to `rules_engine/`:

| The test is about | File |
|---|---|
| one card | `cards/<set>/testdata/situations/<card>/<case>.json` |
| several cards of one set together | `cards/<set>/testdata/situations/interactions/<cards>.json` |
| cards of several sets | `cards/testdata/situations/interactions/<cards>.json` |
| an engine rule, with the test sets only | `testdata/situations/<topic>/<case>.json` |

`<card>` is the card's ref (`bomb`). `<case>` says what is checked, in kebab case (`kills-the-fly.json`); an interaction is named after its cards (`lucky-foot-bomb.json`). A card the test only needs as a prop (the Fly a Bomb! kills) makes no interaction: the file goes in the tested card's folder. A folder holds only `.json` files, with no deeper levels, and the runner fails a file outside this layout. The status report counts a card as tested by its own folder or its `<card>_test.go`; an `interactions/` file does not count.

A set's first file also needs the set's runner, `situations_test.go` (`cards/b2/situations_test.go` is the model; see [Situation payload](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md), "The runner"). Base Game, Gold Box, Four Souls+, Requiem and the challenges have one.

### `source` and the expected values

Every test file has `source`: a non-empty list of what its `expect` values come from.

* `card <ref>`: the card's own text.
* `R-<TOPIC>-<NN>`: a rule in `docs/rules/`.
* `Q-<NN>`: a resolved question in `open-questions.md`; `R-07 #<N>`: an old ruling re-checked there; `S-DCR #<N>`: a Discord corrections row there; an `https://` link: a ruling outside the repo.
* An open question only in a file whose `title` says it waits for it: "(waits for Q-27, still open: checks the engine's current answer, (a))" (ADR 034 9.8). Such a file checks what the engine does today, until the owner answers.

The runner checks each form, and that the card, rule or question exists.

The expected values come from these sources, never from running the code (CLAUDE.md 5.25): write `expect` from the card text and the rules before the first run. If the run disagrees, the code is the bug: log it in `docs/roadmap/19-bugs.md` (CLAUDE.md 5.17), don't change the file to match.

Each file must fail with one expected value changed. Change a value (Cain's damage 1 to 2), run the file, see it fail, put it back. A check that passes either way checks nothing; the move of the old Go tests found several such checks.

### A worked example

Bomb! from step 2 says "Deal 1 damage to a monster or player." Its first file, `cards/b2/testdata/situations/bomb/kills-the-fly.json`:

```json
{
  "title": "Isaac plays Bomb! on the Fly (1 HP): does it die, and does Isaac get its 1¢?",
  "source": ["card bomb", "card fly", "R-CARD-07", "R-CARD-13"],
  "sets": ["b2"],
  "setup": {
    "players": [{"character": "isaac", "hand": ["bomb"]}, {"character": "cain"}],
    "active": 0,
    "monsters": ["fly", "leech"]
  },
  "action": {"player": 0, "kind": "play", "card": "bomb", "choices": ["fly"]},
  "expect": {
    "allowed": true,
    "monsters": [{"card": "fly", "dead": true}, {"card": "leech", "slot": 2, "damage": 0}],
    "after": [{"player": 0, "cents": 1}],
    "discards": {"loot": ["bomb"]}
  }
}
```

Each value has its source: the card deals 1 damage, so the Fly (1 HP, `card fly`) dies and the Leech is untouched; the active player gets the Fly's 1¢ (R-CARD-13); the played loot card goes to the loot discard (R-CARD-07). Choices answer the prompts by label: a card's ref (`"fly"`), a player (`"player 2 (cain)"`), a number, or an option's key and values (`"ask.yes"`, `"ask.keep_on_top bomb"`).

Run the card's files, one file, or the whole set's:

```sh
cd ../rules_engine
mise exec -- go test ./cards/b2 -run 'TestSituations/^bomb$/' -v
mise exec -- go test ./cards/b2 -run 'TestSituations/^bomb$/^kills-the-fly$' -v
mise exec -- go test ./cards/b2 -run TestSituations
```

Each part of `-run` between the slashes is a regular expression for one level of the subtest name, so `^bomb$` keeps out `gold_bomb` and `mega_troll_bomb`.

A mismatch names the file, the step and the value: `bomb/kills-the-fly.json, step 1 (play bomb): player 0 cents is 1, expected 2`. The card needs no Go test.

### Start from the dump

For a long setup it can be quicker to build the table with the `enginetest` helpers below and let the dump write the draft. Write a short Go test that only sets up and plays, run it with `SITUATION_DUMP`, and finish the draft as [Situation payload](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md) says ("Dump a Go test"): a `title` as a question, `source`, `expect` from the card text, `todo` removed. Then delete the Go sketch. The dump never writes `expect`.

```sh
cd ../rules_engine
SITUATION_DUMP=.cache/situations mise exec -- go test ./cards/b2 -run 'TestBombSketch$' -count=1
```

It writes `.cache/situations/b2/TestBombSketch.json` in `rules_engine/`.

### Go tests

A complicated test goes in `<card>_test.go` next to the card. The `enginetest` package builds a table, plays, and answers prompts by the same labels as the files. Each check names its source in a comment (CLAUDE.md 5.25):

```go
package b2

import "testing"

// R-07 #4, narrowed by Q-07: a dead player takes untargeted damage, but
// nothing is marked (R-MECH-16).
func TestRulingDamageToDeadPlayer(t *testing.T) {
	tb := lootTable(t, "xiii_death", "xvi_the_tower")
	tb.G.Players[0].ExtraLootPlays = 1
	tb.Play(0, "xiii_death", "player 2 (cain)")
	before := tb.G.Players[1].Damage // a value read mid-test: no file can say it
	tb.G.ForceRolls(1)               // each player takes 1 damage
	tb.Play(0, "xvi_the_tower")
	if d := tb.G.Players[1].Damage; d != before {
		t.Errorf("damage %d, want %d", d, before)
	}
}
```

Useful tools, all in `enginetest` and `cards/b2/common_test.go`:

* `enginetest.NewSetup(t, engine.SituationSetup{…}, Set)`: any table — items, hands, cents, souls, monsters, a dice roll on the stack.
* `Activate`, `Play`, `Attack`, `EndTurn`: act and settle; the strings answer the prompts in order.
* `Start`, `Choose`, `Pass`: step by step, so another player can respond.
* `tb.G.ForceRolls(6, 1, …)`: fix the next dice results.
* Every roll waits for its roller's throw; the helpers throw for them. `ThrowPending` throws by hand.
* `RevealFromDeck(card)`: put a monster deck card into play through an attack, for events.

### Run everything

A new card changes the games the engine's `TestGolden` plays, so it needs a new engine version: raise `Version` in `version.go`, then rewrite the golden file ([Fuzzing](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Fuzzing.md)):

```sh
cd ../rules_engine
GOLDEN=update mise exec -- go test -run TestGolden ./cards/
```

A card added to a set that has tests already also changes how that set's decks shuffle. A test that left a die or a deck card to chance can then fail: fix its dice (`setup.rolls`) or its deck (`setup.decks`), never its expected values. `TestKrampusWholeGames` needs a seed the players win: when it fails, pick another seed there.

Run the tests and update the status report:

```sh
cd ../rules_engine
mise exec -- go test ./cards/...
cd ../four_souls
mise exec -- go run ./cmd/cardgen -report
```

`-report` reads the cards in `-out` (by default the engine's `cards/`) and writes the engine's `docs/card-status.md`; `-report-file` writes another file instead. `cardgen` asks Go where the engine is, and stops when that is Go's read-only module cache (ADR 055).

The engine's whole check is its own task: `mise run check` in `rules_engine/` (build, vet, test, lint, wasm). The game's `mise run test` and `mise run lint` do not cover the engine.

A test fails while the report is out of date, so commit the regenerated `card-status.md` with the card. Then let the fuzzer try your card with everything else (see [Fuzzing](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Fuzzing.md)):

```sh
cd ../rules_engine
FUZZTIME=2m mise run fuzz-sets
```

Then give the bots its value (see [Bots](https://github.com/FourSoulsRepo/four_souls/blob/main/pkg/server/docs/wiki/Bots.md), "A new card set"): a loot card or an item needs a measured value, and `TestValuesFile` (`pkg/server/internal/bot`) fails until it has one. Measure the new cards, then check the bots still play their games:

```sh
cd ../four_souls
BOT_VALUES=-missing mise run bot-values   # or mise run bot-values for every card
mise run bots
```

Commit `pkg/server/internal/bot/values.json` with the card. Bot code never names a card: a card the bots play badly is fixed in their score or policy, for every such card.

## 4. A fan-made set

A set is a Go package under `cards/` of the engine with one variable, `Set`.

1. Make the folder: `cards/myset/`.
2. Add `doc.go` with the package comment, and one file per card as above.
3. List the cards in `set.go`:

   ```go
   package myset

   import engine "github.com/FourSoulsRepo/rules_engine"

   // Set is every card of My Set.
   var Set = engine.CardSet{Code: "myset", Name: "My Set", Cards: []engine.CardDef{goldenFly}}
   ```

4. Register it in `cards/cards.go`, in `Sets()`.
5. Card IDs must be unique across all sets; pick names that no official card uses.
6. With its first situation file, add `situations_test.go` as in `cards/fsp2/`: it embeds `testdata/situations` and passes the Base Game with the set (`b2.Set, Set`), since they are played together.

A fan set is played together with the Base Game, so it may be small: one card is a set. Cards of a fan set may refer to Base Game cards (a starting item, a card to search for) when the game is played with both sets.

If the set also has display data (names, text, images), add `pkg/card_db/data/myset.json` in the card data format (ADR 004), and any new printed type to `pkg/card_db/kind.go`; then `mise exec -- go run ./cmd/cardgen -set myset` in `four_souls/` writes `doc.go`, the set list (`set_gen.go`, in place of `set.go`) and the stubs for you, and the status report counts the set. Without card data the set plays, but the client shows its cards as their IDs.

After the set's cards are in: `mise run bot-values`, then `mise run bots`, as for one card.

## Where the commits go

A card is two commits, in two repos, the engine first (ADR 055, Decision 6). `cmd/cardgen` stays in this repo but writes into the engine clone: the stubs in `cards/<set>/` and `docs/card-status.md` are part of the engine commit.

1. In `rules_engine/`: commit the card and its tests in your branch once `mise run check` passes, then rebase, fast-forward and push. The engine's history stays linear; its `CLAUDE.md` has the rules.

   ```sh
   cd ../rules_engine
   git fetch origin
   git rebase origin/main
   git switch main
   git merge --ff-only origin/main
   git merge --ff-only my-card
   git push origin main
   ```

2. In `four_souls/`: go back to the pinned engine, pin the new commit, run the checks and commit. `engine-bump` changes both `go.mod` and both `go.sum`; what else changed here goes in too (`pkg/server/internal/bot/values.json`, `server-keys.json`, `en.json`, card_db).

   ```sh
   cd ../four_souls
   mise run engine-unlink
   mise run engine-bump
   mise run lint && mise run test
   ```

`engine-bump` takes pushed commits only, so a fresh clone and CI can always fetch the engine. Without push rights to the engine, open a pull request there first; the game's commit waits until it is on the engine's `main`.

## Checklist

* The file has no `TODO(card):` line.
* Its situation files pass; a complicated test is in `<card>_test.go` and passes.
* Each file names its `source` and fails with one expected value changed.
* The status report is regenerated.
* A loot card or item has its bot value: `mise run bot-values`, then `mise run bots`; `values.json` is committed with it.
* `mise run check` passes in `rules_engine/`; unlinked and with the new pin, `mise run lint` and `mise run test` pass here (see [Linters](Linters)).
* The engine commit is pushed before `mise run engine-bump` here.
* A card that takes from a player no target names sets `Takes`.
* A card that cancels an attack sets `Attack`.
* A card's own condition is in `Needs`, never in `Costs`.
* Its questions and options are keys with lines in `en.json`; `server-keys.json` is rewritten.
* Its printed numbers read through `c.Num` and match card_db (`TestMarkerNumbersMatchCardDB`).
