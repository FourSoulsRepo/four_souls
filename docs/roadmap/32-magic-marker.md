# Step 32. Magic Marker changes every printed number

Goal: Magic Marker reaches every number in effect text; then it is unbanned.

Ideas: CD-13; decision: ADR 046; rule: R-ABIL-39; questions: Q-14, Q-83.

Order: 32.1, 32.2; then 32.3 to 32.6 and 32.8 in parallel; 32.7 last.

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

### [ ] 32.3 Base Game cards (`b2`)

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

### [ ] 32.4 Gold Box cards (`g2`)

1. Goal and tasks: as 32.3, for `g2`.

### [ ] 32.5 Four Souls+ cards (`fsp2`)

1. Goal and tasks: as 32.3, for `fsp2`.

### [ ] 32.6 Requiem cards (`r`)

1. Goal and tasks: as 32.3, for `r`.

### [ ] 32.7 Unban

1. Goal: Magic Marker plays in every game.
2. Tasks:
   1. Every `todo` line left by 32.3 to 32.6 is done.
   2. Remove `magic_marker` from `alwaysBanned`; drop `TestMagicMarkerIsLeftOut`.
   3. `docs/wiki/Banned-cards.md`: drop its row.
   4. R-ABIL-39: every printed number (ADR 046).
   5. `BOT_VALUES=-missing mise run bot-values` if the card has no value.
   6. Roadmap Future item 14 and CD-13: done in step 32.
3. Done when:
   1. `mise run test`, `lint`, `frontend` and `e2e` pass.
   2. A test: a game may deal Magic Marker.

### [ ] 32.8 Challenge cards (`challenge`)

1. Goal and tasks: as 32.3, for the challenge set.
   1. Its cards: `cards/challenge/`; its file: `testdata/marker/challenge.txt`.
   2. Found by 32.2: the check covers each challenge's set too.
   3. Runs in parallel with 32.3 to 32.6; 32.7 waits for it.
