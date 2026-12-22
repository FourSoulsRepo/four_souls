# 46. Magic Marker changes every printed number

* **Status:** Accepted
* **Date:** 2026-12-22
* **Authors:** @HardDie

---

## Context

1. Magic Marker: "Change a number in the effect text of a card in play or loot being played by 1 till end of turn."
2. The engine knows four kinds of number (R-ABIL-39, Q-14).
   1. Loot N, gain N¢, deal N damage, roll results in a roll table.
   2. Stat bonuses ("+1 ATK") and numbers inside card code are out of reach.
3. So the card is banned from every game (19.96).
4. About 370 of 663 cards print a number in their effect text.
   1. 77 of them have a fixed stat bonus.
   2. Counted from the ability texts on 2026-12-22.
5. TS-Four-Souls (fouronlinesouls.net) builds effects from card text.
   1. It edits every digit in the text, then builds the effects again.
   2. Our cards are Go code, so that way is closed to us.
6. Owner (2026-12-22): every number, as there; then unban (CD-13).

## Considered options

1. **Shared blocks, statics and a per-card list, checked against card_db**
   1. Won. Most numbers come for free; card code lists the rest.
   2. A test against the printed text finds every number left out.
2. **Parse numbers out of the ability text at run time**
   1. Lost. Our effects are code; a changed text changes nothing.
3. **Only stat bonuses and more shared blocks**
   1. Lost. Numbers in card code stay out of reach; the card stays partial.

## Decision

Use option 1.

1. A number is one value of one kind on one object.
   1. `Number` gets a `Stat` field, used by the stat kind only.
   2. `Marker` gets the same field; JSON `stat,omitempty`.
   3. A value printed twice in one kind is one number (Q-83, parked).
2. New kinds, appended to `NumberKind`; old values keep their numbers.
   1. `NumStat`: a fixed amount of a static ("+1 ATK", "+1 HP").
   2. `NumText`: any other printed number, read by card code.
   3. More shared-block kinds may follow (heal, treasure, …).
3. Where numbers come from, in this order:
   1. Shared effect blocks, as now.
   2. Statics with a fixed `Amount` whose number is printed.
   3. `CardDef.Numbers`: the numbers a card's own code reads.
4. Statics.
   1. The number is the amount without its sign.
   2. `eachPart` reads it through the markers and keeps the sign.
   3. A flag stat (`StatLockOthers` …) has no number unless its card lists one (item 13).
   4. A `Value` func has no fixed number; its card lists one if printed.
5. Card code.
   1. It reads a printed number with `c.Num(kind, n)`.
   2. Outside a `Ctx`: `g.Num(src, kind, n)`.
   3. The card lists the same `Number` in `CardDef.Numbers`.
6. `CardNumbers(d CardDef)` lists a card's numbers without a game.
   1. `NumbersOf(id)` uses it for every face of the object.
7. Check: `TestMarkerNumbersMatchCardDB` in `cmd/cardgen`.
   1. Printed values: digits in the card_db English effect lines.
   2. Every printed value is a value of `CardNumbers`.
   3. Every value of `CardNumbers` is printed.
   4. Exceptions: `cmd/cardgen/testdata/marker/<set>.txt`.
   5. A line: card ref, value, reason.
   6. A `todo` reason is work left; step 32 ends with none.
8. Limits stay as the card says.
   1. A change is by 1; the result is 1 to 6 (19.285).
   2. A number above 6 is listed but has no change.
9. Records.
   1. Magic Marker was in no game (19.96).
   2. So new options in its questions break no record.
10. Magic Marker leaves `alwaysBanned` when the check has no `todo`.
11. Helpers for shared code (32.2).
   1. `Numbered(e, ns…)`: a closure block lists the numbers it reads.
   2. `Trigger.Numbers`: the roll a trigger waits for, as `NumRoll`.
   3. `Unprinted(e)`: a number the card writes in words ("an additional").
   4. `EqualToRoll(each)`: a roll table whose results are not printed.
   5. A number inside a roll range (the 2 of "1-3") is not printed.
   6. A stat outside a `Ctx`: `g.NumberNow(src, n)` with `n.Stat`.
12. Labels (32.2).
   1. A stat number is named by its stat: `ask.number.stat.<stat>`.
   2. So "+1 ATK" and "+1 HP" on one card read apart.
   3. `NumText` reads `ask.number.text`: "the number 2".
   4. A flag stat a card lists has a label too (`listedStatKeys`, 32.13).
13. Engine gaps (32.9).
   1. Every fixed static amount reads through markers, flag stats too.
   2. A flag stat's card lists its printed amount as `NumStat`.
   3. Curse of Fatigue: the recharge limit is the smallest amount.
   4. A limit above 1 asks once per item; `Choice.Amount` keeps the picks left.
   5. Cursed Lil Haunt: the static's amount is the dice count; 1 is a plain roll.
   6. Eternal D6: its "2 or 3" and "1" are `NumRoll` numbers of the boost's source.
   7. `DestroyItems(n)`, `DiscardLoot(n)`: costs whose n picks are the first targets.
   8. Their effects find their own targets from the end of `c.Targets`.
   9. Unmarked, they ask the same questions as the old fixed target lists.
   10. `RemoveACounter()`: "Remove a counter", with no number.
   11. Magic Marker's own 1 and 6 are lasting exceptions (Q-103).
14. Prompts (32.11).
   1. A card question or option names a number as it reads now.
   2. Its line takes `{n}`; the card passes its `c.Num` value.
   3. The old line with the digit keeps its key, for match records.
   4. The new key replaces the digit with `n`.
   5. Shared questions do the same: `cardkit.MayArgs`, `DamageAnotherThanEvent` (32.13).
15. Unprinted blocks (32.13).
   1. A block inside `Unprinted` or `EqualToRoll` reads no markers.
   2. So a marked "1" of the text leaves "an additional time" at one.
   3. Seen on XL Floor, Tick, Magic Skin and six more cards.
   4. Engine blocks read with `Ctx.num`; it skips markers there.
   5. Card code's `c.Num` still reads them: its number is printed.
16. Effect lines on a player (32.13).
   1. A line that prints numbers sends them: `StatSourceView.Numbers`.
   2. Eternal D6's `roll_to_one` sends its 2, 3 and 1 as they read now.
   3. The client shows `stats.effect.roll_to_one_n`; with none, the old line.

## Consequences

### Positive

1. Magic Marker can play in every game.
2. A new card with a printed number fails the check until it lists it.

### Negative and risks

1. Card code must read numbers through `c.Num`; a plain literal is missed.
   1. The check sees the list, not the code.
   2. Situation tests on chosen cards cover the reading.
2. The value-only check cannot tell two kinds with one value apart.

### Neutral

1. R-ABIL-39 becomes "every printed number"; Q-14 gets the owner's (b).
2. A number printed twice still changes in every place (Q-83).
