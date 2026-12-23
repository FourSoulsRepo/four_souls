# Step 32. Magic Marker changes every printed number

Goal: Magic Marker reaches every number in effect text; then it is unbanned.

Ideas: CD-13; decision: ADR 046; rule: R-ABIL-39; questions: Q-14, Q-83.

Order: 32.1, 32.2; then 32.3 to 32.6 and 32.8 in parallel; then 32.9 to 32.11 in parallel; 32.13; 32.12; 32.7 last.

## Owner request (2026-12-22)

1. Add the logic of fouronlinesouls.net: every number may change.
2. Then remove Magic Marker from the ban.
3. Sub-steps may run in parallel agents in this one session only.
   1. Later sessions go back to one agent at a time (CLAUDE.md 5.21).

## What exists

1. `pkg/rules_engine/marker.go`: kinds, `NumbersOf`, `MarkDeltas`, `MarkNumber`.
   1. Reads: `ability.go` (loot, ¢, damage), `markedTable` (rolls).
   2. Markers end at end of turn: `turn.go`.
2. `pkg/rules_engine/statics.go`: `Static`, `eachPart`, `YouHave`.
3. The card: `pkg/rules_engine/cards/r/magic_marker.go`.
   1. Tests: `cards/r/testdata/situations/magic_marker/`.
   2. Ban: `alwaysBanned` in `pkg/rules_engine/ratios.go` (19.96).
   3. `TestMagicMarkerIsLeftOut` in `cards/r/magic_marker_test.go`.
4. Printed text: `pkg/card_db/data/<set>.json`, `text.en.effects`.
   1. A precedent check: `TestThreePlusMatchesCardDB` in `cmd/cardgen`.
5. TS-Four-Souls tests to match in behavior (read only, AGPL):
   1. Brimstone "+1{ATK}" marked: ATK up by 1, back at end of turn.
   2. Modelling Clay copying Punching Bag: a marked copy, back at end of turn.
   3. Lazarus Rags: the change is cleared at end of turn.
   4. Their clone: `.cache/ts-four-souls/`; never copy its code.

## Rules for this step

1. ADR 046 is the design; follow it.
2. Expected values come from the card text (CLAUDE.md 5.25).
3. Fix game-wide (CLAUDE.md 5.24).
   1. A shared helper reads through markers once, for every card.
   2. No per-set copies of the marker logic.
4. Parallel sub-steps 32.3 to 32.6 and 32.8.
   1. Each runs in its own git worktree and branch.
   2. Each changes only its set: `cards/<set>/` and its `testdata/marker/<set>.txt`.
   3. Never `cardkit`, the engine package, locales or another set.
   4. Needs an engine or `cardkit` change: keep the `todo` line; say so in the report.
   5. The main agent merges the branches, one at a time.
5. Commit after each sub-step; gates as CLAUDE.md 5.7 to 5.10.
6. Stop after 32.7 for owner review.

## Sub-steps

### [x] 32.1 Design

1. Goal: ADR 046 and this file.
2. Tasks:
   1. Write ADR 046; add it to `docs/architecture/INDEX.md`.
   2. Add step 32 to `docs/roadmap.md`.
   3. Q-14 and CD-13: the owner's choice.
3. Done when:
   1. The docs are committed on `step-32-magic-marker`.

### [x] 32.2 Engine core and the check

1. Goal: the ADR 046 machinery, shared blocks and statics, and the check.
2. Tasks:
   1. `Number.Stat`, `Marker.Stat`; kinds `NumStat`, `NumText` (ADR 046 items 1, 2).
   2. `CardNumbers(d)`, `CardDef.Numbers`, `Ctx.Num`, `Game.Num`.
   3. `NumbersOf` uses `CardNumbers` for every face.
   4. Statics with a fixed printed amount: listed and read through markers.
      1. List which stats have a printed amount; flag stats have none.
   5. Every shared effect block with a fixed number: listed and read.
      1. Search `pkg/rules_engine` and `cards/cardkit` for blocks and helpers.
      2. Add a kind only when the label would be wrong as `NumText`.
   6. Labels: `ask.number.stat`, `ask.number.text` and any new kind.
      1. In every locale the i18n check asks for; ru lines Russian only.
   7. `TestMarkerNumbersMatchCardDB` in `cmd/cardgen` (ADR 046 item 7).
      1. Digits and circled digits (❶ … ❻, ➀ … ➅) count.
      2. Write the `todo` lines for every set the first run reports.
      3. Lasting exceptions need a reason that is not `todo`.
   8. Situation tests, values from card text:
      1. Brimstone: +1 ATK marked to 2; ATK 3; back to 2 at end of turn.
      2. A "+1 HP" item marked; HP up by 1, back at end of turn.
      3. A "−1" static (a curse or a monster bonus), if one exists.
      4. A copy (Modelling Clay or another copier) marked, as TS-Four-Souls checks.
   9. Wiki `Effect-blocks.md`: the Magic Marker sentence.
3. Done when:
   1. `mise run test`, `mise run lint`, `mise run frontend` pass.
   2. The check passes with the `todo` lines; their count is in the commit message.

### [x] 32.3 Base Game cards (`b2`)

1. Goal: no `todo` line left in `cmd/cardgen/testdata/marker/b2.txt`.
2. Tasks:
   1. For each line: read the card's text and code.
   2. The code reads the number with `c.Num` and lists it in `Numbers`.
   3. Or a lasting exception with its reason (not a number of effect text).
   4. Set-local helpers (e.g. `damageAPlayer`) read through `c.Num` once.
   5. A situation test for at least one card per helper changed.
3. Done when:
   1. The check passes; `mise run test` and `mise run lint` pass.
   2. The report lists lines left as `todo` and why.

### [x] 32.4 Gold Box cards (`g2`)

1. Goal and tasks: as 32.3, for `g2`.

### [x] 32.5 Four Souls+ cards (`fsp2`)

1. Goal and tasks: as 32.3, for `fsp2`.

### [x] 32.6 Requiem cards (`r`)

1. Goal and tasks: as 32.3, for `r`.

### [x] 32.7 Unban

1. Goal: Magic Marker plays in every game.
2. Tasks:
   1. Every `todo` line left by 32.3 to 32.6 is done.
   2. Remove `magic_marker` from `alwaysBanned`; drop `TestMagicMarkerIsLeftOut`.
   3. `docs/wiki/Banned-cards.md`: drop its row.
   4. R-ABIL-39: every printed number (ADR 046).
   5. `BOT_VALUES=-missing mise run bot-values` if the card has no value.
   6. Roadmap Future item 14 and CD-13: done in step 32.
   7. `open-questions.md` "Rulings to revisit": the Q-14 row (ADR 046).
   8. Q-101 to Q-103 stay parked: no rule card, bonus soul or own number.
3. Done when:
   1. `mise run test`, `lint`, `frontend` and `e2e` pass.
   2. A test: a game may deal Magic Marker.
4. Notes:
   1. `TestMagicMarkerIsDealt` (`cmd/cardgen`): the copies card_db prints.
   2. One more loot card changes every seeded deal.
   3. Krampus and Trick won seeds re-picked: 14, and 76.
   4. Of the four lost games, only Krampus Hard 11 played Magic Marker.
   5. Win rates over seeds 1 to 40 match with and without the card.
   6. `alwaysBanned` stays, empty, for the next such card.

### [x] 32.8 Challenge cards (`challenge`)

1. Goal and tasks: as 32.3, for the challenge set.
   1. Its cards: `cards/challenge/`; its file: `testdata/marker/challenge.txt`.
   2. Found by 32.2: the check covers each challenge's set too.
   3. Runs in parallel with 32.3 to 32.6; 32.7 waits for it.

## Owner decisions (2026-12-22, after 32.3 to 32.8)

1. Everything below is done before the unban (32.7).
2. Rule cards are no target for now (Q-101, parked).
3. Bonus souls are no target for now (Q-102, parked).
4. Magic Marker's own "by 1", "1" and "6" stay fixed (Q-103, parked).
   1. They become lasting exceptions in `r.txt`, with "Q-103".

## Ownership in 32.9 to 32.11

1. They run in parallel worktrees; each owns its files only.
2. 32.9: the engine package (not `cards/`), and its cards in its tasks.
3. 32.10: `cards/cardkit/` and set code, except the cards 32.9 and 32.11 own.
4. 32.11: `frontend/src/locales/`, and the cards named in its tasks.
5. A change in a file another owns: leave a note in the report instead.

### [x] 32.9 Engine gaps

1. Goal: the `todo` lines that need the engine are gone.
2. Tasks:
   1. Curse of Fatigue (g2): "at most 1 item" reads through markers (`turn.go`).
   2. Cursed Lil Haunt (r): "roll 2 dice" reads through markers.
   3. Eternal D6 (r): "a 2 or 3 becomes a 1" reads through markers (R-DICE-12).
   4. Contract from Below (b2), Ibs (r): a cost count that reads through markers.
      1. "Destroy 2 items you control"; "Discard 2 loot cards".
   5. A cost written in words: "Remove a counter" lists no 1.
      1. E.g. The Poop, Hemoptysis; every card with `RemoveCounters(1)` in words.
   6. Magic Marker's "1" and "6": lasting exceptions with "Q-103".
   7. Rerun the `MARKER_TODO=1` rewrite; then the check.
   8. Tests per card, values from the card text.
3. Done when:
   1. No `todo` line names these cards; `mise run test` and `lint` pass.

### [x] 32.10 cardkit cleanup

1. Goal: one shared helper per number pattern; no set-local copies (CLAUDE.md 5.24).
2. Tasks:
   1. One `cardkit` "discard n loot cards"; b2 `discardLoot` and fsp2 `discard` use it.
   2. `cardkit.DiscardOne` lists its number when printed.
   3. `cardkit.May` and `cardkit.ForRoller` list the numbers inside them.
      1. Then drop r's `listing(...)` wrappers and b2's `Numbered` workarounds.
   4. One helper for an unprinted static ("an additional …").
      1. b2 `additional`, g2 More Options and r use it.
   5. `OneOnTop`'s "Put 1 on top" reads through markers.
      1. b2 IV. The Emperor, IX. The Hermit, XVIII. The Moon.
   6. Search every set for the same patterns; the report lists every card checked.
3. Done when:
   1. The check, `mise run test` and `lint` pass; no `todo` line for the Tarot cards.
4. Notes:
   1. A marked "Put 2 on top" asks twice; the first card picked ends on top.
   2. Picks one at a time: `cardkit.PickQuestions`, `LeftAfter`, `Picked`.

### [x] 32.11 Prompts that print a number

1. Goal: a prompt shows the number as it is now, marked or not.
2. Tasks:
   1. A locale line with a fixed digit gets a `{n}` argument.
   2. The card passes its `c.Num` value.
   3. Found so far (32.3 to 32.6):
      1. `card.sacred_heart.change_the_1_to_a`, `card.greedling.who_loses_7`.
      2. `card.moms_box.loot_1_then_discard_a`, `card.moms_razor.deal_1_damage_to_them`.
      3. `card.sleight_of_hand.look_at_the_top_5`, `card.hand_me_downs.loot_1_if_you_do`.
      4. `card.holy_greedling.gain_3`, `card.planetarium.gain_1_treasure`.
      5. `card.red_ghost.which_player_takes_1_damage`, `card.lodestone.which_monster_gains_1_dc`.
      6. `card.spelunker_hat.look_at_the_top_3`; Gimpy's and P.H.D.'s options.
   4. Search every `card.*` key with a digit for the same; fix them all.
   5. Every locale that has the line; ru lines Russian only.
3. Done when:
   1. `mise run test`, `lint`, `frontend` pass; the report lists every key checked.

### [x] 32.12 Cross-set tests with the real card

1. Goal: Magic Marker played for real on the cards 32.3 to 32.6 tested by hand.
2. Tasks:
   1. Situations in `cards/testdata/situations/interactions/`, values from card text.
   2. b2: Carrion Queen's 5; Curse of Amnesia's 2; Belly Button and Champion Belt options.
   3. g2: Imp's 3; 9 Volt's 2; Pills! on the stack; Mom's Knife; Wooden Nickel offered nothing.
   4. fsp2: Bony's +2 ATK; Ansuz being played; Cursed Eye's 6; Gimpy; Telepathy for Dummies.
   5. One for each engine gap of 32.9.
3. Done when:
   1. `mise run test` and `lint` pass.
4. Notes:
   1. IBS has no situation file: a step settles the whole stack.
   2. So no step can answer the steal after Magic Marker resolves.
   3. `TestMarkedIBSDiscardCount` (`cards/r`) plays the real card instead.

### [x] 32.13 Follow-ups from 32.9 to 32.11

1. Goal: the gaps the three parallel agents reported are closed.
2. Tasks:
   1. An `Unprinted` block reads no markers (engine).
      1. Seen: XL Floor ("expand by 1" and its extra attack), Tick.
      2. Check every `Unprinted` card for the same clash.
   2. `cardkit.AskDeal1DamageTo` prints a fixed 1.
      1. A new `{n}` key; the old one kept for match records (ADR 046 item 14).
      2. Users: r `damageOtherThanEvent`, fsp2 `damageAnotherThan`.
   3. A `cardkit.May` that takes question values.
      1. The 7 inline yes/no questions of 32.11 use it (CLAUDE.md 5.24).
      2. Mom's Box, Mom's Razor, Sacred Heart, The Missing Page, Holy Greedling, Planetarium, The Mirror.
   4. Drop wrappers that `May` now makes redundant.
      1. Mom's Box `Numbered`; Holy Greedling and Planetarium `listing`.
   5. Labels for flag stats with a number.
      1. Curse of Fatigue's recharge limit; Cursed Lil Haunt's dice.
      2. `statNumberKeys` in `marker.go` and their en.json lines.
   6. The boost text "a 2 or 3 becomes 1" (`rollToOneKey`) reads Eternal D6's numbers.
3. Done when:
   1. `mise run test`, `lint`, `frontend` and `e2e` pass.
