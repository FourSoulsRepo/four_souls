# Step 19. Bugs

Goal: every bug report is logged, fixed, and reviewed the same way.

This step never closes; new reports are appended.

## Rules for this step (owner, 2026-10-14)

1. Every bug report gets an item here: `19.N`, the next free number.
   1. Logged before any code change.
   2. Appended at the end; numbers never change.
2. An item has the sub-step format plus:
   1. Report: who, when, and what they saw.
   2. Cause: found in the match record or the code.
3. A fix follows the roadmap rules (`README.md`).
   1. Tests come with the fix.
   2. Docs in the same change: use cases, ADRs, wiki.
   3. Gates pass: `make lint`; `make frontend e2e` for frontend changes.
4. A screen change gets before and after screenshots.
   1. They go to `.cache/screenshots/19.N/before/` and `after/`.
   2. Never committed to the repo.
   3. The review message links each screenshot file.
5. Commit after each fixed bug; stop for the owner's review.
   1. The owner marks it solved; then "Owner notes".
6. Branch: the fix goes on the step branch in work.
   1. No `step-19` branch; fixes merge with that step.
7. Every item gets a group in "Bugs by system" below.
   1. The group is where the cause was, not where it showed.
   2. Add the item to its row and update the count.
   3. A new kind of cause gets a new row at the end.

## Bugs by system

| ID | Group                                    | System     | Items                                                  | Count |
|----|------------------------------------------|------------|--------------------------------------------------------|-------|
| A  | Rules: a card or rule coded wrong        | Engine     | 19.22, 19.23, 19.25, 19.27, 19.36, 19.46, 19.60, 19.61, 19.62, 19.64, 19.65, 19.66, 19.92, 19.94, 19.95, 19.97, 19.104, 19.105, 19.144, 19.150, 19.151, 19.110, 19.195, 19.222, 19.223, 19.225, 19.226, 19.233, 19.236, 19.237, 19.238, 19.241, 19.242, 19.243, 19.256, 19.258, 19.259, 19.260, 19.261, 19.262, 19.263, 19.264, 19.265, 19.266, 19.267, 19.268, 19.270, 19.271, 19.272, 19.273, 19.274, 19.283, 19.284, 19.285, 19.286, 19.287, 19.288, 19.289, 19.290, 19.291, 19.297, 19.298, 19.299, 19.300, 19.308 | 65 |
| B  | Events and view: data never sent         | Engine     | 19.2, 19.9, 19.11, 19.39, 19.67, 19.71, 19.72, 19.73, 19.90, 19.106, 19.173, 19.174, 19.175, 19.176, 19.178, 19.188, 19.192, 19.193, 19.232, 19.244, 19.301, 19.302 | 22 |
| C  | Card data: wrong values in `card_db`     | Card data  | 19.24, 19.45, 19.224, 19.281, 19.292                   | 5     |
| D  | View data sent, never drawn              | Client     | 19.5, 19.29, 19.30, 19.74, 19.111, 19.147, 19.157, 19.180, 19.181, 19.182, 19.183, 19.184, 19.185, 19.186, 19.187, 19.269, 19.305 | 17 |
| E  | Playback, animations, history            | Client     | 19.1, 19.3, 19.4, 19.6, 19.13, 19.41, 19.52, 19.54, 19.69, 19.130, 19.134, 19.136, 19.138, 19.139, 19.141, 19.191, 19.306, 19.315, 19.317 | 19 |
| F  | Layout and visuals                       | Client     | 19.15, 19.26, 19.40, 19.49, 19.50, 19.76, 19.88, 19.99, 19.102, 19.118, 19.119, 19.167, 19.200, 19.230, 19.316, 19.320, 19.322 | 17 |
| G  | Prompts: the choice is unclear           | Client     | 19.16, 19.17, 19.19, 19.42, 19.303                     | 5     |
| H  | Lobby and rejoin                         | Server     | 19.32, 19.148, 19.166, 19.198, 19.253, 19.254 | 6 |
| I  | e2e test logic: the app was right        | e2e        | 19.7, 19.8, 19.10, 19.18, 19.21, 19.28, 19.31, 19.34, 19.37, 19.48, 19.58, 19.70, 19.79, 19.80, 19.81, 19.82, 19.85, 19.87, 19.98, 19.100, 19.112, 19.113, 19.114, 19.115, 19.116, 19.123, 19.122, 19.125, 19.126, 19.127, 19.120, 19.128, 19.132, 19.133, 19.137, 19.152, 19.154, 19.163, 19.164, 19.165, 19.158, 19.169, 19.194, 19.197, 19.217, 19.231, 19.239, 19.240, 19.246, 19.247, 19.275, 19.278, 19.279, 19.295, 19.318, 19.319, 19.321, 19.323, 19.324, 19.326, 19.327 | 61 |
| J  | e2e under load, or cause not found       | e2e        | 19.12, 19.14, 19.20, 19.33, 19.35, 19.38, 19.43, 19.44, 19.51, 19.53, 19.55, 19.56, 19.57, 19.75, 19.77, 19.89, 19.101, 19.103, 19.107, 19.117, 19.121, 19.140, 19.159, 19.161, 19.162, 19.168, 19.170, 19.171, 19.172, 19.179, 19.189, 19.196, 19.202, 19.203, 19.219, 19.220, 19.276, 19.277, 19.293, 19.294, 19.296, 19.310, 19.325 | 43 |
| Q  | Load tool: a lost connection ends a game | Go tools   | 19.108, 19.131                                         | 2     |
| K  | Build and release files                  | Release    | 19.47, 19.59, 19.83, 19.91, 19.201, 19.218, 19.304     | 7     |
| L  | Not a bug: the app follows a ruling      | None       | 19.63, 19.129, 19.309                                  | 3     |
| M  | Go test setup: the code was right        | Go tests   | 19.68, 19.245, 19.282                                  | 3     |
| N  | A missing control: no way to do it       | Server     | 19.84                                                  | 1     |
| O  | Reconnect: old connection state kept     | Client     | 19.78, 19.86, 19.190                                   | 3     |
| P  | A missing setting: no way to change it   | Client     | 19.93                                                  | 1     |
| R  | Vitest setup: a test sees stale files    | Vitest     | 19.124                                                 | 1     |
| S  | Sound: media players never released      | Client     | 19.135                                                 | 1     |
| T  | Events and view: data sent too early     | Engine     | 19.142                                                 | 1     |
| U  | Save and load: a running effect lost     | Engine     | 19.143                                                 | 1     |
| V  | Flow: an extra step the player must take | Client     | 19.149, 19.250, 19.251                                 | 3     |
| W  | Undo and redo: replay differs            | Engine     | 19.177                                                 | 1     |
| X  | Bots: a bot or its driver wrong          | Bots       | 19.199, 19.204, 19.205, 19.206, 19.207, 19.208, 19.209, 19.210, 19.211, 19.212, 19.213, 19.214, 19.215, 19.216, 19.221, 19.307 | 16 |
| Y  | A left game: its step state kept         | Client     | 19.227                                                 | 1     |
| Z  | Situation runner: a check checks nothing | Go tests   | 19.234                                                 | 1     |
| AA | Situation setup: a start-of-turn duty lost | Engine   | 19.235                                                 | 1     |
| AC | Keys: a screen ignores Esc               | Client     | 19.249, 19.252                                         | 2     |
| AD | Go to client: a nil list sent as null    | Server     | 19.248                                                 | 1     |
| AE | Timer or kick: no forced answer          | Server     | 19.255                                                 | 1     |
| AF | e2e test: fails once, cause not found     | e2e        | 19.257, 19.280                                         | 2     |
| AG | Wire encoder: a view field never sent    | Server     | 19.311                                                 | 1     |
| AH | Name check: a cleaned name still refused | App        | 19.312                                                 | 1     |
| AI | Lobby and game: one client in both       | Server     | 19.313                                                 | 1     |
| AJ | Stopped owner: its queue still takes work | Server    | 19.314                                                 | 1     |

Totals by system (293 items):

| System    | Groups  | Count |
|-----------|---------|-------|
| Engine    | A, B, T, U, W, AA | 90 |
| Card data | C       | 3     |
| Client    | D–G, O, P, S, V, Y, AC | 64 |
| Server    | H, N, AD, AE, AG, AI, AJ | 12 |
| e2e       | I, J    | 91    |
| Release   | K       | 6     |
| None      | L       | 2     |
| Go tests  | M, Z, AB | 3    |
| Go tools  | Q       | 2     |
| Vitest    | R       | 1     |
| Bots      | X       | 15    |
| App       | AH      | 1     |

---

### [x] 19.1 Roll results in the history

1. Goal: the history shows the roll result the game used.
2. Report (owner, 2026-10-14)
   1. Play test; record `2026-10-14-173137-g1_Gaijin_Oleg.fsrec`.
   2. Polycephalus: "the next attack roll this turn has -2".
   3. The history did not show the -2; it looked ignored.
3. Tasks:
   1. Find the cause in the match record.
   2. Show the die and the result when they differ.
   3. The strip's die shows the result.
4. Done when:
   1. Vitest: a changed roll shows both numbers; an unchanged one, one.
   2. e2e test: a changed attack roll in the strip and the panel.
   3. Use case UC-15 updated.
5. Cause
   1. Engine is right: Polycephalus's trigger adds a one-shot boost.
   2. The next attack roll uses it up (`useNextAttackRoll`).
   3. Record: die 6, `roll_resolved` 4; the 4 hit.
   4. The history used `stack_resolved`: the die before changes.
   5. `roll_resolved`, the result, was never shown.
   6. Same for every roll change, e.g. a +1: "rolled 5" for a 6.
6. Result (2026-10-14)
   1. A changed roll reads "Roll — attack roll (rolled 6 → 4)".
   2. The strip's die and line show the result: "rolls 4".
   3. An unchanged roll reads as before: "(rolled 6)".
   4. Engine, protocol and records unchanged.
   5. Screenshots: `.cache/screenshots/19.1/before/` and `after/`.
7. Owner notes (2026-10-14)
   1. Owner marks 19.1 solved.

### [x] 19.2 Heal popup after 1-Up

1. Goal: the heal popup shows the HP a player got back.
2. Report (owner, 2026-10-14)
   1. Play test; record `2026-10-14-173137-g1_Gaijin_Oleg.fsrec`.
   2. Lazarus died on his turn with 1-Up.
   3. The popup said +1 HP; his HP went up by 2.
3. Tasks:
   1. Find the cause in the match record.
   2. Every HP a death prevention gives back gets a `healed` event.
   3. 1-Up shows one popup with the full amount.
4. Done when:
   1. Engine test: 1-Up heals in one event for the full amount.
   2. Engine test: Guppy's Collar emits a `healed` event for 1 HP.
   3. Old records still replay.
5. Cause
   1. Step 196: Leech's combat damage leaves Lazarus at 0 of 2 HP.
   2. Step 198: 1-Up resolves; `healed` amount 1.
   3. `PreventYourDeath` sets HP to 1 with no `healed` event.
   4. 1-Up's heal to full then emits only the rest: +1.
   5. Broken Ankh and Guppy's Collar show no heal at all.
6. Result (2026-10-14)
   1. `PreventYourDeath` emits `healed` for the HP it gives back.
   2. New block `PreventYourDeathHealFull`: one `healed` to full.
   3. 1-Up uses it: popup "+2 HP" for Lazarus at 0 of 2 HP.
   4. Broken Ankh and Guppy's Collar now show "+1 HP".
   5. Events are not in the checksum; the owner's record replays.
   6. No frontend change; the popup is short, so no screenshots.
7. Owner notes (2026-10-14)
   1. Owner marks 19.2 solved.

### [x] 19.3 Deck attack: the monster lands before the roll

1. Goal: on a deck attack the monster is in its slot before the dice roll.
2. Report (owner, 2026-10-14)
   1. A player attacks the top of the monster deck.
   2. The dice roll plays first.
   3. Only then the monster appears in the chosen slot.
3. Tasks:
   1. Find the cause in the code.
   2. A card put into a slot flies there and stays until the board redraws.
   3. Effects after it, like the attack roll, play over the placed card.
4. Done when:
   1. Vitest: a slot reveal gives a place effect before the dice.
   2. e2e test: the placed card is on the slot while the dice plays.
   3. Use case updated.
5. Cause
   1. Engine order is right: `placeRevealed` puts the card in the slot.
   2. `startAttack` then rolls; both land in one update.
   3. Playback plays an update's effects, then draws its board.
   4. So the dice plays before the board shows the monster in the slot.
6. Result (2026-10-14)
   1. New `place` effect: the card flies from its deck to the slot.
   2. It stays there, drawn by `Effects`, until the board redraws.
   3. Order now: reveal, the card lands in its slot, the attack roll.
   4. Shop refills get the same fly into their slot.
   5. Engine, protocol and records unchanged.
   6. Screenshots: `.cache/screenshots/19.3/before/` and `after/`.
7. Owner notes (2026-10-14)
   1. Owner marks 19.3 solved.

### [x] 19.4 Deck attack shows the monster large twice

1. Goal: a deck attack shows the revealed monster large once.
2. Report (owner, 2026-10-14)
   1. Found while fixing 19.3.
   2. The monster shows large when it is drawn.
   3. It shows large again when it goes into the slot.
3. Tasks:
   1. Find the cause in the code.
   2. A card shown large in the update before is not shown again.
   3. It still flies into its slot (19.3).
4. Done when:
   1. Vitest: a card revealed in the update before gets no second reveal.
   2. e2e test: one large reveal for a deck attack.
   3. Use case updated.
5. Cause
   1. `attackDeck` emits `card_revealed` for the drawn card.
   2. `placeRevealed` puts it in the slot; `putInSlot` emits it again.
   3. Playback shows every `card_revealed` large.
6. Result (2026-10-14)
   1. A card the update before revealed gets no second large reveal.
   2. A deck attack: one large reveal, then the card flies to its slot.
   3. Other reveals and refills show large as before.
   4. Engine, protocol and records unchanged.
   5. Screenshots: `.cache/screenshots/19.4/before/` and `after/`.
7. Owner notes (2026-10-14)
   1. Owner marks 19.4 solved.

### [x] 19.5 Revealed hands show as backs

1. Goal: a revealed opponent's hand shows its cards face up.
2. Report (owner, 2026-10-14)
   1. A player controls Guppy's Eye.
   2. "Each other player plays with their hand revealed."
   3. The opponents' hands still show only card backs.
3. Tasks:
   1. Find the cause in the code.
   2. An opponent's hand the view sends shows face up, fanned.
   3. Each card zooms on hover, like other table cards.
   4. A hidden hand stays backs with its count.
4. Done when:
   1. e2e test: a revealed hand shows its cards at the top and sides.
   2. e2e test: the hand zooms a card on hover.
   3. Use case UC-12 updated.
5. Cause
   1. Engine is right: `View` sends the hand under `StatRevealHand`.
   2. `OpponentArea` always draws `HiddenHand` from `hand_size`.
   3. It never reads `player.hand`; no screen ever drew it.
6. Result (2026-10-14)
   1. A hand the view sends shows face up: `RevealedHand`.
   2. Same fan, place and count as the backs; every card shows.
   3. At the top the cards hang past the edge, turned to their owner.
   4. Hover a card to read it in full.
   5. Engine, protocol and records unchanged.
   6. Screenshots: `.cache/screenshots/19.5/before/` and `after/`.
7. Owner notes (2026-10-15)
   1. Owner marks 19.5 solved.

### [x] 19.6 Deck attack: the monster lands in its slot twice

1. Goal: a card that flies into its place does not appear there again.
2. Report (owner, 2026-10-15)
   1. A player attacks the top of the monster deck.
   2. The monster flies to its slot; the dice roll plays.
   3. Then the same monster appears in the slot again.
   4. Not the first animation clash: 19.3 and 19.4 were the same kind.
   5. Owner asks for a rule and a check against animation clashes.
3. Tasks:
   1. Find the cause in the code.
   2. One card gets one arrival animation per update.
   3. List every animation in one place, with what it owns.
   4. A check that finds two animations on one card.
   5. A rule for new animations; research how others solve it.
4. Done when:
   1. Vitest: the clash check finds a double arrival and a double reveal.
   2. e2e test: a deck attack's monster does not pop in after it lands.
   3. Every e2e test fails on an animation clash.
   4. ADR and wiki page for the rule; use case updated.
5. Cause
   1. The client has two sources of animation.
   2. Events: the `place` effect flies the monster to its slot (19.3).
   3. The view: `Card` pops in whenever a new `objectId` mounts.
   4. The slot's card gets a new ID, so it popped in after it landed.
   5. Looted and discarded cards did the same after their fly.
   6. Nothing listed the animations or checked two on one card.
6. Result (2026-10-15)
   1. Effects claim the card they bring or show: `animations.ts`.
   2. `Card` does not pop in a card an effect brought that update.
   3. A clash is logged and skipped; e2e tests fail on any.
   4. Every animation has an `anim: <id>` tag.
   5. `docs/wiki/Animations.md` lists them; Vitest checks the list.
   6. ADR 012 holds the rule and the research.
   7. Engine, protocol and records unchanged.
   8. Screenshots: `.cache/screenshots/19.6/before/` and `after/`.
7. Owner notes (2026-10-15)
   1. Owner marks 19.6 solved.
   2. Claims stay on cards; zones get them with a second source.

### [x] 19.7 Buy is lit, then the purchase fails

1. Goal: e2e `settle` answers only a state its done check saw.
2. Report (agent, 2026-10-15)
   1. Found in `make e2e` while fixing 19.6; chromium.
   2. Test: "buy and attack icons are lit only when the engine allows them".
   3. `actions.spec.ts:149`: "the game never settled".
   4. Tia had Buy lit and pressed B at step 10.
   5. The engine answered `purchase_failed`, amount 10.
   6. No choice dialog opened; the test waited until it timed out.
   7. Passed twice when rerun alone: the deal may matter.
3. Tasks:
   1. Find the cause: engine, client, or the test.
   2. Find which dealt card makes Buy allowed but unaffordable.
4. Done when:
   1. Cause found and written here.
   2. A test that forces the race, fails before the fix, passes after.
5. Cause
   1. The test helper `settle`, not the engine or the client.
   2. Buy needs no cents: a failed payment is a rule (R-SHOP-04).
   3. Players start with 3 cents; every price is 10.
   4. So every purchase on turn 1 fails; no card in the deal matters.
   5. `purchase_failed` comes only after the purchase choice is answered.
   6. So the dialog opened, and `settle` picked its first option.
   7. Each `settle` loop runs `done()`, then `answer()`.
   8. `done()` saw no dialog: Tia's update had not come yet.
   9. It came while `answer()` read the pages, one by one.
   10. `answer()` found the dialog and answered it.
   11. The purchase failed; no dialog again; `done()` never held.
   12. Timing decides it: reruns pass.
6. Result (2026-10-15)
   1. `settle` keeps each page's step from before `done()`.
   2. `answer()` makes no move when a page's step changed since.
   3. The next loop checks `done()` against the new state first.
   4. e2e test: updates come 150 ms late; `done()` is slow.
   5. It failed 2 of 2 before the fix and passes 3 of 3 after.
   6. Engine, client, protocol and records unchanged.
7. Owner notes (2026-10-15)
   1. Owner marks 19.7 solved.

### [x] 19.8 Intent waits forever after a pass

1. Goal: a sent intent always ends: by an update or a refusal.
2. Report (agent, 2026-10-15)
   1. Found in `make e2e` while fixing 19.6; webkit.
   2. Test: "a resolved loot card goes to the history strip (15.22)".
   3. `info.spec.ts:99`: "the game never settled".
   4. Both pages were at step 21, turn 2, Ada's turn.
   5. Ada's page still had `sent: 19`; the other page `sent: 20`.
   6. Last event: `passed_priority` by player 1.
   7. Ada showed "Your turn" with no buttons.
   8. Passed 4 of 4 fresh runs alone: timing may matter.
3. Tasks:
   1. Find the cause: client `sent`, server, or the test.
   2. Find why `sent` stays set after later updates arrive.
4. Done when:
   1. Cause found and written here.
   2. A test that reproduces it.
5. Cause
   1. The test, not the client or the server.
   2. `sent` was not stuck: Ada had `sent: 19` at step 21.
   3. The client blocks only while `sent === game.step`.
   4. Turn 1 was Ben's; the test kept his page as `active`.
   5. Ben's loot card ended his turn early.
   6. Such cards: The Fool, `EndYourTurn` cards, damage that kills him.
   7. Turn 2 was Ada's; Ben's page showed "Their turn".
   8. `settle` waited for `canEndTurn(active)` on Ben's page: never true.
   9. `answer()` never ends a turn, so nothing moved on.
   10. The dump lists only the `Actions` region's buttons.
   11. End turn sits in the `Board` region, so it looked like no buttons.
   12. Rare: only deals where that loot card is the first playable one.
6. Fix
   1. The wait also ends when the turn moved on or the game ended.
   2. Same check as `backToMe` in `actions.spec.ts`.
   3. No test reproduces it: that needs a rigged hand.
   4. The owner chose no rig hook for e2e (2026-10-15).
7. Owner notes (2026-10-15)
   1. Owner marks 19.8 solved.

### [x] 19.9 Deck attack: the drawn card hides during the slot choice

1. Goal: the drawn card stays in view until the player places it.
2. Report (owner, 2026-10-15)
   1. A player attacks the top of the monster deck.
   2. The new card shows for a few seconds, then hides.
   3. The player then picks the slot to put it in.
   4. A player who missed the reveal does not know the card.
   5. The slot choice may depend on the card.
3. Tasks:
   1. Find the cause in the code.
   2. Show the drawn card while the slot choice is open.
   3. It hides once the card is placed.
4. Done when:
   1. e2e test: the drawn card is visible during the slot choice.
   2. Use case updated.
5. Cause
   1. Engine order is right: `attackDeck` reveals, then asks for the slot.
   2. The card waits outside the table in `Attack.Revealed`.
   3. `View` never sent it; only the `card_revealed` event named it.
   4. The client showed that event large for a moment, then nothing.
   5. The slot dialog lists only "slot 1", "slot 2".
6. Result (2026-10-15)
   1. The view sends the waiting card as `revealed`, to every viewer.
   2. The board shows it face up on the monster deck.
   3. The slot dialog shows it above the slot buttons.
   4. It leaves the deck when it flies to the chosen slot.
   5. New view field: protocol stays version 1 (ADR 006).
   6. Records unchanged; they hold intents, not views.
   7. Screenshots: `.cache/screenshots/19.9/before/` and `after/`.
7. Owner notes (2026-10-15)
   1. Owner marks 19.9 solved.

### [x] 19.10 e2e `settle` cannot answer a target aimed from a card

1. Goal: `settle` answers every prompt a player can answer.
2. Report (agent, 2026-10-15)
   1. Found in a loop of the 19.8 test; webkit, run 54 of 80.
   2. Same error: "the game never settled".
   3. Ada played Dagaz: choose one, then choose a player.
   4. Ada showed "Choose a target"; no dialog, empty stack.
   5. Her loot was not played yet: still in hand, "Loot 1".
3. Tasks:
   1. Find the cause.
   2. Teach `settle` to answer that prompt.
4. Done when:
   1. Cause found and written here.
   2. The 19.8 test passes in a long loop.
5. Cause
   1. Since 15.34 a target prompt of one's own card aims from it.
   2. The dialog hides; the targets glow `hl-aim` on the table.
   3. `answer()` picks table targets only while a `.choice` dialog shows.
   4. Then Pass is disabled and Attack does not apply: no move.
   5. `playLoot` aims before the play, so most cards never hit this.
   6. A modal card (Dagaz) asks its mode first, its target after.
   7. That target prompt comes as a fresh aim: nobody clicks it.
6. Fix
   1. `answer()` clicks the first uncovered `hl-aim` target.
   2. It runs when no dialog shows, before Pass.
7. Owner notes (2026-10-15)
   1. Owner marks 19.10 solved.

### [x] 19.11 Look at the top card: only its name shows

1. Goal: the player sees the card they decide about.
2. Report (owner, 2026-10-15)
   1. Golden Horseshoe and Cain's Eye trigger at turn start.
   2. The screen shows only the card's name in the buttons.
   3. The card itself never shows while the player decides.
3. Tasks:
   1. Find the cause in the code.
   2. Show the card in the dialog while the choice is open.
   3. Only the chooser sees it; the deck top stays hidden to others.
4. Done when:
   1. Engine test: the chooser's view has the card; others' do not.
   2. e2e test: the card shows in the dialog.
   3. Use case updated.
5. Cause
   1. Both use `cardkit.LookMayBottom`: one question, then `LookAt`.
   2. The card is only text in the options: "keep X on top".
   3. `LookAt` runs after the answer; the look dialog comes too late.
   4. The view has no field for the card a question is about.
   5. Same for Sack Head and fsp2 `lookMayDiscard`.
   6. Options also showed the raw ref: "keep a_dime on top".
6. Result (2026-10-15)
   1. New `Question.Subject`: the card a question is about.
   2. The view sends it as `subject`, only to the chooser.
   3. The choice dialog shows it above the buttons.
   4. Buttons name it by title: "keep A Dime!! on top".
   5. Set for `LookMayBottom`, Sack Head, `lookMayDiscard`.
   6. Also for fsp2 curse and boss reveals ("Give X to which player?").
   7. New view field: protocol stays version 1 (ADR 006).
   8. Screenshots: `.cache/screenshots/19.11/before/` and `after/`.
7. Owner notes (2026-10-15)
   1. Owner marks 19.11 solved.

### [ ] 19.12 A whole random game hangs: Escape never returns

1. Goal: a whole random game never freezes a page.
2. Report (agent, 2026-10-15)
   1. New e2e `games.spec.ts`: random moves, every set, chromium.
   2. 3 of 12 games hung until the 60-minute test timeout.
   3. Two 4-player games, one 2-player game.
   4. Each hung in `page.keyboard.press('Escape')`.
   5. That runs after a move found nothing to press.
   6. One hung after turn 30; no progress line came after it.
   7. The 60-second stall check never fired: the loop was blocked.
   8. A key press waits for the page to take input.
   9. So the page likely stopped running its event loop.
   10. The error snapshot shows only an old finished page.
   11. Seeds and match records of the three were lost.
   12. The spec logged a seed only on a win.
   13. The next run's start deleted the server's records folder.
3. Tasks:
   1. Make the spec record a hang: page state, screenshot, last events.
   2. Bound every wait in the loop, so a hang fails in seconds.
   3. Rerun until a hang repeats; find the cause.
   4. Fix it in the client or the server.
4. Done when:
   1. Cause found and written here.
   2. `make e2e-games` passes five rounds with no hang.
5. Findings so far
   1. A rerun at 11:10 lost three games: every page reloaded.
   2. The owner's own Wails build rewrote `frontend/wailsjs`.
   3. The e2e Vite server watched it and reloaded every page.
   4. Not the cause of the first hangs: no build ran then.
   5. e2e Vite now watches no files (`FOUR_SOULS_E2E`).
   6. The spec now fails a hang in 30 s and keeps its evidence.
   7. Evidence: seed, record, screenshots, store, a frozen page's stack.
   8. Cause still unknown; waiting for a hang to repeat.
   9. More than 20 games since, with the diagnostics on: no hang.
   10. Paused by the owner (2026-10-15); see `docs/wiki/Frontend-tests.md`.

### [x] 19.13 The look dialog shows one card twice

1. Goal: the look dialog shows each card it is about once.
2. Report (agent, 2026-10-15)
   1. Found by the new `games.spec.ts`; 2 players, seed 371908.
   2. Record `2026-10-15-071253-g1_Rnd2r0Ann_Rnd2r0Bob.fsrec`.
   3. Bob's page logged a React error: two children with key 361.
   4. 361 is a Library Card Bob looked at twice.
   5. Step 2314: Forever Alone, "look at the top card of a deck".
   6. Step 2316: More Options looks at the top 2 treasures: 361, 430.
3. Tasks:
   1. Find the cause.
   2. Show each looked-at card once.
4. Done when:
   1. Cause found and written here.
   2. Vitest: the same card looked at twice in one update shows once.
5. Cause
   1. The server views have no duplicate: a replay checked each list.
   2. Steps 2315 and 2316 are server auto-passes (`after`, N-05).
   3. Their events join step 2314's in one update.
   4. That update has `looked_at` 361 twice.
   5. `lookedAt` keeps every event, so 361 is listed twice.
   6. `LookDialog` keys its cards by object id: React warns.
6. Result (2026-10-15)
   1. `lookedAt` keeps the first look at each object in one update.
   2. The history still logs both looks; each was a real look.
   3. Engine, server, protocol and records unchanged.
   4. Vitest in `history.test.ts`.
   5. No screenshots: the state needs that one seed's deal.
7. Owner notes (2026-10-15)
   1. Owner marks 19.13 solved.
   2. The animation inventory could not catch it: no animation ran.
   3. Idea TS-06: every e2e test fails on a console error.

### [x] 19.14 e2e: a guest's Join click can miss under load

1. Goal: `startGame` joins every guest, however busy the lobby is.
2. Report (agent, 2026-10-15)
   1. `make e2e`, webkit: N-16 test in `stack.spec.ts` failed.
   2. Oti clicked Join on "Wan's game · 1/2 players".
   3. The page stayed on the list; no error; Join still enabled.
   4. About 20 other test games were starting in the same lobby.
   5. Passed 3 of 3 separate reruns.
   6. Evidence: `.cache/e2e-fails/20261015-120743-gate/` (not in git).
   7. Next full run: the same miss in `table.spec.ts` (15.24), webkit.
   8. Evidence: `.cache/e2e-fails/20261015-121014-gate2/`.
   9. Full runs with e2e Vite watching no files: 2 of 4 failed.
   10. Full runs with watching on: 2 of 2 passed.
   11. Too few runs to blame the no-watch setting; check it first.
3. Tasks:
   1. Find why the click did not join: a re-rendered row or a lost reply.
   2. Make `startGame` join reliably, or fix the lobby if it drops it.
4. Done when:
   1. Cause found and written here.
   2. `make e2e` passes several runs in a row.
5. Findings so far
   1. Gate run for 19.13: the same miss in `info.spec.ts` (15.47), webkit.
   2. Again with e2e Vite watching no files.
   3. The rerun passed; its run overwrote the evidence.
   4. Seen again in the 19.38 worker sweep (2026-10-21), no swap.
   5. 8 workers, webkit, `first-roll.spec.ts:58`: the 5 s Seats check.
   6. 4 workers, webkit, `table.spec.ts:399`: the same; load 7.4.
   7. Evidence: `.cache/e2e-evidence/sweep-w8-184425/`, `sweep-w4-191256/`.
6. Cause (2026-10-21)
   1. A probe logged the guest's WebSocket: no `join` was ever sent.
   2. So the click never reached the Join button's handler.
   3. The list shows waiting tables first, then started games.
   4. A table above that starts moves every waiting row below up 46 px.
   5. Playwright checks the button, then clicks at its screen point.
   6. A row that moved in between left a started game's disabled Join there.
   7. More tests at once start more tables: more workers, more misses.
   8. Evidence: `.cache/e2e-evidence/19.14-probe-195313/` (not in git).
7. Result (2026-10-21)
   1. `startGame` waits for its row's Join to be enabled.
   2. Then it sends the click to that button (`dispatchEvent`), not to a point.
   3. The Join screen itself is still clicked by the lobby tests.
   4. Test only; no app change, no screenshots.
8. Owner notes (2026-10-21)
   1. Owner marks 19.14 solved.

### [x] 19.15 A full hand: the end cards are hard to play

1. Goal: every card of a big hand can be hovered and played.
2. Report (owner, 2026-10-15)
   1. A hand of 12 cards.
   2. The cards at the sides are almost impossible to play.
3. Tasks:
   1. Find the cause in the fan layout.
   2. Keep every card's top in reach, however big the hand.
4. Done when:
   1. e2e test: a 12-card hand; each card shows a top to point at.
   2. Screenshots before and after.
5. Cause
   1. `fan` dropped each card by `spread² × 4px`, with no limit.
   2. 12 cards: the end spread is ±5.5, so a drop of about 121 px.
   3. The hand box is 104 px high; the table clips below it.
   4. So the end cards sank off screen.
   5. Their raised neighbours covered what was left.
   6. e2e measure: the first card had 0 px² the pointer could hit.
6. Result (2026-10-15)
   1. The end cards drop at most 24 px (`fanDrop`), any hand size.
   2. Hands of up to 5 cards keep their old shape.
   3. Every card of a 12-card hand shows its top and name.
   4. Screenshots: `.cache/screenshots/19.15/before/` and `after/`.
7. Owner notes (2026-10-15)
   1. Owner marks 19.15 solved.

### [x] 19.16 Put back in any order: the final order is unclear

1. Goal: the player sees and sets where each card goes.
2. Report (owner, 2026-10-15)
   1. Look at the top 5 cards; put them back in any order.
   2. The screens are confusing.
   3. In the end the player does not know which card is where.
3. Tasks:
   1. Find the cause in the code.
   2. Show the whole order while the player builds it.
   3. After the choice, show the cards in their new order.
4. Done when:
   1. Cause found and written here.
   2. e2e test: the dialog shows each card's place in the deck.
   3. Screenshots before and after.
5. Cause
   1. `PutBackInOrder` asks one question per card.
   2. Each has the same text: "Which card goes next, from the top?".
   3. The dialog shows only the cards left, never the placed ones.
   4. No position number: card 3 of 5 looks like card 1.
   5. The last card is asked too, with one option.
   6. Then `LookAt` shows the cards in the old order, not the new one.
   7. Same code in Sleight of Hand and fsp2 `reorderADeck`.
6. Result (2026-10-15)
   1. Owner's pick: arrange all cards, then confirm.
   2. New engine prompt `PromptOrder`, answered by `IntentOrder`.
   3. The intent holds every card, top first.
   4. An `Ask` question with `Order` opens it; `do` reads `c.Order`.
   5. `PutBackInOrder`, Sleight of Hand and `reorderADeck` use it.
   6. The view sends the cards as `ordering`, only to the chooser.
   7. `OrderDialog`: numbered places, "1 · top" first; cards below.
   8. A click places a card; a click on a placed card takes it back.
   9. "Put back" sends the order once every card has a place.
   10. No "You look at" dialog after it.
   11. Protocol 2: an older client cannot answer the new prompt.
   12. Card tests unchanged: test drivers answer an order by card refs.
   13. Screenshots: `.cache/screenshots/19.16/before/` and `after/`.
7. Owner notes (2026-10-15)
   1. Owner marks 19.16 solved.

### [x] 19.17 Two "instead" effects: the order choice is unclear

1. Goal: the player sees what each order of effects gives.
2. Report (owner, 2026-10-15)
   1. Bum-Bo! and Counterfeit Penny in play; the player gains ¢.
   2. The game asks which effect goes first.
   3. The question is confusing.
   4. The owner wants Bum-Bo! to level up by more, and cannot tell how.
3. Tasks:
   1. Find the cause in the code.
   2. Name the card of each option.
   3. Say what each order does.
4. Done when:
   1. Cause found and written here.
   2. e2e test: the dialog names both cards and each result.
   3. Screenshots before and after.
5. Cause
   1. Both cards are replacements ("instead"), not triggers.
   2. `processQueue` asks `ChooseReplacement` (R-ABIL-33).
   3. Title: "Choose which happens first".
   4. Each option is only the card's rule text; no card name.
   5. Nothing says what each order does.
   6. Order matters: the first one rewrites the gain.
   7. Penny first: gain 3¢ → 4¢, then Bum-Bo! levels up by 4.
   8. Bum-Bo! first: it levels up by 3; no ¢ left for the Penny.
   9. The player must work this out from two card texts.
   10. Poker Chip (fsp2) is the third such card; it rolls a die.
6. Result (2026-10-15)
   1. Owner's pick: show what each order gives.
   2. The engine plays each order on a copy of the game (`previewReplacement`).
   3. The choice keeps the results as `Previews`.
   4. The view sends them as each option's `outcome`.
   5. Each option is now the card itself: image and name.
   6. Title: "Gaining 10¢: which card applies first?".
   7. Under each card: "→ Bum-Bo! levels up by 11".
   8. A card that then does nothing: "→ Counterfeit Penny does nothing".
   9. Three or more cards: "Then you pick the next card".
   10. Poker Chip: "→ Poker Chip rolls for 4¢"; the roll is unknown.
   11. No protocol bump: older clients ignore the new field.
   12. Screenshots: `.cache/screenshots/19.17/before/` and `after/`.
7. Owner notes (2026-10-15)
   1. Owner marks 19.17 solved.
   2. Trigger order on the stack is a separate bug: 19.19.

### [x] 19.18 e2e: a played Dagaz waits for a player target

1. Goal: the stack test plays any loot card the deal gives.
2. Report (agent, 2026-10-15)
   1. Found by `make e2e` during 19.17.
   2. `stack.spec.ts`: "a played loot card shows on the stack".
   3. Chromium; the hand had Dagaz.
   4. The stack stayed empty; the status said "You: Choose a target".
   5. Seen again in 15.28, Chromium and WebKit; the panel said "Choose a target".
3. Tasks:
   1. Answer a target picked on the table, not only in a dialog.
4. Done when:
   1. The test passes with Dagaz in the hand.
5. Cause
   1. Dagaz asks its mode, then a player to protect.
   2. A player target is picked on the table (15.25), not in a dialog.
   3. The test's loop clicks only `.choice-option` buttons.
   4. So it never answers the target; the card never reaches the stack.
   5. Not caused by 19.17; the engine and client behave as designed.
   6. Evidence kept outside the repo before the rerun.
   7. Seen again in 15.69, WebKit: "every player sees whom the stack waits for".
   8. Same loop in that test; the panel said "Choose a target".
   9. Evidence: `.cache/e2e-evidence-15.69/`.
   10. Seen again in 15.35, WebKit, the same test, both tries.
   11. Records: one played Dagaz, the other Lil Battery (an item target).
   12. Evidence: `.cache/e2e-evidence-15.35/`.
   13. 19.44 is the same: Dagaz again, found in its record.
6. Result (2026-10-21)
   1. New `answerPlay` in `turn.ts`: a mode in a dialog, or a target on the table.
   2. It clicks the first uncovered `.hl-aim` card or stack row, as `settle` does.
   3. It waits up to 10 s for the stack row, not 10 tries of 200 ms.
   4. Both stack tests use it.
   5. Test: "a played Dagaz goes on the stack once its player is picked".
   6. It gets Dagaz from a changed save; helpers moved to `saves.ts`.
   7. It fails without the table click, both browsers; passes with it.
   8. Test only; no app change, no screenshots.
7. Owner notes (2026-10-21)
   1. Owner marks 19.18 solved.

### [x] 19.19 Trigger order: "on the stack first" is unclear

1. Goal: the player knows which trigger resolves first.
2. Report (owner, 2026-10-15)
   1. Several triggers fire at once; the player orders them.
   2. The title: "Choose which goes on the stack first".
   3. It does not say that the first one in resolves last.
3. Tasks:
   1. Say in the title that the first one resolves last.
   2. Show each option as its card, with name and ability text.
4. Done when:
   1. e2e test: the dialog says "resolves last" and names each card.
   2. Screenshots before and after.
5. Cause
   1. `placeNextTrigger` asks `ChooseTriggerOrder` (R-ABIL-15).
   2. The client title: "Choose which goes on the stack first".
   3. The stack resolves last in, first out; the title hides that.
   4. Each option label is `abilityText`: "card_ref: text".
   5. The client shows the raw ref, not the card's name.
   6. No preview as in 19.17: a trigger resolves later.
   7. Responses, rolls and new triggers may come between.
6. Result (2026-10-15)
   1. Title: "Choose which goes on the stack first; it resolves last".
   2. Each option shows its card, the card's name, and the ability text.
   3. The client splits the label "card_ref: text" into card and text.
   4. Engine, protocol and records unchanged.
   5. Vitest and e2e test in `actions.spec.ts`.
   6. Screenshots: `.cache/screenshots/19.19/before/` and `after/`.
7. Owner notes (2026-10-15)
   1. Owner marks 19.19 solved.

### [x] 19.20 e2e: a cancelled Dagaz shows twice in the hand

1. Goal: the aim test passes every run.
2. Report (agent, 2026-10-15)
   1. Found by `make screenshots` during 15.55.
   2. `aim.spec.ts`: "a card placed first aims after its mode …".
   3. Chromium; after the right-click cancel.
   4. The hand had two "Dagaz" buttons; the test expects one.
   5. Fails about 1 run in 5, also without the 15.55 change.
   6. Evidence: `.cache/e2e-evidence/15.55-aim-*`.
   7. Seen again in `make e2e` during 15.64: `.cache/e2e-evidence/15.64-aim/`.
3. Tasks:
   1. Find why the hand shows Dagaz twice after the cancel.
   2. Fix the client or the test, whichever is wrong.
4. Done when:
   1. The test passes ten runs in a row.
5. Cause (2026-10-21)
   1. An unlucky deal; the app is right.
   2. `giveCard` turns the active player's first hand card into Dagaz.
   3. Sometimes the deal had already given that player a Dagaz.
   4. A probe dumped the store: two Dagaz objects in the hand (319, 320).
   5. 30 repeats per browser: 2 of 60 failed, both like that.
   6. Evidence: `.cache/e2e-evidence/19.20-probe-193048/` (not in git).
6. Result (2026-10-21)
   1. The test bans Dagaz from the deal (14.10); the reason is in a comment.
   2. `giveCard` still makes the one Dagaz the test needs.
   3. 40 repeats per browser: 80 of 80 passed.
   4. Test only; no app change, no screenshots.
7. Owner notes (2026-10-21)
   1. Owner marks 19.20 solved.

### [x] 19.21 e2e: Eden's starting choice hides the soul crystals

1. Goal: the 15.56 soul test passes on every deal.
2. Report (agent, 2026-10-15)
   1. Found by `make e2e` during 15.6.
   2. `table.spec.ts`: "soul cards hide behind the crystals …".
   3. Chromium; hovering the second own crystal timed out.
   4. "Choose your starting item" stood over the own area.
   5. Evidence: `.cache/e2e-evidence/15.6-souls/`.
3. Cause
   1. The deal gave the viewer Eden (R-SETUP-09).
   2. Eden's choice opens at the bottom edge, as agreed in 15.16.
   3. So the dialog is right; the test expects a plain board.
4. Tasks:
   1. Ban Eden in that test, with the reason (CLAUDE.md 5.16).
5. Done when:
   1. The test passes with the ban.
6. Result (2026-10-15)
   1. The test bans Eden; a comment says why.
   2. Eden is the only character with a starting choice.
   3. Three separate runs pass.
   4. No screen change; no screenshots.

### [x] 19.22 The D10 puts an event in a slot; it never resolves

1. Goal: an event put in a monster slot by a card resolves at once.
2. Report (owner, 2026-10-19)
   1. Play test; record `2026-10-18-075512-g4_Hitokiri-Battosai_KING_jеня.fsrec`.
   2. A monster died; its slot was empty.
   3. Another player's D10 put the monster deck's top card there.
   4. It was Gold Chest; it never resolved, up to the end of the game.
3. Cause
   1. Record step 1188: D10 resolves; only `card_revealed` gold_chest.
   2. No `entered_play` event; no roll; the chest stays in the slot.
   3. `CoverMonsterSlot` (zones.go) never calls `enterMonsterSlot`.
   4. `PlaceFromDeck` and `placeRevealed` do call it.
   5. Same bug for every `coverASlot` card in g2 (Dad's Key).
4. Tasks:
   1. `CoverMonsterSlot` runs `enterMonsterSlot` on the new card.
5. Done when:
   1. Go test: the D10 puts Gold Chest in a slot; it rolls and pays.
   2. After it, the chest is in the discard; the covered card is back.
6. Result (2026-10-19)
   1. `CoverMonsterSlot` runs `enterMonsterSlot`, like `PlaceFromDeck`.
   2. An event rolls at once, goes to discard; the covered card returns.
   3. A curse goes to a player, as from a deck attack.
   4. Test `TestTheD10Event`: fails before the fix, passes after.
   5. Old records replay apart from such a placement on.
   6. Engine only; no screen change, no screenshots.
7. Owner notes (2026-10-19)
   1. Owner marks 19.22 solved.

### [x] 19.23 Deck attack reveals Stoney; the fight goes on

1. Goal: a revealed monster that can't be attacked cancels the attack.
2. Report (owner, 2026-10-19)
   1. Play test; the game is not remembered.
   2. A deck attack revealed Stoney ("This can't be attacked").
   3. The attack went on: attack rolls against Stoney.
3. Cause
   1. Record `2026-10-15-190346-g1_Oleg_jеня.fsrec`, step 9.
   2. `card_revealed` stoney, then `attack_target` stoney.
   3. `placeRevealed` (combat.go) starts the attack on any monster.
   4. Only the target list checks `Unattackable`.
   5. Rule R-ATK-10 was never coded.
   6. Same for Death's Head (g2).
4. Tasks:
   1. `placeRevealed`: an `Unattackable` card stays; the attack ends.
5. Done when:
   1. Go test: a deck attack reveals Stoney; no roll; the attack is over.
   2. Stoney stays in the slot; the turn goes on.
6. Result (2026-10-19)
   1. `placeRevealed`: an `Unattackable` card stays in the slot.
   2. The attack ends; the active player gets priority back.
   3. Covers Stoney (b2) and Death's Head (g2).
   4. Test `TestStoneyFromTheDeck`: fails before the fix, passes after.
   5. Old records replay apart from such a reveal on.
   6. UC-13 gets alternative 5e.
   7. Engine only; no screen change, no screenshots.
7. Owner notes (2026-10-19)
   1. Owner marks 19.23 solved.

### [x] 19.24 Wrong rewards: Ring of Flies, The Lamb, Mom's Dead Hand

1. Goal: the three monsters pay what their printed cards show.
2. Report (owner, 2026-10-19)
   1. Ring of Flies should give 3¢.
   2. The Lamb should give 3¢ and 1 soul.
   3. Mom's Dead Hand should give 4¢.
3. Cause
   1. The card images show those rewards.
   2. foursouls.com reward tables add extra icons.
   3. Ring of Flies: an extra 1x Loot.
   4. The Lamb: 1x Soul listed twice.
   5. Mom's Dead Hand: an extra 1x Treasure.
   6. `scraper build` copied them into `data/b2.json`.
   7. `cardgen` stubs took the rewards and souls from there.
   8. Same kind of site error as Famine.
4. Tasks:
   1. Overrides in `pkg/card_db/overrides/b2.json`; rebuild `data/b2.json`.
   2. Engine cards get the printed rewards; The Lamb gets `Soul: 1`.
5. Done when:
   1. Go test: engine rewards match the card_db reward box, every card.
   2. Go test: The Lamb's kill gives 1 soul.
6. Result (2026-10-19)
   1. Overrides set the printed reward boxes; `data/b2.json` rebuilt.
   2. The rebuild changed only these three cards.
   3. Ring of Flies: 3¢; Mom's Dead Hand: 4¢.
   4. The Lamb: 3¢ and `Soul: 1`.
   5. Test `TestRewardsMatchCardDB`: every monster, fixed rewards.
   6. It failed on Ring of Flies and Mom's Dead Hand only.
   7. `TestSoulsMatchCardDB` failed on The Lamb; both pass now.
   8. `TestTheLamb` expects soul value 2: its 1 and the stolen soul.
   9. Old records replay apart from a kill of one of these cards on.
   10. Engine and data only; no screen change, no screenshots.
   11. Why: the site's "Potential Rewards" lists what a card may steal.
   12. Owner's finding; the page does not mark those rows.
   13. Tools repo: `scraper build` now stops on such a monster.
   14. It names the card until an override sets its `rewards`.
7. Owner notes (2026-10-19)
   1. Owner marks 19.24 solved.
### [x] 19.25 Krampus revealed mid-turn: no forced attack

1. Goal: "when this enters play" works for every card entering play.
2. Report (agent, 2026-10-19)
   1. Found in the code while adding Requiem's Keeper's Box.
   2. Krampus: "The active player must attack this once each turn if able."
   3. Revealed mid-turn (a slot refill), it does not force an attack.
   4. It forces one only from the next start of turn.
3. Cause:
   1. Only events and trinkets emit the "entered play" event.
   2. A monster, shop item or treasure entering play never did.
   3. So Krampus's "when this enters play" ability never triggers.
4. Tasks:
   1. Monsters and shop items entering a slot emit it; not during setup.
   2. Treasure gained from a deck emits it.
   3. A purchase does not: the item was in play in the shop already.
   4. Shop items' "enters play" abilities work in the shop (R-CARD-05, S-YUG).
5. Done when:
   1. Test: Krampus revealed mid-turn must be attacked that turn.
   2. Test: an item gained from the deck triggers "when this enters play".
6. Result (2026-10-19)
   1. Test `TestKrampusRevealedMidTurn`; engine tests `TestGainedItemEntersPlay`, `TestShopItemEntersPlay`.
   2. Engine only; no screen change, no screenshots.
7. Owner notes (2026-10-19)
   1. Owner marks 19.25 solved.
### [x] 19.26 Card zoom under the discard window

1. Goal: a window that must be on top is always on top.
2. Report (owner, 2026-10-19)
   1. The discard window asks which loot cards to discard.
   2. Hovering a card there zooms it under the window.
   3. The player cannot read the card they discard.
   4. Other windows also show under ones they should cover.
3. Cause:
   1. `.card-zoom` has z-index 10; `.choice` has 12.
   2. 19 z-index values in 6 CSS files, picked one by one.
   3. No list says which layer must be above which.
   4. Also wrong: the action backdrop (15) is above both choices.
   5. Also wrong: the dragged hand card (30) is above the overlays.
4. Tasks:
   1. One ordered list of layers: CSS variables in `layers.css`.
   2. Every z-index uses a variable, or is tagged local.
   3. Wiki page `Layers.md`: a row per layer, in order.
   4. Vitest test: code and wiki agree; no bare numbers.
   5. ADR 015 for the rule.
   6. Zoom above every window; effects above the zoom.
5. Done when:
   1. e2e test: a zoom from the discard window is on top.
   2. Vitest `layer inventory` passes.
6. Result (2026-10-19)
   1. `frontend/src/layers.css`: 14 layers, top first.
   2. Every z-index names one; four inner ones tagged local.
   3. Zoom moved above every window, below effects.
   4. Card menu and ability dialog above the prompts, on purpose now.
   5. Dragged hand card moved under the overlays.
   6. Rules and reasons: wiki `Layers.md`; decision: ADR 015.
   7. Vitest `layer inventory`; e2e `layers.spec.ts`.
   8. The e2e test failed before the fix; passes after.
   9. Use case UC-11 gets 3e: a card in a window.
   10. Screenshots: `.cache/screenshots/19.26/before/` and `after/`.
7. Owner notes (2026-10-19)
   1. Owner marks 19.26 solved.

### [x] 19.27 Cards to the bottom: no order prompt

1. Goal: cards put on a deck's bottom go there in random order.
2. Report (owner, 2026-10-19)
   1. Players are asked to order cards going to the bottom.
   2. No card reads the bottom of a deck; the prompt seems useless.
   3. Decision: always random; marked questionable (Q-22).
3. Cause:
   1. The Moon, The Emperor, The Hermit, Flush!, Eden ask the order.
   2. Black Candle says "in any order" but keeps deck order.
   3. Bobby Bomb, Mom's Bottle of Pills keep deck order.
   4. Deck order leaks hidden cards: everyone saw what went down.
4. Tasks:
   1. One engine helper puts cards on the bottom in random order.
   2. Every multi-card "to the bottom" uses it.
   3. Remove the order questions and Eden's lowest-card choice.
   4. Q-22 in `open-questions.md`, basis House.
5. Done when:
   1. Card tests: no order question; the cards end at the bottom.
   2. `make lint test` pass.
6. Result (2026-10-19)
   1. `Game.ToBottomRandom` shuffles the cards onto the bottom.
   2. Used by The Moon, The Emperor, The Hermit, Flush!, Eden.
   3. Also Black Candle, Ouija Board, Bobby Bomb, Mom's Bottle of Pills.
   4. Black Candle's "in any order" is House-overridden (Q-22).
   5. `ChooseLowest` is never asked; kept so purpose numbers stay.
   6. One-card "you may put it on the bottom" is unchanged.
   7. Tests: Eden, Flush!, The Moon, The Emperor, The Hermit.
   8. No screen change, so no screenshots.
7. Owner notes (2026-10-19)
   1. Owner marks 19.27 solved.

### [x] 19.28 e2e: the 4-player table test hangs on a hand back

1. Goal: the 4-player table test passes every run.
2. Report (agent, 2026-10-19)
   1. Found by `make e2e` during 15.29; Chromium.
   2. `table.spec.ts`: "four players sit left, top and right in turn order".
   3. `expectOpponents` waits on `.hidden-back` nth(2) of the top player.
   4. The element was gone; `boundingBox` waited until the 30 s timeout.
   5. Passed five reruns in a row.
   6. Evidence: `.cache/e2e-evidence/15.29-run4/`.
   7. Seen again in `make screenshots`: `.cache/e2e-evidence/15.29-shots2/`.
3. Tasks:
   1. Find why the top player's hand backs change during the check.
   2. Fix the client or the test, whichever is wrong.
4. Done when:
   1. The test passes ten runs in a row.
5. Cause
   1. Came with 15.29: the test now bans Eden (its choice covers the decks).
   2. Bans route the host's socket through the test runner; updates come later.
   3. The checks then ran while the start's effects still moved cards.
   4. A hand back or character measured a moment before was gone.
   5. Under heavy load the 4-player start alone also passed 30 s.
   6. The client is right; the test checked too early.
6. Result (2026-10-19)
   1. Board-layout tests wait until each page has played its updates (`settled`).
   2. The 4-player test is marked slow: 90 s.
   3. The test passed ten runs in a row (single runs and full suites).

### [x] 19.29 Bonus souls show no counters

1. Goal: a bonus soul's counters read on its card.
2. Report (owner, 2026-10-19)
   1. Soul of Wrath and the like show no counters.
   2. The progress to the 6th counter is hard to track.
3. Cause
   1. The engine puts the counters on and the view sends them.
   2. The board draws bonus souls without passing `counters`.
4. Tasks:
   1. Bonus souls on the board get the counter badge.
5. Done when:
   1. e2e test: a bonus soul with counters shows the badge.
   2. Screenshots: `.cache/screenshots/19.29/before/` and `after/`.
6. Result (2026-10-19)
   1. The board passes each bonus soul's counters to its card.
   2. The green counter badge shows, as on other cards (15.23).
   3. e2e test: `table.spec.ts`, "a bonus soul shows its counters".
   4. UC-12 2d updated.
   5. Screenshots: `.cache/screenshots/19.29/before/` and `after/`.
7. Owner notes (2026-10-19)
   1. Owner marks 19.29 solved.

### [x] 19.30 There's Options: the top treasure card is not shown

1. Goal: There's Options lets its owner see the top treasure card.
2. Report (owner, 2026-10-19)
   1. There's Options does not work.
   2. Its owner does not see the top treasure card.
3. Cause
   1. The engine is right: the view sends `treasure_top` (`PlayerView`).
   2. Only to the owner, only on their turn.
   3. The client never reads `treasure_top`; the deck stays face down.
4. Tasks:
   1. The treasure deck shows the top card face up to its owner.
   2. A click on the deck still buys from it.
5. Done when:
   1. e2e test: the owner sees the top card face up on the deck.
   2. Screenshots: `.cache/screenshots/19.30/before/` and `after/`.
6. Result (2026-10-19)
   1. The treasure deck shows `treasure_top` face up to its owner.
   2. The deck keeps its click, so buying from it works as before.
   3. Engine unchanged; its test already covers who gets the card.
   4. e2e test: `table.spec.ts`, "There's Options shows its owner …".
   5. UC-18 1a added.
   6. Screenshots: `.cache/screenshots/19.30/before/` and `after/`.
7. Owner notes (2026-10-19)
   1. Owner marks 19.30 solved.

### [x] 19.31 e2e: a reused host name breaks two tests

1. Goal: e2e tests never clash on player names.
2. Report (owner, 2026-10-19)
   1. Tests failed again on names; seen in 19.30 ("Wen").
   2. Asked for a fix once and for all.
3. Cause
   1. All tests share one server lobby.
   2. Guests join by the row text "<host>'s game".
   3. Two games with one host name: strict-mode failure in both.
   4. Finished games stay listed, so `--repeat-each` always clashes.
   5. The only guard was a rule to grep names by hand.
4. Tasks:
   1. Each lobby row carries its game id (`data-game`).
   2. Guests find the row by the host's game id, not its name.
   3. `startGame` and `lobby.spec.ts` use one helper.
   4. Docs drop the unique-names rule.
5. Done when:
   1. Two tests with the same names pass together.
   2. `--repeat-each 3` passes on the table tests.
   3. `make lint frontend e2e` pass.
6. Result (2026-10-19)
   1. Each Games row has `data-game` with its game id.
   2. `gameId(page)` reads the host's game id; `lobbyGame` finds its row.
   3. `startGame` and every `lobby.spec.ts` join use them.
   4. Names may now repeat; the unique-names rule is gone.
   5. `table` and `lobby` specs passed with `--repeat-each 3` (168 runs).
   6. Wiki `Frontend-tests.md` updated.
   7. No screen change, so no screenshots.
7. Owner notes (2026-10-19)
   1. Owner marks 19.31 solved.

### [x] 19.32 Dedicated server: a finished game takes the player back

1. Goal: after a finished game, the player can open a new game.
2. Report (owner, 2026-10-19)
   1. Dedicated server; the game finished; the player left it.
   2. They connected again to create a new game.
   3. The server always took them back to the finished game.
3. Cause
   1. The client keeps the seat token in `rejoin` (N-08).
   2. Its next hello to that server sends the token.
   3. `Hub.hello` attaches a token to any started game with it.
   4. A finished game stays in `h.games` while the server runs.
   5. So the hello lands in the finished game, every time.
   6. A hosted game is not hit: leaving stops the app's server.
4. Tasks:
   1. Hello never attaches a token to a finished game.
   2. The player keeps the token; the record download still works.
5. Done when:
   1. Go test: hello after the game is over gets the lobby.
   2. Go test: a new game with that token is joined, not the old one.
   3. `make lint test` pass.
6. Result (2026-10-19)
   1. `Hub.hello` skips a started game that is over.
   2. Room `over` is set at every game end, records or not.
   3. Before, it was set only when the server kept records.
   4. Go test: `TestFinishedGameLetsGo` in `hub_test.go`.
   5. It fails without the fix: the hello got seat 0 of the old game.
   6. UC-07 3c added; wiki `Server.md` updated.
   7. No screen change, so no screenshots.
7. Owner notes (2026-10-19)
   1. Owner marks 19.32 solved.

### [x] 19.33 e2e: a Ready click in the lobby never returns

1. Goal: `startGame` never hangs on the Ready click.
2. Report (agent, 2026-10-20)
   1. Seen once in `make e2e` during the 15.36 fix.
   2. Test: "curses sit at the far left …" (15.55), chromium, 4 players.
   3. Playwright clicked Ready; the click never returned; 30 s timeout.
   4. Rerun alone 8 times: all passed.
   5. Evidence: `.cache/e2e-evidence/19.33-ready-click/`.
   6. The error snapshot shows a page of another test, not this one.
3. Cause
   1. Not found yet.
   2. It hangs before the table, so the 15.36 presence code is not mounted.
4. Tasks:
   1. Find why the click never returns; fix the client or the test.
5. Done when:
   1. The cause is named here; a test covers it if it is in the code.
6. Owner notes (2026-10-20)
   1. Owner marks 19.33 solved; likely the same cause as 19.35.
   2. Not seen since the e2e runs use three workers.
   3. If it shows up again, this item reopens.

### [x] 19.34 e2e: the thrown die test misses its sound

1. Goal: the 15.62 throw test checks the sound every run.
2. Report (agent, 2026-10-20)
   1. Seen in `make e2e` during the 15.36 fix, webkit.
   2. "a thrown die falls, bounces and lands …": no sound was played.
   3. Rerun 10 times: 2 failed; 10 of 10 passed on the 15.35 commit.
   4. Evidence: `.cache/e2e-evidence/15.36-throw/`.
3. Cause
   1. The sound is a real-time timer: 28% of 1600 ms after the start.
   2. The test seeks the paused throw to 75%, then plays it.
   3. The rest ends in 400 ms; the effect unmounts and clears the timer.
   4. So the sound plays only if the test's own steps took long enough.
   5. In the app the throw is never sought, so it always clatters.
4. Tasks:
   1. The test waits for the sound while the throw is paused.
5. Done when:
   1. The test passes 20 runs in a row on webkit and chromium.
6. Result (2026-10-20)
   1. The test polls for the sound before it plays the throw on.
   2. Repeated 20 times on webkit and chromium: 40 of 40 passed.
   3. No app change; no screenshots.

### [x] 19.35 e2e: game starts time out in a busy full run

1. Goal: a full `make e2e` passes on a busy machine.
2. Report (agent, 2026-10-20)
   1. Seen in most full runs during 15.74 and 15.75.
   2. Mostly chromium `table.spec.ts`, around tests 103 – 107: 30 s timeouts.
   3. Also the 5 s Seats check in `startGame`, and `shell.spec.ts` once.
   4. Each failed test passes alone, 8 of 8.
   5. Load average 20 – 35 during the runs; chromium logs CVDisplayLink errors.
   6. The error snapshots show another test's page, as in 19.33.
   7. Evidence: `.cache/e2e-evidence/15.74-run*`, `15.75*`, `19.35-ab/`.
3. Cause
   1. Not found yet; not the 15.74 or 15.75 changes.
   2. A/B, two full runs each: the 15.73 commit failed 4, then 0.
   3. The current code failed 2, then 1, in other tests.
   4. `startGame` contexts stay open until the worker ends.
   5. One Go server and one Vite server serve every test of a browser.
   6. Maybe the same cause as 19.33.
4. Tasks:
   1. Find what the slow tests wait for; fix the tests or the client.
5. Done when:
   1. The cause is named here; three full runs in a row pass.
6. Owner answers (2026-10-20)
   1. Every test ran at once; no PC handles that.
   2. Give the tests room: a sensible number of workers.
7. Result (2026-10-20)
   1. Cause: 5 workers (half of 10 cores), each keeping 2 – 4 pages per test.
   2. 46 browser processes were alive at once; game starts hit 30 s.
   3. `workers: 3` in `e2e/playwright.config.ts`.
   4. Makefile `E2E_WORKERS ?= 3` for `e2e` and `screenshots`; `make` lists it.
   5. Three full runs in a row: 228 passed each, in 4.6 – 4.9 min.
   6. As fast as with 5 workers, which took 4.5 – 5 min.
   7. Wiki `Frontend-tests`.
   8. 19.33 may share this cause; left open until it is seen again.
8. Owner notes (2026-10-20)
   1. Owner marks 19.35 solved.

### [x] 19.36 XX Judgement destroys no soul

1. Goal: "destroy a soul you control" always destroys one, if able.
2. Report (owner, 2026-10-20)
   1. Play test; record `2026-10-20-104330-g1_Hitokiri-Battosai_jеня_KING.fsrec`.
   2. The Miser played XX Judgement on The Forgotten.
   3. The Forgotten kept every soul.
3. Cause
   1. Replay to step 1633: options `the_bone`, `lost_soul`, `blastocyst`.
   2. The player picked The Bone, a soul made from the starting item.
   3. A starting item is Eternal; it stayed Eternal as a soul.
   4. `DestroyObject` refuses Eternal objects; the card did nothing.
   5. Same hole: Wizoob, Curse of Loss, Forget Me Now.
4. Owner answers (2026-10-20)
   1. A soul that "loses all abilities" loses Eternal too (The Bone).
   2. Souls that can't be destroyed stay; they are not offered.
   3. The Lost's own soul is one of them.
5. Tasks:
   1. `Eternal` is false for a card with no abilities.
   2. Destroy-a-soul choices list only souls that can be destroyed.
6. Done when:
   1. Tests: a Bone soul is destroyed; an Eternal soul is not offered.
   2. The record's case: Judgement on The Forgotten destroys a soul.
7. Result (2026-10-20)
   1. `Eternal` is false for a card with no abilities (`combat.go`).
   2. New `Game.DestroyableSouls`: souls that are not Eternal.
   3. XX Judgement, Wizoob, Curse of Loss, Forget Me Now use it.
   4. The record replayed: the same pick now destroys The Bone.
   5. Ruling: Q-23 in `open-questions.md`, House, in "Rulings to revisit".
   6. Tests: `TestTheBoneSoulCanBeDestroyed`, `TestXXJudgementSkipsEternalSouls`.
   7. Engine only; no screen change, no screenshots.
8. Owner notes (2026-10-20)
   1. Owner marks 19.36 solved.

### [x] 19.37 e2e: the 15.77 shot test misses its start by a pixel

1. Goal: the 15.77 test checks the shot's start without flaking.
2. Report (agent, 2026-10-20)
   1. `make e2e` gate for 15.42, chromium.
   2. `playback.spec.ts`: "damage from a card no longer on screen…".
   3. The shot's first tracked box was 30.5 px from the player; limit < 30.
   4. Reruns: 1 of 16 failed with 15.42; 2 of 12 failed without it.
   5. So it is older than 15.42; the sky is not on the game table.
   6. Evidence: `.cache/e2e-fails/20261020-15.42-gate/` and `-rerun/` (not in git).
   7. Again in the 15.80 gate, webkit: y off by 31.7 px.
   8. Evidence: `.cache/e2e-evidence/15.80-run2/` (not in git).
   9. Again in the 19.40 gate, webkit: y off by 30.5 px.
   10. Evidence: `.cache/e2e-evidence/19.40-run1/` (not in git).
3. Tasks:
   1. Find why the first tracked box is late: sampling or the shot's start.
   2. Fix the shot if it starts off the player; else the test.
4. Done when:
   1. Cause found and written here.
   2. The test passes 30 repeats in a row, both browsers.
5. Cause
   1. The shot starts on the player; the test measures it late.
   2. `trackBoxes` sampled only on animation frames.
   3. The test pauses the shot and jumps it to 150 ms for its picture.
   4. Playwright can see the shot before the browser draws a frame.
   5. Then the pause wins: the first box is at 150 of 450 ms.
   6. With `ease-in`, that is about 0.106 of a ~290 px flight.
   7. So the miss is the same each time: 30.55 px twice, 31.67 once.
   8. A busy machine (webkit, full run) makes the race likelier.
6. Result (2026-10-20)
   1. Test only; the shot is unchanged.
   2. `trackBoxes` takes each first box when the element joins the page.
   3. A `MutationObserver` runs before the test can pause the shot.
   4. Every `trackBoxes` test gains it, 15.76's roll shot too.
   5. 15.77 alone: 30 repeats per browser, 60 of 60 passed.
   6. `make lint frontend e2e` passed.
7. Owner notes (2026-10-20)
   1. Owner marks 19.37 solved.

### [x] 19.38 e2e: game starts time out again in a full run

1. Goal: a full `make e2e` passes on the first run again.
2. Report (agent, 2026-10-20)
   1. `make e2e` gate for 15.79, webkit, 3 workers.
   2. Three tests failed in `startGame`, before the table.
   3. `info.spec.ts:12`: the 5 s Seats check.
   4. `playback.spec.ts:89`, `table.spec.ts:264`: 30 s, waiting for Nickname.
   5. Load average 17 after the run, 34 at the end of the next.
   6. The three alone, 4 repeats each: 12 of 12 passed.
   7. The next full run passed: 238 passed.
   8. Evidence: `.cache/e2e-evidence/15.79-run1/` (not in git).
   9. Same signs as 19.35, solved with 3 workers.
   10. Again in the 15.80 gate: chromium `prompt.spec.ts:199`, 120 s.
   11. It waited for the stack's attack target after the throw button.
   12. The error snapshot shows another test's game (Max, Nia).
   13. Alone, 6 repeats per browser: 12 of 12 passed.
   14. Evidence: `.cache/e2e-evidence/15.80-run1/` (not in git).
   15. Again in the 19.42 gate, webkit: the 5 s Seats check.
   16. `actions.spec.ts:676`, `table.spec.ts:191`; load average 13.
   17. The two alone, 3 repeats each: 6 of 6 passed.
   18. Evidence: `.cache/e2e-evidence/19.42-run1/` (not in git).
   19. Again in the third 19.42 gate run, chromium, two tests.
   20. `table.spec.ts:724`: 30 s, waiting for Join a game.
   21. `table.spec.ts:802`: the 5 s check for the table.
   22. Load average 34 during the run; the run took 10.3 min.
   23. Evidence: `.cache/e2e-evidence/19.42-run3/` (not in git).
   24. Again in five 8.24 gate runs on 2026-10-21, one failure each.
   25. Each a different test; once the `?fake` Settings page alone.
   26. A full run took 7.9 – 10.7 min; 3.5 – 4.9 min the day before.
   27. Two workers instead of three: 10.7 min, still a failure.
   28. Evidence: `.cache/e2e-evidence/8.24-*/` (not in git).
3. Tasks:
   1. Find what else loads the machine; maybe fewer workers for webkit.
4. Done when:
   1. Cause written here; three full runs in a row pass.
5. Cause
   1. `startGame` opens a context per player; nothing closed them.
   2. They lived until the worker ended: ~175 game pages per browser.
   3. Each keeps a WebSocket and a looping glow (end turn, prompt, hand).
   4. Headless pages are never hidden, so the glows never stop.
   5. The laptop has 16 GB; ~12 GB was in use before the run.
   6. Chromium alone: browser processes rose from 52 to 214.
   7. ~1.3M pages (~20 GB) went to swap in 4 min; load 24.
   8. Later tests of each browser ran ~2× slower than earlier ones.
   9. A failure hit whichever test ran while the machine swapped.
   10. Fewer workers did not help: the pages per run stay the same.
6. Result (2026-10-21)
   1. The automatic fixture closes every context a test opened.
   2. It runs after the clash check, in `e2e/tests/fixtures.ts`.
   3. Chromium alone: 2.8 min instead of 4.1; 19 – 26 processes.
   4. Swap: ~2,400 pages instead of ~1.3M.
   5. Three full runs in a row: 258 passed each, 5.8 – 6.3 min, load < 10.
   6. The first try failed once on 19.48, a separate bug.
   7. Wiki `Frontend-tests`.
   8. Worker sweep after 19.48, full runs, none swapped.
   9. 3 workers: 6.1 min, 4 of 4 clean.
   10. 4 workers: 4.5 – 4.7 min, 2 of 4 clean (19.14, 19.20, 19.51).
   11. 5 workers: 3.6 – 3.9 min, 3 of 4 clean (19.49, 19.50).
   12. 6 workers: 3.4 min, 1 of 1; 8 workers: 2.9 min, failed (19.14).
   13. Workers stay 3 until those items are fixed; then try 5.
   14. After 19.14 – 19.51: 5 workers, three full runs, 264 passed each.
   15. 3.9 – 4.2 min instead of 6; load at most 12; no swap.
7. Owner notes (2026-10-21)
   1. Owner marks 19.38 solved.

### [x] 19.39 Many dice show as one thrown die

1. Goal: a roll of several dice throws every die at once.
2. Report (owner, 2026-10-20)
   1. Classic Roller: "rolls 2 dice instead".
   2. The screen shows one thrown die; it is confusing.
   3. Mutant Spider should throw 4 dice the same way.
3. Cause
   1. The engine draws all the dice in `throwDie` (`ManyDice`).
   2. `dice_rolled` carries only the first die's value.
   3. So the client throws one die.
   4. Same for Cursed Lil Haunt's 2 dice.
4. Tasks:
   1. `dice_rolled` carries every die: `dice`.
   2. The client throws them side by side, together.
5. Done when:
   1. Go test: Classic Roller's and Mutant Spider's events carry all dice.
   2. Vitest: the effect keeps every value.
   3. e2e test: a 2-dice roll throws two dice.
   4. Wiki `Animations.md` row updated.
6. Result (2026-10-20)
   1. `dice_rolled` of many dice carries them all: `dice`.
   2. The throw drops every die in a row, each a bit later.
   3. Classic Roller throws 2; Mutant Spider 4; Cursed Lil Haunt 2.
   4. A single die throws as before.
   5. Records gain the field; older records still play.
   6. Screenshots: `.cache/screenshots/19.39/before/` and `after/`.
7. Owner review (2026-10-20)
   1. One clatter for many dice sounds wrong.
   2. Each die plays its own clatter as it lands.
   3. Dice land at small, uneven gaps, not all at once.
   4. It should feel like a real throw with a friend.
8. Result after review (2026-10-20)
   1. Dice start at small uneven gaps: `diceDelays` in `dice.ts`.
   2. Each die clatters as it lands: 4 dice, 4 clatters.
   3. Screenshot mid-throw: `after/screen-dice-many-falling.png`.
9. Owner notes (2026-10-20)
   1. Owner marks 19.39 solved.

### [x] 19.40 Thrown dice show gaps between their sides

1. Goal: a thrown die looks like one solid cube.
2. Report (owner, 2026-10-20)
   1. Seen while reviewing 19.39.
   2. The sides have gaps between them.
   3. The die looks like image on image, not a 3D object.
3. Cause
   1. Each cube face has round corners: `border-radius: 14%`.
   2. The texture's faces are full squares.
   3. So every edge and corner of the cube has a hole.
4. Tasks:
   1. Cube faces meet edge to edge.
5. Done when:
   1. e2e test: cube faces have no round corners.
   2. Screenshot: no gaps at the edges.
6. Result (2026-10-20)
   1. Cube faces are square; the sides meet edge to edge.
   2. The bevel's light and shade still soften the edges.
   3. Flat dice (stack icons, last roll) keep round corners.
   4. Screenshots: `.cache/screenshots/19.40/before/` and `after/`.
7. Owner notes (2026-10-20)
   1. Owner marks 19.40 solved.

### [x] 19.41 A resolved card shows on the stack again after its fly

1. Goal: a card that flew from the stack to the discard is gone.
2. Report (owner, 2026-10-20)
   1. A card on the stack resolves and flies to the discard.
   2. Then it shows on the stack again, hides, and shows again.
   3. The fly already said the card moved.
3. Cause
   1. The large played card hides only while its fly plays (15.74).
   2. The stack row never hides.
   3. More effects of the same update often follow the fly.
   4. Records: `discarded` then `gained_cents` (A Penny), or `looted` (A Sack).
   5. Between and after them, the old view shows the card again.
   6. It goes only when the update's view is drawn.
4. Tasks:
   1. A card that left the stack stays hidden until the next view.
   2. Both its large card and its stack row.
5. Done when:
   1. Vitest: the fly names the stack item it leaves.
   2. e2e test: after the fly, while a popup plays, the card stays hidden.
6. Result (2026-10-20)
   1. The fly names the stack item it leaves: `leaves`.
   2. The store keeps it in `left` until the next view is shown.
   3. The large card and the stack row stay hidden meanwhile.
   4. Popups and loot flies after it play over an empty spot.
   5. Screenshots: `.cache/screenshots/19.41/before/` and `after/`.
7. Owner notes (2026-10-20)
   1. Owner marks 19.41 solved.

### [x] 19.42 A "no" answer shows the No! card

1. Goal: a word answer shows as a plain button, never as a card.
2. Report (owner, 2026-10-20)
   1. P.H.D. and Mom's Box ask the player to change something.
   2. The "no" button shows the No! card above it.
   3. The card has nothing to do with the choice.
3. Cause
   1. The client draws an option as a card when its label is a card ref.
   2. Rule: `isCard(label)` in `actionsFor` (`actions.ts`).
   3. No! has the ref `no`; the answer word is also `no`.
   4. So every yes/no question shows No! on its "no" option.
   5. A scan of engine option words against 696 refs: `no` is the only clash.

4. Tasks:
   1. The decline word is `No`, not `no` (owner, 2026-10-20).
   2. A later translation may replace the word with a token.
5. Done when:
   1. Go test: P.H.D.'s and Mom's Box's answers are no card refs.
   2. e2e test: a word answer is a button, with no card.
6. Result (2026-10-20)
   1. Every "no" answer reads `No`.
   2. P.H.D., Mom's Box, every "may" question, Isaac's Blessing, Telepathy.
   3. The client is unchanged; `No` is no card ref.
   4. Records keep answers by index; older records still play.
   5. Screenshots: `.cache/screenshots/19.42/before/` and `after/`.
7. Owner notes (2026-10-20)
   1. Owner marks 19.42 solved.
   2. Committed with `make e2e` failing on 19.38, 19.43, 19.44 (owner).

### [x] 19.43 e2e: the 15.74 fly test misses the fly in a full run

1. Goal: the test sees the fly in a busy full run too.
2. Report (agent, 2026-10-20)
   1. Second `make e2e` gate run for 19.42.
   2. chromium `playback.spec.ts:868`, the stack row case.
   3. `effect-fly` never became visible in 5 s.
   4. Load average 25 at the end of the run.
   5. Alone, 6 repeats per case and browser: 24 of 24 passed.
   6. Evidence: `.cache/e2e-evidence/19.42-run2/` (not in git).
3. Cause
   1. Not found yet.
   2. Guess: the short fly ends between two checks under load.
   3. Likely 19.38: the machine swapped; check again after it.
   4. The discard fly lasts 0.45 s; the test polls it with `toBeVisible`.
   5. A swapping page can stall longer; the poll then misses the fly.
   6. Same kind as 19.37: `trackBoxes` already records the fly.
   7. Not seen in any full run since 19.38 (3 – 8 workers).
6. Result (2026-10-21)
   1. The test waits for the fly's box from `trackBoxes`, not a poll.
   2. `trackBoxes` takes it when the fly joins the page (19.37).
   3. Not reproduced under CPU load: 80 of 80 passed before the change too.
   4. The failure needed a swapping machine (19.38); the poll window is gone.
   5. Test only; no app change, no screenshots.
4. Tasks:
   1. Find the cause in the evidence; fix the test or the app.
5. Done when:
   1. Cause written here; three full runs in a row pass.
7. Owner notes (2026-10-21)
   1. Owner marks 19.43 solved.

### [x] 19.44 e2e: the V-11 test gives up on a target prompt

1. Goal: the V-11 stack test passes with any loot card it plays.
2. Report (agent, 2026-10-20)
   1. Third `make e2e` gate run for 19.42, webkit.
   2. `stack.spec.ts:109`: the stack shows no "Waiting for" line.
   3. The stack said "Choose a target"; the loot waited for its target.
   4. The test answers only `.choice` dialogs, for 10 tries of 200 ms.
   5. Load average 34 during the run.
   6. Alone, 3 repeats per browser: 6 of 6 passed.
   7. Evidence: `.cache/e2e-evidence/19.42-run3/` (not in git).
3. Cause
   1. Not found yet; the loot card is not known.
   2. Maybe a table target, which the test never picks.
   3. Maybe the dialog came later than 2 s under load.
   4. Likely 19.38: the machine swapped; check again after it.
   5. Found (2026-10-21): the same cause as 19.18, not load.
   6. Record replayed at `f289001`: Bea played Dagaz (object 334).
   7. The test picked its mode; then "Choose a player" waited.
   8. The test answers only dialogs; Dagaz's player is picked on the table.
   9. Fails whenever the deal gives the active player such a card.
6. Result (2026-10-21)
   1. Fixed with 19.18: the stack tests answer table targets.
4. Tasks:
   1. Find the card in the match record; fix the test or the app.
5. Done when:
   1. Cause written here; three full runs in a row pass.
7. Owner notes (2026-10-21)
   1. Owner marks 19.44 solved, with 19.18.

### [x] 19.45 Abyss never uncharges after use

1. Goal: Abyss taps to activate, like its printed card.
2. Report (owner, 2026-10-21)
   1. Abyss stays charged after its ability is used.
3. Cause
   1. The printed card shows the ↷ (Tap) icon.
   2. foursouls.com shows the Paid icon instead.
   3. `scraper build` copied `{Paid Effect}` into `data/r.json`.
   4. The text has no "cost:" part, so the engine card got no cost.
   5. With no cost, nothing taps it; it can be used any number of times.
   6. `TestAbyss` even activates it twice in one turn.
   7. It is the only `{Paid Effect}` text with no cost in card_db.
4. Tasks:
   1. Override in `pkg/card_db/overrides/r.json`; rebuild `data/r.json`.
   2. Engine Abyss gets the `Tap()` cost and "↷:" text.
5. Done when:
   1. Go test: a second use in one turn is refused.
   2. Go test: it works again after it recharges.
6. Result (2026-10-21)
   1. Override sets the printed `{Tap Effect}` in `overrides/r.json`.
   2. `data/r.json` rebuilt; the rebuild changed only Abyss.
   3. Engine Abyss: `Tap()` cost, `Tap: true`, "↷:" text.
   4. `Tap: true` lets the death penalty deactivate it (R-DEATH-14).
   5. `TestAbyss`: a second use is refused (R-ABIL-07, no cost).
   6. It destroys a second item after its next turn recharges it.
   7. Old records that use Abyss twice in a turn no longer replay.
   8. Engine and data only; no screen change, no screenshots.
7. Owner notes (2026-10-21)
   1. Owner marks 19.45 solved.

### [x] 19.46 A lost {HP} bonus takes HP from the bottom

1. Goal: lowering max HP removes marked damage first (R-MECH-21).
2. Report (owner, 2026-10-21)
   1. Play test; record `2026-10-20-182229-g1_Hitokiri-Battosai_jеня.fsrec`.
   2. The Empty used Abyss on Bag Lunch (with a counter) in an attack.
   3. HP became 0; the game stood still; the attack ended.
   4. HP should go down from the top, not from the bottom.
3. Cause
   1. Replay on `f289001`, step 909: max HP 3, damage 2, HP 1.
   2. Step 910: Bag Lunch destroyed; max HP 2, damage still 2, HP 0.
   3. `PlayerHP` is max minus damage; nothing applies R-MECH-21.
   4. A death goes on the stack only when damage resolves.
   5. So the player stood at 0 HP with no death (R-DEATH-01).
   6. Step 916: the attack ended at 0 HP (R-ATK-14), with no death.
   7. Same hole for monsters that lose a {HP} bonus.
4. Tasks:
   1. Any drop in max HP removes that much damage, down to 0.
   2. Players and monsters; checked after every change in `Apply`.
   3. An object left at 0 HP this way gets its death on the stack.
5. Done when:
   1. Go test: Bag Lunch destroyed at 1 HP of 3 leaves 1 HP of 2.
   2. Go test: a monster that loses a {HP} bonus keeps its HP left.
6. Result (2026-10-21)
   1. New `checkMaxHP` in `combat.go` applies R-MECH-21.
   2. It runs at the start of `Apply`, after the intent, and each `run()` step.
   3. Players and in-play objects with HP; damage never below 0.
   4. Left at 0 HP this way (max HP 0): death on the stack.
   5. The last max HP is not saved; checksums of other states stay.
   6. The record's case: Bag Lunch destroyed at 1 HP of 3 leaves 1 HP of 2.
   7. Tests: `TestAbyssOnBagLunchKeepsHP`, `TestLowerMaxHPRemovesDamage`.
   8. Test: `TestMaxHPToZeroKills`.
   9. The new test fails without the fix: HP 0, damage 2.
   10. Records with such a drop while damaged no longer replay.
   11. Wiki: "Max HP going down" in `Rules-engine.md`.
   12. Engine only; no screen change, no screenshots.
7. Owner notes (2026-10-21)
   1. Owner marks 19.46 solved.

### [x] 19.47 Windows file details miss the release version

1. Goal: macOS and Windows show the git tag's version.
2. Report (owner, 2026-10-21)
   1. Releases ship macOS and Windows binaries.
   2. `Info.plist` and the Windows details must show the tag's version.
3. Cause
   1. The build stamps `wails.json` `info.productVersion` (8.3).
   2. Wails renders `Info.plist` and `info.json` from it.
   3. Local build at 1.4.2: `Info.plist` shows 1.4.2 in both keys.
   4. The `.exe`: fixed product version 0.0.0.0; no `FileVersion` string.
   5. `info.json` set only the fixed file version and the product string.
   6. Docs said trial tags give 0.0.0; the build strips `-test` instead.
4. Tasks:
   1. `info.json`: fixed product version and `FileVersion` string too.
   2. Test: every version field uses `{{.Info.ProductVersion}}`.
   3. Fix the build action comment and `Releases.md`.
5. Done when:
   1. A local Windows build at 1.4.2 has 1.4.2 in all four fields.
   2. Go test fails if a version field drops the template.
6. Result (2026-10-21)
   1. `info.json`: fixed `product_version` and the `FileVersion` string.
   2. Local Windows build at 1.4.2: all four fields show 1.4.2.
   3. Local macOS build at 1.4.2: both `Info.plist` keys show 1.4.2.
   4. Test: `TestVersionFields` in `identity_test.go`.
   5. It fails without the fix: `product_version` and `FileVersion` empty.
   6. Build action comment and `Releases.md` now say `-test` gives 1.2.3.
   7. Release files only; no screen change, no screenshots.
7. Owner notes (2026-10-21)
   1. Owner marks 19.47 solved.

### [x] 19.48 e2e: the layers arrow test loses the other's arrow

1. Goal: the 15.36 layers test keeps the other player's arrow.
2. Report (agent, 2026-10-21)
   1. `layers.spec.ts:109`, webkit, in 3 of 7 full runs on 2026-10-21.
   2. The arrow head is not found, or is gone one line later.
   3. Never failed before 2026-10-21.
   4. Alone, 30 repeats, webkit: 3 failed; load was low.
   5. Evidence: `.cache/e2e-evidence/19.38-gate1-140102/` (not in git).
   6. Evidence: `.cache/e2e-evidence/layers-arrow-repeat-*/` (not in git).
3. Cause
   1. The test injects a presence for the other seat on its own page.
   2. The other seat's real page sends presence too.
   3. A probe logged the store: `{}` from that seat 10 – 50 ms later.
   4. Only when that seat has the turn; its sender then shares hovers.
   5. Since 15.43, `throwFirstRoll` moves each roller's mouse in the game.
   6. Before, a guest's sender saw no mouse move and stayed silent.
   7. The app is right: it is that seat's real pointer.
4. Tasks:
   1. The test drops the server's presence frames; only its own shows.
5. Done when:
   1. 30 repeats in webkit and chromium pass.
6. Result (2026-10-21)
   1. `noPresence` in `layers.spec.ts`, through `startGame`'s `open`.
   2. 30 repeats per browser: 60 of 60 passed; before, 3 of 30 failed.
   3. Test only; the app is unchanged; no screenshots.
7. Owner notes (2026-10-21)
   1. Owner marks 19.48 solved.

### [x] 19.49 e2e: a Settings click in the main menu is lost

1. Goal: the main menu opens Settings on the first click.
2. Report (agent, 2026-10-21)
   1. `settings.spec.ts:8`, chromium, 8.24 run 4, 3 workers.
   2. `playback.spec.ts:30`, webkit, worker sweep, 5 workers.
   3. Both: `?fake&nosplash`, then a click on Settings.
   4. The page still showed the main menu after the click.
   5. Load 9.6 in the sweep; no swap.
   6. Alone, both tests, 40 repeats each, both browsers: 160 of 160 passed.
   7. Evidence: `.cache/e2e-evidence/8.24-run4-125028/` (not in git).
   8. Evidence: `.cache/e2e-evidence/sweep-w5-185635/` (not in git).
3. Cause
   1. Not found yet.
   2. Not a Vite reload: e2e runs watch no files (19.12).
   3. `loadSettings` and `show` never set the screen back to the menu.
4. Tasks:
   1. Find what undoes the click, or why it never lands.
5. Done when:
   1. Cause written here; three full runs in a row pass.
6. Cause (2026-10-21)
   1. The menu is centred; its title changed size after the menu showed.
   2. Text title first, then the banner image, then text again if it failed.
   3. e2e has no images, so the banner always fails there.
   4. A probe: Settings moved 48 px (chromium) and 95 px (webkit) in ~20 ms.
   5. A click in between hit Records, which is disabled: nothing happened.
   6. With the images the menu moved too, once the banner loaded.
7. Result (2026-10-21)
   1. `Title` shows the text until the banner has loaded, then swaps once.
   2. A banner that fails never shows; the menu never moves for it.
   3. Test: "the menu buttons never move after they show (19.49)".
   4. Without the fix it failed 7 of 10; with it 10 of 10 passed.
   5. Screenshots: `.cache/screenshots/19.49/before/` and `after/`.
   6. The settled menu looks the same, with and without images.
   7. Wiki `Client`; UC-01 7a.
8. Owner notes (2026-10-21)
   1. Owner marks 19.49 solved.

### [x] 19.50 e2e: the Menu button is under a choice once

1. Goal: the 15.29 layers test passes every run.
2. Report (agent, 2026-10-21)
   1. `layers.spec.ts:79`, chromium, worker sweep, 5 workers.
   2. `onTop(menu, backdrop)` was false.
   3. The test injects a choice into a live game, like 19.48.
   4. The table said "Start of turn"; load 9.6, no swap.
   5. Evidence: `.cache/e2e-evidence/sweep-w5-185635/` (not in git).
3. Cause
   1. Not found yet.
   2. Maybe a live update or prompt raced the injected one (19.48).
4. Tasks:
   1. Find what was drawn over the Menu button.
5. Done when:
   1. Cause written here; 30 repeats in both browsers pass.
6. Cause (2026-10-21)
   1. A probe: a shop card's zoom covered the Menu button; the app was wrong.
   2. The player threw the first roll; the pointer stayed on the Throw button.
   3. The button went; the pointer was now over a shop card: its zoom opened.
   4. The card's image failed (no images in e2e) and became the drawn face.
   5. The hovered node left the page, so no leave event ever came.
   6. The pointer moved away; the zoom stayed open over everything.
   7. Players can meet it too: a hovered badge or image that is redrawn.
   8. 5 – 7 of 240 – 300 repeats failed, chromium.
7. Result (2026-10-21)
   1. `useZoom` also ends a mouse zoom on a pointer-over outside the card.
   2. Test: "a zoom closes when the pointer leaves a card whose face was redrawn".
   3. It removes the hovered node, then moves away; it failed before the fix.
   4. The layers test: 300 of 300 repeats passed.
   5. Wiki `Client`. Nothing changes on screen; no screenshots.
8. Owner notes (2026-10-21)
   1. Owner marks 19.50 solved.

### [x] 19.51 e2e: the fast burst test runs out of time

1. Goal: the burst test passes on a busy machine.
2. Report (agent, 2026-10-21)
   1. `playback.spec.ts:41`, webkit, worker sweep, 4 workers.
   2. "Turn 21" not shown in 20 s; load 6.7, no swap.
   3. The whole test took 15 – 16 s on 2026-10-20.
   4. On 2026-10-21 it took 17 – 26 s; no failure until this one.
   5. Evidence: `.cache/e2e-evidence/sweep-w4-190815/` (not in git).
3. Cause
   1. Not found yet.
   2. Twenty rolls play at full speed; the 20 s wait is close to that.
   3. Maybe the 15.43 first roll or the 19.39 dice made it longer.
4. Tasks:
   1. Measure the burst's playback; fix the app or the budget.
5. Done when:
   1. Cause written here; three full runs in a row pass.
6. Cause (2026-10-21)
   1. Measured on a quiet machine: the burst plays for 13.6 s, both browsers.
   2. As designed: a long queue skips or speeds effects; the last ones play in full.
   3. The 20 s wait left about 40% room; the 30 s test limit was close too.
7. Result (2026-10-21)
   1. The wait for "Turn 21" is 40 s; the test's limit is 90 s.
   2. Test only; no app change, no screenshots.
8. Owner notes (2026-10-21)
   1. Owner marks 19.51 solved.

### [x] 19.52 History: card-less stack items read "Roll — …"

1. Goal: the History says what a resolved stack item did, as the strip does.
2. Report (agent, 2026-10-21)
   1. Found while checking the 15.89 screenshots.
   2. Damage reads "Roll — damage", not "Bo deals 1 damage to Gaper".
   3. Also "Roll — death", "Roll — soul", "Roll — rewards", "Roll — death penalty".
   4. The strip shows the same items with the right words.
3. Cause
   1. `history.ts` builds the line as `card || 'Roll'` plus the label.
   2. It takes every stack item without a card for a roll.
   3. Damage, death, death step and penalty items have no card.
   4. Written in 7.9; its tests had only a loot card and a roll.
   5. 15.22 and 15.47 fixed the strip's words (`stackLine`), not the History.
   6. 15.88 counted `stack_resolved` as told without checking its words.
4. Tasks:
   1. A resolved item's History line uses `stackParts`, as the strip does.
   2. Rolls keep "(rolled 6 → 4)" (19.1).
5. Done when:
   1. Vitest: each stack item kind gives the strip's words in the History.
   2. e2e: a damage line in the full History names who and whom.
6. Result (2026-10-21)
   1. A resolved item without a card takes the strip's words (`stackLine`).
   2. Damage: "Bo deals 2 damage to Gaper"; a death: "Gaper dies".
   3. Penalty, death step and rolls the same; a card's item as before.
   4. A changed roll: "Attack: Bo rolls 6 → 4 against Fly" (19.1).
   5. `entriesFor` takes the update's view, to name cards as the strip does.
   6. These lines use names, not "You", as the strip does.
   7. Vitest: seven card-less items give the strip's words, none "Roll".
   8. e2e `info.spec.ts`: two damage lines name who and whom.
   9. The 19.1 test now reads the strip's roll words.
   10. Its first rerun failed on a too strict test pattern; the app was right.
   11. Evidence: `.cache/e2e-evidence/19.52-run1/` (not in git).
   12. Wiki `Client`; CHANGELOG.
   13. Screenshots: `.cache/screenshots/19.52/before/` and `after/`.
7. Owner notes (2026-10-21)
   1. Owner marks 19.52 solved.

### [ ] 19.53 e2e: the 3-player table test times out in the first roll

1. Goal: the 3-player layout test passes every run.
2. Report (agent, 2026-10-22)
   1. Found by `make e2e` during 15.92.
   2. `table.spec.ts`: "three players sit left and right; nothing covers the decks".
   3. Chromium; the 30 s test timeout ran out in `throwFirstRoll`.
   4. Passed on its rerun, alone, on both browsers.
   5. 15.92 does not touch the first roll or the layout.
   6. Evidence: `.cache/e2e-evidence/15.92-run1/`.
   7. Seen again in `make e2e` during 15.94, on webkit: `.cache/e2e-evidence/15.94-run1/`.
   8. Seen in `make screenshots` during 16.5, chromium, another test.
      1. "the board keeps its size when shop slots empty (V-23)".
      2. The first roll was a 6–6 tie; the reroll was still throwing.
      3. Evidence: `.cache/e2e-evidence/16.5-run1/`.
   9. Seen in `make e2e` during 16.7, webkit, the 2-player table test.
      1. "two players face each other; the table fits 1280x720".
      2. The 30 s timeout ran out in `settled`, after the first roll.
      3. 16.7 changes e2e text lookups only; this test is unchanged.
      4. Evidence: `.cache/e2e-evidence/16.7-run1/`.
   10. Seen in `make screenshots LOCALE=qps` during 16.7, chromium.
       1. "curses sit at the far left …" (15.55), 4 players.
       2. The 30 s timeout ran out in `throwFirstRoll`.
       3. Evidence: `.cache/e2e-evidence/16.7-shots-qps/`.
3. Tasks:
   1. Find why the first roll took too long in the full run.
   2. Fix the client or the test, whichever is wrong.
4. Done when:
   1. The test passes ten full runs in a row.

### [x] 19.54 e2e: a loot card's flight from under the stack, webkit

1. Goal: the 15.74 flight test passes every run.
2. Report (agent, 2026-10-22)
   1. Found by `make e2e` during 15.92.
   2. `playback.spec.ts`: "a resolved loot card flies to the discard from the large card under the stack".
   3. Webkit; line 926: not every box after the first hidden one was hidden.
   4. Passed on its rerun, alone, on both browsers.
   5. 15.92 does not touch the flights or the stack panel.
   6. Evidence: `.cache/e2e-evidence/15.92-run1/`.
   7. Seen again in `make e2e` during 15.94, on chromium, the "from its stack row" case.
   8. Same line 926; evidence: `.cache/e2e-evidence/15.94-run1/`.
3. Tasks:
   1. Find which box showed while it should hide, and why.
   2. Fix the client or the test, whichever is wrong.
4. Done when:
   1. The test passes ten full runs in a row.
5. Cause (2026-10-22)
   1. A client bug; the test was right.
   2. A probe logged the row's inline style each frame.
   3. The row hid by `visibility: hidden` in its style (19.41).
   4. Then the row slid 32 px up: a layout move of 15.51's `Rows`.
   5. motion rewrites a moving row's style; the `visibility` went with it.
   6. So the flown card's row showed again on the stack, sliding.
   7. Also: a leaving row fades out (15.51) after the store clears `left`.
   8. Evidence: `.cache/e2e-evidence/19.54-repeat1/` and the probe logs.
6. Result (2026-10-22)
   1. A flown row hides by the class `flown`, which motion never touches.
   2. It stays hidden while it fades out, though `left` is cleared.
   3. 12 repeats per case and browser: 48 of 48 passed (5 of 48 failed before).
   4. Not ten full runs: a full run takes 7 minutes; one full run passed.
   5. Grouped under E: playback, animations (the cause was in the client).
   6. That full run had two other flakes, both passed alone: logged as 19.55, 19.56.
   7. The next full run lost one other test, passed alone: logged as 19.57.
   8. The flight test passed in both full runs after the fix.
7. Owner notes (2026-10-22)
   1. Owner marks 19.54 solved.

### [ ] 19.55 e2e: whom the stack waits for, webkit, under load

1. Goal: the V-11 test passes every run.
2. Report (agent, 2026-10-22)
   1. Found by `make e2e` during the 19.54 fix.
   2. `stack.spec.ts`: "every player sees whom the stack waits for (V-11)".
   3. Webkit; line 150: the poll for "Passed" or an empty stack timed out.
   4. Passed 6 of 6 alone, on both browsers.
   5. Evidence: `.cache/e2e-evidence/19.54-run1/`.
3. Tasks:
   1. Find why the pass did not show in time in the full run.
   2. Fix the client or the test, whichever is wrong.
4. Done when:
   1. The test passes ten full runs in a row.
5. Seen again (32.7 gate, 2026-12-23)
   1. Chromium; line 245: after the active player's Pass, nobody shows as passed.
   2. The page snapshot still read "Waiting for Dot, You, Bea, Cal".
   3. A `b2`-only game, so Magic Marker (set `r`) was not in it.
   4. Evidence: `.cache/e2e-evidence/32.7-run1/`.

### [ ] 19.56 e2e: Chromium crashed during a full run

1. Goal: know whether the app can crash the browser.
2. Report (agent, 2026-10-22)
   1. Found by `make e2e` during the 19.54 fix.
   2. `actions.spec.ts`: "an attack waits for the roller to throw …" (15.61, 15.63).
   3. Chromium: "Target crashed" in `seen()`, a page evaluate.
   4. Passed 6 of 6 alone, on both browsers.
   5. Evidence: `.cache/e2e-evidence/19.54-run1/`.
3. Tasks:
   1. Check the run for memory use; see if it crashes again.
   2. If it repeats, find what the page did when it crashed.
4. Done when:
   1. No crash in ten full runs, or its cause is found.

### [ ] 19.57 e2e: an order dialog keeps a card unplaced, webkit, under load

1. Goal: the 19.16 order test passes every run.
2. Report (agent, 2026-10-22)
   1. Found by `make e2e` during the 19.54 fix.
   2. `actions.spec.ts`: "put them back in any order" shows each card in its place (19.16).
   3. Webkit; line 447: "Not placed" still had one card after 5 s.
   4. Passed 10 of 10 alone, on both browsers.
   5. Evidence: `.cache/e2e-evidence/19.54-run2/`.
   6. 19.53, 19.55 – 19.57: each full run loses one to four tests, each passes alone.
3. Tasks:
   1. Find why the last placement did not register in the full run.
   2. Check whether fewer e2e workers stop these load failures.
4. Done when:
   1. The test passes ten full runs in a row.

### [x] 19.58 e2e: a played "Choose one" loot card never reaches the stack

1. Goal: the 15.31 played-card test passes whatever loot is dealt.
2. Report (agent, 2026-10-22)
   1. Found by `make e2e` during 15.97.
   2. `fight.spec.ts`: "another player's loot card shows large, then by the stack (15.31)".
   3. Webkit; line 54: no `played-pop` on the other page after 10 s.
   4. Evidence: `.cache/e2e-evidence/15.97-fight-105217/`.
3. Tasks:
   1. Find what the active page waited for.
   2. Fix the client or the test, whichever is wrong.
4. Done when:
   1. The test answers a mode or a target before it checks the pop.
5. Cause
   1. The page snapshot: Yol's prompt reads "Choose one".
   2. The played card asks its mode before it goes on the stack.
   3. The test played the card, then waited; nobody picked the mode.
   4. The app was right: others see a loot card once it is on the stack.
   5. The record holds only its header: the server stopped before a flush.
6. Fix
   1. The test calls `answerPlay` after `playLoot`, as 19.18 does.
7. Owner notes (2026-10-22)
   1. Owner marks 19.58 solved.


### [x] 19.59 A build without the images submodule fails in `go mod tidy`

1. Goal: `wails build -tags embed` works in a clone without the images.
2. Report (owner, 2026-10-22)
   1. CI job `app`, linux/amd64, on `main` after the 0.2.0 merge.
   2. "Generating bindings" fails.
   3. `card_db@latest … does not contain package github.com/FourSoulsRepo/card_db/images`.
   4. The `for-poor` builds of the v0.2.0 release hit the same error.
3. Tasks:
   1. Find why a build without `cardimages` resolves that import.
   2. Fix every scripted build and the build docs.
4. Done when:
   1. A worktree without the submodule builds with `-tags embed`.
   2. CI job `app` passes.
5. Cause
   1. Since 8.29 `embed_images.go` imports the submodule's Go package.
   2. The file has `//go:build embed && cardimages`; `go build` skips it.
   3. `wails build` and `wails dev` run `go mod tidy` first.
   4. Tidy reads files of every build tag, so it needs that package.
   5. 8.29 was checked with the submodule present, so tidy passed.
   6. The 198 commits reached CI only with the release push.
6. Fix
   1. Every `wails build` passes `-m`: skip `go mod tidy`.
   2. The build action, `make internal`, and the build docs.
   3. Go has no way to hide a tagged import from tidy.

### [x] 19.60 Distant Admiration: an unplayable given card leaves a loot play

1. Goal: the free play of a given loot card never adds a loot play.
2. Report (owner, 2026-10-22)
   1. Play test; record `2026-10-22-163245-g2_Hitokiri-Battosai_Gaijin_distant_admiration_one_more_loot.fsrec`.
   2. The Fettered played two loot cards: the turn's play and the extra one.
   3. Distant Admiration took Butter Bean! from the other player.
   4. Butter Bean had no target; it stayed in hand.
   5. The player then had one more loot play.
3. Tasks:
   1. Find the cause in the match record.
   2. A free play spends no loot play, played or not.
   3. "If able": a card that cannot be played stays in hand.
4. Done when:
   1. Engine test: an unplayable given card leaves the loot plays as they were.
   2. Engine test: a played given card spends no loot play.
   3. Engine test: a cancelled free play leaves the plays as they were.
5. Cause
   1. Record steps 635 and 651: both loot plays used.
   2. Step 662: Cain gives Butter Bean!; step 663: `cancelled`.
   3. `ActPlayLootFree` added an extra loot play, then played the card.
   4. Butter Bean! had no target: its prompt offered only "cancel".
   5. The cancel kept the card in hand and the extra play stayed.
6. Fix
   1. `Game.FreeLoot` marks the card played for free.
   2. Its play spends no loot play (`spendLootPlay`).
   3. A cancel clears the mark.
   4. "If able" uses the play checks, loot plays aside (`lootPlayable`).
   5. An unplayable card stays in hand; nothing is asked.
7. Open question for the owner
   1. "You must play that loot card": should its prompts drop "cancel"?
   2. The engine part is small.
   3. The client needs care: an aim with no cancel must not end on a click.
   4. Today a cancel leaves the card in hand, at no loot play cost.
8. Owner notes (2026-10-22)
   1. Owner marks 19.60 solved.
   2. The open question in 7 is not answered yet.

### [x] 19.61 Boss Rush!: a boss put in its own slot leaves it covered

1. Goal: an event goes to discard after it resolves, even when covered.
2. Report (owner, 2026-10-22)
   1. Play test; record `2026-10-22-190326-g2_Hitokiri-Battosai_jеня_bossrush_bug.fsrec`.
   2. Boss Rush! came from the top of the monster deck.
   3. It revealed Rag Mega and The Duke of Flies.
   4. One boss went into Boss Rush's own slot.
   5. Boss Rush stayed under that boss instead of going to discard.
3. Tasks:
   1. Find the cause in the match record.
   2. A covered event still goes to discard when its abilities are done.
   3. The card that covered it stays in the slot.
4. Done when:
   1. Engine test: Boss Rush with a boss in its own slot goes to discard.
   2. Engine test: that boss stays in play; no covered card is left.
   3. Engine test: when that boss dies, no event comes back into the slot.
5. Cause
   1. Step 100: Boss Rush resolves; step 102: both bosses enter play.
   2. Its own slot counts as "not being attacked", so it can be picked.
   3. `coverMonsterSlot` marks Boss Rush covered.
   4. `finishEvent` acts only on an event in play; a covered one is skipped.
   5. Step 515: Rag Mega dies and Boss Rush is uncovered.
   6. It is back in the slot as an event with no trigger and no discard.
   7. The game ended on that step; later it would block the slot.
6. Fix
   1. `finishEvent` also takes a covered event out of its slot.
   2. The card on top stays; nothing is uncovered.
   3. The event goes to the monster discard, as R-CARD-15 says.
   4. Test `TestBossRushOwnSlot` covers the three done-when checks.
   5. Without the fix it fails: slot 1 is `[fatty boss_rush monstro]`.
7. Owner notes (2026-10-23)
   1. Owner marks 19.61 solved.

### [x] 19.62 Emergency Contact does nothing on an attack on the monster deck

1. Goal: Emergency Contact works as the owner's ruling says.
2. Report (owner, 2026-10-23)
   1. Play test; record `2026-10-23-143924-g1_Hitokiri-Battosai_jеня_emergency_curved_horn.fsrec`.
   2. Bethany attacked; The Fallen came out.
   3. She played Emergency Contact; it did nothing.
   4. The attack went on, and The Fallen killed her.
3. Tasks:
   1. Find the cause in the match record.
   2. Get the owner's ruling on deck attacks.
   3. Apply it to every card that checks the same thing.
4. Done when:
   1. Engine test: Emergency Contact cancels a deck attack on a revealed monster.
   2. That monster goes to the bottom of the monster deck.
   3. Engine test: IBS cancels such an attack too.
5. Cause
   1. Step 258: Bethany attacks the top of the monster deck.
   2. Step 259: The Fallen is revealed and becomes the target.
   3. Step 268: Emergency Contact resolves with no effect.
   4. Its code skips an attack with `Attack.Deck` set (R-ATK-05).
   5. Steps 274–278: the roll of 2 misses; she dies.
   6. The engine works as coded; the rule reading is the question.
6. Rule reading
   1. Rulebook, Attacking: an ability that looks for an attack declared on a monster.
   2. It does not interact with an attack declared on the monster deck.
   3. That holds even when a monster is revealed.
   4. Our R-ATK-05 drops "declared": any ability about an attack on a monster.
   5. Emergency Contact says "Cancel an attack on a monster": no "declared".
   6. IBS uses the same check: "Cancel your attack on a monster".
   7. No ruling found for either card: Yuggy, Reddit, Discord, X.
7. Open question for the owner
   1. A: keep R-ATK-05; both cards do nothing on a deck attack.
   2. B: narrow R-ATK-05 to "declared"; both cards cancel the attack.
   3. Under B, Emergency Contact puts the revealed monster on the deck bottom.
   4. Either answer is House; it goes to "Rulings to revisit".
8. Owner ruling (2026-10-26)
   1. Option B: both cards work once a monster is revealed.
   2. Logged as Q-24 in `open-questions.md`; basis House.
9. Fix
   1. R-ATK-05 now names abilities about an attack *declared* on a monster.
   2. Emergency Contact and IBS no longer check `Attack.Deck`.
   3. Tests `TestEmergencyContactDeckAttack`, `TestIBSCancelsDeckAttack`.
   4. Without the fix both fail: the attack goes on.
10. Owner notes (2026-10-26)
   1. Owner marks 19.62 solved.

### [x] 19.63 Soul of Pride counts a buy from the treasure deck

1. Goal: Soul of Pride counts treasure gains as the ruling says.
2. Report (owner, 2026-10-26)
   1. Play test; record `2026-10-24-124502-g2_Hitokiri-Battosai_jеня_soul_of_pride.fsrec`.
   2. A buy from the top of the treasure deck put a counter on it.
   3. The owner expected buys not to count.
3. Tasks:
   1. Find the cause in the match record.
   2. Check the rule the engine follows.
4. Done when:
   1. The cause is found; a fix only if the engine breaks a rule.
5. Cause
   1. Not a bug: the engine follows R-CARD-37.
   2. R-CARD-37 comes from Yuggy's ruling (S-YUG: Damocles; Soul of Pride).
   3. A buy from the treasure deck top gains a treasure.
   4. A buy from a shop slot gains an item, not a treasure.
   5. Record: shop buys (Champion Belt, Plan C) add no counter.
   6. Five deck-top buys and the Bum-bo gain add one each.
   7. The 6th counter gives the soul to the active player.
   8. `TestSoulOfPride` already covers the deck-top buy.
6. Fix
   1. None; no code change.
   2. "Bugs by system" gets group L for reports that are not bugs.
7. Owner notes (2026-10-26)
   1. Owner marks 19.63 solved: works as ruled.

### [x] 19.64 Hourglass deactivates a passive item

1. Goal: "deactivate an item" picks only items with a ↷ ability.
2. Report (owner, 2026-10-26)
   1. Play test; record `2026-10-24-135401-g3_Hitokiri-Battosai_jеня_dads_lost_coin.fsrec`.
   2. Hourglass deactivated Dad's Lost Coin, a passive item.
   3. The owner expects only charged active items to be offered.
3. Tasks:
   1. Find the cause in the match record.
   2. Look for a ruling on deactivating passive items.
   3. Apply it to every card that deactivates items.
4. Done when:
   1. Engine test: Hourglass offers no passive item.
   2. Engine test: Curse of Impulse leaves passive items charged.
5. Cause
   1. Step 1116: Hourglass offers 11 items; the player picks Dad's Lost Coin.
   2. Every Hourglass prompt lists passive items, Hourglass too.
   3. `chargedItems` takes every charged item; passive items are always charged.
   4. Curse of Impulse also deactivates every item, passive ones too.
   5. The death penalty already skips them: `CardDef.Tap` (R-DEATH-14).
6. Rule reading
   1. R-ABIL-10: a ↷ ability costs deactivating its object.
   2. R-DEATH-14 deactivates only what has a ↷ ability.
   3. No rule says a passive item can't be deactivated.
   4. No ruling found: rulebook, Yuggy, Reddit (2026-10-26).
   5. The owner's reading is House: Q-25 in `open-questions.md`.
7. Fix
   1. `chargedItems` offers only charged items with a ↷ ability (`CardDef.Tap`).
   2. Curse of Impulse deactivates only such items.
   3. Rule R-MECH-54 states it.
   4. Tests `TestHourglassSkipsPassiveItems`, `TestCurseOfImpulseSkipsPassiveItems`.
   5. Without the fix both fail: Hourglass offers itself and the coin.
8. Found on the way, not fixed
   1. The Revenant (Anima Sola's back) has `Tap` set but no ↷ ability.
   2. The death penalty deactivates it; Hourglass now offers it.
   3. Left for the owner: it may need its own item.
   4. Logged as 19.65.
9. Owner notes (2026-10-26)
   1. Owner marks 19.64 solved.

### [x] 19.65 The Revenant counts as having a ↷ ability

1. Goal: The Revenant side is never deactivated as a ↷ item.
2. Report (owner, 2026-10-26)
   1. Found while fixing 19.64; no play test.
   2. The owner logs it as a bug and keeps it for later.
3. Tasks:
   1. Check the flip and charge rules for two-sided items (R-MECH-53).
   2. Decide the back face's `Tap` flag.
4. Done when:
   1. Engine test: Hourglass does not offer The Revenant.
   2. Engine test: the death penalty leaves The Revenant as it was.
5. Cause
   1. `theRevenant` in `cards/r/anima_sola.go` sets `Tap: true`.
   2. The Revenant side has no ↷ ability; only Anima Sola has one.
   3. The death penalty deactivates it (R-DEATH-14).
   4. Hourglass offers it since 19.64 (R-MECH-54).
6. Rule reading
   1. R-MECH-53: a flipped object keeps its charge state.
   2. Each face has its own abilities; The Revenant has no ↷ one.
   3. So `Tap` follows the face up, like the abilities.
   4. The recharge step still charges it; it does not read `Tap`.
7. Fix
   1. `theRevenant` loses `Tap: true`.
   2. Tests `TestHourglassSkipsTheRevenant`, `TestDeathPenaltySkipsTheRevenant`.
   3. Without the fix both fail: Hourglass offers it; the penalty deactivates it.
   4. `TestTapMatchesAbilities`: a treasure's `Tap` matches a ↷ cost.
   5. Placebo counts: it copies a ↷ ability.
   6. No other card was wrong.
8. Owner notes (2026-10-26)
   1. Owner marks 19.65 solved.

### [x] 19.66 Dad's Lost Coin misses a reroll that is a 1 again

1. Goal: a changed or rerolled roll meets "would roll N" triggers again.
2. Report (owner, 2026-10-26)
   1. Play test; record `2026-10-24-135401-g3_Hitokiri-Battosai_jеня_dads_lost_coin.fsrec`.
   2. jеня rolled a 1; the owner forced a reroll with Dad's Lost Coin.
   3. The reroll was a 1 again; the coin did not trigger.
3. Tasks:
   1. Find the cause in the match record.
   2. Fix every helper that changes a roll, not only the reroll.
4. Done when:
   1. Engine test: the coin triggers on a second 1 from its own reroll.
   2. Engine test: a roll changed and changed back is checked again.
   3. Engine test: a roll set to its own value is not checked again.
5. Cause
   1. Step 969: attack roll 1 (stack 229); step 971: the coin triggers.
   2. Step 975: the reroll is a 1; step 977: it resolves, no check.
   3. `resolveTop` checks a roll only if its value differs from `Checked`.
   4. `Reroll`, `SetRoll` and `ModifyRoll` leave `Checked` as it was.
   5. So a roll back on a checked value skips "would roll" triggers.
6. Rule reading
   1. The card says "each time": every 1 counts.
   2. R-DICE-05: a change sends the roll back; a reroll is one.
   3. The owner: a change to the same value is no change (Q-26, House).
   4. Rewards are "when you roll" triggers: they fire once (R-DICE-06).
7. Fix
   1. `StackItem.setRoll` changes a roll; a new value clears `Checked`.
   2. `SetRoll` and `ModifyRoll` use it; `Reroll` clears `Checked`.
   3. Rule R-DICE-13 states it.
   4. Tests `TestDadsLostCoinTwice`, `TestRerollToTheSameValueIsCheckedAgain`.
   5. Tests `TestRollChangedBackIsCheckedAgain`, `TestRollSetToItsValueIsNotCheckedAgain`.
   6. Without the fix the first three fail.

### [x] 19.67 Curved Horn's +1 ATK shows only after the first attack roll

1. Goal: a "first attack roll" ATK bonus shows while it is still to come.
2. Report (owner, 2026-10-26)
   1. Play test; no record named.
   2. Curved Horn's +1 ATK shows only once the attack roll resolved.
   3. The owner expects it before the attack is declared.
   4. It should go away once that roll's damage is dealt, or on a miss.
3. Tasks:
   1. Find the cause in the view.
   2. Apply it to every "first attack roll" ATK card.
4. Done when:
   1. Engine test: the view shows the +1 before the attack.
   2. Engine test: it shows while the first roll's damage is on the stack.
   3. Engine test: it is gone after that damage, and after a miss.
5. Cause
   1. `FirstAttackRollATK` applies only while `AttackRolls == 1` in an attack.
   2. `AttackRolls` counts resolved attack rolls; it is 0 before the roll.
   3. So the view showed the +1 only after the first roll resolved.
   4. It stayed after a miss, and after the damage, until the next roll.
   5. The rules are right: the +1 counts only for that roll's damage.
6. Fix
   1. View only; the engine rules and its version stay.
   2. `atkGame()` (`view.go`): the game the shown ATK and its sources read.
   3. With the active player's combat damage on the stack: the game itself.
   4. Else a shallow copy with the next attack roll made, as the odds do.
   5. Covers Curved Horn, Champion Belt, Polydactyly (`FirstAttackRollATK`).
   6. Tests `TestCurvedHornShownForTheFirstRoll`, `TestCurvedHornGoneAfterAMiss`.
   7. Without the fix both fail.
   8. `TestChampionBeltSourceDuringFirstRoll` now expects the belt before the attack.
   9. UC-12 3j; wiki `Rules-engine`.
7. Owner notes (2026-10-26)
   1. Owner marks 19.67 solved.

### [ ] 19.68 LAN test fails once: UDP address already in use

1. Goal: `TestLANFindsGamesUntilTheyEnd` never fails on a busy port.
2. Report (Claude, 2026-10-26)
   1. Seen in the 17.3 gate, `make test`; no record, it is a Go test.
   2. The test failed once: UDP "address already in use".
   3. A rerun passed; 17.3 does not touch LAN code.
3. Tasks:
   1. Find which port clashes and why.
   2. Suspect: `freePort` checks a TCP port; discovery reuses it for UDP.
   3. Check other tests that bind UDP in parallel.
   4. Group M is provisional; move the item if the cause is elsewhere.
4. Done when:
   1. The cause is named here.
   2. The test runs 200 times in a row without that failure.

### [x] 19.69 Godmode ↶ on a played card's row leaves the card on the stack

1. Goal: ↶ on a played card's row undoes the play itself.
2. Report (Claude, 2026-10-26)
   1. Found by the 17.6 agent while testing A Penny! in a Soft game.
   2. A loot play or an activation has no history row (15.88).
   3. The card's row comes with its resolution, an update that starts with a pass.
   4. In Godmode ↶ on that row goes back to before the pass.
   5. So the card stays on the stack; the play is not undone.
   6. In Soft no button shows for a played card at all.
3. Tasks:
   1. Fixed by 17.6: the play gets its own history row with the button.
   2. Check that no other target step lacks a row of its own.
4. Done when:
   1. e2e: Godmode ↶ on the play row undoes the play.
5. Cause
   1. `historyKinds` skipped `loot_played` and `activated` (15.88).
   2. A row's ↶ targets the first step of the update that brought it.
   3. The play's own update had no row, so no row carried its step.
   4. The result's row came with the pass that resolved it.
6. Fix
   1. Client only: `loot_played` and `activated` give a line (17.6).
   2. "Bo plays A Penny!", "Bo uses The D6"; no headline, the strip is unchanged.
   3. Its row carries the play's step; ↶ there undoes the play.
   4. Vitest: `a play has its own row (17.6)` in `history.test.ts`.
   5. e2e: `in Godmode ↶ on a played card undoes the play` in `rollback.spec.ts`.
   6. The result's row keeps its Godmode ↶: it undoes only the resolution.
   7. Task 3.2: other target steps still have no row of their own.
   8. A play or activation that asks a mode or target: the intent itself.
   9. Its row comes with the last answer; ↶ there goes back to that prompt.
   10. The prompt offers "cancel", so the play can still be dropped.
   11. Also: some answers to a card's question, an order, an end-turn declaration.
   12. Such as Bum Friend's put-back pick (`moved_to_deck`, ADR 020 item 4.22).
   13. Left as they are; a later item may give them rows.
   14. UC-15 2e, UC-30 3g, UC-31 3e; 15.88 item 7; wiki `Client`; CHANGELOG.
   15. Screenshots: `.cache/screenshots/19.69/before/` and `after/`.
7. Changed later (17.7, 2026-10-26)
   1. The row fix is replaced by the one Undo button.
   2. The play rows are gone; Undo names the play in its tooltip.
   3. One press undoes the play, also after it resolved: a pass is no target.
   4. A play's answers to a mode or target are no target of their own.
   5. So 6.8 – 6.10 no longer apply: one press drops the play.
8. Owner notes (2026-10-26)
   1. Owner marks 19.69 solved, with step 17.

### [x] 19.70 A resolved A Penny! shows no "gains 1¢" row for 5 seconds

1. Goal: a resolved card's result row always reaches every client.
2. Report (Claude, 2026-10-26)
   1. Seen once by the 17.6 agent in a dev e2e run, Soft mode.
   2. Tom's page showed "A Penny!" resolved, but no "Uma gains 1¢" row.
   3. It showed "Waiting for Uma, You" with an empty stack for 5 seconds.
   4. Not seen again in later runs or in either gate run.
   5. Evidence: `.cache/e2e-evidence/19.70/e2e-dev2/` (not tracked).
   6. It holds the match records (`cache-e2e`) and `test-results`.
3. Tasks:
   1. Read the saved match record and test results.
   2. Find whether the row was never sent, or sent and not drawn.
   3. Group J is provisional; move the item once the cause is found.
4. Done when:
   1. The cause is named here, with a test if it is a real bug.
5. Cause
   1. Record `g2_Tom_Uma`; its last gzip part is cut off, so plain `gunzip` stops early.
   2. Every part read: steps 10 – 12 are the Penny game after the load.
   3. Uma plays Eden; her starting item is Bum-Bo! (step 5).
   4. Bum-Bo!: "If you would gain any amount of ¢, this levels up by that much instead."
   5. Step 12: A Penny! resolves; events `replaced` and `counters` on Bum-Bo!, no `gained_cents`.
   6. So Uma gained no 1¢; no "Uma gains 1¢" row could come.
   7. Tom's page agrees: Uma has 3¢, Bum-Bo! shows a counter of 1.
   8. Its history shows "A Penny!" resolved; the stack is empty.
   9. "Waiting for Uma, You" is Uma's own action time, not a stuck pass.
   10. The engine and client were right; the probe assumed a gain.
   11. A dealt card that replaces the gain breaks that check (CLAUDE.md 5.16).
   12. Record `g1_Vic_Wes` shows the plain case: `gained_cents` 1.
6. Result
   1. Not an app bug: group I, moved from J.
   2. The probe is gone: 17.7 rewrote the test.
   3. Today it checks the resolved row `✦A Penny!`, which shows with Bum-Bo! too.
   4. No other e2e test expects a real cent gain from a dealt card.
   5. No code change; no guard test, since no gap remains.
7. Owner notes (2026-10-26)
   1. Owner marks 19.70 solved; no history line for Bum-Bo! for now.

### [x] 19.71 XXI. The World: the look dialog does not say whose hand

1. Goal: a look at hands shows whose hand each card is from.
2. Report (owner, 2026-10-26)
   1. XXI. The World: "Look at each player's hand, then loot 2."
   2. The "You look at" dialog shows every card in one row.
   3. The player cannot tell which cards are whose.
3. Tasks:
   1. Engine: a `looked_at` event of a hand card names the hand's owner.
   2. It uses `By`: the owner's seat plus 1; 0 for a deck card.
   3. Client: `Looked` carries that owner.
   4. The dialog groups hand cards by owner, in event order.
   5. Each group has a label with the owner's name: "Bo's hand".
   6. A look at deck cards stays as it is, one row, no label.
   7. Other hand looks get the labels too: Mom's Eye, X-Ray Vision, Incubus.
   8. The history line stays as it is.
4. Done when:
   1. Go test: The World's events name each hand's owner.
   2. Vitest: `lookedAt` keeps the owner.
   3. e2e: the dialog shows two labelled groups, in `actions.spec.ts`.
   4. UC-18 gets the case; CHANGELOG line.
   5. Screenshots: `.cache/screenshots/19.71/before/` and `after/`.
5. Cause
   1. `Game.LookAt` emits only the player, the object and the card.
   2. The looker's client gets no other hand's object IDs.
   3. So it cannot tell where a card came from.
6. Fix
   1. Engine: `LookAt` sets `By` on a hand card's `looked_at` event.
   2. `By` is the hand's owner plus 1; a deck card keeps 0.
   3. So Mom's Eye, X-Ray Vision, Incubus, Dead Bird and Joker get it too.
   4. Client: `lookedAt` keeps it as `Looked.owner`.
   5. `lookGroups` in `history.ts` splits the cards by owner, in event order.
   6. `LookDialog` shows one row per hand under "Bo's hand"; "Your hand" for the looker's own.
   7. Deck cards stay one row with no label; the history line is unchanged.
   8. Others still see only `by` on the event; the card stays hidden.
   9. Go test: `TestXXITheWorldNamesEachHand` in `xxi_the_world_test.go`.
   10. Vitest: `keeps whose hand a card is from; a deck card has no owner (19.71)`.
   11. Vitest: `groups hand cards by owner in event order; deck cards in one group (19.71)`.
   12. e2e: `a look at hands groups the cards by whose hand they are (19.71)` in `actions.spec.ts`.
   13. UC-18 4c; wiki `Client`; CHANGELOG.
   14. Screenshots: `.cache/screenshots/19.71/before/` and `after/`.
   15. A revealed given card (fsp2 "Reveal it") is in the taker's hand.
   16. So its look now reads "Bo's hand", or "Your hand" for the taker.
7. Owner notes (2026-10-26)
   1. Owner marks 19.71 solved.

### [x] 19.72 A killed monster's covered card flies in from the monster deck

1. Goal: an uncovered card shows up in its slot, not from the deck.
2. Report (owner, 2026-10-26)
   1. A monster slot holds 2 cards: the top one covers another.
   2. The top monster dies.
   3. The card under it flies from the monster deck to the slot.
   4. Wrong: that card was in the slot already, only covered.
3. Tasks:
   1. Engine: `uncover` marks its `card_revealed` with `Prev`.
   2. `Prev` is the covered object; the card gets a new ID (R-ZONE-01).
   3. That fits `Prev`'s meaning: the object moved away under a new ID.
   4. Client: a `card_revealed` with `prev` gives no `reveal`, no `place`.
   5. The card was face up before; it needs no large show either.
   6. It appears in place with `card-pop`, like any new table card.
   7. Rooms too: a Red Key room leaving uncovers the one below.
   8. A deck attack, a refill and setup keep their `place` flight.
4. Done when:
   1. Go test: killing a covering monster emits `card_revealed` with `Prev`.
   2. Vitest: a `card_revealed` with `prev` makes no `place`, no `reveal`.
   3. e2e: the uncovered card does not fly from the deck, in `playback.spec.ts`.
   4. Wiki `Animations` row `fly`: `place` skips an uncovered card.
   5. ADR or wiki that lists event fields: `Prev` on `card_revealed`.
   6. CHANGELOG line.
5. Cause
   1. `uncover` (`combat.go`) puts the covered card back via `putInSlot`.
   2. `putInSlot` emits a plain `card_revealed`, as for a deck card.
   3. `playback.ts` makes a `place` from `deck-<kind>` for every slot `card_revealed`.
   4. So the client cannot tell an uncover from a refill.
6. Fix
   1. Engine: `putInSlotFrom` is `putInSlot` with a `Prev` on its `card_revealed`.
   2. `uncover` calls it with the covered object; other callers keep 0.
   3. So every uncover sets `Prev`: a dead monster, a room, a shop card.
   4. Client: `card_revealed` with `prev` gives no `reveal`, no `place`.
   5. The view draws the card; it pops in place (`card-pop`).
   6. A deck attack, a refill and setup keep their flight.
   7. Go test: `TestUncoverNamesTheCoveredObject` in `combat_test.go`.
   8. Vitest: `neither reveals nor places a card a dead monster uncovered (19.72)`.
   9. e2e: `a killed monster's covered card shows in its slot, not from the deck (19.72)`.
   10. It is in `playback.spec.ts`; effects played: only `deaths`.
   11. UC-12 1aa; wiki `Animations` row `fly`, `Client`, `Rules-engine`; CHANGELOG.
   12. Screenshots: `.cache/screenshots/19.72/before/` and `after/`.
   13. Before: the uncovered card shows large over the board, then flies.
   14. After: the skull, then the card is in its slot.
7. Owner notes (2026-10-26)
   1. Owner marks 19.72 solved.

### [x] 19.73 A dead monster pops into the discard or soul slot; no flight

1. Goal: a dead monster flies from its slot to where it goes.
2. Report (owner, 2026-10-26)
   1. A monster dies.
   2. It does not fly to the monster discard, nor to the player's souls.
   3. It just appears on the discard pile.
3. Tasks:
   1. Engine: a dead card's discard emits `discarded`.
   2. `ActDiscardObject` emits it: `Player` none, `Prev` the held object.
   3. Engine: `GainSoul`'s `gained_soul` sets `Prev` to the moved object.
   4. Client: on `died`, playback keeps where the card died.
   5. That is its slot zone, `monster-slot-N`, keyed by the held object.
   6. It lasts across updates: reward rolls may come in between.
   7. `discarded` with that `prev`: `fly` from that zone to `discard-monster`.
   8. `gained_soul` with that `prev`: `fly` from that zone to the player.
   9. Any other `gained_soul` flies from `obj-<prev>` if drawn; else none.
   10. A bonus soul keeps no flight; it is not a table card.
   11. The fly starts after the `death-skull` on that card.
   12. History stays as it is: a `discarded` with no player adds no line.
4. Done when:
   1. Go test: a monster with no soul emits `discarded` with `Prev`.
   2. Go test: a killed soul monster's `gained_soul` has `Prev`.
   3. Vitest: both make a `fly` from the slot, also in a later update.
   4. e2e in `playback.spec.ts`: the dead card flies to the discard.
   5. e2e: a soul monster flies to its player.
   6. Wiki `Animations` row `fly`; wiki `Rules-engine` event fields.
   7. UC-12 gets the case; CHANGELOG line.
   8. Screenshots: `.cache/screenshots/19.73/before/` and `after/`.
5. Cause
   1. `monsterDeath` moves the card to a held object outside the table.
   2. `soulStep` later discards it or makes it a soul.
   3. `ActDiscardObject` calls `discard`, which emits no event.
   4. `GainSoul` emits `gained_soul` without `Prev`.
   5. `playback.ts` has no effect for `gained_soul` at all.
   6. So the next view just draws the card in its new place.
6. Fix
   1. Engine: `ActDiscardObject` emits `discarded`, no player, `Prev` the held object.
   2. Its callers are the soul step and a soul that cannot be gained.
   3. Engine: `GainSoul`'s `gained_soul` sets `Prev` to the moved object.
   4. No trigger listens to `discarded`; `gained_soul` triggers keep working.
   5. Client: `died` keeps its slot zone by the held object (`diedAt`).
   6. The zone comes from the view on screen, before the death.
   7. `diedAt` lives in the store; a rollback or leaving clears it.
   8. `discarded` with that `prev`: `fly` from the slot to the discard.
   9. `gained_soul` with that `prev`: `fly` from the slot to the player.
   10. Other `gained_soul` with `prev`: from `obj-<prev>`; a bonus soul: none.
   11. The fly comes after `deaths` in the event order.
   12. Added: the slot shows empty while the card flies (`lifted`).
   13. History unchanged: no line for a `discarded` with no player.
   14. Go tests: `TestDeadMonsterDiscardNamesItsHeldObject`, `TestKilledSoulNamesItsHeldObject`.
   15. Vitest: `flies a dead monster from its slot to the discard or its player, also in a later update (19.73)`.
   16. Vitest: `flies another soul from its place; a bonus soul not at all (19.73)`.
   17. e2e: `a dead monster flies from its slot to the monster discard (19.73)`.
   18. e2e: `a dead soul monster flies from its slot to its player after a reward roll (19.73)`.
   19. UC-12 1ab; wiki `Animations` row `fly`, `Client`, `Rules-engine`; CHANGELOG.
   20. Screenshots: `.cache/screenshots/19.73/before/` and `after/`.
   21. Before: the skull, then the card is in the discard; no flight.
   22. After: the skull, then the card flies from its emptied slot.
7. Owner notes (2026-10-26)
   1. Owner marks 19.73 solved, with the emptied slot during the flight.

### [x] 19.74 A declared end of turn has no row on the stack

1. Goal: the stack panel shows a declared end of turn, like an attack or a buy.
2. Report (owner, 2026-10-26)
   1. An open attack or buy has a row on top of the stack (15.91).
   2. A declared end of turn has none.
   3. The others cannot see why priority came to them.
3. Tasks:
   1. Client: `declaration` in `stack.ts` returns an end row.
   2. Text: `<player> ends the turn`; the name in their color.
   3. Shown while `turn.end_declared` and `turn.step` is the action step.
   4. Gone once the end phase starts (R-TURN-10).
   5. A turn ended early by a card shows it too (`EndDeclared`).
   6. A death end (`death_end`) gets no row; it is not declared.
   7. No fight line; same `stack-declared` row and look.
   8. No engine change: the view sends `end_declared` already.
4. Done when:
   1. Vitest: the row while declared; none in the end phase; none for a death end.
   2. e2e in `stack.spec.ts`: every player sees the row after End turn.
   3. UC-14 gets the case; wiki `Client`; CHANGELOG line.
   4. Screenshots: `.cache/screenshots/19.74/before/` and `after/`.
5. Cause
   1. `declaration` checks only `view.attack` and `view.buying`.
   2. `turn.end_declared` is used only by "Wait for my turn".
6. Fix
   1. Client: `declaration` returns `<player> ends the turn` after an attack or a buy.
   2. Shown while `turn.end_declared` and `turn.step` is the action step.
   3. So a card's early end shows too; the end phase drops it.
   4. A death end sets no `end_declared`; it has no row.
   5. Same `stack-declared` row; no fight line; no engine change.
   6. The row shows only while someone may respond.
   7. The server passes for a player who cannot (N-05); then no update shows it.
   8. Vitest: `says a declared end of turn until the end phase; not a death end (19.74)`.
   9. e2e: `a declared end of turn shows on top of the stack (19.74)` in `stack.spec.ts`.
   10. It ends turns until the other player may respond, up to six.
   11. UC-14 2q; wiki `Client`; CHANGELOG.
   12. Screenshots: `.cache/screenshots/19.74/before/` and `after/`.
   13. Before: the stack says "Nothing on the stack" while the viewer may respond.
   14. After: the row "Fay ends the turn" on top, the name in Fay's color.
7. Owner notes (2026-10-26)
   1. Owner marks 19.74 solved.

### [ ] 19.75 e2e: the 15.74 loot rise test timed out once

1. Goal: find why the test ran out of time, or show it was load.
2. Report (agent, 2026-10-26, during 19.74's gate)
   1. Full `make e2e`: 1 failed, 6 skipped, 349 passed.
   2. Test: `playback.spec.ts:1015`, Chromium.
   3. "another player's loot card rises from their hand and shrinks into the stack (15.74)".
   4. 30 s test timeout, hit at `waitForTimeout(1250)` on line 1030.
   5. The steps before it had used up the 30 s.
   6. Alone, it passed 6 of 6 (`--repeat-each 3`, both browsers).
   7. The next full `make e2e` passed: 350 passed, 6 skipped.
   8. Evidence: `.cache/e2e-fails/20261026-19.74-gate/` (not in git).
3. Tasks:
   1. Find which step before line 1030 took the time.
   2. Use the saved log, test results and match records.
   3. A real slow step is a bug; fix that.
   4. Else group J: under load, cause not found.
4. Done when:
   1. The cause is written here, or the item says it was not found.
   2. A fix, if any, comes with its test.

### [x] 19.76 End turn glows as a green box, not a breathing glow

1. Goal: with nothing left to do, End turn breathes a soft green glow (H-20).
2. Report (owner, 2026-10-26)
   1. Nothing left to do: the End turn button shows a green box.
   2. Expected: a breathing green glow, like the playable hand cards.
3. Tasks:
   1. Find why the glow draws as a box.
   2. Client: draw the glow as a soft halo that breathes.
   3. Keep the `end-turn-glow` tag and its row in `Animations.md`.
4. Done when:
   1. The idle button shows a soft glow in a screenshot.
   2. An e2e test checks the idle glow.
   3. Screenshots: `.cache/screenshots/19.76/before/` and `after/`.
5. Cause
   1. `.end-turn.idle` drew a hard ring: a shadow with only a spread.
   2. It sat on a dark green border; the ring grew and shrank.
   3. On the lumpy button it read as a green frame, not a glow.
6. First fix (replaced in 8)
   1. Client: the idle look follows the hand-card glow (`hand-glow`).
   2. The button keeps its ink outline and drop shadow.
   3. A tight soft green halo on the button itself.
   4. A wide aura in `::before` behind it; only its opacity breathes.
   5. Pressed: the aura hides; reduced motion: it stays still.
   6. e2e: `idle End turn glows softly and breathes, no ring (H-20, 19.76)`.
   7. It fails on the old style: the ring shadow is found.
   8. Wiki `Animations`, `Client`, `Screenshots`; CHANGELOG.
   9. Screenshots: `.cache/screenshots/19.76/before/` and `after/`.
7. Owner notes (2026-10-26)
   1. In the app the glow is still a green box.
   2. Its edges stop hard, left and right.
8. Cause, second look
   1. Any blurred shadow of the tilted button stops in a box in the app.
   2. The app runs macOS WebKit; Playwright's WebKit draws it right.
   3. So the glow cannot be a shadow of the button or its children.
9. Fix
   1. The button sits in a slot, `.end-turn-slot` in `TurnActions.tsx`.
   2. The idle slot draws the halo in `::before`, behind the button.
   3. A radial gradient in its own box, like Throw's glow; no shadow.
   4. It cannot sit in the button: the tilted button paints it on top.
   5. Only its opacity breathes (`end-turn-glow`).
   6. The e2e test now checks: no green in the button's shadow.
   7. And a radial-gradient halo that breathes.
   8. It fails on the first fix.
   9. Screenshots: `.cache/screenshots/19.76/again/`.
10. Owner notes (2026-10-26)
   1. Owner marks 19.76 solved.

### [ ] 19.77 e2e: the 19.73 death fly test misses the fly in a screenshot run

1. Goal: the dead monster fly test passes in `make screenshots` too.
2. Report (agent, 2026-10-27)
   1. Second `make screenshots` gate run for 16.5, chromium.
   2. `playback.spec.ts:860`: `effect-fly` never became visible in 5 s.
   3. The skull showed; then `shot(ari, 'death-skull')` saved a PNG.
   4. The monster was Holy Mom's Eye; it died and reached the discard.
   5. `make e2e` passed just before, both browsers.
   6. 16.5 changes card names only; nothing in playback.
   7. Evidence: `.cache/e2e-evidence/16.5-run2/` (not in git).
   8. Again in the 22.6 baseline `make screenshots`, old code, line 1129.
   9. Evidence: `.cache/e2e-evidence/22.6/shots-before/` (not in git).
3. Cause
   1. Not found yet.
   2. Guess: as 19.43, the short fly ends while the screenshot is taken.
   3. The test then polls with `toBeVisible`; `trackFlight` already records it.
4. Tasks:
   1. Find the cause in the evidence; fix the test or the app.
5. Done when:
   1. Cause written here; three `make screenshots` runs in a row pass.

### [x] 19.78 e2e: the Meat! roll test sees no thrown roll, webkit, full run

1. Goal: the 15.94 stats test passes every run.
2. Report (agent, 2026-10-27)
   1. Found by `make e2e` during 16.6.
   2. `stats.spec.ts:149`: "the open attack says what the roll needs; Meat! …".
   3. Webkit; after the Throw click the stack still said "Throw the dice".
   4. No "(+1 Meat! = N)" line came in 5 s.
   5. Chromium passed it in the same run.
   6. 16.6 changes card image paths only; nothing in rolls or the stack.
   7. Evidence: `.cache/e2e-evidence/16.6-run1/` (not in git).
   8. Passed 3 of 3 alone, one run at a time, webkit.
   9. `--repeat-each` fails it: the saved games pile up on one server.
3. Cause
   1. The same as 19.86: a throw lost with a dropped connection.
   2. The webkit record ends at the attack roll's `stack_added`; no throw.
   3. The stack is the same: Pass disabled, "Throw the dice".
   4. Client: state from the old connection is kept (group O).
4. Tasks:
   1. Find the cause in the evidence; fix the test or the app.
5. Done when:
   1. Cause written here; the test passes ten full runs in a row.
6. Fix
   1. 19.86: a `welcome` clears `sent`.
7. Owner notes (2026-10-27)
   1. Owner marks 19.78 solved, with 19.86.

### [x] 19.79 e2e: playLoot presses the main menu's Play line

1. Goal: e2e helpers find each text by the key the app shows.
2. Report (agent, 2026-10-27)
   1. Found in 16.7 by `make screenshots LOCALE=pl` with a trial file.
   2. Nine tests timed out waiting for the action menu's Play item.
   3. English and `qps` hid it: both keys read "Play" there.
3. Cause
   1. `playLoot` in `e2e/tests/turn.ts` used `tr('menu.play')`.
   2. The card's action menu shows `actions.play` (`actions.ts`).
   3. The app was right; group I.
4. Tasks:
   1. `playLoot` uses `tr('actions.play')`.
5. Done when:
   1. The nine tests pass under `LOCALE=pl`; `make e2e` still passes.

### [x] 19.80 e2e: the two 15.93 icon tests find each other's saved game

1. Goal: each saved-game test continues only its own save.
2. Report (agent, 2026-10-27)
   1. Found by `make e2e` during 16.7, webkit, both variants at once.
   2. `stats.spec.ts:77`: "effect icons go at the end of the turn, animations on/off".
   3. `saveAndContinue` failed: two "Eli, Fox" rows had a Continue button.
   4. Evidence: `.cache/e2e-evidence/16.7-run2/` (not in git).
3. Cause
   1. Both variants play as Eli and Fox on the same server.
   2. Run at once, both saves list under "Eli, Fox"; the app was right.
4. Tasks:
   1. Each variant plays under its own names.
5. Done when:
   1. The two variants pass together in `make e2e`.

### [x] 19.81 e2e: a drag across the history selects nothing in `qps`

1. Goal: the copyable-history test passes every run.
2. Report (agent, 2026-10-27)
   1. Found by `make screenshots LOCALE=qps` during 16.7, chromium.
   2. `page.spec.ts:83`: "a drag across the table selects nothing; the history and address do".
   3. After the drag across the open history, the selection was empty.
   4. 16.7 changes e2e text lookups only; this test is unchanged.
   5. Evidence: `.cache/e2e-evidence/16.7-shots-qps/` (not in git).
   6. Failed again on the rerun: `.cache/e2e-evidence/16.7-shots2-qps/`.
   7. Also at 7c47721, before 16.7: 2 of 8 with `--repeat-each 8`, `qps`.
   8. English passed 3 of 3; so a real failure, not load.
3. Cause
   1. Not found yet.
   2. The open history's list box is only 59 px tall at 1024×768.
   3. In `qps` one line wraps over most of it.
   4. A failing drag started in a line's padding; the middle hit the same line.
   5. Guess: the drag stays in one line, or the list scrolls under it.
4. Tasks:
   1. Find the cause in the evidence; fix the test or the app.
5. Done when:
   1. Cause written here; the test passes ten full runs in a row.
6. Cause (2026-10-27)
   1. Chromium starts no selection from the pixel between two text lines.
   2. That is between two rows, or two wrapped lines of one row.
   3. WebKit selects there; so a Chromium-only miss.
   4. The test's drag started 4 px below the list's top edge.
   5. Where that lands depends on the scroll and on line wraps.
   6. `qps` wraps more lines, so it hit a line edge more often.
   7. The drag also started before the loot line came.
   8. A late line scrolls the list under the mouse.
7. Fix
   1. Test only; the app is right.
   2. The drag waits for the loot line, the newest row.
   3. It starts in the middle of that row's first line.
   4. Not app CSS: margins instead of padding moved the dead pixel, not removed it.
   5. A whole-pixel line height did not remove it either.
   6. 20 runs in `qps` and 10 in English, both browsers, pass.
   7. `make e2e` and `make screenshots LOCALE=qps` pass.
   8. Evidence: `.cache/e2e-evidence/19.81-*` (not in git).

### [x] 19.82 e2e: the dice menu test fails in a screenshot run without card images

1. Goal: `make screenshots` passes in a public clone.
2. Report (agent, 2026-10-27)
   1. Found by `make screenshots` in a clean Ubuntu 24.04 container during 16.8.
   2. The clone had no private images submodule; its folder was empty.
   3. `settings.spec.ts:135`: "the dice menu picks the look of your dice".
   4. The dice preview showed 0 faces; the test wants 6.
   5. Failed again alone, with one worker; `make e2e` passes it.
   6. Evidence: `.cache/e2e-evidence/16.8-ubuntu-shots/` (not in git).
3. Cause
   1. With `SCREENSHOTS=1` the test skips its one-pixel dice route.
   2. `realAssets` then routes to `pkg/card_db/images`, which exists but is empty.
   3. Every die texture is missing, so no face image is drawn.
4. Tasks:
   1. Keep the pixel route when the dice images are missing.
5. Done when:
   1. `make screenshots` passes this test without the images submodule.
6. Fix
   1. The test always routes dice to a one-pixel image.
   2. `realAssets` now calls `route.fallback()` for a missing file.
   3. So real dice still win in a screenshot run; missing ones get the pixel.
   4. Checked with `assets/dices` moved away: old code 0 faces, new code passes.

### [x] 19.83 The `cardgen` binary is tracked in git

1. Goal: no build output in the repo.
2. Report (owner, 2026-10-27)
   1. "Why we store cardgen binary in repository?"
   2. `cardgen` in the repo root: a 5 MB macOS arm64 executable.
3. Cause
   1. `go build ./cmd/cardgen` in the root writes `./cardgen`.
   2. `.gitignore` ignored `/four_souls`, not `/cardgen`.
   3. It came in with be58723 (16.4) by a broad `git add`.
4. Tasks:
   1. Untrack `cardgen`; ignore `/cardgen`.
5. Done when:
   1. `git ls-files cardgen` prints nothing.
6. Fix
   1. `git rm --cached cardgen`; `/cardgen` in `.gitignore`.
   2. The 5 MB stays in history; `main` is not rewritten.

### [x] 19.84 The host cannot end a game on a dedicated server

1. Goal: the host ends a running game for everyone, on any server.
2. Report (owner, 2026-10-27)
   1. "When player host game on dedicated server it could not be finished."
   2. "Allow the host end the game."
3. Cause
   1. The game menu offers Save and leave, and Leave game.
   2. Leave game on the app's own server stops that server.
   3. On a dedicated server it only drops the connection.
   4. The seat stays; the game pauses for the others (N-08).
   5. Only a save or an idle limit ends it (N-11, UC-29).
   6. A save keeps the game on the server; it does not end it.
4. Tasks:
   1. Protocol: `end`, client → server; notice kind `game_ended`.
   2. Server: only seat 1 ends; the room stops like an idle end.
   3. Connected players get the notice; the others when they return.
   4. The record ends unfinished.
   5. Menu, host only: **End game**, then a confirm step.
   6. The others see "The host ended the game" and the game list.
   7. The host sees the game list, no notice.
5. Done when:
   1. Go: the host ends it; another seat cannot; an away player hears it.
   2. e2e: the host ends; both are on the game list.
   3. UC-35; wiki `Client`, `Server`; CHANGELOG line.
   4. Screenshots: `.cache/screenshots/19.84/before/` and `after/`.
6. Fix
   1. Protocol: `end`, client → server; notice kind `game_ended`.
   2. Server: `Room.end` in `limits.go`; seat 1 only, else `not_host`.
   3. A game that is over is refused: `no_running_game`.
   4. It stops the room through `endWith`, shared with the idle limits.
   5. Away players are remembered; they hear it on their next hello.
   6. Client: Menu → **End game** → "End the game?" → **End game** or **Back**.
   7. `endsGame` counts `game_ended`; everyone lands on the game list.
   8. The store's `ending` hides the notice from the host who sent it.
   9. Overlay buttons wrap to a second row; four no longer squeeze.
   10. Go: `TestHostEndsGame` in `limits_test.go`.
   11. Vitest: `reconnect.test.ts` notices; `protocol.test.ts` golden lines.
   12. e2e: `the host ends the game; everyone is back on the game list (19.84)`.
   13. It sits in `save.spec.ts`.
   14. Docs: UC-35; ADR 006 items 36, 37; wiki `Client`, `Server`; CHANGELOG.
   15. Screenshots: `.cache/screenshots/19.84/before/` and `after/`.
7. Owner notes (2026-10-27)
   1. Owner marks 19.84 solved.

### [x] 19.85 e2e: the activity test fails when the attacker has Bob's Brain

1. Goal: `prompt.spec.ts` "the others see what the active player does" passes on every deal.
2. Report (agent, 2026-10-27)
   1. Found by `make e2e` during 18.9, in chromium.
   2. The active player was Eden with Bob's Brain.
   3. It timed out at line 277, waiting for the stack's `.stack-target`.
   4. It passed 12 of 12 on rerun with other deals.
   5. Evidence: `.cache/e2e-evidence/18.9-bobs-brain/` (not in git).
3. Cause
   1. Bob's Brain triggers when an attack is declared.
   2. Its roll waits for a throw before the attack roll does.
   3. `settle` stops at the first Throw: Bob's Brain's roll.
   4. That stack row has no target; the test wants the monster's.
   5. Test logic: the app was right (group I).
4. Tasks:
   1. Wait for the attack roll's row, not any Throw; or ban Bob's Brain, with the reason.
5. Done when:
   1. The test passes with Bob's Brain in the attacker's items.
6. Fix
   1. The evidence: the attack row was "Tarn attacks…", no target yet.
   2. Bob's Brain's roll comes before the target is chosen.
   3. `settle` now waits for a Throw and a `.stack-target` row.
   4. No ban: the test plays any deal.
   5. The test body is `attackActivity`, run twice.
   6. New run: Bob's Brain as the first item, through a saved game.
   7. It is `the attack line waits for a roll the attack triggers: Bob's Brain (19.85)`.
   8. It takes no screenshots; the plain run keeps them.
   9. With the old wait it fails as reported; with the new one, 8 of 8.
   10. No app change; no docs or screenshots.
7. Owner notes (2026-10-27)
   1. Owner marks 19.85 solved.
8. Reopened (owner, 2026-10-27)
   1. Found by a full `make e2e` run during 14.15, webkit.
   2. Test: `the attack line waits for a roll the attack triggers: Bob's Brain (19.85)`.
   3. It failed in `untilAttackRoll`: "the game never settled" (1.5 min).
   4. Turn 2, active player 0: "Your turn", nothing on the stack.
   5. The attack never started; no Throw showed.
   6. History: Bob's Brain triggered, rolled 2; Wyn died.
   7. It passed 5 of 5 on rerun, webkit, alone.
   8. The next full run did not fail it.
   9. Cause not found yet; the 14.15 change does not touch it.
   10. Evidence: `.cache/e2e-evidence/19.85-reopen-webkit/` (not in git).
   11. It holds the error context, the match records and the run log.
9. Owner notes (2026-11-16)
   1. Owner marks 19.85 solved.

### [x] 19.86 e2e: a Throw click in the Meat! odds test did not land, webkit

1. Goal: `stats.spec.ts` "the open attack says what the roll needs" passes under load.
2. Report (agent, 2026-10-27)
   1. Found by `make e2e` during 18.9, in webkit, full run.
   2. Line 152: after the Throw click, the stack still said "Throw the dice".
   3. It passed 8 of 8 alone, one worker at a time.
   4. Evidence: `.cache/e2e-evidence/18.9-stats/` (not in git).
3. Cause
   1. The record has no throw: the server never got one.
   2. A refused intent clears `sent`; the button would come back.
   3. The server closes a client that reads too slowly (`hub.go`).
   4. An intent sent as the socket closes is lost.
   5. The app reconnects; the resync has the same step.
   6. `sent` still equals that step: `canAct` stays false.
   7. So the Throw button never comes back; Pass stays disabled.
   8. The probe runs did not catch the drop itself; the e2e test makes it.
   9. Client: state from the old connection is kept (group O).
   10. 19.78 is the same test and picture; likely the same cause.
4. Tasks:
   1. Read the evidence; find why the throw did not start.
5. Done when:
   1. The cause is known; the test waits for the right thing.
6. Fix
   1. A `welcome` clears `sent` (`store.ts`).
   2. The resync then shows whether the intent was played.
   3. A lost one can be sent again.
   4. e2e: `an intent lost with a dropped connection can be sent again (19.86)`.
   5. It sits in `pause.spec.ts`; it failed in both browsers before the fix.
   6. Vitest: `store.test.ts`, a welcome forgets the sent intent.
   7. Docs: UC-07 item 4a.
   8. No screen change; no screenshots.
7. Owner notes (2026-10-27)
   1. Owner marks 19.86 solved.

### [x] 19.87 e2e: the 19.84 end-game test finds two Games headings, webkit

1. Goal: `save.spec.ts` "the host ends the game; everyone is back on the game list" passes every run.
2. Report (agent, 2026-10-27)
   1. Found by a full e2e run during 19.86, webkit.
   2. Line 76: `getByRole('heading', { name: 'Games' })` matched two headings.
   3. "Games" and "Saved games": a strict mode violation.
   4. Evidence: `.cache/e2e-evidence/19.86-run1-save/` (not in git).
3. Cause
   1. The name matches as a substring without `exact: true`.
   2. "Saved games" shows when another test's save is on the server.
   3. Test logic: the app was right (group I).
4. Tasks:
   1. Match the heading with `exact: true`.
5. Done when:
   1. The test passes with a saved game on the server.
6. Fix
   1. The Games heading matches with `exact: true`.
   2. Same lookup fixed in `lobby.spec.ts` (7 places).
   3. `restart.spec.ts` had it already.
   4. Checked with a save copied into each test server's folder.
   5. Old line: the same strict mode error, both browsers.
   6. Fixed line: passes in both browsers.
   7. No app change; no docs or screenshots.
7. Owner notes (2026-10-27)
   1. Owner marks 19.87 solved.

### [x] 19.88 The join row's password field is too small

1. Goal: a guest can see and type into a locked game's password field.
2. Report (owner, 2026-10-27)
   1. The password field is too small on the client.
   2. Screenshot `screen-join-password`: about 20 px wide, next to Join.
3. Cause
   1. `.game-password` had `flex: 1`, `min-width: 0`.
   2. The row text did not shrink; the field took what was left.
   3. A long set list left it almost nothing.
4. Tasks:
   1. Client: the field keeps a fixed width; the row text wraps instead.
5. Done when:
   1. e2e: the field is at least 120 px wide with a long set list.
   2. Screenshots: `.cache/screenshots/19.88/before/` and `after/`.
6. Fix
   1. Client: `.game-password` is `flex: none`, 140 px wide.
   2. The row text wraps beside it; Join stays at the end.
   3. e2e: `a game password keeps others out (N-14)` checks the width.
   4. It fails on the old style: the field was 24 px.
   5. No use case or wiki change: the behavior is the same.
   6. Screenshots: `.cache/screenshots/19.88/before/` and `after/`.
7. Owner notes (2026-10-27)
   1. Owner marks 19.88 solved.

### [ ] 19.89 e2e: the 15.77 damage fly test timed out once, webkit, full run

1. Goal: `playback.spec.ts` "damage from a card no longer on screen flies from the player who dealt it (15.77)" passes every run.
2. Report (agent, 2026-10-27)
   1. Found by the full e2e gate during 19.88, webkit.
   2. Timeout of 30 s in `centre`, called at line 1224.
   3. Passes alone: 3 of 3 runs, webkit.
   4. Evidence: `.cache/e2e-evidence/19.88-gate-playback-webkit/` (not in git).
3. Cause
   1. Not found yet.
4. Tasks:
   1. Find what `centre` waits for at line 1224 under load.

### [x] 19.90 Others never learn the Cain's Eye choice

1. Goal: every player sees if the top card was kept or put on the bottom.
2. Report (owner, 2026-10-27)
   1. A player with Cain's Eye looks at the top loot card.
   2. They keep it on top or put it on the bottom.
   3. The other players cannot tell which.
3. Cause
   1. `cardkit.LookMayBottom` moves the card with `DeckToBottom`.
   2. `DeckToBottom` emits no event; keeping emits none either.
   3. Others only get the hidden `looked_at` line.
   4. Same effect: Golden Horseshoe (treasure), Purple Heart (monster).
4. Ruling basis
   1. At a real table the move is seen; the card face is not.
   2. So the choice is public; the card stays hidden from others.
5. Tasks:
   1. Engine: one event after the choice, private, with the card.
   2. Its text says the deck and top or bottom.
   3. No barrier: the looked_at before it already is one.
   4. Client: a history line for the chooser and for others.
   5. Others' line names no card.
6. Done when:
   1. Go: both answers emit the event; others get no card.
   2. Vitest: the history lines for the chooser and for others.
   3. e2e: another player's history shows the choice.
7. Fix
   1. Engine: `Game.KeepOrBottom` emits `top_choice` after the answer.
   2. Text: "loot deck top" or "loot deck bottom"; private, with the card.
   3. `cardkit.LookMayBottom` calls it: Cain's Eye, Golden Horseshoe, Purple Heart.
   4. No barrier: in `privateNoBarrier`; ADR 020 item 4.24.
   5. Client: the chooser reads "You put <card> on the bottom".
   6. Others read "Ann puts the top loot card on the bottom".
   7. Go: `TestCainsEyeTellsEveryoneTheChoice`, both answers.
   8. Vitest and e2e: `info.spec.ts` (19.90).
   9. Docs: UC-18 2c, ADR 020, wiki Client and Rules-engine.
   10. Screenshot: `.cache/screenshots/19.90/after/` only.
   11. Before: no line at all; the old client had no case to draw.
8. Owner notes (2026-10-27)
   1. Owner marks 19.90 solved.

### [ ] 19.91 CI: the Go lint job fails in `make i18n`

1. Goal: the Go lint job passes on CI, so the release tag builds.
2. Report (owner, 2026-10-27)
   1. CI run of `make lint TAGS=webkit2_41` failed.
   2. Every golangci-lint run printed "0 issues".
   3. `make i18n` failed: `npx vitest` could not load `frontend/vite.config.ts`.
3. Cause
   1. The Go lint job never runs `npm ci` in `frontend/`.
   2. `npx` then fetched the latest vitest, which cannot find `vite`.
4. Tasks:
   1. Go lint job: set up Node at `NODE_VERSION` and run `npm ci` in `frontend/`.
5. Done when:
   1. CI's Go lint job passes.
   2. A clean checkout runs `make i18n` after `npm ci`.

### [x] 19.92 A two-sided card's back is dealt as a character

1. Goal: every character starts front up, with its starting item.
2. Report (owner, 2026-10-28)
   1. A game started with The Enigma on its back side.
   2. The player had no starting item.
3. Cause
   1. `internal/server` `characters()` lists every `CharacterCard`.
   2. A back face is a `CharacterCard` too: `amgine_eht`, `the_revenant`.
   3. A random or drafted pick can give the back; no item comes with it.
   4. The engine's `NewGame` takes such a pick without a check.
4. Tasks:
   1. Server: the pool skips back faces.
   2. Engine: `NewGame` rejects a back face in `Setup.Characters`.
5. Done when:
   1. Go: the server pool has no back face and keeps the front.
   2. Go: `NewGame` with a back face in `Setup.Characters` fails.
   3. Docs: ADR 023 already says a back is never dealt; no change.
6. Fix
   1. Server: `characters()` skips `Outside` cards, as the engine's `inDecks` does.
   2. Engine: `NewGame` rejects an `Outside` card in `Setup.Characters`.
   3. Go: `TestBackFacesAreNotDealt` (`internal/server`).
   4. Go: `TestBackFaceIsNotDealt` (`pkg/rules_engine/cards`).
   5. Both new tests fail on the old code.
   6. No screen change: no screenshots.
7. Owner notes (2026-10-28)
   1. Owner marks 19.92 solved.

### [x] 19.93 Players cannot change the sound volume

1. Goal: each player sets the sound volume in Settings (ST-09).
2. Report (owner, 2026-10-28)
   1. Sounds play at one fixed level; a player cannot turn them down or off.
3. Cause
   1. `frontend/src/sounds.ts` plays every sound at volume 1.
   2. Settings had no volume field.
4. Tasks:
   1. Go: `Volume` (0–100, default 100) in `internal/settings`.
   2. Frontend: a Sound volume slider on the Settings screen.
   3. Frontend: `setSoundVolume` scales every sound; the store applies it.
5. Done when:
   1. Go: `TestVolume` passes; a file without a volume loads at 100.
   2. Vitest: `sounds.test.ts` plays at the player's volume; 0 is mute.
   3. e2e: `playback.spec.ts`, `pause.spec.ts` and the settings specs pass in webkit.
6. Fix
   1. `Volume` in `settings.go`, checked on load and save.
   2. `setSoundVolume(percent)` in `sounds.ts`, called from `store.ts`.
   3. A slider in `SettingsScreen.tsx`; its readout is a `span`, not `output`.
   4. UC-10 alternative 3i; wiki `Client.md` sound paragraph.
   5. Screenshots: not taken for this change.
7. Owner notes (2026-10-28)
   1. Owner asked for the volume setting and marks 19.93 solved.

### [x] 19.94 Eden's starting choice comes after the first-player roll

1. Goal: setup finishes before the first-player roll (R-SETUP-09, R-SETUP-11).
2. Report (owner, 2026-10-28)
   1. The owner read the order as: setup all characters, Eden's item, then the first player.
   2. The game rolled for the first player first, then opened Eden's choice.
3. Cause
   1. `run()` in `pkg/rules_engine/turn.go` checks `FirstRoll` before the queue.
   2. `NewGame` queues Eden's choice, so it waits for the roll.
   3. Came with 15.43 (Result, item 6); no rule or owner decision asked for it.
4. Tasks:
   1. Engine: the queue runs before the first roll.
   2. Docs: UC-26 alternative 6a and the 15.43 result note.
   3. e2e: the `first-roll.spec.ts` comment on Eden.
5. Done when:
   1. Go: Eden's choice is asked before the first throw.
   2. `make lint test` pass; `make frontend e2e` passes.
6. Fix
   1. `run()` runs the queue (Eden) before the first roll.
   2. `TestEden` expects Eden's choice first, then the throw.
   3. e2e roll helper picks Eden's option before throwing.
   4. UC-26 6a, the Rules-engine wiki and the first-roll spec comment follow.
   5. No screen change: no screenshots.
7. Result (2026-10-28)
   1. `go test ./...` and `make lint` pass.
   2. `make frontend e2e`: 380 passed, exit 0.
8. Owner notes (2026-10-28)
   1. Owner marks 19.94 solved.

### [x] 19.95 Lil Battery recharges a passive or paid item

1. Goal: "Recharge an item" picks only items with a ↷ ability.
2. Report (owner, 2026-10-28)
   1. Lil Battery offered a passive item as its target, and a paid item.
   2. The owner expects only active items, as with 19.64.
3. Tasks:
   1. Find the cause in the code.
   2. Apply the rule to every card that recharges an item.
4. Done when:
   1. Engine test: Lil Battery offers no passive or paid item.
   2. Engine test: Battery Bum and The Battery offer no passive item.
5. Cause
   1. `lil_battery.go`, `battery_bum.go` and `the_battery.go` use `TargetItem` with no filter.
   2. Every item in play is offered, passive and paid ones too.
   3. 19.64 added the `CardDef.Tap` filter for deactivating; recharge has none.
6. Fix
   1. `engine.ActiveItem`: a target filter for items with a ↷ ability.
   2. Lil Battery and Battery Bum use it; The Battery uses it with "another".
   3. Tests `TestLilBatteryOffersOnlyActiveItems`, `TestBatteryBumOffersOnlyActiveItems`.
   4. `TestTheBattery` also checks that a passive item is not offered.
   5. Wiki: `Effect-blocks.md` lists `ActiveItem`.
   6. No screen change: no screenshots.
7. Result (2026-10-28)
   1. `make lint` and `make test` pass (exit 0).
8. Owner notes (2026-10-28)
   1. Owner marks 19.95 solved.

### [x] 19.96 Magic Marker does not work properly

1. Goal: Magic Marker is left out of every game until it works.
2. Report (owner, 2026-10-28)
   1. Magic Marker is not working properly for now.
   2. Ban it from every game, not only from games where the host bans it.
3. Tasks:
   1. Leave `magic_marker` out of every deck, in every game.
   2. Keep the card's code and tests, so it can come back.
4. Done when:
   1. Engine test: no game has a `magic_marker` object (any seed).
5. Fix
   1. `alwaysBanned` in `pkg/rules_engine/ratios.go`: a list of cards no deck gets.
   2. `inDecks` checks it with the host bans (GS-13).
   3. Both deck paths (ratios and fixed decks) use `inDecks`.
   4. Test `TestMagicMarkerIsLeftOut` in `pkg/rules_engine/cards/r/magic_marker_test.go`.
   5. No screen change: no screenshots.
6. Result (2026-10-28)
   1. `make lint` and `make test` pass (exit 0).
7. Owner notes (2026-10-28)
   1. Owner marks 19.96 solved.
8. Ban lifted in step 32 (32.7, ADR 046)
   1. Magic Marker changes every printed number now.
   2. `alwaysBanned` is empty; `TestMagicMarkerIsDealt` (`cmd/cardgen`) replaces `TestMagicMarkerIsLeftOut`.

### [ ] 19.97 Forever Alone's activation repeats, and the turn never ends

1. Goal: a turn always ends; an activation cannot loop without limit.
2. Report (found by `cmd/server_load`, 2026-10-28)
   1. Random games on a local dedicated server, 2 to 4 players, `b2`.
   2. Two games stopped at turn 26 and turn 52 and went on for 20 minutes or more.
   3. The steps kept growing; the turn number did not.
3. Cause (from the match records, replayed)
   1. The active player activates Forever Alone, then picks an option.
   2. Each pick opens a priority window; the window passes; the card can be activated again.
   3. Only Pass and the activation are offered; End turn is never offered.
   4. The match record of that game (a server run on 2026-10-27, game g11) shows the cycle in its last 40 intents.
4. Tasks:
   1. Read Forever Alone's card code and its activations.
   2. Find why an option reopens the activation window.
   3. Decide the rule with the owner: does one activation end the card's use for the turn?
5. Done when:
   1. A game with Forever Alone out ends its turn.
   2. A test plays the activation loop and checks that End turn is offered.
6. e2e-games bans it too: Blue Baby, in `games.spec.ts` (2026-11-08).

### [x] 19.98 The languages e2e test expects the first-roll prompt after Eden's choice

1. Goal: `languages.spec.ts` (16.4) passes for every random deal.
2. Report (`make e2e` on `step-18-play-test`, 2026-10-28)
   1. `tests/languages.spec.ts:102`, chromium: the throw-prompt check failed.
   2. Expected "Throw the dice for the first player roll".
   3. Received "Choose your starting item" (Eden's choice).
   4. The same test passed alone, twice.
3. Cause (2026-10-28)
   1. The deal is random; Eden may be dealt.
   2. Eden's starting choice comes before the first-roll prompt (19.94).
   3. The banner check ran while Eden's choice was still open.
   4. The test's own comment (line 81) knows a deal may ask first.
4. Tasks:
   1. Wait for the exact state the deal gives, not the roll prompt alone (CLAUDE.md 16.10).
   2. Do not ban Eden only because the test failed on it (CLAUDE.md 16.8).
   3. Name the state in a comment next to the wait.
5. Done when:
   1. The test passes on a deal with Eden and on one without.
   2. `make e2e` passes twice in a row.
6. Result (2026-10-28)
   1. New `untilRollBanner` in `languages.spec.ts`: it picks Eden's first option, then waits for the roll banner on every page.
   2. No ban added; the test keeps the deal as dealt.
   3. 60 repeated runs of the test passed; Eden's choice came up in 9 of the first 60 deals.
   4. `make lint` passes.
   5. `make e2e`: run 1 failed in one webkit test of `pause.spec.ts` (logged as 19.103); runs 2 and 3 passed (384 passed, 6 skipped each).
   6. Evidence of run 1 copied to the scratchpad before the next run.
7. Owner notes (2026-10-28)
   1. Owner asks to mark 19.98 fixed.

### [x] 19.103 A webkit pause test fails once: an intent lost with a dropped connection (19.86)

1. Goal: `pause.spec.ts` (19.86) passes in every full run of `make e2e`.
2. Report (`make e2e` on `step-18-play-test`, 2026-10-28, run 1 of 3)
   1. `tests/pause.spec.ts:28`, webkit: "an intent lost with a dropped connection can be sent again".
   2. Failed at line 51: the throw button still showed after the click.
   3. Runs 2 and 3 passed; the test passed alone in chromium.
3. Cause: not found yet.
   1. Evidence: `e2e-run1` copy in the session scratchpad.
4. Tasks:
   1. Find what the click did in the failed run, and when the state changed.
   2. Fix the wait to the exact state (CLAUDE.md 16.10); no ban.
5. Done when:
   1. The test passes in repeated full runs of `make e2e`.
6. Result (2026-10-28)
   1. Closed as can't reproduce; the cause stays unknown.
   2. Run 1's evidence: the Throw button still shown; no error text; the attack roll still waiting.
   3. Not reproduced: about 700 traced repeats, webkit and chromium, under load; all passed.
   4. Full `make e2e` (2026-10-28): the pause test passed; one unrelated webkit lobby test failed.
   5. Read in the server: a returning seat is attached before the intent that follows its welcome.
   6. The old wait was a sign: the button shows before the server's resync arrives (16.10).
   7. Uncommitted test change: `markGame` and `untilResynced` in `turn.ts`; the test waits for the resync.
   8. Uncommitted trace: `trace` and `traceLog` in `turn.ts`; prints only on failure.
   9. One run of 30 hit the new wait's timeout before the trace existed; its state was not captured.
7. Owner notes (2026-10-28)
   1. Owner marks 19.103 can't reproduce and closes it.

### [x] 19.99 The history strip zoom shows another card than the bomb (15.90)

1. Goal: `info.spec.ts` (15.90) passes; hovering a strip tile zooms its own card.
2. Report (`make e2e` on `step-18-play-test`, 2026-10-28)
   1. `tests/info.spec.ts:528`, chromium: a strip tile shows what the play did.
   2. After hovering the damage, the zoom's `aria-label` was "Cain"; expected the bomb.
   3. Failed in one full run; passed alone, twice, in both browsers.
3. Cause (2026-10-28)
   1. The zoom showed the kill's card: the killer's character.
   2. The kill tile's card image was redrawn under the pointer.
   3. The browser sent no out event for the removed image.
   4. The next over named the card as where it came from.
   5. React ignored that over; it drops an enter from a React node.
   6. The damage tile's enter never ran; the kill's zoom stayed.
   7. Deal-dependent: the killer's card differs each deal.
4. Tasks:
   1. Find which element the zoom reads, and when it changes.
   2. Fix the wait or the client; do not ban cards unless the cause is the deal (CLAUDE.md 16.8).
   3. Check whether the failure needs a particular deal; log the seed if it does (CLAUDE.md 19.3).
5. Done when:
   1. The test passes in repeated full runs of `make e2e`.
6. Result (2026-10-28)
   1. The strip tile zooms on pointer-over, not pointer-enter.
   2. A pointer-over from inside the same tile does not zoom again.
   3. New test: "a strip tile zooms its own card when the one before it is redrawn (19.99)".
   4. The new test failed on the old handler; it passes now.
   5. The 15.90 test: 2 of 40 failed before the fix; 40 of 40 pass after.
   6. `make lint` and `make frontend` pass; `make e2e` passes twice (382 passed, 6 skipped).
   7. No screen change; no screenshots.
7. Owner notes (2026-10-28)
   1. Owner marks 19.99 solved.

### [x] 19.100 A played Dagaz waits for a play menu or aim target that does not show (19.18)

1. Goal: `stack.spec.ts` (19.18) passes in every browser, every run.
2. Report (`make e2e` on `step-18-play-test`, 2026-10-28, third run)
   1. `tests/stack.spec.ts:68`, webkit: a played Dagaz goes on the stack.
   2. `answerPlay` (`turn.ts:319`) waited for the play menu or an aim target.
   3. Neither showed within 5 s: "element(s) not found".
   4. Failed once; not seen in the two earlier runs.
   5. The wait was in `playLoot` (`turn.ts`), not `answerPlay`.
3. Cause: a new state closed the card's menu before it was used.
   1. Clicking Dagaz in hand opens its menu (`ActionMenu`).
   2. Any new game step runs `setAiming(null)` (`GameScreen.tsx`).
   3. `setAiming` also clears `selected` (`store.ts`): the menu closes.
   4. The test waited 5 s for a menu that the app had closed.
   5. Nothing reopened it: the test pressed the card once.
   6. The app was right: a new state ends a selection (15.25).
   7. Reproduced: a `setAiming(null)` right after the click fails the test.
   8. Same message as the report: `getByRole('menu').or(…)` not visible.
   9. Evidence: `.cache/e2e-evidence-19.100/`.
4. Tasks:
   1. Find what Dagaz's play shows in webkit, and when.
   2. Fix the wait to the exact state (CLAUDE.md 16.10); no ban.
5. Done when:
   1. The test passes in repeated full runs of `make e2e`.
6. Result (2026-10-28)
   1. `playLoot` presses the card again until its menu or target shows.
   2. No ban; no app change; no screenshots.
   3. A close injected after the click fails before the fix, passes after.
   4. `make lint` passes (exit 0).
   5. `make e2e` passes (380 passed, 6 skipped).
   6. The chance failure did not come back in three WebKit runs.
7. Owner notes (2026-10-28)
   1. Owner marks 19.100 solved.

### [x] 19.101 A bomb aimed by two clicks shows no "pick a monster" note (9.2)

1. Goal: `aim.spec.ts` (9.2) passes in every browser, every run.
2. Report (`make e2e` on `step-18-play-test`, 2026-10-28, WebKit diagnostic run)
   1. `tests/aim.spec.ts:33`, webkit: a bomb aimed at a monster by two clicks.
   2. The click on a shop item, no target, did not show `.aim-why`.
   3. Expected "Pick a monster or a player."; "element(s) not found" in 5 s.
   4. Failed once in three full WebKit runs.
3. Cause: not found yet.
   1. The test checks the note right after that click.
   2. Possible: a new state ended the aim before the click, as in 19.100.
   3. Possible: the note showed and closed before the check.
   4. Not reproduced (2026-10-28): aim spec 6 of 6 passed alone; full webkit suite 3 of 3 passed.
   5. Temporary logging of store steps and aim state around the shop click showed no change; reverted.
4. Tasks:
   1. Find what the click did in the failed run, and when the state changed.
   2. Fix the wait to the exact state (CLAUDE.md 16.10); no ban.
5. Done when:
   1. The test passes in repeated full runs of `make e2e`.
6. Result (2026-10-28)
   1. Closed as can't reproduce; no fix, no test change.
   2. The cause stays unknown; the Cause notes above list what was ruled out.
   3. Reopen with the failing run's evidence if it comes back.
7. Owner notes (2026-10-28)
   1. Owner marks 19.101 can't reproduce.

### [x] 19.102 A stack row's zoom keeps the last card when its card is redrawn (19.99)

1. Goal: a stack row zooms its own card, as the history strip does (19.99).
2. Report (found by code review, 2026-10-28, same cause as 19.99)
   1. `StackPanel.tsx` rows use `onPointerEnter` for the zoom.
   2. A row's card image redrawn under the pointer sends no out event.
   3. React then drops the next row's enter, so the zoom keeps the old card.
3. Cause (2026-10-28)
   1. Same mechanism as 19.99, in `StackPanel.tsx`.
   2. Not yet seen in a failing run; found by reading the code.
4. Tasks:
   1. Use `onPointerOver` with the same check as the strip (19.99).
   2. Add a test that fails before the change and passes after.
5. Done when:
   1. The test passes in repeated full runs of `make e2e`.
6. Result (2026-10-28)
   1. `StackPanel` rows zoom on pointer-over, ignoring an over from the same row.
   2. New test: "a stack row zooms its own card when the row before it is redrawn (19.102)".
   3. The new test failed before the change ("Bomb!" for "Big Spider"); it passes after.
   4. `make lint` and `make frontend` pass.
   5. `make e2e` passes twice in a row (384 passed, 6 skipped each).
   6. No screen change; no screenshots.
7. Owner notes (2026-10-28)
   1. Owner marks 19.102 solved.

### [x] 19.104 A monster's refill runs before its reward roll resolves; the next monster's ability fires on it

1. Goal: a dead monster's slot refills only after its rewards, roll rewards included, are given (R-DEATH-06 to R-DEATH-09).
2. Report (owner, 2026-10-28, replay `2026-10-28-170334-g1_Hitokiri-Battosai_jеня_attack_order.fsrec`)
   1. Holy Greedling died; its reward is a roll of a die, which gave 6¢.
   2. The roll came up 6; Holy Dinga entered the slot on the same roll.
   3. Holy Dinga's "Each time a player rolls a 6, they heal 1 HP" fired on the Greedling's reward roll.
   4. The rules put the refill (step 6) after the rewards (step 3).
3. Cause (2026-10-28, match record steps 42 to 47)
   1. `rewardsStep` pushes a roll reward on the stack, then enqueues `ActRewardsDone` and `ActRefillSlots`.
   2. The queue drains before the roll is thrown and resolved.
   3. Step 43: the dice are rolled, the Greedling is discarded and Dinga enters the slot.
   4. Step 45: the roll resolves; Dinga's trigger goes on the stack after the refill.
4. Tasks:
   1. Test: a monster with a roll reward refills after the roll resolves; fails before the fix.
   2. Fix: the rewards-done and refill steps wait on the stack for the roll.
5. Done when:
   1. The test passes; `make lint` and `make test` pass.
   2. The replay's order (refill after the reward roll) holds.
6. Result (2026-10-28)
   1. `rewardsStep` puts a "rewards given" step under the roll; the refill waits for it.
   2. Engine 0.4.1; `refillVersion` makes 0.4.0 records unable to replay.
   3. New test: "Holy Greedling refill waits for the reward roll (19.104)". It failed before the change (Dinga healed); it passes after.
   4. `make lint` exit 0; `make test` exit 0.
   5. The replay file is a 0.4.0 record, so it can't replay now. The test covers its order.
   6. No screen change; no screenshots.
7. Owner notes (2026-10-28)
   1. Owner marks 19.104 fixed.

### [x] 19.105 A deck attack's dice are thrown before its "attack declared" ability is on the stack

1. Goal: an ability that triggers when an attack is declared goes on the stack before the attack roll is thrown.
2. Report (owner, 2026-10-28)
   1. Attacking Pride from the top of the monster deck.
   2. The dice were rolled first; Pride's ability was put on the stack after.
3. Cause (2026-10-28)
   1. `startAttack` emits the attack-target event, then pushes the attack roll.
   2. `push` queues the roll's throw at once; the queue runs before pending triggers are placed.
   3. The throw prompt blocks the run loop, so the trigger waits for the die.
4. Tasks:
   1. Test: Pride from the deck; the throw is not waiting while its trigger is pending; fails before the fix.
   2. Fix: `run` places waiting triggers before a queued throw.
5. Done when:
   1. The test passes; `make lint` and `make test` pass.
6. Result (2026-10-28)
   1. `run` places pending triggers before a throw at the head of the queue.
   2. Engine 0.4.2; `orderVersion` makes 0.4.1 and older records unable to replay.
   3. New test: `TestPrideDeckAttackTriggersBeforeTheRoll` (cards/b2). It failed before the change; it passes after.
   4. `make lint` exit 0; `make test` exit 0.
   5. No screen change; no screenshots.
   6. Process: the fix was written before this item was logged. The item is logged now.
7. Owner notes (2026-10-28)
   1. Owner marks 19.105 solved.

### [x] 19.106 A copying item shows no mark: Glitch, Placebo, Diplopia look like their own card

1. Goal: a card that uses another card's abilities shows a visible copy mark, with the copied card's name in its tooltip.
2. Report (owner, 2026-10-28)
   1. Play test; record `2026-10-28-170334-g1_Hitokiri-Battosai_jеня_attack_order.fsrec`.
   2. The player with Glitch could not tell which item Glitch was copying right now.
   3. Owner asks to check similar cards too, Placebo for one.
3. Cause (2026-10-28)
   1. The engine keeps the copy in `Object.Gained` (Glitch), `Object.CopyOf` (Diplopia, Modeling Clay, Undefined, Birthright) and on the stack (Placebo).
   2. `CardView` has no field for it, so the client draws the card as its own.
   3. Placebo's copy shows only as a stack item, not on the card.
4. Tasks:
   1. Test: a view of Glitch with a gained item, Placebo with a copy on the stack, and Diplopia; the view carries the copied card; fails before the fix.
   2. Fix: `CardView` carries the copied card; the card face draws a copy badge.
5. Done when:
   1. The tests pass; `make lint` and `make test` pass.
   2. `make frontend e2e` passes.
   3. Before and after screenshots in `.cache/screenshots/19.106/`.
6. Result (2026-10-28)
   1. `CardView.copy`: the card a stack ability of the object uses (Placebo), else `CopyOf`, else `Gained` (Glitch).
   2. Client: `CopyBadge` in `Card.tsx`, a blue blob with two sheets, no number; tooltip "Copy of {card}".
   3. Drawn on own and opponent characters and items in play; not on shop, monster slots or bonus souls.
   4. New test: `TestViewShowsWhatACopyUses` (rules engine view). It sets the state directly with a generic item; it does not play Glitch or Placebo. Before the change it does not compile, since `Copy` is new.
   5. New e2e: `e2e/tests/copy.spec.ts`; `saveAndContinue` takes a `gained` card.
   6. No rule change, so no engine version bump.
   7. Gates: `make lint` exit 0; `make test` exit 0; `make frontend` exit 0; `make e2e` exit 0 on the second run, 388 passed.
   8. The first `make e2e` run had one WebKit failure, "the other player sees the arrow and the red mark" (aim.spec.ts:343). It passed alone on rerun. Evidence kept in the scratchpad: `e2e-evidence/`. Not logged as a bug yet.
   9. Screenshots: `.cache/screenshots/19.106/after/` and `before/`. The before run uses another random deal, so the rest of the table differs.
   10. Docs: `docs/use-cases/app/uc-12-see-the-table.md` item 1ah; `docs/wiki/Client.md` badge note.
7. Owner notes (2026-10-29)
   1. Owner marks 19.106 fixed.

### [ ] 19.107 e2e: the aim arrow test fails once, webkit, full run

1. Goal: `aim.spec.ts` "the other player sees the arrow and the red mark" passes every run.
2. Report (agent, 2026-10-29)
   1. Found by the first full `make e2e` run after 19.106, webkit.
   2. `expect(arrow).toHaveCount(1)` at `aim.spec.ts:377` failed.
   3. The second full run of the same tree passed (388 of 388).
   4. Passes alone: 1 of 1 rerun, webkit.
   5. Evidence: `.cache/e2e-evidence/19.107-aim-webkit/` (not in git).
   6. Again (agent, 2026-11-11, 14.32), chromium, full run: 533 passed, this one failed.
   7. `expect(arrow).toHaveCount(0)` at `aim.spec.ts:470`: the arrow stayed after the cancel.
   8. Evidence: `.cache/e2e-evidence/14.32-run1/` (not in git).
3. Cause
   1. Not found yet.
4. Tasks:
   1. Find why the arrow is not there at line 377 under load; the test moves the mouse with `steps: 8`.

### [ ] 19.108 Load tool: a lost connection ends a game

1. Goal: `cmd/server_load` reconnects a bot whose connection drops, as the app does, and shows how many times it reconnected.
2. Report (owner, 2026-10-29)
   1. The load tool fails a stage after it loses a connection.
   2. It should reconnect like the app does, and count the reconnects in the result.
3. Cause
   1. `bot.play` returns on the first read error; a game with a dropped bot fails (`cmd/server_load/bot.go`).
   2. The app reconnects by itself with the seat's token and backoff (N-08, 8.24).
4. Tasks:
   1. A dropped bot reconnects with its token and the app's backoff (`retryDelay`).
   2. A failed reconnect that runs to the game timeout still fails the game.
   3. The stage report and the summary show the reconnect count.
   4. A reconnect does not fail a stage; the verdict stays on games and response time.
   5. Test: a bot drops and comes back; the count is 1 and the game finishes.
   6. Wiki `Load-test.md` lists the new figure.
5. Result (2026-10-29)
   1. `bot.reconnect`: a dropped socket is retried with the seat's token, with the app's waits (`retryDelay`).
   2. A welcome without the bot's seat fails its game; a try that runs to the game timeout fails it too.
   3. Stage report: `reconnects N, M attempts failed`; the summary has a `reconnects` column.
   4. A reconnect does not change the stage verdict.
   5. Test: `TestReconnectAfterDrop` cuts the second bot's connection once, through a proxy; `TestRetryDelay`.
   6. Gates: `golangci-lint` clean with `embed` and `cardimages`; `go test -race ./cmd/server_load` passes.
   7. Docs: `docs/wiki/Load-test.md`.
6. Owner notes
   1. Waiting for the owner's review.

### [ ] 19.109 Engine: a card loop never ends the turn

1. Goal: a game always reaches a turn end when the players keep acting.
2. Report (agent, 2026-10-30)
   1. Found by the load test, `-seed 1`, 4 games at once, game 5 of the run.
   2. Player 2 repeats Activate of object 329, then Choose option 3.
   3. Each Choose gets a `cancelled` event for object 329; the loop goes on.
   4. After 85,000 steps the turn is still 30; EndTurn never comes up.
   5. Evidence: the record is gzip JSON lines, flushed per step; its tail is the loop.
   6. Second loop, `-seed 11`, 8 games at once (2026-10-30): no Forever Alone in it.
      1. Cards: Smelter ("Discard a loot card: Gain 3¢"), Portable Slot Machine, Sack of Pennies, Shiny Rock.
      2. Player 1 activates them in turn; priority passes around; End turn is never offered.
      3. Record: 244,000 steps on turn 28; the tail of the record is the loop.
      4. Same symptom as 19.97; one more card class, not the same card.
3. Cause
   1. Not found yet: the card of object 329 and the prompt it reopens.
   2. Load tool: banned Blue Baby (Forever Alone), Smelter and Portable Slot Machine (`-ban`, default).
   3. Forever Alone is only a starting item: its ban is Blue Baby's ban.
4. Tasks:
   1. Find object 329 and why its prompt returns after a cancel.
   2. A cancel must not reopen the same prompt with no change.
   3. Test: the same choices in a rules test end the turn.
5. e2e-games bans them too: Smelter, Portable Slot Machine, in `games.spec.ts` (2026-11-08).

### [x] 19.110 Headless Horseman: prevent death lands it on 1 HP, so its heal ends at 3

1. Goal: the Horseman's death prevention does not heal; its 2 HP heal starts from 0 HP and ends at 2.
2. Report (owner, 2026-11-01)
   1. Play test; record `2026-11-01-085138-g1_Hitokiri-Battosai_KING_horseman_heal.fsrec`.
   2. The Horseman took 3 damage to 0 HP; its death was prevented and it healed 2.
   3. The game showed 3 HP; the owner expects 2 HP.
   4. Owner: "Prevent death is not healing." The rule of fouronlinesouls.net is the same.
3. Cause
   1. Step 683 to 688: The Baleful hits it for 2; it has 1 HP left.
   2. Step 695: a 2-damage hit takes it to 0 HP; the death is pending.
   3. Step 697: `PreventThisDeath` sets its damage to HP minus 1, so it has 1 HP.
   4. The card's heal of 2 then adds on top: 1 + 2 = 3.
   5. The engine's unit test asserted 3 as well; it was written to match.
4. Tasks:
   1. `PreventThisDeath` keeps the object's damage; it does not floor it at 1 HP.
   2. The card's `healThis(2)` is the only heal: 0 + 2 = 2.
   3. Test: 3 damage to the Horseman leaves 2 HP, DC 4, ATK 1.
   4. Open question 33 records the ruling.
   5. Players' prevention (`PreventYourDeath`) is not changed here.
5. Done when:
   1. `TestHeadlessHorseman` asserts 2 HP after the prevention and heal.
   2. The unit tests and lint pass.
6. Result (2026-11-01)
   1. `PreventThisDeath` no longer floors the damage at 1 HP: the Horseman stays at 0 HP.
   2. Its `healThis(2)` gives 2 HP; the popup shows +2 and the HP is 2.
   3. `TestHeadlessHorseman` asserts 2 HP, DC 4, ATK 1.
   4. Engine 0.5.1 (`rulesengine.Version`); `horsemanVersion` in `version.go`.
   5. Records from 0.5.0 and older no longer replay (`CanReplay`); the owner's record is one of them.
   6. Open question 33 records the ruling.
   7. Gates: `make build vet test lint` exit 0.
   8. Not changed: `PreventYourDeath` for players (Broken Ankh, Guppy's Collar); they still heal to 1 HP.
7. Owner notes (2026-11-17)
   1. Owner marks 19.110 solved.

### [x] 19.111 Glitch's copy mark does not say which card it copies

1. Goal: a player sees which card Glitch (or any copying card) copies right now.
2. Report (owner, 2026-11-06)
   1. Glitch shows the copy mark from 19.106.
   2. The player cannot tell which card it copies.
3. Cause
   1. The copied card's name is only in the mark's `title` (`CopyBadge`, `Card.tsx`).
   2. `.card-badge` has `pointer-events: none`, so the tooltip never shows.
   3. The zoomed card shows no badges, and its zoom does not name the copy.
   4. The view sends the copy (`CardView.copy`); only the client loses it.
4. Tasks:
   1. The mark shows the copied card's art, as a turn-effect icon does (15.92).
   2. A text card shows the copied card's initial, as those icons do.
   3. Hover or long press on the mark zooms the copied card.
   4. The copying card's zoom lists "Copy of {card}".
   5. e2e: the mark takes the pointer, zooms the copied card; the zoom names it.
   6. Docs: UC-12 item 1ah, wiki `Client.md`.
5. Done when:
   1. `make lint`, `make frontend e2e` pass.
   2. Before and after screenshots in `.cache/screenshots/19.111/`.
6. Result (2026-11-06)
   1. `CopyBadge` (`Card.tsx`): an icon cut from the copied card's art, blue frame, two-sheet mark.
   2. A text card shows the copied card's initial.
   3. The mark takes the pointer: hover or a long press zooms the copied card.
   4. The copying card's zoom lists "Copy of {card}" first.
   5. The native tooltip is gone; it would cover the zoom.
   6. e2e: `copy.spec.ts` hovers the mark and the item; fails before the fix.
   7. No rule or view change; no engine version bump.
   8. Screenshots: `.cache/screenshots/19.111/before/` and `after/`.
   9. Docs: UC-12 item 1ah; wiki `Client.md`.
   10. Gates: `make lint`, `make frontend`, `make e2e` exit 0 (394 passed).
   11. The first e2e run failed once on a deal; logged as 19.112.
7. Owner notes (2026-11-06)
   1. Owner marks 19.111 fixed.

### [ ] 19.112 e2e: The Bone's dialog test finds two The Bones

1. Goal: the test clicks the Bone it added, whatever the deal.
2. Report (agent, 2026-11-06)
   1. Full `make e2e` for 19.111; chromium only.
   2. `table.spec.ts:526`, "a card with many abilities opens a dialog".
   3. Strict mode: two buttons named The Bone in "Your items".
   4. Evidence: scratchpad `e2e-evidence-19.111/`.
3. Cause
   1. The deal gave the viewer The Forgotten; its starting item is The Bone (obj 313).
   2. The test adds its own Bone (obj 9001) and clicks by name.
   3. The app was right; the test's locator is too loose.
4. Tasks:
   1. Click the added Bone by its object: `[data-zone="obj-9001"]`.
   2. No ban: the click, not the card, is wrong.
5. Result (2026-11-06)
   1. The test clicks `[data-zone="obj-9001"]`, the Bone it added.
   2. A dealt Bone (The Forgotten) no longer matches the click.
   3. No ban; no app change.
   4. Gates: `make lint`, `make frontend`, `make e2e` exit 0 (394 passed).
6. Owner notes
   1. Waiting for the owner's review.

### [x] 19.113 e2e: Godmode Undo names Pride's discard, not the target pick

1. Goal: `rollback.spec.ts` "in Godmode each Undo undoes one move" passes whatever the deal.
2. Report (agent, 2026-11-07)
   1. Seen three times in step 20 gates: chromium once, webkit twice.
   2. `rollback.spec.ts:89`: the Undo title was "Gia discards V. The Hierophant".
   3. The test expects the attack's target pick.
   4. Each time the attack's target was Pride.
   5. Evidence: `.cache/e2e-evidence/20.1-gate2/`, `.cache/20.4-evidence/e2e-run1/` (not in git).
   6. Evidence: scratchpad `e2e-evidence-1/` of the 20.6 session.
3. Cause
   1. Records `g94_Gia_Hal` (both ports), `g97_Gia_Hal` (4797).
   2. The target pick puts the attack roll on the stack, then Pride's trigger above it.
   3. The attacker throws at once, under the trigger (R-DICE-02: rolled, then on the stack).
   4. `attackRollWaits` (`turn.ts`) wants the attack roll on top of the stack.
   5. So `settle` threw the die; the trigger made a player discard 2.
   6. The wait held only at the next attack roll; the latest move was the discard.
   7. The app was right; the named wait was too strict.
4. Tasks:
   1. `attackRollWaits`: the attacker's throw is for the attack roll; the roll need not be on top.
   2. No ban: Pride's trigger waits above the roll and changes nothing the test checks.
5. Done when:
   1. The rollback specs pass repeated runs in both browsers.
6. Result (2026-11-07)
   1. `attackRollWaits`: a throw prompt for the attack roll (`event.attack_roll`).
   2. The attack roll is on the stack, not thrown; the attack has its target.
   3. The roll need not be on top.
   4. New test: "an attack on Pride waits for its throw under Pride's trigger" (`rollback.spec.ts`).
   5. It puts Pride in the first slot by a saved game (`saveAndContinue`, `monster`).
   6. Before the fix it failed in both browsers: the die was thrown, the stack empty.
   7. After: 3 of 3 runs passed in both browsers.
   8. Every spec that calls `untilAttackRoll`: 5 runs, 120 of 120 each, both browsers.
   9. No ban; no app change. Wiki `Frontend-tests.md`.
   10. Gates: `make lint`, `make frontend`, `make e2e` exit 0.

### [x] 19.114 e2e: Soft vote test finds Undo greyed after Pride

1. Goal: `rollback.spec.ts` "in Soft the author asks; another player opens a vote" passes whatever the deal.
2. Report (agent, 2026-11-07)
   1. 20.5 gate, webkit, `rollback.spec.ts:155`.
   2. Undo was greyed: "Nothing to undo since damage was dealt".
   3. Evidence: `.cache/screenshots/20.5/evidence-gate1/` (not in git).
3. Cause
   1. Record `g99_Mia_Ned_Oda` (4797), steps 14 to 30.
   2. Step 14: target Pride; Pride's trigger above the attack roll.
   3. Step 15: `settle` threw the die under the trigger; the roll missed.
   4. Step 27: Pride's combat damage was dealt; a barrier for Soft.
   5. Step 30: the next attack roll; the wait held only there.
   6. Same cause as 19.113.
4. Tasks:
   1. The fix of 19.113.
5. Result (2026-11-07)
   1. Fixed by 19.113: the wait holds at the first attack roll, before any damage.

### [x] 19.115 e2e: Soft declined-ask test finds Undo greyed after Pride

1. Goal: `rollback.spec.ts` "in Soft a declined ask leaves the move" passes whatever the deal.
2. Report (agent, 2026-11-07)
   1. 20.6 gate, chromium, `rollback.spec.ts:199`.
   2. Undo was greyed: "Nothing to undo since damage was dealt".
   3. Evidence: scratchpad `evidence-gate4/` of the 20.6 session.
3. Cause
   1. Record `g101_Pia_Quin` (4799): the target was Pride.
   2. Same cause as 19.113 and 19.114.
4. Tasks:
   1. The fix of 19.113.
5. Result (2026-11-07)
   1. Fixed by 19.113: the wait holds at the first attack roll, before any damage.

### [x] 19.116 e2e: Bob's Brain attack line never reaches the attack roll

1. Goal: `prompt.spec.ts` "the attack line waits for a roll the attack triggers: Bob's Brain" passes whatever the deal.
2. Report (agent, 2026-11-07)
   1. `prompt.spec.ts:300`, chromium; `untilAttackRoll` never settled.
   2. 20.6 gate: Pride died; the attack ended.
   3. 20.6 screenshots run: the attacker died; turn 2 began.
   4. Evidence: scratchpad `evidence-gate2/`, `evidence-shots/` of the 20.6 session.
3. Cause
   1. Gate run: the brain rolled 1 and hit Pride for 1.
   2. Pride was the target; the throw came under its trigger, as in 19.113.
   3. `settle` threw it; the roll hit; Pride died; the attack ended.
   4. Screenshots run: Cursed Horf was in a slot.
   5. Its curse: "Each time a player rolls a 2, they take 2 damage."
   6. The brain rolled 2; Vik (Cain, 2 HP) died; the turn ended.
   7. No attack roll ever came; the app was right.
   8. Cursed Mom's Hand ends the turn on the active player's 6: the same end.
   9. With Pride's trigger on top the line names Pride's ability, not the attack.
4. Tasks:
   1. The wait fix of 19.113.
   2. Ban Cursed Horf and Cursed Mom's Hand in the brain run, with the reason.
   3. Ban Pride in `attackActivity`, with the reason.
5. Result (2026-11-07)
   1. The wait of 19.113 holds under Pride's trigger.
   2. `attackActivity` bans Pride; the brain run also Cursed Horf and Cursed Mom's Hand.
   3. Each ban has its reason in a comment.
   4. `prompt.spec.ts` in the 5 runs of 19.113: both tests passed each time, both browsers.
   5. Open: the line says "uses Pride" for Pride's trigger, which the active player controls.
   6. Gates: with 19.113.

### [ ] 19.117 e2e: the History panel does not open after a click, webkit

1. Goal: `rollback.spec.ts` "a played card that asks a target is undone by one Undo" passes every run.
2. Report (agent, 2026-11-07)
   1. 20.5 gate, webkit; `openHistory`, `rollback.spec.ts:22`.
   2. The History button was clicked; the panel never showed.
   3. Passed on rerun.
   4. Evidence: `.cache/screenshots/20.5/evidence-gate2/` (not in git).
3. Cause
   1. Not found yet.
   2. Only `hide` and the strip's toggle close the panel; the test clicks once.
   3. The game kept no record of the continued game (saved, then continued).
   4. The snapshot shows the playing page after the click: no aim, no dialog.
   5. Possible: an aim still set on that page; its capture click swallows any click.
   6. Not confirmed: no code path found that leaves an aim set there.
4. Tasks:
   1. Find what lost the click or closed the panel.
5. Tries (2026-11-07), none failed:
   1. 5 runs of every `untilAttackRoll` spec, rollback included: both browsers, 5 workers.
   2. 8 runs of `rollback.spec.ts` and `table.spec.ts`: both browsers, 5 workers.
   3. The full `make e2e` gates of 19.113 to 19.119.
   4. 3 full chromium runs with traces: 205 of 205 each.
   5. Left open: reopen with the next failure's evidence.

### [x] 19.118 The main menu moves after it shows, with the real images

1. Goal: the menu buttons stay put once they show, with or without the private images.
2. Report (agent, 2026-11-07)
   1. `shell.spec.ts:21` (19.49) fails in every `make screenshots` run.
   2. Settings moved from y 367 to 461, then to 457.
   3. It fails on an untouched tree too; `make e2e` passes.
   4. Evidence: `.cache/e2e-evidence/20.1-before/`, `.cache/evidence-20.3-before/` (not in git).
3. Cause
   1. 19.49 shows the text title until the banner loads, then swaps once.
   2. With the images the banner loads; the taller title moves the centred menu 94 px.
   3. Then the game font loads; the buttons grow and the menu moves 3.5 px.
   4. A quick click can still hit the wrong button, as in 19.49.
   5. `make e2e` has neither images nor fonts, so it never sees it.
4. Tasks:
   1. The menu shows once the title and the fonts are final.
   2. The test counts a move only while the button is visible.
5. Result (2026-11-07)
   1. `useBanner`: the banner once loaded; the text title on error or after 3 s.
   2. `useFontsLoaded`: `document.fonts.ready`.
   3. Until both, the menu is `visibility: hidden`; it takes no clicks.
   4. `useOpenHeight` measures again when the menu becomes ready.
   5. Its observer saw the game font a frame late: a 3.5 px move.
   6. The test counts positions only while Settings is visible.
   7. With images (`SCREENSHOTS=1`): shell spec 10 repeats, 100 of 100, chromium.
   8. The menu test, webkit, with images: 10 of 10.
   9. Without images: shell and settings specs, 3 repeats, 144 of 144.
   10. Before: it failed in every screenshots run; with only the banner fix it still failed (3.5 px).
   11. Docs: UC-01 7a; wiki `Client.md`.
   12. Full `make screenshots`: exit 0, 205 passed; the menu test failed in every run before.
   13. Gates: `make lint`, `make frontend`, `make e2e` exit 0.

### [x] 19.119 e2e: a copied site link shows no answer, webkit

1. Goal: `site.spec.ts` "a copied link opens the same situation, on a phone too" passes every run.
2. Report (agent, 2026-11-07)
   1. 20.1 gate, webkit, `site.spec.ts:36` in `expectRefusal`.
   2. No "Refused" heading within 5 s; the text box was empty.
   3. Passed on rerun.
   4. Evidence: `.cache/e2e-evidence/20.1-gate2/` (not in git).
3. Cause
   1. The failure is at `site.spec.ts:64`, the first page, after an example click.
   2. The text box stayed empty: the click reached no example.
   3. The engine's loading line sat above the check view.
   4. When the engine was ready, the line went; the examples moved up 36 px.
   5. A click in that moment hit the wrong spot; under load the wasm comes late.
   6. A client bug of the 19.49 kind: a player's click can miss too.
4. Tasks:
   1. The loading line goes under the check view.
   2. Test: the examples never move while the engine loads.
5. Result (2026-11-07)
   1. `Site.tsx`: the loading line is under the check view.
   2. New test: "the examples never move when the engine is ready (19.119)".
   3. It holds the wasm back 1 s and records an example's position.
   4. Before the fix it failed in both browsers (509 to 473 px); after, it passes.
   5. `site.spec.ts`, 5 repeats, both browsers: 30 of 30.
   6. Docs: UC-38 2.3; wiki `Website-wasm.md`.
   7. Gates: `make lint`, `make frontend`, `make e2e` exit 0 on the third run.
   8. The first `make e2e` failed once in `hover.spec.ts`; logged as 19.122.
   9. The second failed once in `playback.spec.ts:167`; added to 19.120.

### [x] 19.120 e2e: a deck attack playback test times out in screenshots

1. Goal: `playback.spec.ts` "a deck attack shows the revealed monster large once (19.4)" passes every run.
2. Report (agent, 2026-11-07)
   1. 20.6 `make screenshots`, chromium.
   2. The test hit its 30 s limit at `playback.spec.ts:749`, waiting for the dice.
   3. Evidence: scratchpad `evidence-shots/` of the 20.6 session.
3. Cause
   1. Not found yet.
   2. The test has the default 30 s; others with `startGame` took about 10 s in that run.
   3. The snapshot: the board still had its old slot; "Dark One" large in the middle.
   4. So the playback was still on the first reveal, or stuck there.
   5. The run kept no record of what the page played; the cause stays open.
4. Tries (2026-11-07), none failed:
   1. 5 runs of `playback.spec.ts` with `SCREENSHOTS=1`, chromium, 5 workers: 29 of 29 each.
   2. Full `make screenshots` runs after 19.118 (see its result).
   3. Left open: reopen with the next failure's evidence.
5. A second case (2026-11-07)
   1. The second `make e2e` gate of 19.119, chromium, plain mode.
   2. `playback.spec.ts:167` (19.39) hit 30 s at its sounds poll, line 196.
   3. It took about 10 s in the three gates before.
   4. The dice showed; the poll has 5 s, so it began after 25 s.
   5. So the time went before it, in `startGame` or the first effect.
   6. Both tests use the default 30 s; the other game specs set 120 s.
   7. Evidence: `.cache/e2e-evidence/19.120-playback167/` (not in git).
6. More tries (2026-11-07), none failed:
   1. 3 full chromium runs with `--trace retain-on-failure`, 5 workers: 205 of 205 each.
   2. The last `make e2e` gate of 19.119 and the gate of this note passed.
   3. Next failure: keep its trace; it shows which step of `startGame` took the time.
   4. Left open: no fix without the cause; a longer limit would only hide it.
7. A third case (2026-11-07)
   1. The `make e2e` gate of 20.12, chromium, plain mode.
   2. `playback.spec.ts:168` (19.39) hit 30 s at its sounds poll; no clatter played.
   3. The same test passed in webkit in that run, in 10 s.
   4. 20.12 does not touch a lone update: no queue, so every effect plays.
   5. No trace: plain `make e2e` keeps none.
   6. Evidence: `.cache/e2e-evidence/19.120-playback168-20.12/` (not in git).
8. Cause found (2026-11-08)
   1. Two full runs, both browsers, 5 workers, with time marks in `startGame`.
   2. With animations on, the first-player roll alone took about 6 s.
   3. A tie throws again: 12 s; in the second run 17.5 s for two players.
   4. Four players with ties: 24.5 s; one `startGame` took 34.9 s.
   5. Each throw waits until the page has played the dice before it.
   6. The idle wait after the roll was under 0.3 s; the rest about 4 s.
   7. So a 30 s test lost its time in setup, before its first check.
   8. Evidence: `.cache/e2e-evidence/19.120-timing1/`, `timing2/` (not in git).
9. Fix
   1. `startGame` throws the first roll with animations off.
   2. It sets each page's speed in its store only, then gives it back.
   3. `first-roll.spec.ts` still checks the animated roll (`roll: false`).
   4. No test limit changed: the setup no longer waits on the dice.
10. Checks (2026-11-08)
   1. `playback.spec.ts` and `first-roll.spec.ts`, both browsers: 80 of 80.
   2. Gates: `make lint`, `make frontend`, `make e2e` exit 0.

### [ ] 19.121 e2e: a guest never reaches the Nickname field in `startGame`

1. Goal: `table.spec.ts:283` "the board keeps its size when shop slots empty" passes every run.
2. Report (agent, 2026-11-07)
   1. Seen once, chromium, during step 20.
   2. No evidence kept; every saved log shows the test passing.
3. Cause
   1. Not found yet.
   2. `startGame` opens Online through the menu, then fills the Nickname.
   3. A menu that moved under the click (19.49, 19.118) could miss Online.
   4. Not confirmed: e2e has no images, and 19.49 kept that menu still.
4. Tries (2026-11-07), none failed:
   1. 8 runs of `rollback.spec.ts` and `table.spec.ts`: both browsers, 5 workers.
   2. The full `make e2e` gates of 19.113 to 19.119.
   3. 3 full chromium runs with traces: 205 of 205 each.
   4. Left open: reopen with the next failure's evidence.

### [x] 19.122 e2e: a hand card's neighbour moves 0.4 px on hover, chromium

1. Goal: `hover.spec.ts` "playable hand cards glow green; a hovered one rises large" passes every run.
2. Report (agent, 2026-11-07)
   1. Found by the `make e2e` gate of 19.119, chromium.
   2. `hover.spec.ts:87`: one hand edge was 456.42, not 456.80.
   3. The check allows 0.05 px (`toBeCloseTo(…, 1)`).
   4. The same test passed in the two gates before it.
   5. Evidence: `.cache/e2e-evidence/19.122-hover/` (not in git).
3. Cause
   1. Found later: see 6.
   2. The test is step 20.5's; the hover only raises the card's `z-index`.
4. Tasks:
   1. [x] Find what moved the edge: the card, the fan, or the float noise.
   2. [x] Wait for the fan to settle before the first measure.
5. Tries (2026-11-07)
   1. `hover.spec.ts`, chromium, 20 repeats, 5 workers: 120 of 120.
   2. Left for step 20, whose test it is; reopen with the next failure.
6. Cause found (2026-11-07)
   1. The edge is the first card's left; settled, it is always 456.42.
   2. The failed run's "after" was 456.42: the hover moved nothing.
   3. Its "before" was 456.80: taken while the fan still turned.
   4. The turn's loot card makes the hand four; the fan forms then.
   5. The other three cards turn into it over 150 ms (`.hand-card` transition).
   6. A probe: in 3 of 30 runs they still turned when `activePage` returned.
   7. The glow checks between usually outlast the 150 ms; that time, not.
   8. So the test measured too early; the app was right.
7. Fix
   1. The test waits until no hand card has a running animation.
   2. Then it takes "before"; the 0.05 px check stays.
   3. Checked: 40 repeats, both browsers, 8 workers: 80 of 80.

### [x] 19.123 e2e: the hidden top card test finds the card in the viewer's own loot

1. Goal: `info.spec.ts` "everyone sees if a looked-at top card stays or goes to the bottom" passes whatever the deal.
2. Report (agent, 2026-11-07)
   1. Found by the `make e2e` gate of the 19.117 to 19.121 notes, chromium.
   2. `info.spec.ts:665`: Mo's history contained "A Dime!!".
   3. Evidence: `.cache/e2e-evidence/19.123-info/` (not in git).
3. Cause
   1. Mo went first; the turn's loot gave Mo A Dime!!: "You loot A Dime!!".
   2. The test checks the whole history for the name of Lea's hidden card.
   3. The top card's row was right: "Lea puts the top loot card on the bottom".
   4. The app was right; the check is too wide.
4. Tasks:
   1. Check only the top card's row for the card name; no ban.
5. Result (2026-11-07)
   1. The test finds the top card's row and checks only it.
   2. No ban; no app change.
   3. The test, 5 repeats, both browsers: 10 of 10.
   4. Gates: `make lint`, `make frontend`, `make e2e` exit 0.

### [x] 19.124 Vitest: the animation inventory test misses a new file

1. Goal: a new file with an untracked `anim:` tag always fails `animations.test.ts`.
2. Report (owner, 2026-11-07)
   1. Seen with 20.8: `components/turn.ts` added an `anim:` tag.
   2. `make frontend` passed until `node_modules/.vitest-cache` was deleted.
3. Cause
   1. Vitest 5 turns `fsModuleCache` on by default.
   2. It keeps each transformed module on disk, keyed by its own text.
   3. A file with `import.meta.glob(` is never cached: it depends on others.
   4. The check looks for that exact text.
   5. Our test calls `import.meta.glob<string>(`: the type breaks the match.
   6. So the test's old glob result (its file list) came from the cache.
4. Tasks:
   1. Reproduce with a temp file, two runs.
   2. Make the test see every new file.
   3. Check with the same temp file; remove it.
5. Fix (2026-11-07)
   1. `vite.config.ts` sets `test.fsModuleCache: false`.
   2. It covers every `import.meta.glob<T>(` file, tests or not.
   3. The cache saved about 0.2 s of a 1.1 s run.
   4. Note in wiki `Frontend-tests` (Unit tests).
6. Checks (2026-11-07)
   1. Before: a temp file with `anim: zz-temp-untracked`.
   2. A warm cache passed it; after deleting the cache, it failed.
   3. After: `make frontend` twice with the temp file; both failed on it.
   4. Temp file removed; no cache folder is written now.

### [x] 19.125 e2e: the turn banner pass test assumes the deal

1. Goal: `playback.spec.ts` "a turn starts with its banner; a pass during it is accepted (20.8)" passes whatever the deal.
2. Report (owner, 2026-11-07)
   1. Found in review of 20.8 (093bb2f); no failed run yet.
   2. The pass needs the new active player to hold priority at turn start.
   3. Said to need something usable; the deal does not promise it.
3. Cause
   1. Found: the assumption holds for every deal; see 5.
4. Tasks:
   1. [x] Check the engine: who holds priority as the turn starts.
   2. [x] Make the test deal-independent (CLAUDE.md 5.16).
   3. [x] Check with `--repeat-each`, both browsers.
5. Findings (2026-11-07)
   1. Loot from hand is not playable then: loot plays reset in the action step.
   2. The recharge step charges the new active player's character.
   3. Every dealt character has a tap with no target ("play an additional loot card").
   4. So `CanAct` is true; the server does not pass for them (N-05).
   5. Eve's The Curse, or Eden's start item, waits on the stack under that priority.
   6. Pass is live then too; the pass is accepted.
   7. A probe: 3000 seeds, 2–4 players, Base Game: always that priority.
6. Fix
   1. No ban and no saved game: the deal cannot break it.
   2. New Go test `TestTurnStartPriority` (`cards/turn_start_test.go`).
   3. It checks every dealt character of every set, turns 2 and 3.
   4. A change that breaks the rule now fails a fast Go test.
   5. The e2e test's comment names the reason and the Go test.
7. Checks (2026-11-07)
   1. The e2e test, 25 repeats, both browsers, 5 workers: 50 of 50.
   2. Only Eve and Eden dealt (temp bans), 15 repeats each browser: 30 of 30.
   3. The Go test fails when the recharge leaves the character spent.

### [x] 19.126 e2e: the stack wait test compares an own prompt with others' lines

1. Goal: `stack.spec.ts` "every player sees whom the stack waits for (V-11)" passes whatever the deal.
2. Report (agent, 2026-11-07)
   1. Found by the `make e2e` gate of 20.12, chromium.
   2. `stack.spec.ts:134`: a page read "Abe: Put this card on the bottom of its deck?".
   3. It expected the active page's line: "Put this card on the bottom of its deck?".
   4. Evidence: `.cache/e2e-evidence/19.126-stack138/` (not in git).
3. Cause
   1. The played loot card resolved at once; the stack was empty.
   2. Its effect asked Abe to keep or bottom a deck's top card.
   3. `StackPanel` shows the own prompt as is; others see it after the name.
   4. The test takes the active page's line as the line every page shows.
   5. So it holds only while nobody is asked a question.
   6. The app looks right; the test assumes the deal.
4. Tasks:
   1. [x] Not fixed in 20.12: left for its own sub-step.
   2. [x] Compare lines only while the stack waits for responses.
5. Fix (2026-11-07)
   1. The test gives the active player A Penny! by a saved game; no ban.
   2. A Penny! asks nothing; the character, charged at turn start, may still act.
   3. So the stack waits for a response, whatever the deal (19.125).
   4. New named wait `untilStackWaits` (`turn.ts`): every page, priority, a stack item.
   5. `waitLine` takes only the waiting and passed lines, not a prompt line.
   6. A repeat gets its own names: saved games of earlier repeats stay listed.
6. Checks (2026-11-07)
   1. The test, 15 repeats, both browsers, 6 workers: 30 of 30.
   2. 150 random deals of the old flow (probe): the stack waited every time.
   3. An engine probe of the failed deal: Cain could still act after the play.
   4. So why that stack resolved at once stays unknown; no record kept it.
   5. The first `make e2e` gate failed once in `prompt.spec.ts:309`; logged as 19.127.
   6. Why the stack resolved at once: found in 19.129; the test's own pass.

### [x] 19.127 e2e: Bob's Brain's roll kills the attacked monster; the attack roll never comes

1. Goal: `prompt.spec.ts` "the attack line waits for a roll the attack triggers: Bob's Brain (19.85)" passes whatever the deal.
2. Report (agent, 2026-11-07)
   1. Found by the first `make e2e` gate of 19.126, webkit.
   2. `untilAttackRoll` never settled (1.3 min); turn 2 was in its action step.
   3. Evidence: `.cache/e2e-evidence/19.127-prompt309/` (not in git).
3. Cause (from the page's history)
   1. Wyn attacked Cursed Psy Horf; Bob's Brain rolled 1: 1 damage to a monster.
   2. That killed the 1 HP Horf before any attack roll.
   3. Its death set off Stoney and Troll Bombs; Wyn died; the turn ended.
   4. The test waits for Wyn's attack roll, which never comes.
   5. The app looks right; the test assumes the brain's roll leaves the attack.
4. Tasks:
   1. Not fixed here: left for its own item.
   2. [x] Make the brain's roll not end the attack, without a blanket ban (CLAUDE.md 5.16).
5. Fix (2026-11-08)
   1. The brain run sets every monster slot by its saved game.
   2. Fatty, Pale Fatty, Conjoined Fatty, Monstro: 4 HP, no card text.
   3. The brain's 1 damage kills none; none has a trigger of its own.
   4. So the run needs no bans: Cursed Horf, Cursed Mom's Hand and Pride dropped.
   5. The plain run keeps its Pride ban (19.116).
   6. `giveCard` takes a list of monsters: one per slot, in slot order.
   7. A repeat gets its own names, as in 19.126.
6. Checks (2026-11-08)
   1. The test, 15 repeats, both browsers, 6 workers: 30 of 30.

### [x] 19.128 e2e: the played-card test in `fight.spec.ts` assumes the deal and checks nothing of 20.9

1. Goal: `fight.spec.ts` "another player's loot card shows large, then by the stack (15.31)" tests something real, whatever the deal.
2. Report (owner, 2026-11-07)
   1. Found in review of 20.12; no failed run.
   2. It skips when the deal has no playable loot card.
   3. Its last check looks for `.played` on the player's own page.
   4. Since 20.9 the big card is `BigPlayed` (`played-pop`), shown for others' plays only.
   5. `.played` is the card by the stack, also others' only: the check finds nothing by design.
3. Cause
   1. The test took the deal's first playable loot card (CLAUDE.md 5.16).
   2. 20.9 moved the big card; the own-page check was not moved with it.
4. Tasks:
   1. [x] Decide: rework, or remove if playback.spec's 20.9 tests cover it.
   2. [x] Set the card up by a saved game; no skip, no ban.
   3. [x] Check the own page never shows a big card, the whole time.
5. Decision: rework, not remove
   1. playback.spec's 15.74 and 20.9 tests fake the update (`putLoot`).
   2. This is the only test of a real play through the server to another page.
6. Fix (2026-11-08)
   1. The active player gets A Penny! by a saved game; no skip, no ban.
   2. It asks nothing and waits on the stack for its player (19.126).
   3. The other page: the big card with "<player> plays", then it leaves.
   4. Then the card by the stack and its stack row.
   5. The own page notes any big card or `.played` from before the play.
   6. A repeat gets its own names, as in 19.126.
7. Checks (2026-11-08)
   1. The test, 10 repeats, both browsers: 20 of 20.
   2. With the own-play filter in `playback.ts` removed, it fails; restored.
   3. Gates: `make lint`, `make frontend`, `make e2e` exit 0.

### [x] 19.129 A played XII. The Hanged Man seemed to leave the stack with no responses

1. Goal: know whether the engine skipped a priority round in the 19.126 deal.
2. Report (agent, 2026-11-08)
   1. Seen in the 19.126 failure, chromium, 4 players.
   2. Abe played XII. The Hanged Man; the stack emptied at once.
   3. Then the card asked Abe about the loot deck's top card.
   4. A probe said Cain could still act; so the stack should have waited.
   5. The match record was cut off after its header (64 KiB).
   6. Evidence: `.cache/e2e-evidence/19.126-stack138/` (not in git).
3. Cause: not a bug; the app follows the rules
   1. The deal rebuilt from the header: seed, characters Cain, Eden, Lazarus, Judas.
   2. It matched the failed page: hands, No!, the Cambion Conception question.
   3. The Hanged Man's question is an `Ask` effect: asked as it resolves.
   4. After the play the engine waited for Abe: Cain and Sleight Of Hand were charged.
   5. The test then pressed Pass itself (`stack.spec.ts` line 157).
   6. The failure was at line 162, after that pass, not at the first lines check.
   7. Bea, Cal and Dot had only a pass.
   8. Their characters start deactivated (R-SETUP-08); loot plays are the active player's.
   9. Bea's No! cancels only an item's ability, not a loot card.
   10. So the server passed for them (N-05, `autoIntent`); the card resolved (R-PRIO-05).
4. Result
   1. No code change; no Go test needed.
   2. The 19.126 test no longer depends on this: it plays A Penny!.

### [x] 19.130 After The Moon's pick, a "You look at" window shows the same 5 cards again

1. Goal: a choice that showed the cards is not followed by a look at them.
2. Report (owner, 2026-11-08)
   1. Found in 20.18's research; ADR 027 "Choosing cards" 11.15 and 12.11.
   2. XVIII The Moon: the player picks the card to keep on top.
   3. Then a "You look at" window shows all 5 cards once more.
   4. The reference shows nothing after the pick.
3. Cause
   1. `OneOnTop` calls `LookAt` on the 5 cards after the answer.
   2. Each `looked_at` event opens the look window (`lookedAt`, V-07).
   3. The choice had shown those cards as its options already.
   4. 19.16 dropped the look after the order prompt; this one stayed.
4. Tasks:
   1. [x] Skip the look window for cards the viewer's last choice showed.
   2. [x] Keep the event and its history line.
   3. [x] Vitest for the filter; e2e for The Moon's real flow.
5. Fix (2026-11-08, in 20.18)
   1. `shownByChoice`: the card options and subject of the own last prompt.
   2. `lookedAt` leaves those cards out; the store passes the last update.
   3. The engine is unchanged: `looked_at` stays a barrier and a history line.
   4. Also covers 2a's question about one card (Cain's Eye): no repeat look.
   5. UC-18 2d.
   6. e2e `choice.spec.ts`: The Moon by a saved game; fails without the fix.

### [x] 19.131 Load test: `TestStopAtAgainstServer` fails one game in about 30 runs

1. Goal: the load tool's own test passes every run.
2. Report (agent, 2026-11-08)
   1. Seen in the 20.18 gate, `make test`: `cmd/server_load`.
   2. "1 of 2 games failed, first: websocket: close sent"; no reconnects, no errors.
   3. Not new: 1 of 40 runs fails at 730ddc0, before 20.18's engine change.
   4. With the change: 1 of 20, then 0 of 8.
   5. Evidence: `.cache/e2e-evidence/load-close-sent/gate-b.log` (not in git).
3. Cause
   1. `-stop-at 30`: the first finished game stops the stage; the other is cut.
   2. The stop closes that game's sockets (`closeAll` on its context).
   3. A bot writing just then fails with gorilla's `ErrCloseSent`.
   4. Its error came before the stop's `context.Canceled`: a failure, not a cut.
   5. A race in the load tool; the server was right.
4. Tasks:
   1. [x] Find which side closes the socket, and why.
   2. [x] Fix it; repeat the stage test under load.
5. Fix (2026-11-08)
   1. A bot's error after its game's context ended counts as the stop.
   2. `stopReason` names it: a cut, or the game's timeout; as `openTable` did.
   3. 0 of 30 runs fail, with the engine tests running beside it.
   4. No new test: the race needs a write at the moment of the stop.

### [x] 19.132 e2e: the strike test reads the target 1 px off home at contact, webkit

1. Goal: the 20.19 strike test passes every run.
2. Report (agent, 2026-11-08)
   1. Seen in the 20.18 gate: `playback.spec.ts` "an attack strikes fast", webkit.
   2. At contact the monster's box was 0.05 px right and 1.05 px down.
   3. Not new: 2 of 10 runs fail at a1e0179, before 20.18's client change.
   4. Evidence: `.cache/e2e-evidence/20.18-attack-strike/` (not in git).
   5. Chromium too, by 2.9 px, after a first fix allowed only the push.
3. Cause
   1. The hit lands at contact; its `hit-shake` (20.3) pushes cards near it.
   2. The target is near the hit too; a small hit pushes it 0.1 × 12 px.
   3. 20.19 allows that: the target may shake; it does not fly.
   4. A lethal hit also jitters the whole table, up to 6 px (`table-shake`).
   5. The test read the box at contact; at times after the push starts.
   6. The app was right.
4. Fix (2026-11-08)
   1. At contact the target stays within the push plus the table's jitter.
   2. That is 7.2 px at most; a flight would move it far more.
   3. Mid-strike it must still be exactly home: no shake yet.
   4. Alone: 40 webkit and 10 chromium runs pass.
5. Still open
   1. With 5 workers, 3 of 30 webkit runs fail mid-strike, before any hit.
   2. All four of the box's values differ there: a layout change, not a push.
   3. Cause not found; left for a later look, with the owner.
   4. Seen again in the 20.23 gate, chromium, 5 workers, mid-strike.
   5. Off by under 0.003 px on all four values; the rerun passed.
   6. Evidence: `.cache/e2e-evidence/20.23-gate1/` (not in git).
6. Owner notes (2026-11-16)
   1. Owner marks 19.132 solved.


### [x] 19.133 e2e: the curses test takes Curse of the Tower for a curse

1. Goal: the 15.55 curses test passes whatever the deal.
2. Report (agent, 2026-11-08)
   1. Seen in the 20.20 gate: `table.spec.ts` "curses sit at the far left", webkit.
   2. A curse was found in Dmitri's items row; it passed on rerun.
   3. Evidence: `.cache/e2e-evidence/20.20-a/` (not in git).
3. Cause
   1. Eden picked Curse of the Tower, a passive treasure, as her start.
   2. The test looks for any items-row card whose name starts with "Curse".
   3. The app was right; the test depends on the deal.
4. Tasks:
   1. [x] Look for the curses the test gave, by name, not by the word.
5. Fix (2026-11-08)
   1. The test looks for the curses it gave by their objects (9201–9211).
   2. An item named "Curse ..." in the items row no longer fails it.

### [x] 19.134 Animation clash: a card drawn back from the discard it just flew to

1. Goal: a card may fly to the loot discard and be drawn back in one update.
2. Report (main session, 2026-11-08)
   1. Seen in `make e2e-games` after 20.20: 4 players, seed 83175.
   2. Cid's page: "animation clash: loot-draw arrives three_cents after fly".
   3. Evidence: `.cache/e2e-evidence/games-20.20-clash/` (not in git).
3. Cause
   1. Cid's own draw took 3 Cents! back from the loot discard.
   2. In the same update that card had flown to that discard.
   3. Both claim "arrive" for the card: `fly`, then `loot-draw` (20.7).
   4. Before 20.7 a looted card used `fly`, and one animation may bring a card again.
   5. The two arrivals go to different places: discard, then hand.
   6. So it is no clash; the claim rule ignores where a card arrives.
4. Tasks:
   1. [x] An arrival claim keeps its place; two clash only at the same place.
   2. [x] Vitest: fly to the discard, then an own draw from it: no clash.
5. Fix (2026-11-08)
   1. `claim` takes the place an arrival goes to (`fly`, `place`, `loot-draw`).
   2. Known, different places: no clash; same place or unknown: as before.
   3. ADR 012 2.3 says "at one place"; 2.6 added. Animations.md `arrive` row.

### [x] 19.135 A long game goes silent: too many media players

1. Goal: sounds play for any game length; no media player limit is hit.
2. Report (main session, 2026-11-08)
   1. Seen in `make e2e-games`, seed 83175, 3 players, chromium.
   2. Cid's page logged 9 console errors.
   3. "Blocked attempt to create a WebMediaPlayer ... too many".
   4. Chromium caps live media players per page; WebView2 too.
   5. Over the cap new sounds are blocked: the game goes silent.
   6. Evidence: `.cache/e2e-evidence/games-83175-3p/` (not in git).
   7. The game ran 100 turns and ended with a winner.
   8. It was not stopped: `games.spec.ts` checks console errors at the end.
   9. 300 turns is only the cap for a game with no winner.
3. Cause
   1. `playSound` makes a new `Audio` element for every play.
   2. An ended element keeps its media player until it is garbage collected.
   3. Collection is lazy; many sounds a second outrun it.
   4. Since 15.50 (`8e0db6c`); more sounds since 20.17, ticks since 20.15.
4. Tasks:
   1. [x] Release an element when it ends or fails: no src, `load()`.
   2. [x] Cap the live elements; over it, release the oldest.
   3. [x] Vitest: 2000 plays keep the live elements bounded.
   4. [x] e2e: many sounds in a page log no media player error.
   5. [x] Rerun `GAME_SEED=83175 make e2e-games`.
5. Fix (2026-11-08)
   1. `release` pauses an element, drops its `src` and calls `load()`.
   2. The browser then frees its media player at once.
   3. It runs as a one-shot or key cue ends, fails or is blocked.
   4. At most 16 play at once (`feel.mix.players`); a new one ends the oldest.
   5. Kept HTML audio: no autoplay or first-play decode change.
   6. Volume, the 80 ms limit and ducking stay as 20.14 built them.
   7. Vitest: 2000 plays that never end keep 16; ended ones keep none.
   8. e2e `sounds.spec.ts`: 1200 six-second plays, no media player error.
   9. That test fails without the fix: chromium blocks past about 1000.
   10. Docs: ADR 027 "Sounds" 10.14–10.17, Client.md, Animations.md.
   11. `games.spec.ts` prints its problems on a timeout too.
   12. 5.5 is revised in 37.20 (owner, 2026-12-28): one-shots use Web Audio.
       1. Reason: each play asked Go for its file again and held a player.
       2. Now a file is decoded once and plays from memory; no player is held.
       3. 5.1 and 5.2 are gone with it; the limit of 16 stays (`feel.mix.atOnce`).
       4. Autoplay: a click or key wakes the mixer; a late sound is dropped.
       5. First play: 5 ms in Chromium, 9 ms in WebKit, as fast as before.
6. Rerun with seed 83175 (2026-11-08)
   1. The server's deal is random: the games differ from the report's.
   2. 2 players: passed, 29 turns.
   3. 3 and 4 players: test timeout at 1 h, about 155 and 125 turns.
   4. A timeout hid their console errors; hence 5.11.
   5. 3 players again: 53 turns, a winner; no media player error.
   6. It failed on another bug: "animation clash: played shows ... after played".
   7. The 4-player run logged it too; not this item's cause.
   8. Evidence: `.cache/e2e-evidence/games-83175-after/`, `games-83175-3p-rerun/`.

### [x] 19.136 Animation clash: two copies of a loot card played in a row

1. Goal: another player may play two copies of one loot card in a row.
2. Report (main session, 2026-11-08)
   1. Seen in `make e2e-games` after 19.135, seed 83175.
   2. 3 players: Ann's and Cid's pages logged a clash.
   3. "animation clash: played shows two_cents after played".
   4. 4 players: "played shows four_cents after played", three pages.
   5. Evidence: `.cache/e2e-evidence/games-83175-3p-rerun/` (not in git).
   6. And `.cache/e2e-evidence/games-83175-after/` (4 players).
3. Cause
   1. 3 players: Bob plays 2 Cents! at step 205 (object 512).
   2. The stack resolves; the others pass.
   3. Step 212: Bob plays his second 2 Cents! (object 514).
   4. Server auto passes fold steps into one update (`after`, N-05).
   5. So the two plays came in two updates in a row.
   6. 4 players: Bob's 4 Cents! at steps 645 and 658, objects 572, 575.
   7. A `show` clashes in the same or the next beat (19.4).
   8. The claim keys on the card's name: two copies look like one card.
   9. A legal play; the playback was right. The clash rule was wrong.
4. Tasks:
   1. [x] A `played` effect carries its object.
   2. [x] Two `show` claims of known, different objects: no clash.
   3. [x] Unknown object, or the same one: a clash as before (19.4).
   4. [x] Vitest: two copies in two updates in a row, no clash.
   5. [x] ADR 012 and Animations.md: the `show` rule.
5. Fix (2026-11-08)
   1. `played` takes the object of its `loot_played` event.
   2. `claim` takes `{ to, object }`; a claim keeps both.
   3. Known, different objects: no clash, for any job.
   4. A `reveal` and a choice deal carry no object: as before.
   5. The newer big card still sends the older one away (20.9).
   6. ADR 012 2.7 added; Animations.md `show` row.

### [x] 19.137 e2e: whole random games hit the 1 h test timeout

1. Goal: `make e2e-games` finishes a long 3 or 4 player game in time.
2. Report (main session, 2026-11-08)
   1. `make e2e-games`, seed 83175, after 19.135.
   2. 3 players: test timeout at 1 h, about 140 turns, 9354 steps.
   3. 4 players: test timeout at 1 h, about 115 turns, 9659 steps.
   4. Neither game was stuck: it moved until the timeout.
   5. Evidence: `.cache/e2e-evidence/games-83175-after/` (not in git).
3. Cause
   1. The test plays at the page's speed, "normal".
   2. A page acts only when its playback is idle (`seen`, `ready`).
   3. So every page's animation time adds to the game's time.
   4. Step 20 made animations longer: draws, banners, big cards.
   5. 2026-10-15 logs: about 0.16 s a step; 3 players, 11 s a turn.
   6. Now: 0.25–0.37 s a step; 3 players, 19–36 s a turn.
   7. A step grows slower late in a game: more effects per step.
   8. The 1 h limit dates from the faster playback.
4. Tasks:
   1. [x] Choose: a faster speed, or a longer timeout.
   2. [x] Rerun `make e2e-games`.
5. Fix (2026-11-08)
   1. Chosen: every page plays at "fast"; the 1 h timeout stays.
   2. "fast" plays every effect, half as long.
   3. Claims and the clash check still run on each effect.
   4. "off" would skip effects and claims: no clash check.
   5. A longer timeout alone would make a long game take 2 h or more.
   6. Dropped: motion at its normal pace; other specs check it.
   7. `GAME_SPEED=normal` plays at the normal pace.
   8. `setSpeed` (game.ts) sets it, as for the first roll (19.120).
   9. Wiki `Frontend-tests.md` says so.
6. Rerun (2026-11-08), all three passed, no clash, no console problem
   1. 2 players: 18 turns, 205 s.
   2. 3 players: 39 turns, 524 s.
   3. 4 players: 82 turns, 1411 s; 0.19 s a step, was 0.32.
   4. A 300-turn game would still pass 1 h; none came near that cap.

### [x] 19.138 A long game gets slower: the history strip draws every tile

1. Goal: a step costs the same late in a game as early.
2. Report (main session, 2026-11-08)
   1. `make e2e-games` at "fast" (19.137), 4 players, seed 988032.
   2. Turns 0–10: 96 s for 771 steps, 0.12 s a step.
   3. Turns 70–80: 383 s for 1241 steps, 0.31 s a step.
   4. Steps per turn grew less than the time per step.
   5. Question: the app, or only the test's bot?
3. Cause (probe of the same game, 2026-11-08)
   1. Each page's own script time per step: 12 ms at step 260, 60 ms at 3800.
   2. Page elements: 361 at the start, 4713 at step 3833; about 1.1 a step.
   3. The history strip held 3245 of 3621 elements at step 2791: 391 tiles.
   4. It draws every headline of the game; about 8 fit on screen.
   5. Each update draws every tile again: a new `view` prop for each.
   6. Every tile is a motion row: each render measures all of them.
   7. CPU profile, step 2539–2791: JSX, React's render log, motion projection, `t()`.
   8. The test's own work per step stayed flat: trial clicks 10–20 ms.
   9. Its page reads slowed only because the pages were busy.
   10. Evidence: `.cache/e2e-evidence/19.138/` (not in git).
4. Tasks:
   1. [x] The strip shows only the newest tiles; the History panel keeps all.
   2. [x] Vitest: a long history gives a bounded strip.
   3. [x] UC-15 and wiki `Client.md` say so.
   4. [x] Rerun `make e2e-games`; compare early and late steps.
5. Fix (2026-11-08)
   1. `stripEntries` keeps the newest `stripTiles` (40) headlines.
   2. It reads the history from the end: no scan of the whole game.
   3. The probe again, same seed: about 700 elements at every step.
   4. Script time per step: 10–16 ms throughout, was 12 to 60.
   5. Step 2808: 118 ms a step, was 204 ms at step 2822.
   6. Not done: the History panel, when open, still draws every line.
6. Rerun (2026-11-08), all three passed, no clash, no console problem
   1. With the 19.97 and 19.109 bans.
   2. 2 players: 29 turns, 274 s; 0.19 s a step early and late.
   3. 3 players: 112 turns, 1331 s; 0.15 s a step early, 0.15–0.18 late.
   4. 4 players: 129 turns, 1921 s, 12353 steps.
   5. 4 players: 0.13 s a step for turns 0–10; 0.16 for turns 70–80.
   6. Before the fix: 0.12 and 0.31.
   7. Steps per turn stayed about 100 in both 4-player runs.
   8. Log: `.cache/e2e-games-19.138.log` (not in git).
7. Owner notes (2026-11-16)
   1. Owner marks 19.138 solved.

### [x] 19.139 Animation clash: cards ordered by a look, then revealed

1. Goal: a card dealt in a choice may be revealed in the next update.
2. Report (20.21 subagent, 2026-11-09)
   1. `make e2e-games` after 20.21, 2 players, seed 39108.
   2. Ann's page logged four clashes; the game itself finished.
   3. "animation clash: reveal shows shop_upgrade after choice-deal".
   4. The same for `xl_floor`, `ring_of_flies` and `stoney`.
   5. Evidence: `.cache/e2e-evidence/20.21-games/` (not in git).
3. Cause (the record, steps 1284–1294)
   1. Ann plays Ansuz: she orders the top 4 monster cards (step 1288).
   2. The order window deals them: `choice-deal` claims `show` (20.18).
   3. Void then puts a monster into discard (step 1290).
   4. The top monster card is revealed into the slot: `reveal` claims `show`.
   5. Shop Upgrade and XL Floor reveal more cards in the next updates.
   6. A `show` clashes in the same or the next beat (19.4).
   7. The deal is a look inside a window, from the deck, by one player.
   8. The reveal is a later public event: a legal second showing.
   9. The playback was right; the clash rule was wrong.
4. Tasks:
   1. [x] A deal's claim clashes in its own beat only.
   2. [x] Vitest: a reveal one beat after a deal, no clash.
   3. [x] Same beat, or a reveal before a deal: a clash as before.
   4. [x] ADR 012 and Animations.md: the `show` rule.
5. Fix (2026-11-09)
   1. `reach` in `animations.ts` takes the older claim's animation.
   2. A `choice-deal` claim reaches 0 beats back; other `show`s 1.
   3. ADR 012 2.8 and 2.9 added; Animations.md `show` row.

### [ ] 19.140 e2e: the 1200-sounds test times out, webkit

1. Goal: `sounds.spec.ts` "1200 sounds at once" passes every run.
2. Report (20.21 subagent, 2026-11-09)
   1. Seen in the 19.139 gate: webkit, "Test timeout of 30000ms exceeded".
   2. The page's evaluate never ended: 60 rounds of 90 ms, 5.4 s at least.
   3. Alone, `--repeat-each 5 --workers 1`: 6.0 s, 5.9 s, 13.5 s, then two time-outs.
   4. Each run in one worker takes longer than the one before.
   5. Chromium passes; it passed in the two 20.21 gates before.
   6. Evidence: `.cache/e2e-evidence/20.21-gate3/`, `20.21-sounds/` (not in git).
3. Cause
   1. Not found.
   2. Not 20.21: the test runs on the lobby page; `sounds.ts` is unchanged.
   3. Guess: WebKit frees a media player late, so later runs stall.
   4. Left for a later look, with the owner.

### [x] 19.141 Animation clash: a look deals another copy of a card just played

1. Goal: a choice may deal a copy of a card another player just played.
2. Report (20.21 subagent, 2026-11-09)
   1. `make e2e-games` after 19.139, 3 players, seed 714953.
   2. Bob's page: "animation clash: choice-deal shows bomb after played".
   3. Evidence: `.cache/e2e-evidence/20.21-games-final/` (not in git).
3. Cause (the record, steps 2962–2981)
   1. Ann plays Bomb! (object 797): Bob's page shows it large, `played`.
   2. Bob then orders the top 5 loot cards (step 2981), one is object 798.
   3. Object 798 is another Bomb!: the deal claims `show` of `bomb`.
   4. `played` carries its object since 19.136; a deal carries none.
   5. So two copies look like one card to the claim.
   6. The playback was right; the claim lacked the object.
4. Tasks:
   1. [x] A deal's cards carry their objects into the claim, when known.
   2. [x] Vitest: a deal of another copy after `played`, no clash.
   3. [x] ADR 012 and Animations.md.
5. Fix (2026-11-09)
   1. Each dealt card has `data-object`: the option's, an order's or a discard's card id.
   2. `claimDeal` passes it to `claim`; known, different objects never clash.
   3. A deal without an object: as before.
   4. ADR 012 2.10 added; Animations.md `show` row.

### [x] 19.142 The first-player roll shows while Eden picks her item

1. Goal: the roll list shows only after every start-of-game choice (UC-26 6a.2).
2. Report (20.22 research subagent, 2026-11-09)
   1. Seen in a 20.22 "before" screenshot, 2 players, Isaac and Eden.
   2. Ann's panel: "First player roll", "Ann throwing…", while Bo picks.
   3. Screenshot: `.cache/screenshots/20.22/before/02-eden-pick-waiting.png`.
3. Cause (the code)
   1. `NewGame` queues Eden's `ActChooseStartingItem`.
   2. Then `chooseFirstPlayer` sets `g.FirstRoll` at once.
   3. The view sends `first_roll` during her choice.
   4. The panel draws it; the first unrolled seat reads "throwing…".
   5. The throw prompt itself waits; only the view is early.
4. Tasks:
   1. [x] Fix waits for the owner's 20.22 picks (ADR 027 "Start of game" 16.6).
   2. [x] The roll starts after the start-of-game choices.
   3. [x] Before turn 1 the client keys on the turn number, not the roll.
   4. [x] Go and Vitest tests; UC-26 6a.
5. Fix (2026-11-09)
   1. `NewGame` queues `ActChooseFirstPlayer` after the start-of-game choices.
   2. So `FirstRoll` is set, and sent, only when they are made.
   3. Cain's start waits for them too (R-SETUP-09).
   4. A game without such choices starts as before.
   5. Engine 0.5.2; `startVersion`: older records cannot replay.
   6. Client: `beforeStart` in `stack.ts`: turn 0 or a roll.
   7. The badge reads "Before turn 1 · Start of game" during the choices.
   8. Tests: `TestEden`, `TestEdenBeforeCain`; Vitest `beforeStart`.
6. Owner notes (2026-11-16)
   1. Owner marks 19.142 solved.

### [x] 19.143 Fuzz: a nested question asks again after a load

1. Goal: a game loaded during a nested question goes on as before the save.
2. Report (20.22 subagent, 2026-11-09)
   1. `go test -fuzz=FuzzSets -fuzztime=90s ./cards/` in `pkg/rules_engine`.
   2. "redo from step 70: step 0: replay: state differs from the record".
   3. Fails the same on `bfc74cd`, before any 20.22 change.
   4. Evidence: `.cache/fuzz-evidence/19.143/` (not in git).
   5. Input: `55bb281b0c9ed398`; states after step 71, played and loaded.
3. Cause (the states)
   1. Gimpy's answer "Loot 1, then discard" runs a nested question.
   2. The game is saved while that nested question waits.
   3. `Asking.Key` finds a nested effect only while the game runs.
   4. After a load `Effect` is the fallback: the top-level effect.
   5. So the same answer asks Gimpy's first question again.
   6. Undo (ADR 020) and a server restart load such a state too.
4. Tasks:
   1. [x] A nested effect that survives a load: fixed by save and replay instead (19.177).
   2. [x] Go test: save and load inside Gimpy's discard question.
   3. [x] The fuzz input as a corpus file once it passes.
5. Seen again as 19.177 (22.3, 2026-11-16); findings there.
6. Fix (2026-11-16): the 19.177 fix; details there.
   1. Test: `TestGimpySaveAtDiscard` (fsp2); it looted again before.
   2. Corpus: `cards/testdata/fuzz/FuzzSets/55bb281b0c9ed398`.
7. Owner notes (2026-11-17)
   1. Owner marks 19.143 solved.

### [x] 19.144 Soul of Envy goes on the stack again for the player who gains it

1. Goal: a gained bonus soul's own abilities stop (R-CARD-23).
2. Report (owner, 2026-11-09)
   1. Play test; record `2026-11-04-174011-g1_Hitokiri-Battosai_jеня_soul_of_envy_bug.fsrec`.
   2. Soul of Envy's effect played twice.
   3. The player who gained it reached the same 3 souls.
3. Cause (the record and the code)
   1. Step 991: seat 0 gains a 3rd soul; Soul of Envy triggers.
   2. Step 994: seat 1 gains it as a new object, now 3 souls.
   3. Step 996: that new object's ability triggers again.
   4. Seat 0 is asked again; the answer only adds a counter.
   5. `collectTriggers` checks a gained soul's own "gains this soul".
   6. That check is for Mom's Heart; it ran for bonus souls too.
   7. The first-time counter stays on the old object; the new one has none.
4. Tasks:
   1. [x] A gained bonus soul's abilities do not trigger.
   2. [x] Go test: the player who gains Soul of Envy reaches 3 souls.
5. Fix (2026-11-09)
   1. `collectTriggers` skips a gained bonus soul's own check.
   2. Mom's Heart and other monster souls still trigger on their gain.
   3. Engine stays 0.5.2: not released yet (as 20.22).
   4. Test: `TestSoulOfEnvyOnce`; it asked twice before the fix.
6. Owner notes (2026-11-09)
   1. Owner marks 19.144 solved.

### [x] 19.145 Holy Mom's Eye offers passive items to recharge

1. Goal: "you may recharge an item" offers only spent items with a ↷ ability.
2. Report (owner, 2026-11-09)
   1. Holy Mom's Eye asks to recharge passive items.
   2. 19.95 fixed this for other recharge cards.
3. Cause
   1. 19.95 filtered only `TargetItem` cards (Lil Battery, Battery Bum, The Battery).
   2. `cardkit.RechargeAnItem` asks on resolution from `AllItems`.
   3. `AllItems` takes every item: passive, paid, and already charged.
   4. Same helper: Charged Baby, The Habit, Charged Penny, AAA Battery, The Left Hand.
4. Tasks:
   1. [x] `RechargeAnItem` offers only spent items with a ↷ ability.
   2. [x] Go test: Holy Mom's Eye offers no passive or charged item.
   3. [x] Go test: one more card on the same helper.
5. Fix (2026-11-09)
   1. `cardkit.SpentActiveItems`: uncharged items with `CardDef.Tap`.
   2. `RechargeAnItem` asks from it; all six cards get the fix.
   3. Tests `TestHolyMomsEyeOffersOnlySpentActiveItems`, `TestChargedBabyOffersOnlySpentActiveItems`.
   4. Both failed before the fix.
   5. Engine stays 0.5.2: not released yet (as 19.144).
   6. No screen change: no screenshots.
6. Result (2026-11-09)
   1. `make lint` and `make test` pass (exit 0).
7. Owner notes (2026-11-09)
   1. Owner marks 19.145 solved.

### [x] 19.146 Recharge and deactivate pickers use different item rules

1. Goal: one rule for every card that picks an item to recharge or deactivate.
   1. Recharge offers only deactivated items with a ↷ ability.
   2. Deactivate offers only charged items with a ↷ ability.
2. Report (owner, 2026-11-09)
   1. 19.145 fixed only `RechargeAnItem`; other cards kept their own rule.
   2. The owner wants the agreed rule game-wide.
3. Cause (every one-item picker, all sets)
   1. Lil Battery, Battery Bum, The Battery: `ActiveItem`, ↷ only; charged items offered.
   2. Charmed Dip (r), 9 Volt (g2), Car Battery (r): spent only; no ↷ check.
   3. Hourglass (fsp2): own `chargedItems`, already right.
   4. Each card set had its own copy of the rule.
   5. "Recharge each item" effects ask nothing; out of scope.
4. Tasks:
   1. [x] Engine: `Rechargeable` and `Deactivatable`, the one rule.
   2. [x] Engine: target filter `RechargeableItem` replaces `ActiveItem`.
   3. [x] Every picker above uses them.
   4. [x] Go tests: each picker leaves out passive and wrong-state items.
5. Fix (2026-11-09)
   1. `ability.go`: `Rechargeable`, `Deactivatable`, `RechargeableItem`.
   2. `cardkit`: `RechargeableItems`, `DeactivatableItems` replace per-set copies.
   3. Removed: r `deactivatedItems`, g2 `yourDeactivated`, fsp2 `chargedItems`.
   4. Car Battery's own list uses `engine.Rechargeable`.
   5. Lil Battery with no spent ↷ item has no target (R-ABIL-06).
   6. Battery Bum then refuses too: no 4¢ spent on a charged item.
   7. Tests (new): `TestLilBatteryNeedsASpentItem`, `TestCharmedDipOffersOnlyRechargeableItems`.
   8. Tests (new): `Test9VoltOffersOnlyRechargeableItems`, `TestCarBatteryOffersOnlyRechargeableItems`.
   9. Tests (extended): Lil Battery, Battery Bum, The Battery, Hourglass.
   10. Each old rule, put back, fails at least one test.
   11. `enginetest.UntilChoose`: shared by the new tests.
   12. CLAUDE.md 5.24: fix game-wide, never one card.
   13. Wiki: `Effect-blocks.md` names the new filter.
   14. Engine stays 0.5.2: not released yet (as 19.144).
   15. No screen change: no screenshots.
6. Result (2026-11-09)
   1. `make lint` and `make test` pass (exit 0).
7. Owner notes (2026-11-09)
   1. Owner marks 19.146 solved.

### [x] 19.147 The board never shows if a looked-at card went to the top or the bottom

1. Goal: everyone sees on the board where a looked-at top card went.
2. Report (owner, 2026-11-09)
   1. Cain's Eye and similar effects.
   2. Nothing on the board shows top or bottom.
   3. Only the text log tells what happened.
3. Cause (the code)
   1. `KeepOrBottom` emits `top_choice` (19.90); the client draws only a history line.
   2. `LookMayBottom` asks with `Subject`, no `Looks`: others see no look either.
   3. Same helper: Cain's Eye, Golden Horseshoe, Purple Heart.
   4. Sack Head and XII. The Hanged Man call `DeckToBottom` directly.
   5. So they emit no `top_choice`; even the log is silent.
   6. Look-5 cards (The Moon, The Emperor, The Hermit): others' backs sink into the deck.
   7. Nothing shows that 4 of them went to the bottom.
4. Ruling basis
   1. At a real table the move is seen; the face is not (as 19.90).
5. Tasks:
   1. [x] Owner's picks: card motion and a tag; look-5 cards too.
   2. [x] Engine: Sack Head and XII. The Hanged Man use `KeepOrBottom`.
   3. [x] Engine: one-card looks show others the look (`Question.Peek`).
   4. [x] Engine: `ToBottomRandom` emits a public `deck_bottom`.
   5. [x] Client: the `tuck` effect; the chooser's rest slide under.
   6. [x] Go, Vitest and e2e tests.
   7. [x] Docs: ADR 027, ADR 020, UC-18, wiki.
6. Fix (2026-11-09)
   1. Every helper that moves a looked-at deck card to the bottom checked.
   2. `KeepOrBottom`: Cain's Eye, Golden Horseshoe, Purple Heart (`LookMayBottom`).
   3. `KeepOrBottom` now also: Sack Head, XII. The Hanged Man.
   4. `ToBottomRandom`: The Moon, The Emperor, The Hermit, Eden's start.
   5. Also Bobby Bomb, Mom's Bottle of Pills, Ouija Board, Black Candle.
   6. Flush moves slot cards: each has its `moved_to_deck`; no `deck_bottom`.
   7. `DeckToBottom` left only in fsp2 `revealTwoBosses`: a set-aside, not a choice.
   8. Hanged Man's questions now show the card (`Subject`).
   9. Event kind `deck_bottom`: public, no barrier (ADR 020 4.25).
   10. Client: `tuck` effect (`Tuck.tsx`, `tuck.ts`); `flyBack` takes `under`.
   11. Tag keys: `effect.tuck_top`, `effect.tuck_bottom`, `effect.tuck_bottom_n`.
   12. Go: `TestSackHeadTellsEveryoneTheChoice`, `TestXIITheHangedManTellsEveryoneTheChoice`.
   13. Go: `TestXVIIITheMoonTellsEveryoneTheBottom`; Cain's Eye and Flush extended.
   14. Vitest: `tuck.test.ts`; `effectsFor` top_choice and deck_bottom.
   15. e2e: two 19.147 tests in `choice.spec.ts`.
   16. Engine stays 0.5.2: not released yet (as 19.144).
   17. Screenshots: `.cache/screenshots/19.147/before/` and `after/`.
7. Result (2026-11-09)
   1. `make lint`, `make test` and `make frontend e2e` pass (exit 0).
8. Owner notes (2026-11-09)
   1. Owner marks 19.147 solved.

### [x] 19.148 A game waiting for players on a server closes after about a minute

1. Goal: a host's table waits on a server as long as the host does.
2. Report (owner, 2026-11-09)
   1. Host creates a game on a server and waits for players.
   2. After about 1 minute the game closes by itself.
3. Cause (the code)
   1. The server's own empty-table limit is 30 min; not this.
   2. In the lobby nothing goes over the socket: no pings, no messages.
   3. A proxy drops an idle WebSocket (nginx: 60 s by default).
   4. Off the game screen a closed socket goes back to Join; no retry.
   5. The server frees the host's seat; an empty table is deleted.
   6. In a game, presence and the retry hide the same drop.
4. Tasks:
   1. [x] Server: a WebSocket ping every 30 s on every connection.
   2. [x] Go test: an idle connection gets pings.
   3. [x] Docs: ADR 017, wiki Server.
5. Fix (2026-11-09)
   1. `ws.go`: the writer goroutine pings every `pingEvery` (30 s).
   2. The ping takes the write lock `wmu`, as pongs and batches do.
   3. Write deadline `writeWait`; the ticker stops when the connection closes.
   4. A failed ping closes the connection, as a failed write does.
   5. No read deadline: a client that never answers is not dropped.
   6. `pingEvery` is a package var, read once per connection; tests shorten it.
   7. Browsers and gorilla clients answer pings on their own.
   8. Go: `TestIdleConnectionGetsPings` in `ws_frame_test.go`.
   9. Docs: ADR 017 Decision 7 and Positive 4; wiki Server (Conn).
6. Result (2026-11-09)
   1. `make lint` and `make test` pass (exit 0).
   2. No frontend change; `make frontend e2e` not needed.
7. Owner notes (2026-11-09)
   1. Owner marks 19.148 solved.

### [x] 19.149 LAN Join shows the host's game list instead of joining

1. Goal: Join on the LAN screen sits the player at the host's game.
2. Report (owner, 2026-11-09)
   1. LAN Join opens the Games list with one game.
   2. The player must press Join again.
   3. A LAN host has only one game at a time.
3. Cause (the code)
   1. LAN rows call `joinServer`: it only connects.
   2. The server then sends `games`; `GameList` shows it.
   3. The LAN row already knows the game id from the probe.
4. Tasks:
   1. [x] Client: LAN Join connects and sends `join` for that game.
   2. [x] A locked game: a password field in the LAN row.
   3. [x] A typed address: join its one open game.
   4. [x] A failed join: back to the LAN screen with the error.
   5. [x] Vitest and e2e tests.
   6. [x] Docs: use case, wiki.
5. Decisions (2026-11-09)
   1. A LAN row's Join sends `join` with the probe's game id after `hello`.
   2. A locked row shows a password field, as `GameList` does.
   3. Rejoin keeps its token path; no `join` is sent.
   4. A typed address: when `games` comes, join its one game if open.
   5. Otherwise (none, several, started) the Games list shows, as now.
   6. A failed auto-join: disconnect; the LAN screen shows the error.
   7. The host's own path (Host, saved games) does not change.
   8. Online (`path` not `lan`) does not change.
   9. Screenshots: LAN screen with a locked row, before and after.
6. Fix (2026-11-09)
   1. `LanRow` carries the probe's `game`, `host` and `locked`.
   2. `joinServer` takes `join: { game, password }`; kept in `store.autoJoin`.
   3. `autoJoinStep` (`lobby.ts`) sends `join` when `games` comes.
   4. A rejoined seat gets no `games`: no `join`; Rejoin passes none.
   5. A typed address passes game `''`: `oneOpenGame` picks it.
   6. `oneOpenGame` also skips a locked game: no password to send (own call).
   7. Any `error` before the seat: `disconnect`, LAN screen with the reason.
   8. While `autoJoin` is set, `JoinScreen` keeps the LAN screen.
   9. Back or Esc meanwhile leaves the server (`quit`).
   10. A locked row: the `GameList` password field and its labels; no new text.
   11. Host, saved games and Online never set `autoJoin`.
   12. Vitest: `oneOpenGame`, `autoJoinStep`; store sends, fails, plain list.
   13. e2e: LAN Join lands at the table; locked row, wrong then right password.
   14. e2e: a typed address joins the one open game (`onlyGames` filter).
   15. The typed-address test of 15.97 sees no games, so the list shows.
   16. Docs: UC-17 steps 5–6, 3e, new 5a and 3i; wiki Client, First-start, Internal-builds.
   17. Screenshots: `.cache/screenshots/19.149/before/` and `after/`.
   18. A row with no game id (the fake LAN's default) joins as a typed address.
   19. So the N-13 e2e test now gives the fake LAN the host's real id.
7. Result (2026-11-09)
   1. `make lint` and `make frontend e2e` pass (exit 0).
8. Owner notes (2026-11-09)
   1. Owner marks 19.149 solved.

### [x] 19.150 Charged Baby can't recharge a spent Golden Trinket

1. Goal: an item with a gained ↷ ability counts as a ↷ item.
2. Report (owner, 2026-11-09)
   1. Play test; record `2026-11-09-192706-g2_Hitokiri-Battosai_jеня_charged_baby_bug.fsrec`.
   2. Golden Trinket copied Host Hat (gold counter) and used its ↷.
   3. A roll of 2: Charged Baby offered no item to recharge.
3. Cause
   1. Record steps 452–470: Host Hat gets gold; the trinket's ↷ spent.
   2. Step 470: Charged Baby's question has no item.
   3. `Rechargeable` and `Deactivatable` (19.146) read `CardDef.Tap` of the card only.
   4. Golden Trinket and Glitch gain ↷ through `facesOf`; it misses them.
   5. Same check: death penalty deactivate (`ActDeactivateTaps`).
   6. Same check: Curse of Impulse.
4. Tasks:
   1. [x] Engine: one `HasTap` rule over every face of an object.
   2. [x] `Rechargeable`, `Deactivatable`, death penalty, Curse of Impulse use it.
   3. [x] Go tests: Charged Baby with Golden Trinket; Glitch; death penalty.
5. Fix (2026-11-10)
   1. `Game.HasTap`: any face (`facesOf`) with `CardDef.Tap`.
   2. Faces: own card, Glitch's gained card, Golden Trinket's gold items.
   3. Placebo has its own `Tap`; it needs no change.
   4. Every `CardDef.Tap` read now goes through `HasTap`.
   5. So all `RechargeableItem` pickers get the fix (19.146 list).
   6. Tests in `cards/r/gained_tap_test.go`, four new.
   7. Charged Baby, Glitch, death penalty, Curse of Impulse.
   8. Each fails on its own check with the old rule put back.
   9. Wiki: `Effect-blocks.md` names `HasTap`.
   10. No screen change: no screenshots.
   11. Engine 0.5.3: 0.5.2 shipped in app 0.4.0 with the old rule.
   12. No replay cutoff: only games with a copied ↷ recharged or deactivated differ.
   13. CHANGELOG: Unreleased.
6. Result (2026-11-10)
   1. `make lint test` passes (exit 0).
7. Owner notes (2026-11-10)
   1. Owner marks 19.150 solved.

### [x] 19.151 Pride: the attack die is thrown before Pride's ability resolves

1. Goal: "when an attack is declared on this" resolves before the first attack roll.
2. Report (owner, 2026-11-10)
   1. Play test; record `2026-11-09-192706-g2_Hitokiri-Battosai_jеня_charged_baby_bug.fsrec`.
   2. Attack on Pride: the die was thrown before Pride's effect resolved.
   3. The owner expects: Pride's effect first, then the roll.
3. Cause (the record and the code)
   1. Step 456: target Pride; the attack roll goes on the stack, Pride's trigger above it.
   2. Step 457: the attacker throws the die (2).
   3. Steps 459–462: Pride resolves; seat 1 discards 2 loot.
   4. Step 464: the roll resolves.
   5. `startAttack` emits `attack_target`, then pushes the first roll at once.
   6. 19.105 only placed the trigger before the throw; 19.113 called this order right.
4. Ruling basis
   1. S-OFF: target triggers come with the declaration; then the attack starts.
   2. S-RED: "when an attack is declared on this" enters the stack; then combat starts.
   3. S-YUG (purchase): a trigger on the target passes priority; the purchase finishes after it.
   4. No official ruling names the moment of the first roll: Community.
5. Same trigger, all sets (one fix in `startAttack`)
   1. b2: Pride.
   2. r: Rag Mega, Gus, Sisters Vis, Dogma, The Harbingers (flipped side).
   3. r: Angelic Intervention (deck attack), Battle Royale.
   4. Not affected: Mom's Eye Shadow (a static); `attack_declared` cards (before the target).
6. Tasks:
   1. [x] Engine: triggers of the target pick resolve before the first attack roll.
   2. [x] No such trigger: the roll comes at once, as now.
   3. [x] Go tests: Pride, Rag Mega, Angelic Intervention.
   4. [x] e2e: the 19.113 Pride test checks the new order.
   5. [x] e2e: Undo tests that expect the target pick ban the cards that ask.
   6. [x] Docs: rule R-ATK-25, Q-29, UC-13, wiki Frontend-tests.
7. Fix (2026-11-10)
   1. `startAttack`: with triggers pending after `attack_target`, it opens a window.
   2. They go on the stack and resolve; then `continueAttack` puts the first roll.
   3. No trigger: the first roll comes at once, as before.
   4. One place for every card in 5; no per-card change.
   5. A cancel (Angelic Intervention) or a death now comes before any roll.
   6. Helpers (Gus, Sisters Vis) join as before: they roll after the first roll.
   7. Go: `TestPrideResolvesBeforeTheAttackRoll`, `TestAttackWithNoTargetTriggerRollsAtOnce` (b2).
   8. Go: `TestRagMegaResolvesBeforeTheAttackRoll`, `TestDogmaResolvesBeforeTheAttackRoll` (r).
   9. Go: `TestAngelicInterventionCancelsBeforeAnyRoll` (r).
   10. The four order tests failed before the fix.
   11. `enginetest`: `FirstAttackRoll`, `ResolvedAt`.
   12. e2e: the 19.113 test now wants only the attack roll on the stack.
   13. e2e: Godmode and Soft vote Undo tests ban Pride: its discard is the latest move.
   14. e2e: `prompt.spec.ts` drops its Pride ban; its reason is gone.
   15. Rule R-ATK-25; Q-29 (Community); UC-13 5n; wiki Frontend-tests.
   16. Engine stays 0.5.3: not released yet (as 19.150).
   17. No replay cutoff: only games with such an attack differ (as 19.150).
   18. No screen change beyond the order: no screenshots.
8. Owner notes (2026-11-16)
   1. Owner marks 19.151 solved.

### [x] 19.152 e2e: Requiem attack and room tests stall on webkit

1. Goal: `attack-targets.spec.ts` and `rooms.spec.ts` pass in full webkit runs.
2. Report (main agent, 2026-11-10)
   1. Found by the 14.21 agent's `make e2e` gates; webkit only.
   2. Run 1: "Punching Bag can be attacked", "a helper's extra attack roll".
   3. Run 2: "a room on the table".
   4. Error: "the game never settled", or the test timeout.
   5. Each failed test passed when run alone.
   6. Repeat: both specs, webkit, 5 workers, 5 repeats: 1 of 20 failed.
   7. That one: the helper's roll test; turn 1, Attack disabled.
   8. The page waited for Ed after Sibling Rivalry resolved.
   9. The tests are from 14.13 and 14.14, before the challenge work.
   10. 14.20's full run (before 14.21) passed; unknown if by luck.
   11. Evidence: `.cache/e2e-evidence/19.152-run1` – `run3` (not in git).
3. Tasks:
   1. [x] Find the cause from the evidence; compare with the commit before 14.21.
   2. [x] Fix the app, the engine or the test; no ban without a reason (CLAUDE.md 5.16).
   3. [x] Check: both specs, webkit, 5 workers, 10 repeats, all pass.
4. Cause (page snapshots, records, a settle log in run 4)
   1. Three causes, all in the tests; the app and engine were right.
   2. Helper test: its wait after Sibling Rivalry held too early.
   3. It asked: stack empty, the game waits for the active player.
   4. That is also true before the play lands.
   5. Run 4's log: that settle ended at once, with no move.
   6. Then the Attack click came while Sibling Rivalry went on the stack.
   7. Attack stayed disabled; the click waited until the test timeout.
   8. Snapshots of runs 1, 3, 4: Sibling Rivalry on the stack, Attack disabled.
   9. Punching Bag (runs 1, 4): Cursed Mom's Hand was in a monster slot.
   10. Its curse: the active player rolls a 6, the turn ends at once.
   11. Di rolled 6 on the bag; the hit never landed; turn 2 began.
   12. The test waited for damage that could not come.
   13. The Siren and helper tests have the same risk: a 6 ends the attack.
   14. Rooms (run 2): the first room was Blood Lust (record g149).
   15. It forces two attacks a turn; End turn stays off until then.
   16. `activePage` played fights for five turns; settle ran out.
   17. Blind Rage forces a deck attack the same way.
   18. Run 4 also: `--repeat-each` runs repeats of one test at once.
   19. Their saves had the same names; Continue found two games.
   20. 14.21 was not involved: no cause touches its code.
   21. Cursed Mom's Hand, the rooms and the wait predate it.
   22. So no worktree of `1a67512` was needed.
5. Fix (2026-11-10)
   1. Helper test: the wait wants Sibling Rivalry spent and resolved.
   2. Also the action step (priority, empty stack) and a ready page.
   3. `attack-targets.spec.ts` bans Cursed Mom's Hand, with the reason.
   4. `rooms.spec.ts` bans Blood Lust and Blind Rage, with the reason.
   5. `repeatNames` (`game.ts`): names get the repeat index after the first.
   6. Both specs use it; a repeat finds its own save.
   7. Wiki Frontend-tests: `repeatNames`.
   8. No app or engine change; no screen change, no screenshots.
   9. Evidence: `.cache/e2e-evidence/19.152-run1` – `run4` (not in git).
6. Checks (2026-11-10)
   1. Before: both specs, webkit, 5 workers, 10 repeats: 12 of 40 failed (run 4).
   2. After: the same run, 40 of 40 passed.
   3. `make lint test frontend e2e` pass (exit 0); e2e 522 passed, 6 skipped.

### [x] 19.153 e2e: a card zoom shows while the aiming pointer moves

1. Goal: `arrow.spec.ts:62` passes in full runs.
2. Report (14.24 agent, 2026-11-11)
   1. `make e2e` run 1 of 14.24, chromium; 525 passed, this one failed.
   2. Line 123: a card zoom showed while the pointer was moving.
   3. The spec passed 3 times in a row alone; run 2 passed in full.
   4. Unrelated to the host screen change.
   5. Evidence: `.cache/e2e-evidence/14.24-run1` (not in git).
3. Tasks:
   1. Find the cause from the evidence; fix the app or the test.
   2. Check: the spec, both browsers, 5 workers, 10 repeats, all pass.
4. Seen again (25.2, 2026-11-18)
   1. `make e2e`, chromium; 633 passed, this one failed.
   2. Line 112: `march.starts` was 2, not 1; the march started twice.
   3. Unrelated to 25.2: no table change.
   4. Evidence: `.cache/e2e-evidence-25.2` (not in git).
   5. Rerun: the spec, 5 separate runs, both browsers: 30 of 30 passed.
   6. `--repeat-each` fails here on its own: repeats save games with one name.
      1. "Continue" then matches two rows (strict mode); 19.152 fixed this elsewhere.
5. Seen again (30.4, 2026-12-21)
   1. `mise run e2e`, chromium; 766 passed, 2 failed, this one of them.
   2. Line 112: `march.starts` was 2, not 1, as in 25.2.
   3. Unrelated to 30.4: a menu and tutorial entry change.
   4. Evidence: `.cache/e2e-evidence/30.4-run1/` (not in git).
6. Seen again (30.7, 2026-12-22)
   1. `mise run e2e`, chromium; 771 passed, 1 failed: this one.
   2. Line 112: `march.starts` was 2, not 1.
   3. Unrelated: the change moves only the tutorial bubble.
   4. Evidence: `.cache/e2e-evidence/30.7-bubble/` (not in git).
   5. Third time seen: worth a look at what starts the march twice.
7. Seen again (40.3, 2026-12-29): `mise run e2e`, chromium; 990 passed, this one failed on `march.starts`.
8. Cause (2026-12-29): the test; the dashes march in step.
   1. Every dash gets one start time, but Chromium gives it back rounded in two ways.
   2. Logged: 2931.03 and 2931.0299999999997. In 2 of 8 Chromium runs, none of 8 WebKit runs.
   3. So load has no part in it.
   4. The zoom of 2.2 was another cause, a sleep that ran late; fixed in 37.11.
9. Fix: the start times are compared to 1 ms.
   1. Planted: each dash starts when it is made; the test fails.

### [x] 19.154 e2e: Krampus win test misses when Delirium is dealt

1. Goal: `challenge-table.spec.ts:301` passes on every deal.
2. Report (14.26 agent, 2026-11-11)
   1. `make e2e` run 1 of 14.26, webkit; 533 passed, this one failed.
   2. "Challenge won!" never showed after 6 turns of attacks.
   3. Chromium passed the same test in the same run.
   4. Evidence: `.cache/e2e-evidence/14.26-run1` (not in git).
3. Cause (found in the evidence and a repro)
   1. The failed table had Delirium in a monster slot.
   2. Delirium: other monsters +1 evasion; Stoney: monsters +1 evasion.
   3. Krampus is a monster (R-CHAL-03), so its 4+ became 5+.
   4. The test gives +3 to the next attack roll: a 1 makes 4, a miss.
   5. Damage heals at the end of the turn; 1 damage a hit can't win in 6 turns.
   6. Repro: Eve and Blue Baby, 4 runs; one deal had Delirium (Krampus DC 5).
   7. The engine is right; the test assumed a plain evasion.
4. Tasks:
   1. The test bans `statMonsters` (14.10), with the reason.
   2. Check: the spec, both browsers, 5 workers, 10 repeats, all pass.
5. Fix (2026-11-11)
   1. The win test bans `statMonsters` (Delirium, Stoney), with the reason.
   2. Only these two change a monster's stats when dealt (14.10).
   3. No app or engine change; no screen change, no screenshots.
6. Checks (2026-11-11)
   1. The test, webkit and chromium, 5 workers, 10 repeats: 20 of 20 passed.

### [ ] 19.155 e2e: a save edit puts a second copy of a monster on the table

1. Goal: `attack-targets.spec.ts:193` passes whatever the deal.
2. Report (14.34 agent, 2026-11-11)
   1. First `make e2e` run of 14.34, chromium.
   2. The deal had Fatty in monster slot 2; the save edit made slot 1 Fatty too.
   3. The locator for "Fatty" then matched two cards.
   4. Evidence: `.cache/e2e-evidence/14.34-run1/` (not in git).
3. Cause (from the agent's reading)
   1. `giveIn` in `e2e/tests/saves.ts` sets a slot's card.
   2. It never checks the other slots for the same card.
4. Tasks:
   1. Make the edit leave no second copy, or the test pick its slot by place.
   2. Search other specs that name a monster set by a save edit.
   3. Check: the spec, both browsers, 5 workers, 10 repeats.

### [ ] 19.156 e2e: Blood Donation kills the active player in `rooms.spec.ts`

1. Goal: `rooms.spec.ts:72` passes whatever the deal.
2. Report (14.36 `make e2e`, 2026-11-11)
   1. Webkit; timed out after 120 s.
   2. The save edit made Ivo Isaac; Ivo kept the dealt eternal Sumptorium.
   3. After Blood Donation's 1 HP, Isaac showed 0 health.
   4. "Ivo dies" waited on the stack; the test never got its 3¢.
   5. Rerun, webkit, 3 repeats: 3 of 3 passed; so the deal matters.
   6. Evidence: `.cache/e2e-evidence/14.36-run1/` (not in git).
   7. Again in the 19.157 full run, both browsers; evidence `.cache/e2e-evidence/19.157-full1/`.
   8. Again in the 19.197 check (2026-11-17, Chromium, the specs that use `turn.ts`, 5 workers): timed out after 120 s on turn 1.
      1. Record `g141_Ivo_Jun`: Jacob & Esau and Bethany; before the save, a dealt Laser Eye's trigger damaged a player.
      2. After the save, Blood Donation resolved and paid its cents; the test never went on.
      3. Evidence: `.cache/e2e-evidence/19.160-specs/` (not in git); not rerun.
   9. Again in the 30.3 gate (2026-12-21, full `make e2e`, WebKit): see 19.276.
3. Cause: not found yet.
   1. `giveRoom` swaps the character, not the eternal or other cards.
   2. Something dealt took Isaac below 2 HP before the room.
   3. Find that card; ban it with a reason, or fix it if it is a bug.
4. Tasks:
   1. Read the saved match record for the deal.
   2. Check other specs that use Blood Donation the same way.
   3. Check: the spec, both browsers, 5 workers, 10 repeats.

### [x] 19.157 Trick: a monster that gains a revealed monster's abilities shows no copy mark

1. Goal: a monster that gained abilities shows a copy mark for every gained card.
2. Report (owner, 2026-11-11)
   1. Play test, challenge Trick or Treat.
   2. Trick's roll of 3–4: the attacked monster gains a revealed monster's abilities.
   3. The table never showed which monster's abilities it gained.
   4. Owner asks for a mark as on Modeling Clay and other copying items.
3. Cause (2026-11-11)
   1. `CardView.copy` is sent for monsters too (19.106).
   2. `Slot` in `Board.tsx` never passes it to `Card`; 19.106 drew the mark on players' cards only.
   3. Hard and Ultra Hard can gain 2 or 3 cards in one attack (Q-46).
   4. `CardView` carries the first gain only; the rest stay in `Object.MoreGained`.
   5. `docs/wiki/Client.md` says monsters show the mark; it was never true.
4. Tasks:
   1. Engine: `CardView.more_copies` lists the gains after the first.
   2. Test: a view of a monster with two gains names both; fails before the fix.
   3. Client: `Slot` passes the copies; `Card` draws one mark per copied card.
   4. The card's zoom names every copied card.
   5. e2e: a monster with gained abilities shows its marks.
   6. Search: every other place that draws a card in play without its copy.
5. Done when:
   1. The tests pass; `make lint` and `make test` pass.
   2. `make frontend e2e` passes.
   3. Before and after screenshots in `.cache/screenshots/19.157/`.
6. Result (2026-11-11)
   1. Engine: `CardView.MoreCopies` (`more_copies`) lists `MoreGained` after `Copy`.
   2. Server: the hand-written card encoder (`internal/protocol/encode_card.go`) sends it.
   3. A first e2e run showed one mark: the encoder dropped the new field.
   4. New test `TestSampleCardsSetEveryField`: the encoder's samples set every `CardView` field.
   5. Client: `copiesOf` in `table.ts`; `Card` takes `copies`, one `CopyBadge` each.
   6. The marks stack down the left edge (`--copy-place`, 30cqi apart).
   7. `Slot` in `Board.tsx` passes the copies: monster, boss, minion, shop and room slots.
   8. Players' cards pass every copy too (`PlayerArea.tsx`).
   9. Choice dialogs and pickers draw cards by ref only; no copy there, as before.
   10. New tests: `TestViewShowsEveryGainOfAMonster` (engine view); e2e in `copy.spec.ts`.
   11. The e2e failed before the fix: 0 marks.
   12. No rule change, so no engine version bump.
   13. Docs: UC-12 1ah, UC-42 step 14, `docs/wiki/Client.md`.
   14. Gates: `make lint`, `make test`, `make frontend` exit 0.
   15. `make e2e` exit 2: 545 passed, 3 failed, none in `copy.spec.ts`.
   16. `rooms.spec.ts:72`, both browsers: 19.156, still open.
   17. `rollback.spec.ts:211`, chromium: logged as 19.158.
   18. Both reran 3 times per browser: 12 of 12 passed.
   19. Evidence: `.cache/e2e-evidence/19.157-full1/` (not in git).
   20. Screenshots: `.cache/screenshots/19.157/before/` and `after/`.
7. Owner notes (2026-11-17)
   1. Owner marks 19.157 solved.

### [x] 19.158 e2e: Soft rollback test sees Undo instead of Ask to undo

1. Goal: `rollback.spec.ts:211` passes whatever the deal.
2. Report (19.157 `make e2e`, 2026-11-11)
   1. Chromium; the webkit run of the same test passed.
   2. Expected the button "Ask to undo"; it said "↶ Undo".
   3. Its title: "Undo: Pia discards 3 Cents!".
   4. Rerun, both browsers, 3 repeats: 6 of 6 passed; so the deal matters.
   5. Evidence: `.cache/e2e-evidence/19.157-full1/` (not in git).
3. Cause: not found yet.
   1. The last move was a discard, perhaps the author's own.
   2. Find which dealt card makes the move one that needs no vote.
4. Tasks:
   1. Read the saved match record for the deal.
   2. Check: the spec, both browsers, 5 workers, 10 repeats.
5. Fix (2026-11-16)
   1. Record cut short; the title "Pia discards 3 Cents!" matches 19.164's Pride discard.
   2. Pride's trigger (19.151) resolves before the throw; its discard is the latest move.
   3. These tests deal b2 only; Pride is the only b2 card with such a trigger (19.151 list).
   4. So one ban, `pride`, with the reason in a comment (14.10).
   5. Other Undo tests after an attack: Godmode and Soft vote already ban it (19.151).
   6. `two-sided.spec.ts` undoes a flip, not an attack: no change.
   7. Check: rollback tests, both browsers, 5 workers, 10 repeats: 40 of 40.
   8. Check: restart test, both browsers, 1 worker, 10 repeats: 20 of 20.
   9. The restart spec is serial with one server per browser; 5 workers clash on it.
   10. No engine bug: the game did what Pride says.
   11. Same test as 19.169: `rollback.spec.ts` "declined ask" bans Pride.
6. Owner notes (2026-11-16)
   1. Owner marks 19.158 solved.

### [ ] 19.159 e2e: hover mark stays after the mouse leaves, webkit

1. Goal: `aim.spec.ts:406` passes in the full run.
2. Report (18.24 `make e2e`, 2026-11-15)
   1. WebKit only; Chromium passed in the same run.
   2. Line 482: `data-presence="hover"` stays on The Dead Cat.
   3. The active player's mouse had moved to empty space.
   4. Alone, WebKit, 1 worker: 3 of 3 passed.
   5. Evidence: `.cache/e2e-evidence/18.24-full1/` (not in git).
3. Cause: not found yet.
   1. Perhaps the hover-off presence message is lost or late under load.
   2. `--repeat-each` reruns fail sooner: saved games "Hal, Ivy" pile up.
   3. That second failure is test setup: `.cache/e2e-evidence/18.24-aim-rerun/`.
4. Tasks:
   1. Find whether hover-off is sent, and when, under load.
   2. Check: the spec, webkit, 5 workers, 10 repeats.
5. Seen again (21.3 `make e2e`, 2026-11-16)
   1. WebKit, line 482, the same hover mark.
   2. Rerun, webkit, 5 workers, 3 repeats: 0 of 3 passed.
   3. All three: the "Hal, Ivy" saved games of 3.2, not line 482.
   4. Evidence: `.cache/e2e-evidence/21.3-full1/`, `21.3-rerun1/`.
   5. The change under test (21.3) only moved Go bindings.
6. Seen again (10.7 `make e2e` run 1, 2026-11-16)
   1. WebKit, line 482, the same hover mark.
   2. Rerun alone, webkit: passed.
   3. Evidence: `.cache/e2e-evidence/10.7/run1/` (not in git).
7. Seen again (18.29 `make e2e` run 1, 2026-11-19)
   1. WebKit, line 482, the same hover mark; 637 passed, 1 failed.
   2. The change under test (18.29) only adds a badge on characters.
   3. Evidence: `.cache/e2e-evidence/18.29-run1/` (not in git).

### [ ] 19.160 e2e: Ambush! as a Krampus minion ends the minions test

1. Goal: `challenge-table.spec.ts:253` passes in the full run.
2. Report (18.26 `make e2e`, 2026-11-15)
   1. Chromium only, timeout at 180 s; WebKit passed in the same run.
   2. The present at 0 brought minions; one draw was Ambush!.
   3. Ambush!'s attack killed the minion Wizoob at once.
   4. `settle` waits for `minions > 0`; the row was already empty.
   5. Rerun, the spec alone: passed.
   6. Evidence: `.cache/e2e-evidence/18.26-full1/` (not in git).
3. Cause: the deal (a monster-deck event among the minions).
   1. The game did what Ambush! says; no engine bug seen yet.
   2. Check that the engine's minion draw and Ambush! follow the rules.
4. Tasks:
   1. If the rules hold: ban Ambush! there, with the reason (14.10).
   2. Search for other events that attack or clear minions; ban only those needed.
   3. Check: the spec, both browsers, 5 workers, 10 repeats.
5. Seen again (21.3 `make e2e`, 2026-11-16)
   1. WebKit this time; timeout at 180 s; Chromium passed.
   2. Rerun, webkit, 5 workers, 3 repeats: 2 of 3 passed.
   3. The failed rerun: "the game never settled" at turn 3, no minions.
   4. Evidence: `.cache/e2e-evidence/21.3-full1/`, `21.3-rerun1/`.
   5. `21.3-full1/test-results/` holds stale files from 2026-11-15.
   6. Their `window.go.host` errors come from the 21.2 fake bridge run.
   7. The change under test (21.3) only moved Go bindings.
6. Seen again (10.7 `make e2e` run 2, 2026-11-16)
   1. Chromium; "Error: the game ended" at line 287.
   2. A new symptom: not a timeout in `settle`.
   3. Rerun alone, 3 repeats: 3 of 3 passed.
   4. Evidence: `.cache/e2e-evidence/10.7/run2/` (not in git).

### [ ] 19.161 e2e: two-click bomb test stalls after the attack, chromium

1. Goal: `aim.spec.ts:33` passes in the full run.
2. Report (21.2 `make e2e`, 2026-11-16)
   1. Chromium only; WebKit passed in the same run.
   2. Timeout at 120 s in `settle` (`turn.ts:57`, `uncovered`).
   3. The page showed "Turn 1 · Cid · Action" and "Cid is thinking".
   4. Rerun, the spec alone: passed.
   5. Evidence: `.cache/e2e-evidence/21.2-full2/` (not in git).
3. Cause: not found yet.
   1. Same test as 19.101 (WebKit, can't reproduce).
   2. The change under test (21.2) only moved Go bindings.
4. Tasks:
   1. Read the match record; find what `settle` waited for.
   2. Check: the spec, chromium, 5 workers, 10 repeats.

### [ ] 19.162 e2e: first-player roll never ends in the lobby test, chromium

1. Goal: `lobby.spec.ts:13` passes in the full run.
2. Report (21.2 `make e2e`, 2026-11-16)
   1. Chromium only; WebKit passed in the same run.
   2. Timeout at 30 s in `throwFirstRoll` (`game.ts:221`).
   3. The page showed "Before turn 1 · First player roll".
   4. Rerun, the spec alone: passed.
   5. Evidence: `.cache/e2e-evidence/21.2-full2/` (not in git).
3. Cause: not found yet.
   1. Perhaps the 30 s test limit under load, 5 workers.
   2. The change under test (21.2) only moved Go bindings.
4. Tasks:
   1. Find which roll the test waited for, and why it never came.
   2. Check: the spec, chromium, 5 workers, 10 repeats.
5. Seen again (21.4 `make e2e`, 2026-11-16)
   1. WebKit this time; Chromium passed.
   2. Timeout at 30 s in `throwFirstRoll` (`game.ts:221`), as before.
   3. Rerun, webkit, 5 workers, 3 repeats: 3 of 3 passed.
   4. Evidence: `.cache/e2e-evidence/21.4-run1/` (not in git).
   5. The change under test (21.4) only moved Go bindings.

### [x] 19.163 e2e: Pride's discard after the attack breaks the Soft undo test

1. Goal: `rollback.spec.ts:248` passes on every deal.
2. Report (21.3 `make e2e`, 2026-11-16)
   1. Chromium only; WebKit passed in the same run.
   2. Line 263 (`expectUndone`): the attack row "Sia attacks Pride" was not greyed.
   3. Pride: "When an attack is declared on this", a player discards 2 loot.
   4. That discard is one more move after the target pick.
   5. So the opponent's Undo rolled back the discard, not the target pick.
   6. Rerun, the spec alone: passed.
   7. Evidence: `.cache/e2e-evidence/21.3-full2/` (not in git).
3. Cause: the deal (a monster with an attack-declared trigger).
   1. The game did what Pride says; no engine bug seen yet.
   2. The change under test (21.3) only moved Go bindings.
4. Tasks:
   1. Check that the history counts Pride's discard as its own move.
   2. If so: ban Pride there, with the reason (14.10).
   3. Search every set for monsters that trigger on an attack; ban only those needed.
   4. Check: the spec, both browsers, 5 workers, 10 repeats.
5. Fix (2026-11-16)
   1. The report names the target: "Sia attacks Pride".
   2. Pride's trigger (19.151) resolves before the throw; its discard is the latest move.
   3. These tests deal b2 only; Pride is the only b2 card with such a trigger (19.151 list).
   4. So one ban, `pride`, with the reason in a comment (14.10).
   5. Other Undo tests after an attack: Godmode and Soft vote already ban it (19.151).
   6. `two-sided.spec.ts` undoes a flip, not an attack: no change.
   7. Check: rollback tests, both browsers, 5 workers, 10 repeats: 40 of 40.
   8. Check: restart test, both browsers, 1 worker, 10 repeats: 20 of 20.
   9. The restart spec is serial with one server per browser; 5 workers clash on it.
   10. No engine bug: the game did what Pride says.
   11. `rollback.spec.ts` "two players Undo" bans Pride.
6. Owner notes (2026-11-16)
   1. Owner marks 19.163 solved.

### [x] 19.164 e2e: a discard after the attack breaks the restart rollback test

1. Goal: `restart.spec.ts:228` passes on every deal.
2. Report (21.3 `make e2e`, 2026-11-16)
   1. Chromium only; WebKit passed in the same run.
   2. Line 234: Undo's title was "Undo: You discard 3 Cents!", not the attack.
   3. A discard came after the target pick, as in 19.163.
   4. The attacked monster is not in the evidence; likely Pride again.
   5. Rerun, the spec alone: passed.
   6. Evidence: `.cache/e2e-evidence/21.3-full2/` (not in git).
3. Cause: the deal, probably the same as 19.163.
   1. The change under test (21.3) only moved Go bindings.
4. Tasks:
   1. Read the match record; name the attacked monster.
   2. Fix with 19.163: the same bans in `rollbackOverRestart`.
   3. Check: the spec, chromium, 5 workers, 10 repeats.
5. Fix (2026-11-16)
   1. Record `g4_Gus_Hex` (restart-chromium): target `pride`, then two discards.
   2. Pride's trigger (19.151) resolves before the throw; its discard is the latest move.
   3. These tests deal b2 only; Pride is the only b2 card with such a trigger (19.151 list).
   4. So one ban, `pride`, with the reason in a comment (14.10).
   5. Other Undo tests after an attack: Godmode and Soft vote already ban it (19.151).
   6. `two-sided.spec.ts` undoes a flip, not an attack: no change.
   7. Check: rollback tests, both browsers, 5 workers, 10 repeats: 40 of 40.
   8. Check: restart test, both browsers, 1 worker, 10 repeats: 20 of 20.
   9. The restart spec is serial with one server per browser; 5 workers clash on it.
   10. No engine bug: the game did what Pride says.
   11. `rollbackOverRestart` takes bans; only the Undo test passes `pride`.
6. Owner notes (2026-11-16)
   1. Owner marks 19.164 solved.

### [ ] 19.165 e2e: a 0-attack monster gives no fear in the fear test

1. Goal: `challenge-trick.spec.ts:333` passes on every deal.
2. Report (21.4 `make e2e`, 2026-11-16)
   1. WebKit only; Chromium passed in the same run.
   2. Line 407: `settle` waited for fear above 2; "the game never settled".
   3. The first slot held Cod Worm: ATK 0.
   4. The forced miss dealt 0 damage, so no fear came (R-TRICK-07).
   5. Then Cod Worm left; Conquest entered play.
   6. Rerun, webkit, 5 workers, 3 repeats: 3 of 3 passed.
   7. Evidence: `.cache/e2e-evidence/21.4-run1/` (not in git).
3. Cause: likely the deal (a monster with no attack).
   1. Not yet checked in the match record.
   2. Why Cod Worm left after a miss is not known yet.
   3. The change under test (21.4) only moved Go bindings.
4. Tasks:
   1. Read the match record; confirm the miss and the 0 damage.
   2. Check that 0 damage giving no fear follows R-TRICK-07.
   3. If so: ban 0-attack monsters there, with the reason (14.10).
   4. Search every set for them; ban only those needed.
   5. Check: the spec, both browsers, 5 workers, 10 repeats.

### [x] 19.166 Dedicated server: a finished game never closes

1. Goal: a finished game leaves the lobby and its room closes.
2. Report (owner, 2026-11-16)
   1. Server `online.foursoulsru.org`.
   2. Challenge games stay in the lobby after they finish.
   3. Seen: `g1`, Trick or Treat, hard, listed as started.
3. Cause
   1. `checkLimits` returns at once for a finished game.
   2. It kept the room for the record download (8.25).
   3. No other path stops a finished room; End is refused then.
   4. `Hub.list` lists every started game, finished ones too.
   5. So it stays listed and in memory until a restart.
   6. Every finished game is hit, not only challenges.
   7. The LAN list already hid finished games (`lanGames`).
4. Decision (owner, 2026-11-16)
   1. Close the room; keep the record file on disk.
   2. The `/record` link stops working once the room closes.
   3. How to get records from a server: decided later.
5. Tasks:
   1. The lobby list leaves out finished games.
   2. The lobby hears of it when a game finishes.
   3. A finished room closes once no seat is connected.
   4. It also closes at the game limit, with no notice.
   5. Docs: wiki Server, UC-07, bug log.
6. Done when:
   1. Go test: a finished game is not listed; its room closes.
   2. Go test: `/record` answers 404 after that.
   3. `make lint test` pass.
7. Result (2026-11-16)
   1. `Hub.list` skips a finished game; `lanGames` relies on it.
   2. `Room.after` tells the hub once, at the end; the lobby drops it.
   3. `checkLimits` stops a finished room with no seat connected.
   4. It also stops one past the game limit; no notice.
   5. The record file stays; `/record` then answers 404.
   6. Go tests: `TestFinishedGameCloses`, `TestFinishedGameAtLimitCloses`.
   7. Go test: `TestFinishedGameLeavesLobby` (a lost challenge).
   8. Wiki `Server.md` and UC-07 updated.
   9. No screen change, so no screenshots.
8. Owner notes (2026-11-16)
   1. Owner marks 19.166 solved.

### [ ] 19.167 e2e: the small-window menu test fails with the real images

1. Goal: `page.spec.ts:59` passes under `make screenshots`.
2. Report (10.1 and 10.2 `make screenshots`, 2026-11-16)
   1. Chromium; only with `SCREENSHOTS=1`, which serves the real images.
   2. Every run; `make e2e` without the images passes.
   3. Timeout: the test never clicks Settings in the 560×360 window.
   4. The banner image squeezes the Play button to 1.5 px; the nav covers it.
   5. It also fails with the `MainMenu.tsx` from before 10.1.
   6. Owner, 2026-11-16: log it.
   7. Evidence: `.cache/e2e-evidence/10.2/test-results/` (not in git).
3. Cause: the menu layout with the real banner in a small window.
   1. Not yet checked which change made it.
4. Tasks:
   1. Find why the banner does not shrink with the window.
   2. Fix the layout, not the test; the menu must fit at 560×360.
   3. Screenshots before and after (rule 4).
   4. Check: `make screenshots`, the spec, 10 repeats.

### [ ] 19.168 e2e: the challenge present test times out once

1. Goal: `challenge-table.spec.ts:253` passes on every deal.
2. Report (10.2 `make e2e`, 2026-11-16)
   1. Chromium; timeout after 3 minutes.
   2. The page was at turn 3; the test never finished its waits.
   3. Rerun: passed.
   4. Evidence: `.cache/e2e-evidence/10.2/run2/` (not in git).
3. Cause: not found yet.
   1. The change under test (10.2) adds a replay mode.
   2. It does not touch the live game table's flow.
4. Tasks:
   1. Read the error context and the match record; find the stuck wait.
   2. Fix the test or the bug it shows (14.10).
   3. Check: the spec, both browsers, 5 workers, 10 repeats.
5. Same test as 19.160; fix it there.
   1. Run 1 of 10.3: Blue Baby with Forever Alone, as 19.97 bans elsewhere.
   2. Evidence: `.cache/e2e-evidence/10.3/run1/` (not in git).

### [x] 19.169 e2e: a discard after the move breaks the Soft ask test

1. Goal: `rollback.spec.ts:211` passes on every deal.
2. Report (10.2 `make screenshots`, 2026-11-16)
   1. Chromium.
   2. Expected "Ask to undo"; the button said "Undo".
   3. Its title: "Undo: Pia discards 3 Cents!", not the move under test.
   4. A discard came after the move, as in 19.163 and 19.164.
   5. Rerun: passed.
   6. Evidence: `.cache/e2e-evidence/10.2/run2/screenshots2.log` (not in git).
3. Cause: likely the deal, as 19.163.
   1. The change under test (10.2) adds a replay mode.
4. Tasks:
   1. Fix with 19.163 and 19.164: the same bans, with reasons.
   2. Check: the spec, both browsers, 5 workers, 10 repeats.
5. Fix (2026-11-16)
   1. Record cut short; same title and test as 19.158.
   2. Pride's trigger (19.151) resolves before the throw; its discard is the latest move.
   3. These tests deal b2 only; Pride is the only b2 card with such a trigger (19.151 list).
   4. So one ban, `pride`, with the reason in a comment (14.10).
   5. Other Undo tests after an attack: Godmode and Soft vote already ban it (19.151).
   6. `two-sided.spec.ts` undoes a flip, not an attack: no change.
   7. Check: rollback tests, both browsers, 5 workers, 10 repeats: 40 of 40.
   8. Check: restart test, both browsers, 1 worker, 10 repeats: 20 of 20.
   9. The restart spec is serial with one server per browser; 5 workers clash on it.
   10. No engine bug: the game did what Pride says.
   11. Fixed with 19.158: the same ban.
6. Owner notes (2026-11-16)
   1. Owner marks 19.169 solved.

### [ ] 19.170 e2e: the dead soul monster fly is missed once

1. Goal: `playback.spec.ts:1142` passes in full runs.
2. Report (10.3 `make e2e` run 2, 2026-11-16)
   1. Chromium; 591 passed, this one failed.
   2. `effect-fly` was not visible within 5 s.
   3. Rerun alone 5 times: 5 passed.
   4. Evidence: `.cache/e2e-evidence/10.3/run2/` (not in git).
3. Cause: not found yet.
   1. Maybe as 19.77: a short fly ends before the check sees it.
   2. The change under test (10.3) touches replays only.
4. Tasks:
   1. Find the cause in the evidence; fix the test or the app.
   2. Check: the spec, both browsers, 5 workers, 10 repeats.

### [ ] 19.171 e2e: the Hanged Man dialog misses its card once, webkit

1. Goal: `choice.spec.ts:408` passes in full runs.
2. Report (10.7 `make e2e` run 2, 2026-11-16)
   1. WebKit; line 441.
   2. The dialog's `.choice-subject .card` was not found.
   3. Rerun alone, 3 repeats: 3 of 3 passed.
   4. Evidence: `.cache/e2e-evidence/10.7/run2/` (not in git).
3. Cause: not found yet.
   1. The change under test (10.7) restyles the replay bar only.
4. Tasks:
   1. Find the cause in the evidence; fix the test or the app.
   2. Check: the spec, both browsers, 5 workers, 10 repeats.
5. Seen again (19.163 `make e2e`, 2026-11-16)
   1. WebKit; the same `.choice-subject .card` not found.
   2. The change under test (19.163) only bans Pride in Undo tests.
   3. Evidence: `.cache/e2e-evidence/19.163/run1/` (not in git).
6. Seen again (22.3 `make e2e`, 2026-11-16)
   1. Chromium this time; the same `.choice-subject .card` not found.
   2. The change under test (22.3) adds events and a history line.
   3. Rerun, both browsers, 3 repeats: 6 of 6 passed.
   4. Evidence: `.cache/e2e-evidence/22.3/run1/` (not in git).

### [ ] 19.172 e2e: The Siren's player target is not offered once

1. Goal: `attack-targets.spec.ts:82` passes on every deal.
2. Report (10.8 `make e2e`, 2026-11-16)
   1. Chromium; 595 passed, this one failed.
   2. The other player's character card never got `hl-pick`.
   3. Its classes: "card size-table kind-character spent".
   4. Rerun alone, 3 repeats: 3 of 3 passed.
   5. Evidence: `.cache/e2e-evidence/10.8/run1/` (not in git).
3. Cause: not found yet; maybe the deal.
   1. The change under test (10.8) changes replay mode only.
4. Tasks:
   1. Read the match record; find why the player was no target.
   2. Fix the test (14.10) or the bug it shows.
   3. Check: the spec, both browsers, 5 workers, 10 repeats.

### [x] 19.173 No event when a done event card goes to discard

1. Goal: an event card's move from its slot to discard has an event.
2. Report (22.2 fuzz check, 2026-11-16)
   1. `make fuzz`: "moved from …: in play slot 1.0 -> monster discard".
   2. Seen: Ambush, Chest, Gold Chest, Troll Bombs, Holy Chest.
   3. In minion slots too: Secret Room, Pitfall, TNT Barrel.
3. Cause (the code)
   1. `finishEvent` (`monsters.go`) calls `discard` once the ability is done.
   2. `discard` emits no event; `finishEvent` adds none.
   3. Same kind of gap as 19.73 (`ActDiscardObject`).
   4. The client sees the card in the discard on the next view only.
4. Tasks:
   1. Fix it in 22.3, game-wide.
   2. Remove "event done" from the 22.2 list (`event_check.go`).
5. Fix (22.3, 2026-11-16)
   1. `finishEvent` emits `discarded`: no player, `Prev` the slot card.
   2. The same event as `DiscardMonster`; the client flies it already.
   3. Checked every `discard` caller: only `finishEvent` had no event.
   4. Checked: `DiscardMonster`, `DiscardRoom`, `DiscardShopItem`, `DestroyObject`.
   5. Checked: `RerollItem`, `ActDiscardObject`, `DestroyPresent`, stack and hand discards.
   6. Go test: `TestChest` sees the `discarded` event.
   7. "event done" is off the 22.2 list.
6. Owner notes (2026-11-17)
   1. Owner marks 19.173 solved.

### [x] 19.174 No event when an empty deck takes back its discard

1. Goal: a deck refilled from its discard has an event.
2. Report (22.2 fuzz check, 2026-11-16)
   1. `make fuzz`: "moved from …: monster discard -> monster deck".
   2. Every card of the discard pile, in one step.
3. Cause (the code)
   1. `refillDeck` (`zones.go`) moves each discard card into the deck (R-ZONE-05).
   2. It emits no event; nor do `drawTop` and `RevealUntilMonster`, which call it.
   3. Any deck: loot, treasure, monster, room.
4. Tasks:
   1. Fix it in 22.3, game-wide.
   2. Remove "deck refill" from the 22.2 list (`event_check.go`).
5. Fix (22.3, 2026-11-16)
   1. `refillDeck` emits one `moved_to_deck`: no player, no object.
   2. `Amount` is the card count; `Text` is "<deck> deck".
   3. No object: the shuffled deck's object IDs stay unknown.
   4. Every deck refill goes through `refillDeck`: `drawTop`, `RevealUntilMonster`.
   5. Its callers: loot, treasure, monster and room draws, slot refills.
   6. 22.2 check: a wide event (`wideEvents`), like `deck_bottom`.
   7. Client: no line, no flight (`historyKinds`); the board shows the counts.
   8. Go test: `TestCheckEventsDeckRefill`.
6. Owner notes (2026-11-17)
   1. Owner marks 19.174 solved.

### [x] 19.175 No event for the character's recharge before a recharge choice

1. Goal: the character's recharge has an event when a choice follows.
2. Report (22.2 fuzz check, 2026-11-16)
   1. `make fuzz`: "the_zealot charge in in play: 0 -> 1".
   2. Events: `turn_started` only; the recharge choice is open.
3. Cause (the code)
   1. `recharge` (`turn.go`) charges the character first.
   2. With a recharge limit and 2+ spent items, it asks which item.
   3. It returns before its `recharged` event.
   4. The answer's `recharged` comes in a later step.
   5. Cards: Curse of Fatigue (g2), Heavy is the Head (r).
4. Tasks:
   1. Fix it in 22.3, game-wide.
   2. Remove the entry from the 22.2 list (`event_check.go`).
5. Fix (22.3, 2026-11-16)
   1. `recharge` emits `recharged` (no object) before it asks.
   2. The turn banner then shows the charged character (`turn_started`).
   3. The answer's `recharged` stays; it names the chosen item's player.
   4. Checked every `Charged = true`: `recharge`, `ChooseRecharge`, `Recharge`, `RechargeSelf`, setup.
   5. Only the recharge choice returned before its event.
   6. Go test: `TestCurseOfFatigueCharacterRechargeEvent`.
6. Owner notes (2026-11-17)
   1. Owner marks 19.175 solved.

### [x] 19.176 No event when a card deactivates a character or item

1. Goal: a deactivation by a card effect has an event.
2. Report (22.2 fuzz check, 2026-11-16)
   1. `make fuzz`: "the_capricious charge in in play: 1 -> 0".
   2. Events: `passed_priority stack_resolved` (Curse of Impulse).
3. Cause (the code)
   1. Cards set `Charged = false` themselves; nothing emits an event.
   2. Spider Webs (r): the active player's character.
   3. Curse of Impulse (fsp2): the character and every ↷ item.
   4. Hourglass (fsp2, `deactivateAnItem`): one item.
   5. The engine has no shared deactivate helper with an event.
   6. Its own deactivation (death penalty) emits `deactivated`.
4. Tasks:
   1. Fix it in 22.3, game-wide: one engine helper with the event.
   2. Remove "deactivated by a card" from the 22.2 list (`event_check.go`).
5. Fix (22.3, 2026-11-16)
   1. New `Game.Deactivate(id)`, next to `Recharge` (`ability.go`).
   2. It emits `deactivated` naming the object and its controller.
   3. Spider Webs, Curse of Impulse and Hourglass use it.
   4. Searched every set for `Charged = false`: no other card.
   5. Also checked: `tapCost` (its `activated`), the death penalty (`deactivated`).
   6. Also checked: The Chest's soul (`gained_soul`), `EntersDeactivated` (`entered_play`).
   7. Client: no line, no flight (`historyKinds`); the card turns on the table.
   8. Go tests: Spider Webs, Curse of Impulse, Hourglass see the event.
6. Owner notes (2026-11-17)
   1. Owner marks 19.176 solved.

### [x] 19.177 Fuzz: a redo replay differs from the record

1. Goal: undo and redo replay a game exactly as it was played.
2. Report (22.2 subagent, 2026-11-16)
   1. `make fuzz-sets`: "redo from step 70: step 0: replay: state differs from the record".
   2. Fails the same on a clean HEAD worktree; not from 22.2.
   3. Input: `.cache/fuzz-22.2/FuzzSets/55bb281b0c9ed398` (not in git).
3. Cause
   1. Not found yet.
4. Tasks:
   1. Replay the saved input; find the first differing step.
   2. Fix under the step 19 rules; 22.3 needs `make fuzz` green.
5. Cause (22.3, 2026-11-16): the same bug as 19.143.
   1. Same input, `55bb281b0c9ed398`; the same step 70.
   2. Saved at step 70: Gimpy's nested discard question waits.
   3. After the load, the answer goes to Gimpy's first question again.
   4. It loots again instead of the discard.
6. Findings (22.3, 2026-11-16)
   1. A load-and-step check over 400 random games hit 16 cards.
   2. Gimpy, Holy Bony, Scolex, Pills, Rag Mega, Holy Mom's Eye, Boss Rush, more.
   3. A nested ask in a wrapper (Plan C's `DestroyThis`) panics after a load.
   4. Tried: run the parent again on a copy of the game, take its Nth ask.
   5. It fails: the parent sees the state after it ran (Plan C is gone).
   6. Boss Rush then answered another question with no error.
   7. A copy of the state before each parent runs costs ~0.25 ms per effect.
7. Owner decision needed (22.3 stopped here)
   1. Fix 19.143 with one design; 19.177 closes with it.
   2. Option: a structural path through wrappers; closures still unsolved.
   3. Option: keep the state before a parent runs; slower steps.
   4. Option: a save while a nested ask waits keeps the last clean state and the steps since.
8. Owner decision (2026-11-16): the last option, save and replay.
   1. A save while a nested ask waits keeps the last clean state.
   2. It keeps the steps since then, too.
   3. A load replays those steps; every card works, closures too.
   4. Covers the host's save, the restart keep, and rollback bases.
9. Owner note (2026-11-16): breaking old saves is fine for now.
   1. A format change may refuse older saves.
   2. Then raise `StateMeaning` or the save version; refuse them with a clear message.
   3. Say so in `CHANGELOG.md` Unreleased.
10. Fix (2026-11-16): save and replay (ADR 020, item 13)
    1. A nested ask: made while another effect runs, not the ability's own effect.
    2. `resolveAbility` marks the direct one (`Ctx.direct`); the rest are nested.
    3. A clean state has no nested ask waiting (`Game.NestedAsk`).
    4. `Save` at a clean state: the state, as before.
    5. `Save` at a nested ask: the last clean state, plus `replay` (its intents).
    6. `Load` applies them: the card's own code asks again, closures too.
    7. In memory the game keeps a clean origin and the intents since (`save.go`).
    8. No copy per step: about 1 µs more per step; the replay runs at the save.
    9. The save replays to the end too and checks the result is the game.
    10. `StateMeaning` 2 → 3: an older kept state may hold a nested ask.
    11. Host saves already need the same engine version (`save_version`).
    12. Engine stays 0.5.4: steps and checksums do not change; not released yet.
11. Checked paths
    1. The host's save and load (`saves.go`: `Save`, `Load`).
    2. The restart keep (`restart.go`: `Save`, `Resume`).
    3. Rollback bases (`rollback.go`: `setBase`, `replayKept`, `ReplayFrom`).
    4. All three go through `Game.Save` and `Load`; `Resume`, `ReplayFrom` call `Load`.
    5. `Clone` copies the origin and the intents.
12. Tests
    1. `TestGimpySaveAtDiscard` (fsp2): a discard, not a second loot; `Resume` too.
    2. `TestPlanCSaveAtKill` (g2): it panicked before.
    3. `TestNestedAskSaveRestartRollback` (server): Mom's Shovel, all three paths.
    4. `loadCheck` in `playSets` and `TestSimulations`: save and load at every nested ask.
    5. 100 sim games: 434 such saves over 30 cards, Berkano, Forget Me Now among them.
    6. The input `55bb281b0c9ed398` is in the `FuzzSets` corpus.
13. Owner notes (2026-11-17)
   1. Owner marks 19.177 solved.


### [x] 19.178 No event when a deck is shuffled

1. Goal: every shuffle of a deck has an event everyone sees.
2. Report (owner, 2026-11-16, from the 22.2 review)
   1. "A shuffle is seen at the table."
   2. 22.2 listed a shuffle as silent on purpose; the owner disagrees.
3. Cause (the code)
   1. `ShuffleDeck` (`zones.go`) reorders the deck and emits nothing.
   2. Every deck shuffle goes through it: setup, a refill, situations.
   3. Cards: Peep (b2), The Rainmaker (r), `SearchGuppy` (cardkit).
4. Tasks:
   1. One event per shuffled deck from `ShuffleDeck`, naming the deck.
   2. Remove "shuffle" from the 22.2 list (`event_check.go`).
   3. Client: a history line only; no animation (a separate idea).
5. Fix (22.3, 2026-11-16)
   1. New event `shuffled`: no player, no card, `Text` "<deck> deck".
   2. `ShuffleDeck` emits it for a deck with cards; no barrier.
   3. Every deck shuffle uses `ShuffleDeck`: setup, refill, situations.
   4. Cards: Peep, The Rainmaker, `SearchGuppy` (all its Guppy cards).
   5. Not a deck shuffle: `ToBottomRandom` (its `deck_bottom`), the character and ratio pools.
   6. 22.2 check: a wide event; "shuffle" is off the silent list.
   7. History: "The monster deck is shuffled" (`shuffleText`, UC-15 2f).
   8. The setup's shuffles get no line: the first update has `character_dealt`.
   9. Playback: no animation; an idea for the owner.
   10. Go test: `TestCheckEventsDamageAndShuffle`; Vitest: the history lines.
   11. `make e2e`: 594 passed; 19.171 and 19.179 failed once, passed on rerun.
6. Owner notes (2026-11-17)
   1. Owner marks 19.178 solved.

### [ ] 19.179 e2e: the helper roll test never settles once, webkit

1. Goal: `attack-targets.spec.ts:193` passes in full runs.
2. Report (22.3 `make e2e`, 2026-11-16)
   1. WebKit; 594 passed, 2 failed (the other is 19.171).
   2. The first `settle` at line 226 timed out: "the game never settled".
   3. Both pages: step 34, empty stack, priority to the active player.
   4. The wait wants Sibling Rivalry spent; it may never have been.
   5. Rerun, both browsers, 3 repeats: 6 of 6 passed.
   6. Evidence: `.cache/e2e-evidence/22.3/run1/` (not in git).
3. Cause: not found yet.
   1. The change under test (22.3) adds events and a history line.
   2. It does not touch activation or the aim.
4. Tasks:
   1. Read the match record; find why the item was not spent.
   2. Fix the test or the bug it shows.
   3. Check: the spec, both browsers, 5 workers, 10 repeats.

### [x] 19.180 The monster a player must attack is not shown

1. Goal: the active player sees which monster they must attack.
2. Report (22.4 check, 2026-11-16)
   1. `viewFields.test.ts`: the client never reads `Turn.must_attack`.
3. Cause (the code)
   1. The engine sends the monster (Monster Manual, Lust for Blood, Friendly Ball).
   2. The client draws nothing for it.
   3. Ending the turn early only says "You must attack first".
4. Tasks:
   1. Fix in 22.5: draw it, or list it with a reason.
5. Fix (22.5, 2026-11-16)
   1. The monster gets the fight's frame, dashed, for everyone (`must-attack`).
   2. Its zoom says "Must be attacked this turn".
   3. The active player's banner: "You must attack: Gaper" under Your turn.
   4. `forcedAttack`, `mustTargets`, `mustAttackLine` in `prompt.ts`.
   5. A named monster counts only while it is on the table, as the engine checks.
   6. A character counts too: Lust for Blood names the player.
   7. Cards checked: Monster Manual, Lust for Blood, Friendly Ball, `common.go` (r, fsp2).
   8. Vitest: `forced attacks` (`prompt.test.ts`); e2e: `duties.spec.ts`.
   9. Use case UC-46; screenshots in `.cache/screenshots/19.180/`.
6. Owner notes (2026-11-17)
   1. Owner marks 19.180 solved.

### [x] 19.181 How many attacks a player must make is not shown

1. Goal: the active player sees how many more attacks they owe.
2. Report (22.4 check, 2026-11-16)
   1. `viewFields.test.ts`: the client never reads `Turn.must_attacks`.
3. Cause (the code)
   1. `ForceAttacks` counts them (Envy, Conquest, Portal, Gutted Fatty).
   2. The client shows only the attacks left, not the ones owed.
4. Tasks:
   1. Fix in 22.5: draw it, or list it with a reason.
5. Fix (22.5, 2026-11-16)
   1. The banner adds the attacks owed: "You must attack: Gaper (2 left)".
   2. With no target named: "You must attack (1 left)" (Envy, Conquest).
   3. Nothing while an attack is open: its target is picked or fought.
   4. Cards checked: every `ForceAttacks` caller in all sets.
   5. Vitest and e2e as 19.180; UC-46 3a.
6. Owner notes (2026-11-17)
   1. Owner marks 19.181 solved.

### [x] 19.182 Forced attacks on the monster deck are not shown

1. Goal: the active player sees how many deck attacks they owe.
2. Report (22.4 check, 2026-11-16)
   1. `viewFields.test.ts`: the client never reads `Turn.must_attack_deck`.
3. Cause (the code)
   1. `ForceAttacks(n, true)` counts them (Ambush, I Am Error).
   2. The client draws nothing for it.
4. Tasks:
   1. Fix in 22.5: draw it, or list it with a reason.
5. Fix (22.5, 2026-11-16)
   1. The monster deck gets the same dashed frame (`Deck`'s `must`).
   2. Its name adds "an attack on it is owed this turn".
   3. Banner: "You must attack: the monster deck (2 left)".
   4. The deck comes first, as `askAttackTarget` asks for it first.
   5. Cards checked: Ambush, I Am Error, Gaper (g2), `ForceAttacks(n, true)`.
   6. Vitest and e2e as 19.180; UC-46 2a.
6. Owner notes (2026-11-17)
   1. Owner marks 19.182 solved.

### [x] 19.183 Attacks only on the monster deck are not shown

1. Goal: the active player sees which of their attacks are deck-only.
2. Report (22.4 check, 2026-11-16)
   1. `viewFields.test.ts`: the client never reads `Turn.deck_attacks`.
3. Cause (the code)
   1. `AddDeckAttack` adds one (Big Spider, Gold Key, Blastocyst).
   2. The player's attack count includes it, as a plain attack.
4. Tasks:
   1. Fix in 22.5: draw it, or list it with a reason.
5. Fix (22.5, 2026-11-16)
   1. The attack count says it: "Attacks 2 (1 deck only)".
   2. On the active seat for everyone; by the loot count for the player.
   3. Cards checked: Big Spider, Gold Key, Blastocyst (`AddDeckAttack`).
   4. e2e: `duties.spec.ts`; UC-46 2b.
6. Owner notes (2026-11-17)
   1. Owner marks 19.183 solved.

### [x] 19.184 Who helps the next attack is not shown

1. Goal: every seat sees who will help the next attack.
2. Report (22.4 check, 2026-11-16)
   1. `viewFields.test.ts`: the client never reads `Turn.next_helpers`.
3. Cause (the code)
   1. `HelpNextAttack` lists them (Sibling Rivalry).
   2. The client draws nothing until the attack.
4. Tasks:
   1. Fix in 22.5: draw it, or list it with a reason.
5. Fix (22.5, 2026-11-16)
   1. The active seat says "Next attack: Helped by Bo", for everyone.
   2. `helpLine` in `stack.ts`; `NextAttack` in `PlayerArea.tsx`.
   3. A running attack had the same gap: 19.188.
   4. Cards checked: Sibling Rivalry (`HelpNextAttack`), the only caller.
   5. Vitest: `helpLine`; e2e: `duties.spec.ts`; UC-46 2c.
6. Owner notes (2026-11-17)
   1. Owner marks 19.184 solved.

### [x] 19.185 Who shares the next attack's rewards is not shown

1. Goal: every seat sees who will share the next attack's rewards.
2. Report (22.4 check, 2026-11-16)
   1. `viewFields.test.ts`: the client never reads `Turn.next_share`.
3. Cause (the code)
   1. `HelpNextAttack(p, true)` lists them (Sibling Rivalry).
   2. The client draws nothing for it.
4. Tasks:
   1. Fix in 22.5: draw it, or list it with a reason.
5. Fix (22.5, 2026-11-16)
   1. The same line adds "· Rewards shared with Bo".
   2. Fixed with 19.184; the same tests and use case.
6. Owner notes (2026-11-17)
   1. Owner marks 19.185 solved.

### [x] 19.186 A roll result on the stack does not show its number

1. Goal: a roll's effect on the stack shows the number it acts on.
2. Report (22.4 check, 2026-11-16)
   1. `viewFields.test.ts`: the client never reads `StackItem.roll_result`.
3. Cause (the code)
   1. A card's roll pushes its "roll result" trigger with the number.
   2. The stack line names the card only; a later roll may hide the die.
4. Tasks:
   1. Fix in 22.5: draw it, or list it with a reason.
5. Fix (22.5, 2026-11-16)
   1. The stack row reads "Book of Sin: roll result 4" (`stack.trigger_roll`).
   2. `stackParts` in `stack.ts`; the history keeps the card's own words.
   3. Every card roll's result trigger is pushed in one place (`stack.go`).
   4. Vitest: `a roll result on the stack`; e2e: `duties.spec.ts`; UC-14 2r.
6. Owner notes (2026-11-17)
   1. Owner marks 19.186 solved.

### [x] 19.187 A kicked player is not shown as gone

1. Goal: every seat sees that a kicked player's seat is empty for good.
2. Report (22.4 check, 2026-11-16)
   1. `viewFields.test.ts`: the client never reads `Seat.kicked` in an update.
3. Cause (the code)
   1. After a kick vote the server sends `kicked` (N-08).
   2. In a game the client draws nothing from the seats' state.
4. Tasks:
   1. Fix in 22.5: draw it, or list it with a reason.
5. Fix (22.5, 2026-11-16)
   1. The seat says "Left for good" and fades, as a dead player's.
   2. Its tooltip: "Kicked by a vote: this seat plays no more".
   3. `GameScreen` reads `Seat.kicked`; `PlayerArea` draws it.
   4. e2e: `duties.spec.ts`; UC-07 2f.
6. Owner notes (2026-11-17)
   1. Owner marks 19.187 solved.

### [x] 19.188 A running attack's helpers are not shown

1. Goal: every seat sees who helps the attack in progress.
2. Report (22.5 check, 2026-11-16)
   1. 22.5 checks that a running attack shows its helpers (owner).
   2. `AttackView` has no helpers and no sharers.
3. Cause (the code)
   1. The engine keeps them in `AttackState.Helpers` and `Share`.
   2. `View` (`view.go`) sends only the target, the deck and the odds.
   3. Cards: Gus, Sisters Vis, Ultra Greed, Sibling Rivalry.
   4. The client sees a helper only by their attack roll.
4. Tasks:
   1. Fix in 22.5: send them in `AttackView`; draw them for everyone.
5. Fix (22.5, 2026-11-16)
   1. `AttackView` sends `helpers` and `share` (`view.go`).
   2. The stack's attack row adds "Helped by Bo · Rewards shared with Bo".
   3. View only: no engine version change; steps and checksums stay.
   4. Checked every writer: `AddAttackHelpers` (Gus, Sisters Vis, Ultra Greed).
   5. Also `startAttack`'s next helpers and share (Sibling Rivalry).
   6. Go test: `TestViewShowsTheAttackHelpers`; Vitest: `helpLine`.
   7. e2e: `duties.spec.ts`; UC-14 2s.
6. Owner notes (2026-11-17)
   1. Owner marks 19.188 solved.

### [ ] 19.189 e2e: three WebKit table tests stall at game start

1. Goal: `table.spec.ts` starts its games in time under a full run.
2. Report (22.6 baseline `make e2e`, 2026-11-17)
   1. Old code, before any 22.6 change; WebKit only.
   2. Lines 193, 220, 266 timed out at 30 s inside `startGame`.
   3. 193: in `setSpeed` after the first roll; 220, 266: on the main menu.
   4. The three ran at once; each page stopped answering Playwright.
   5. The 4-player test next to them took 36.8 s; others 3 to 7 s.
   6. Load average about 10; the run took 9.8 min (about 3.7 is usual).
   7. 607 passed, 3 failed, 18 skipped.
   8. Evidence: `.cache/e2e-evidence/22.6/baseline/` (not in git).
3. Cause: not found yet.
   1. A main menu with no game should answer at once.
   2. Likely the machine under load; not shown.
   3. No trace: a run keeps none on a first failure.
4. Tasks:
   1. Find what blocked the WebKit pages for about 25 s.
   2. Check: `table.spec.ts`, webkit, 5 workers, 10 repeats.

### [x] 19.190 A presence message is sent on a socket still connecting

1. Goal: the client never sends on a socket that is not open.
2. Report (22.7 `make e2e`, 2026-11-17)
   1. Vite logged an unhandled `InvalidStateError` once; no test failed.
   2. "Failed to execute 'send' on 'WebSocket': Still in CONNECTING state."
   3. Stack: `send` (`net.ts:78`) from `sendPresence` (`store.ts:1020`).
   4. It ran beside the `pause.spec.ts` reconnect tests, Chromium.
   5. Evidence: `.cache/e2e-evidence/22.7/run1/e2e1.log` (not in git).
   6. The next run: once in WebKit, "The object is in an invalid state."
   7. Same stack, from `Presence.tsx:49`; `run2/e2e2.log`.
3. Cause: found in the code, not yet proven by a test.
   1. `connect` sets `socket` to the new socket before it opens.
   2. `send` then calls `socket.send` while it still connects.
   3. Presence is sent on pointer moves, so a reconnect can meet one.
   4. The error is thrown into the caller; the message is lost.
4. Tasks:
   1. A test: `send` while connecting throws nothing.
   2. Decide: drop presence then, or queue lobby messages.
   3. Check every `send` caller for the same race.
5. Fixed (2026-12-28, 37.2):
   1. `send` writes only on an open socket; else it drops the message.
   2. That covers every caller, so none was changed.
   3. A lost move is freed by the next welcome (19.86).
   4. Test: `net.test.ts`, "send writes only on an open socket".

### [x] 19.191 Animation clash: a card seen on the deck, then revealed into a slot

1. Goal: a card revealed on top of a deck may then be revealed into a slot.
2. Report (22.9 subagent, 2026-11-17)
   1. `make e2e-games`, 2 players, every set, seed 780402.
   2. Both pages logged "animation clash: reveal shows chest after reveal".
   3. The game itself ended with a winner: 35 turns, 1926 steps.
   4. Evidence: `.cache/e2e-evidence/22.9-games-780402/` (not in git).
3. Cause (the record and the code)
   1. Step 1515: Bob reveals the top monster card, Chest (object 54).
   2. Its event: `card_revealed`, text "monster deck".
   3. Step 1523: Tumor dies; Chest is revealed into the slot (object 684).
   4. Steps 1516–1527 are server auto passes: no player could act.
   5. A `reveal` claim carried no object (19.136), so one card name clashed.
   6. Close to 19.136 and 19.139: the playback was right, the rule wrong.
   7. A record replay in the engine: `CanAct` false from 1515 to 1526.
   8. So steps 1515–1527 came in one update, to both pages: one beat.
   9. Cheese Grater's reveal left Chest on its deck; Bob put it back.
   10. The refill moved it into the slot: a new object, a new public event.
   11. Two showings, as 19.139 found for a deal: legal (ADR 012 2.11–2.13).
   12. Not 19.4: there one draw shows its card, then the slot pick does.
   13. `seen` (19.4) checks the update before only, by the card's name.
   14. In one update it never applies; across two it hid another copy too.
4. Tasks:
   1. [x] Confirm the cause in `animations.ts` and the playback.
   2. [x] Fix it game-wide: every reveal of a card seen just before.
   3. [x] Vitest for the pair; rerun `GAME_SEED=780402 make e2e-games`.
5. Fix (2026-11-17)
   1. `reveal`, `fly`, `place` and `draw` effects carry the event's object.
   2. `claimEffect` passes it to `claim`, as `played` did (19.136).
   3. Known, different objects never clash; same or unknown: as before.
   4. `claim` keeps every live claim of a card, not only the newest.
   5. So one copy's claim never hides another copy's.
   6. `claimDeal` moved to `animations.ts`; it claims each dealt copy by object.
   7. Two copies in one deal were one claim by name; now two.
   8. `seen` is `seenBefore`: the view's `revealed` card (19.9), or the same object.
   9. A deck attack still shows its card once (19.4); the e2e test sets `revealed`.
   10. A card that moved, or another copy, shows again in the next update.
   11. ADR 012 2.11–2.14; Animations.md: rule 4, `arrive`, `show`, `reveal`, `choice-deal`.
6. Claims and callers checked
   1. `claimEffect` `fly`: every producer sets the object (discard, death, soul, treasure, buy, present).
   2. `claimEffect` `place`: a slot's `card_revealed`, its object.
   3. `claimEffect` `draw`: an own draw's `looted` object; others claim nothing.
   4. `claimEffect` `reveal`: the `card_revealed` object.
   5. `claimEffect` `played`: had its object (19.136).
   6. `claimDeal` (`choice-deal`): `data-object` of each card (19.141).
   7. `Card` pop-in (`claimed`) and `HandCard` (`arrivedBy`) only read claims.
   8. They keep keying on the name: a copy no effect brought then stays still.
   9. That shows nothing twice; a view card's object may differ from its event's.
   10. Not claims, left by name: `holdReveals`, `playedEnds`.
   11. `holdReveals` joins only effects in a row; a discard's fly has a new object.
   12. Unknown object: a `fly` from an event without one (rare); as before.
   13. A deck attack whose slot a kicked seat's forced pick makes in the same update.
   14. Its two reveals then have two objects and show twice; not seen in play.
7. Tests
   1. Vitest `animations.test.ts`: two objects in one beat and in a row, no clash.
   2. One object twice, or no object: a clash as before (19.4).
   3. A later copy's claim does not hide an earlier copy's.
   4. Arrivals of copies at one place, by object; `claimDeal` of two copies.
   5. Vitest `playback.test.ts`: the record's pair gives two reveals; `seenBefore`.
8. Reruns (2026-11-17)
   1. `GAME_SEED=780402`, 2 players: passed, 224 turns, 33 min, no clash.
   2. Its deal differs from the report's: that server seed was random.
   3. The report ran without `GAME_SEED`: the test sent seed 0, a random deal.
   4. So the exact pair is checked by the Vitest built from the record.
   5. Full `make e2e-games`: 9 of 9 passed, 42.7 min, no clash.
9. Owner notes (2026-11-17)
   1. Owner marks 19.191 solved.

### [x] 19.192 No event when a card moves a player's ¢

1. Goal: every change of a player's ¢ has an event with its amount.
2. Report (22.10 sims check, 2026-11-17)
   1. `TestSimulations`: "player 1 cents: 41 -> 0; player 2 cents: 23 -> 64".
   2. Events: `gained_treasure card_revealed entered_play` (Auction Gavel).
   3. Also "player 0 cents: 64 -> 0"; events: `card_revealed entered_play discarded` (Greed!).
3. Cause (the code)
   1. Auction Gavel (r) moves the bid with `Cents -=` and `+=`.
   2. Greed! (b2, event) sets `Cents = 0` itself.
   3. Neither goes through an engine helper with an event.
   4. The client sees the ¢ change only in the next view, with no popup.
4. Tasks:
   1. Fix it in 22.10, game-wide: cards use the engine's ¢ helpers.
5. Fix (22.10, 2026-11-17)
   1. Greed! uses `LoseCentsNow`, as Crooked Penny does: one `lost_cents`.
   2. "Loses" is a loss now: Rib of Greed keeps the ¢ (R-MECH-42); a rules fix.
   3. Auction Gavel uses `GiveCents`: one `gave_cents` to the controller.
   4. Searched every set and the engine for `Cents` writes.
   5. Engine writers all emit: `perform` (gain, lose, steal), `GiveCents`, `PayCents`, `purchase`.
   6. Setup's starting ¢ is before the first step; no event needed.
   7. Other cards use the helpers: Crooked Penny, fsp2 `GiveCents` cards.
   8. Client: `lost_cents` and `gave_cents` have history lines already.
   9. Go tests: `TestGreedEvent`, `TestAuctionGavel` see the events.
   10. Steps' checksums change; engine 0.5.4 is unreleased (`eventVersion`).
6. Owner notes (2026-11-17)
   1. Owner marks 19.192 solved.

### [x] 19.193 No event names the player an item or soul is taken from

1. Goal: a stolen item's event names both players.
2. Report (22.10 sims check, 2026-11-17)
   1. `TestSimulations`: "player 0 souls: 1 -> 0"; events: `gained_treasure game_won`.
   2. A soul was stolen in place; only the thief is named.
3. Cause (the code)
   1. `GainControl` (`zones.go`) changes an item's controller in place.
   2. Its `gained_treasure` ("stolen") names the new controller only.
   3. The old controller's items and souls drop with no event naming them.
4. Tasks:
   1. Fix it in 22.10: the event names the old controller too.
5. Fix (22.10, 2026-11-17)
   1. `GainControl`'s in-place `gained_treasure` sets `By` to the old controller plus 1.
   2. The same kind: `passCurse` changes a curse's holder in place.
   3. Its `cursed` now sets `By` to the old holder plus 1.
   4. Every in-place controller change goes through these two.
   5. Checked every `InPlay = remove`: the rest move the card (new object).
   6. `GainControl` callers: 15 in cards (b2, r, fsp2, cardkit), 2 in the engine.
   7. A shop item's steal moves the card; it had no old controller.
   8. Client: no change; the table shows the card leave, the line names the thief.
   9. Go tests: `TestGainControlNamesTheOldController`, `TestPassCurseNamesTheOldHolder`.
   10. Steps' checksums change; engine 0.5.4 is unreleased (`eventVersion`).
6. Owner notes (2026-11-17)
   1. Owner marks 19.193 solved.

### [x] 19.194 Strip popout test hovers the old tile

1. Goal: the two-rows popout test hovers the tile it just added.
2. Report (20.24 gate run, 2026-11-17)
   1. `strip.spec.ts:383`, webkit: "toHaveCount 6, received 4".
   2. Failed again on rerun: 1 of 8 (`--repeat-each 8`).
   3. Evidence: `.cache/e2e-evidence/20.24-1710/`.
   4. Snapshot: the strip still shows the old tile; its popout has 4 results.
3. Cause (the test)
   1. Since 20.21 the strip holds its tiles while the pointer is on it.
   2. The test moves off, then adds a tile at once.
   3. The leave was not handled yet; the new tile waited behind the hold.
   4. The hover then found the old tile on top.
   5. The app was right: tiles come in when the pointer leaves (UC-15).
4. Tasks:
   1. Wait for the exact state: zoom hidden, dim off (hold gone).
   2. Then wait until the new tile is on top before hovering it.
   3. Check every `mouse.move` off the strip in `strip.spec.ts`.
5. Fix (2026-11-17)
   1. The test waits for the dim to clear, then for a new top tile.
   2. Checked the other moves off the strip: 268 and 346 wait 1.2 s.
   3. 334 waits for the new tile count; 377 waits for the dim; all fine.
   4. No other spec adds strip tiles (`addTiles` lives in this file).
6. Owner notes (2026-11-17)
   1. Owner marks 19.194 solved.

### [ ] 19.195 The Curse's ↷ asks "which deck into discard?"

1. Goal: The Curse's ↷ question says what the ability does.
2. Report (20.26 screenshots, 2026-11-17)
   1. The ↷ choice title: "Put the top card of which deck into discard?"
   2. Card text: "Put the top card of any discard on top of its deck."
   3. Screenshot: `.cache/screenshots/20.26/after/screen-20.26-curse-discard.png`.
3. Cause (the card)
   1. `discardQuestion` in `cards/b2/the_curse.go` reuses `theCursePutTheTop`.
   2. That key is the start-of-turn trigger's question.
4. Tasks:
   1. A key of its own for the ↷ question, in every locale file.
   2. Check every question built on `DiscardOption`, all sets (5.24).
   3. Check other cards that reuse one ability's question for another.


### [ ] 19.196 Attack strike test sees the monster grown mid-strike

1. Goal: `playback.spec.ts:381` passes under a full parallel run.
2. Report (20.26 gate run, 2026-11-17)
   1. Chromium, line 407: the monster's box before the hit differs.
   2. Expected 81.42 × 113.72 at (534.66, 192.58).
   3. Got 81.80 × 114.24 at (534.48, 192.32): about 0.5 % larger.
   4. Rerun alone: 6 of 6 pass (`--repeat-each 6`).
   5. Evidence: `.cache/e2e-evidence/20.26-full/`.
3. Cause: not found yet.
   1. A guess: a hover or glow scale still settling under load.
4. Tasks:
   1. Find what scales the monster at that moment.
   2. Wait for the exact state, not a time (5.16.10).

### [x] 19.197 e2e: Godmode Undo names a deck attack's choice, not the declaration

1. Goal: `rollback.spec.ts` "in Godmode each Undo undoes one move" passes whatever the deal.
2. Report (23.11 `make e2e`, 2026-11-17)
   1. Chromium; WebKit could not start on this machine then (no `libavif13`; installed later, see 6.4).
   2. `rollback.spec.ts:101`: after the first Undo, the title was "Undo: Hal's choice".
   3. The test expects "Undo: Hal declares an attack".
   4. Evidence: `.cache/e2e-evidence/21.11-full/` (not in git); record `g153_Gia_Hal` (port 4799).
3. Cause (2026-11-17): the test helper, not the deal and not the app.
   1. Step 7 declares the attack; step 10 picks option 2 of the target choice, the monster deck; Pestilence is revealed.
   2. Step 11 puts Pestilence in a slot and makes it the target: a deck attack.
   3. So a deck attack has one more move between the declaration and the target pick.
   4. The first Undo undid step 11; the latest move was then step 10's pick, not the declaration.
   5. The deal was plain: Mom's Eye and Horf lay in the slots, both open to an attack.
   6. `settle` picks on the table: `uncovered` tried the board's glowing cards in order, by a trial click with a 300 ms timeout.
   7. A trial click waits until the card is stable, two animation frames alike; under load that took longer than 300 ms.
   8. A probe, 6 games, animations on, 5 workers: the slot monsters failed the trial in most tries, at random; the deck card passed in some.
   9. So `settle` skipped both slots and attacked the deck: 3 of 10 repeats of the test alone failed so (`.cache/e2e-evidence/19.160-pre/`).
   10. The app is right: the Undo title names the latest move; a pick with no history line is "Hal's choice" (17.8).
4. Fix
   1. `turn.ts`: `uncovered` and `reachable` share `reaches`, a hit test with no wait.
   2. It reads the point in the target's middle once (`elementFromPoint`); a target is reached when that point is the target or inside it.
   3. A target out of view is scrolled into it first, as a click does.
   4. The press itself still waits for the card as any click does.
   5. No ban: the test checks an attack on a slot monster, and every deal has one.
5. Checked (5.24)
   1. Every user of `uncovered` and `reachable`: `answer` in `turn.ts` (board picks, table picks, aims) and `games.spec.ts` (random picks among reachable cards).
   2. Other specs that expect the declaration right before the target pick: `restart.spec.ts` "a rollback reaches past a server restart" uses `settle` the same way; the shared fix covers it.
   3. No other spec uses a trial click to choose a target; `reasons.spec.ts` uses one only to check that a click is refused.
6. Done when:
   1. The spec, Chromium, 5 workers, 10 repeats: 10 of 10 passed (was 7 of 10; `.cache/e2e-evidence/19.160-after/`).
   2. Every Chromium spec that uses `turn.ts`, 5 workers: 202 passed, 1 failed: `rooms.spec.ts:72`, the open 19.156, outside this change (`.cache/e2e-evidence/19.160-specs/`).
   3. `make frontend` passes.
   4. WebKit (check phase, 2026-11-17, after `libavif13` was installed): this test (`rollback.spec.ts:71`) passed in both full WebKit runs (5 workers, 19.220).
7. Owner notes (2026-11-17)
   1. Owner marks 19.197 solved.

### [x] 19.198 A load right after "saved" goes to the old room

1. Goal: `TestChallengeSaveAndLoad` passes under any load; a host may load a save at once.
2. Report (step 23 check phase, 2026-11-17)
   1. `go test -race ./internal/server`, 30 runs, 4 runs side by side (load about 24 on 12 cores): runs 17, 21, 25, 26 and 30 failed, all here.
   2. `challenge_test.go:292: no table message`; the test took 5.06 – 5.07 s, the wait of `next`.
   3. The other 25 race runs and all 30 plain runs passed.
   4. Evidence: the step-21 check scratchpad, `flaky/server-race-{17,21,25,26,30}.log` (not in git).
3. Cause (code, since 6.11, `f4545f9`):
   1. `Room.save` sends `saved` to every client, then sets `r.stopped`.
   2. Only when `Run` ends does `backToLobby` clear each client's `room`.
   3. A `load` sent at once can reach `Client.Receive` while `room` is still set: it goes to the stopped room and gets no table.
   4. The test sends `load` right after `saved`; so could a fast client.
4. Tasks:
   1. [x] Hand the clients back before `saved` goes out: `Room.save` calls `backToLobby` first, which now runs once (`handedBack`); its hub request (drop the game) is queued before any message the client sends after `saved`.
   2. [x] Test: a `load` sent the moment `saved` arrives gets its table (`TestSaveAndLoadAtOnce`; `TestChallengeSaveAndLoad`).
   3. [x] Checked (5.24), every reply after which a client may at once ask the lobby:
      1. Save, a normal game and a challenge: fixed (one path, `Room.save`).
      2. End by the host and end by an idle limit (`endWith`): the same race; fixed, `TestEndAndCreateAtOnce`.
      3. A finished game closing (`checkLimits`): no message goes out first; unchanged.
      4. Leaving a running game is a dropped connection (`Room.drop`): no reply goes out, so nothing races; a kick hits only away players.
      5. Rollback, restart and a kept game's resume: the room goes on; no hand-back.
   4. [x] `go test -race -count=50 -run 'SaveAndLoad|TestEndAndCreateAtOnce|TestBotsThinkerContextsEnd' ./internal/server`: 50 of 50 (2026-11-18, load 2 – 14 on 12 cores, 173 s).

### [ ] 19.199 Standard bot: a settle cut off by its cap is scored as if it had ended

1. Goal: a standard bot makes no move judged on settles that the cap cut short.
2. Report (step 23 check phase, lead four-souls-35, 2026-11-17)
   1. Arena standard×4, seed 28: the 30000-intent game guard at turn 110, souls [1 3 3 3].
   2. Turn 98 (seat 1 active): seat 3 uses Portable Slot Machine 77 times out of turn, with 154 throws; 323 non-pass intents of 3602.
   3. The uses grow: turn 92 31, turn 98 77, turn 106 121.
3. Cause (replay of turn 98, `zz_` tests, deleted)
   1. The stack on turn 98 is 20–36 items deep for about 2000 steps; 56 of the 77 uses are on a stack of 13 or more.
   2. Every use adds 2 items (the ability, then Cursed Psy Horf's trigger); in a 4-player game each item takes 4 passes and its dice.
   3. A settle (`settleSteps`, 150) then ends at the cap with the stack not empty: in 12 of 12 draws for both "pass" and "use" on 20 of 26 sampled positions.
   4. The two settles stop at different items: "use" leaves 2–7 more items unresolved a draw.
   5. Whatever those items would do is missing from one score only, so the gain is that difference, not the move's.
   6. Measured, standard's judge, 40 draw sets of 12: step 19168 gain +6.1, use chosen 30 of 40; step 19977 +6.2, 22 of 40.
   7. Same positions, settles run to their end: +0.00 (3 of 40) and −0.13 (1 of 40); step 18448 −15.3 cut, −0.23 to the end.
   8. On an empty stack the ability's real gain is −2.06 a use (480 draws): 3¢ for a ⅓ chance of 4¢, a ⅓ chance of a loot card, a 1 damage.
   9. Seat 3's cents went 24 → 0–29 → 4 over the turn: no farming; the uses stop only while it is short of 3¢.
   10. Not a card bug: the engine resolves each item as written.
4. Tasks:
   1. [x] `settle` tells whether it ended (quiet, turn over, game over, no one to act) or hit the cap.
   2. [x] Standard: a move does not beat doing nothing when any settle of it, or of doing nothing, was cut off.
   3. [x] Go test: a cut settle never beats doing nothing; a finished one still can.
   4. [x] ADR 033 Decision 8.4 and 8.6: the rule.
   5. [x] Replay seed 28: finishes, or the guard hits elsewhere.
5. Fix (2026-11-17)
   1. `settle` returns false when `settleSteps` cut it off; `try` reports a cut over its draws.
   2. `uncut` (standard only): such a move scores at most doing nothing less `wAct`; no number changed.
   3. Tests: `TestUncut` (fails with the rule taken out), `TestSettleEnds`.
   4. ADR 033 Decision 8.4.3.
   5. Replay after the fix: seed 28 standard×4 ends with a winner at turn 69, 9017 intents (1443 not passes), no guard; longest turn 365 intents (was: guard at 30000, turn 110).
6. Checked (5.24)
   1. The fix is in `judge`'s input, by kind of prompt only: every paid or repeatable ability, loot play, and other move on a deep stack.
   2. `measure.go` (the card values) uses `try` too; its table is not regenerated here (no number changes); its stack positions are few.
   3. Hard plays out to the end of the turn (cap 120): every candidate is cut by design there; not changed, reported to the lead.

### [x] 19.200 The corner Menu covers a long right-hand seat name

1. Goal: the right column's seat name is never under the corner Menu, in any language.
2. Report (step 23 check phase, part 2, 2026-11-17)
   1. `make screenshots LOCALE=qps`, `screen-bots-table.png`: the Menu button covers the robot and most of "Bot 3 (Standard)" on the right.
   2. English, same scene: the name wraps beside the Menu, clear of it.
   3. Evidence: `screenshots/qps/screen-bots-table.png` in the check phase's scratchpad (not in git).
3. Cause: `Table.css`, `.player-right .opp-name::before` (23.12).
   1. The float that keeps the name clear of the Menu is 5.25rem wide, fit to the English "Menu".
   2. A longer label (qps, a translation) makes the button wider than the float.
4. Tasks:
   1. [x] The Menu button gives its width to the page: `--game-menu-width` on the root, kept current by a `ResizeObserver` (`GameMenu.tsx`).
   2. [x] The float takes that width plus the gap; English looks as before.
   3. [x] Test: components have no Vitest tests (wiki Frontend-tests, rule 2), so `bots.spec.ts` checks that the right bot's robot is clear of the Menu.
   4. [x] Screenshots: `bots.spec.ts`, English and qps.
5. Fix (2026-11-17)
   1. English Menu: 68 px; the float is that plus 1rem, 84 px, the old 5.25rem: English draws as before.
   2. The e2e check fails with the old float in qps and passes with the new one; `bots`, `layers` and `table` specs: 34 of 34 (English), `bots` 5 of 5 (qps).
   3. Screenshots: `screenshots/{en,qps}-after2-19.163/` in the check phase's scratchpad (not in git).

### [x] 19.201 A second `make site` fails: `wasm_exec.js` is read-only

1. Goal: `make site` (and so `make e2e`) runs again and again on one tree.
2. Report (merge of main into `bots`, 2026-11-17)
   1. `make site`, then `make e2e`: `cp: cannot create regular file '.cache/site/wasm_exec.js': Permission denied`; make stops, no e2e runs.
   2. Evidence: `merge/e2e-1.log` in the merge's scratchpad (not in git).
3. Cause (Makefile, since 12.1, `e75f2a43`)
   1. `site` copies `wasm_exec.js` from `go env GOROOT`; a toolchain Go downloaded keeps it in the read-only module cache (`-r--r--r--`).
   2. `cp` keeps the mode, so the copy is read-only too; the next `cp` cannot open it for writing.
4. Tasks:
   1. [x] Copy with a mode of its own: `install -m 644`, which replaces the file.
   2. [x] Checked (5.24): no other Makefile target or script copies from `GOROOT` (`grep -rn GOROOT Makefile scripts`).
5. Done when: `make site` twice in a row passes (2026-11-17: both runs passed); `make e2e` runs.

### [ ] 19.202 e2e: the long-game check tests time out in a full run

1. Goal: `growth.spec.ts` passes under a full parallel run.
2. Report (merge of main into `bots`, Chromium `make e2e`, 5 workers, 2026-11-17)
   1. Lines 59 and 67: "Test timeout of 30000ms exceeded" in `page.evaluate` (line 40).
   2. Rerun alone, 1 worker: both passed; line 59 took 24.0 s of its 30 s.
   3. Evidence: `merge/e2e-2.log` and `merge/e2e-2-evidence/` in the merge's scratchpad (not in git).
3. Cause: not found yet; a guess: the test runs close to its timeout even alone, so a loaded machine pushes it over.
4. Tasks:
   1. Find what takes 24 s alone; shorten it or give the test a timeout of its own.

### [ ] 19.203 e2e: the turn banner pass test misses its wait in a full run

1. Goal: `playback.spec.ts:1975` passes under a full parallel run.
2. Report (same run as 19.202)
   1. Line 2003: `page.waitForFunction: Timeout 5000ms exceeded` while waiting for the accepted pass.
   2. Rerun alone, 1 worker: passed (9.1 s).
   3. Evidence: as 19.202.
3. Cause: not found yet.
4. Tasks:
   1. Find which state the wait misses under load; wait for the exact state (5.16.10).

### [x] 19.204 Bot thinker: each move's context stays alive until the room ends

1. Goal: a bot move leaves nothing behind in the room.
2. Report (owner's review of `bots`, 2026-11-17): `think` makes a `context.WithCancel` per move; on a normal answer nobody cancels it (`botMove` only clears `r.thinkers[seat]`).
3. Cause: the child context stays registered with the room's context until the room ends: one per bot move, all game long.
4. Tasks:
   1. [x] `defer cancel()` in the thinker goroutine; `botMove` checks id and step, never the context.
   2. [x] `TestBotsThinkerContextsEnd`: under a parent that holds a goroutine per live child, 20 bot moves leave none; without the fix 19 are left.

### [x] 19.205 Random seats can put a bot on seat 0: nobody may save or end the game

1. Goal: seat 0 is always a human; a bot is never the host, anywhere (owner, 2026-11-17).
2. Report (owner's review): `shuffleSeats(seats, gameSeed)` (hub.go) shuffles bots too; save and end check `c.seat != 0`. One player and three bots: 3 deals in 4.
3. Cause: ADR 033 10.12 says the host sits on seat 0 and a bot never does; the shuffle broke that.
4. Tasks:
   1. [x] After the shuffle, a bot on seat 0 swaps with a human chosen from the same seed (`shuffleSeats`); a table without bots shuffles as before.
   2. [x] `NewRoom` refuses a bot on seat 0: every room, new, loaded or kept over a restart, is made there.
   3. [x] Paths checked (5.24): the lobby (a bot is never offered seat 0: `error.bot_seat`; the host leaving moves the next human there, 10.12); game start with random seats (fixed); a load (the save keeps the room's seats, so seat 0 is a human); a restart (`NewRoom`); the human host leaving a running game (no one is reseated; seat 0 stays theirs, away); `GameInfo.Host` (the table's host, a human's name); the client's Save and End (seat 0, a human).
   4. [x] `TestShuffleSeatsKeepsBotOffSeat0`; ADR 033 10.12.6.

### [x] 19.206 "Add bot" after the host left a table without bots fails once

1. Goal: "Add bot" works the first time after the host leaves.
2. Report (owner's review): `TableScreen.tsx:51` and `Hub.bot`: the server moves the sender to seat 0 and answers `error.bot_seat`.
3. Cause: the table showed seat 0 free with "Add bot"; `Hub.bot` first moves the sender into seat 0 (10.12.5), so the bot then asked for seat 0, now the sender's.
4. Tasks:
   1. [x] After that move, a `bot` for seat 0 seats the bot on the seat the sender left (10.12.5.1). `TestBotsAddOnFreedHostSeat`.

### [x] 19.207 A standard bot's search cannot be cancelled

1. Goal: a step, a pause or the room's end stops a standard bot's search at once.
2. Report (owner's review): `standardPick` takes no context.
3. Tasks:
   1. [x] ctx into `standardPick` and `try`, checked between candidates and between dice draws; a cancelled search returns `ctx.Err()`. `TestStandardCancel`.

### [x] 19.208 Bots think at a table no human is connected to

1. Goal: on a 1-CPU server, a table whose humans all left costs no CPU (lead, 2026-11-17).
2. Report (owner's review).
3. Found: not a bug. A player who disconnects and was not kicked is away (`Room.away`); any away seat pauses the game (`paused`), and `drive` then cancels every thinker and starts none. So with no human connected the bots do not think; the game goes on when one comes back.
   1. All humans can never be kicked: a kick needs a human's vote, and bots never vote (ADR 033, Decision 11.3).
   2. The empty game ends by its idle limit as before (`TestBotsEmptyGameEnds`).
4. Tasks:
   1. [x] Covered by `TestBotsWaitWhilePausedVotingOver` (the only player leaves: no thinker, a late answer dropped, the bot thinks again on return); no code change.

### [x] 19.209 A panic in a bot's memory crashes the server

1. Goal: a bad step in `Memory.Observe` costs one seat's memory, not the server.
2. Report (owner's review): `remember` runs on the room goroutine with no `recover`.
3. Tasks:
   1. [x] `Room.observe` recovers as `botWorlds` does: logged with replay data, that seat's memory `Reset`, counted as a panic (19.211), the game goes on. `TestBotsMemoryPanic`.

### [ ] 19.210 A looping bot plays until the game's hour limit

1. Goal: a bot that repeats a move without end stops within its turn.
2. Report (owner's review): the room has no per-turn cap on a bot's moves (the arena has `MaxTurnIntents`).
3. Tasks:
   1. [x] `botTurnActs` (150): each bot seat's moves that are not passes in the current turn; past it only forced answers until the turn ends; one log line. A rollback in the turn keeps the count; a load or restart starts over. `TestBotsTurnCap`; ADR 033 12.14.
   2. [ ] The arena's largest count of one seat in one turn, to check 150 is about 3× it: measured in the final check of the review fixes.

### [x] 19.211 A bot that panics every move floods the log

1. Goal: a repeated bot panic costs one stack, not one per move.
2. Report (owner's review): `logBotPanic` writes a full stack each time; `deploy/` sets no log size limit.
3. Tasks:
   1. [x] Full stack only for a room's first panic, then one line; after 5 panics of one seat in a game (`botPanicLimit`), that seat plays forced answers only, said once. `Choose`, `botWorlds` and `remember` count alike. `TestBotsPanicLimit`; ADR 033 12.12.5–6.
   2. [x] `deploy/`: systemd logs to journald, which caps itself; Docker keeps every line: 19.218.

### [x] 19.212 The engine version did not move with deck_order

1. Goal: a record replays only on an engine that makes the same steps.
2. Report (owner's review): `version.go` is still 0.5.4, already tagged in main; `deck_order` and `looked_at.deck` enter the step checksum.
3. Tasks:
   1. [x] Version 0.5.5, `deckVersion`, CanReplay refuses 0.5.4 and older naming deck_order. `TestCanReplay`, `TestCanReplayDeckVersion`; new records replay (the record tests).
   2. [x] StateMeaning stays 3: no saved field means something new; `deck_order` and the look's deck are events, not state.
   3. [x] Other places: saves load only on the same engine version (N-11), so a 0.5.4 save is refused as any other; record files and the website read `Version`; go.mod files require `v0.0.0` with a replace; no testdata holds a version. CHANGELOG has a line. No tag: releases come from main.

### [x] 19.213 Imagine copies the replay log, then drops it

1. Goal: a bot's world costs no copy of the game's save tracking.
2. Report (owner's review): `Clone` copies `saved.since` (grows all game); `Imagine` then sets `tracking{off: true}`.
3. Tasks:
   1. [x] `clone(keepSaved)`; `Imagine` uses `clone(false)`; `Clone` unchanged.
   2. [x] `BenchmarkImagine`, 200 runs × 3, a loaded machine (time is noise there): after 300 steps 396 → 377 KB and 114 → 96 allocs a world; after 3000 steps 622 → 448 KB and 278 → 107 allocs.

### [ ] 19.214 A player named like a bot gets the robot

1. Goal: the robot and the bot's level come from the seat (`Seat.bot`), never from a name's text.
2. Report (owner's review): a player whose nickname is "Bot 1 (Standard)" gets a robot.
3. Cause: `BotText` splits a line at the bot seats' names (`botNames`, `namePieces`); a human's name equal to one, or holding one, matched too.
4. Fix (decision): lines arrive as text, so a line is still split at names, but at every seat's name, the humans' too. The longest name wins; on a tie the human's, so a player's name never gets the robot.
   1. Not a server check of nicknames: the bot names are translated on each client, the server has no language files, and a later translation could match again.
   2. Not marks in the events: the client builds each line from seat numbers, and an invisible mark would end up in titles, aria labels and the e2e texts.
   3. The cost: in a line, a bot whose name a player also took shows no robot; in a seat's own place (its area, the table screen, the pick screen) it keeps it, read from the seat.
5. Tasks:
   1. [x] `seatMarks` (every seat, a bot with its level) replaces `botNames`; `namePieces` takes them and gives each bot piece its level. Vitest in `lobby.test.ts`.
   2. [x] Seat places draw the name from the seat: `SeatName` and `PlayerName` (`BotIcon.tsx`) in the player areas, the first-roll list, the pick screen; the table screen already did.

### [ ] 19.215 A bot's name with no robot in some places

1. Goal: every place that prints a player's name gives a bot its robot (5.26).
2. Report (owner's review): `StackPanel.tsx:123` (first roll), `Effects.tsx:548` (another player's loot play), `CardZoom.tsx:139` (a stack card's owner).
3. Cause: those print the name as plain text, not through `BotText`.
4. Fix: those three, and every other place found:
   1. `StackPanel` first-roll row (`PlayerName`), the last roll's tooltip, a line part with no role (a history line in the card zoom).
   2. `Effects` "plays" label; `CardZoom` owner; the challenge end's reason (`Overlays`); the own area in a replay (`PlayerArea`).
   3. The replay bar's seat line and the records list (19.216).
5. Checked, already right: the turn badge, the history panel, the stack rows, the action bar, the throw window, the vote and pause windows, the game end title, the choice dialog, the start wait, the opponent areas, the turn banner.
6. Checked, not drawn as text (title or aria label only): the history strip tiles, a deck's look, a present's label, Undo's title, a replay seat's hint. The rules website names no bot.
7. Final check (2026-11-18): `bots.spec.ts:220` failed in Chromium and WebKit: its first stack robot sat in the hidden last-roll tooltip this item added. The test now looks for a visible one; the app is right.

### [ ] 19.216 A replay of a game with bots shows "Bot N"

1. Goal: a replay names a bot and draws its robot as the game did.
2. Report (owner's review): `bindings/records` and `replay.ts:45` drop the record seats' `bot` and `bot_n`.
3. Cause: the binding's `Seat` has only seat and name; the record header has both (ADR 033, 16.5).
4. Tasks:
   1. [x] `records.Seat` gets `bot` and `bot_n`; the list's `players` are seats and its `winners` seat numbers, so the list names a bot as the game did. The bridge, `replayUpdate` and the replay bar carry them. `pkg/record` already had both.
   2. [x] Tests: `TestBotSeats` (Go), `records.test.ts`, and `replay.spec.ts` (a bot's name and robot in a replay).

### [ ] 19.217 e2e: the bot table test waits for icons, not for state

1. Goal: `bots.spec.ts` waits for the game state (5.16.10, TS-08).
2. Report (owner's review): `bots.spec.ts:170` polls the badge and stack for robot icons.
3. Tasks:
   1. [x] A store check `botItemWaits`: a bot's turn, its item on the stack, waiting for the page's player; the bot seats read from the store. Then the DOM checks.
   2. [x] Same fault in the Krampus test (a bot's turn by the badge's icon): now the store's active seat.

### [ ] 19.218 Docker deploys keep the server log without a size limit

1. Goal: a server that logs a lot cannot fill the host's disk.
2. Report (owner's review of `bots`, 2026-11-17, with 19.211): `deploy/` sets no log size limit.
3. Found: the systemd unit logs to journald, which caps its own size (`SystemMaxUse`, by default 10 % of the file system); the Docker files set no `logging` options, and Docker's default `json-file` driver keeps every line.
4. Not a bot bug: any server log grows so; not fixed in step 23.
5. Tasks:
   1. [ ] Docker and compose: `max-size` and `max-file` for the server's log; a line in wiki Server.md.

### [ ] 19.219 e2e: WebKit's turn banner pass test fails every time

1. Goal: `playback.spec.ts:1975` passes in WebKit.
2. Report (step 23 check phase, WebKit `make e2e`, 2026-11-17)
   1. Failed in both full WebKit runs (5 workers) and in every rerun: the failures of the first run with 1 worker, and alone with `--repeat-each 3` (3 of 3 failed, load about 5 – 9).
   2. Line 2003: `page.waitForFunction: Timeout 5000ms exceeded`; the wait for Pass live while the turn banner shows.
   3. Seed 114790418 in every run; Chromium, the same test alone, `--repeat-each 3`: 3 of 3 passed (10 – 11 s).
   4. Page at the failure: turn 2, "Start of turn", Pass enabled, no turn banner left.
   5. So in WebKit Pass does not become live before the banner is gone.
   6. Evidence: `.cache/e2e-evidence/23-webkit/alone-1975-evidence/` and `alone-1975*.log` (not in git).
3. Cause: not found yet.
   1. 19.203 is the same line, Chromium, only under a full run; this one is WebKit, also alone.
4. Tasks:
   1. Find what keeps Pass disabled during the banner in WebKit: the server's priority, or the client's playback.
   2. Wait for the exact state (5.16.10).

### [ ] 19.220 e2e: WebKit table tests time out under a full run

1. Goal: a full WebKit `make e2e` (5 workers) passes on this machine.
2. Report (step 23 check phase, 2026-11-17), WebKit only
   1. Run 1 (b1546638, 22:52 – 23:22): 218 passed, 92 failed, 12 skipped, 4 did not run, 30.6 min. Load average up to 50 on 12 cores: another session's `go test` and `tsc` ran at the same time.
   2. Its failures again, 5 workers: 26 passed, 66 failed (11.0 min, load 18 – 35).
   3. Those 70 (66 and the 4 that did not run), 1 worker: 69 passed, 1 failed, 19.219 (17.9 min, load 4 – 18).
   4. Run 2 (about bb089e32, 23:55 – 00:19): 295 passed, 18 failed, 12 skipped, 1 did not run, 24.2 min; load 6 – 26, WebKit's own processes most of it.
   5. Its 19 again, 1 worker: 18 passed, 1 failed, 19.219 (5.1 min).
   6. Kinds: no `main "Turn …"` within 5 s after `startGame` (most of them), then the 30 s test timeout with the page closed; a few animation checks (`effect-fly`, `card-zoom`, a deep-equal of arrow points) missed under load.
   7. A WebKit test takes 15 – 35 s at 5 workers; the same tests 10 – 15 s alone.
   8. Evidence: `.cache/e2e-evidence/23-webkit/` (`run1-evidence`, `rerun1-evidence`, `rerun2-evidence`, `run2-evidence`, `rerun3-evidence`, logs and load logs; not in git).
3. Cause: not found yet; most likely the machine: five WebKit workers with two to four pages each fill the cores (19.189 saw the same at game start).
4. Tasks:
   1. Measure a full WebKit run on a quiet machine; if it still fails, find what blocks the pages at game start.
   2. Or give WebKit fewer workers in `make e2e`; decide with the owner.

### [x] 19.221 An imagined world names the loot card another seat is playing

1. Goal: `Game.Imagine` names no card the seat cannot know (ADR 033, Decision 2.13).
2. Report (owner's review of `bots`, 2026-11-18)
   1. New test `TestImagineNamesNoHiddenCard` (`cards/imagine_test.go`).
   2. It scans the imagined state's JSON for cards the seat cannot know.
   3. Fails in `set b2` step 77, `set fsp2` 28, `set r` 62, `all sets, 2 players` 11.
   4. Always `.activating.ability.card`; no other field, with it masked.
3. Cause: `relabelHidden` leaves `Game.Activating` as it is.
   1. A loot card stays in hand while its player picks mode and targets.
   2. The view shows `Activating` to that player only (`activatingSource`).
   3. So another seat's copy redeals the hand card, but `Ability.Card` keeps the real name.
   4. The copy is also inconsistent: the source is one card, the ability another's.
4. Reach: most likely none today.
   1. A bot thinks only when the prompt is its own (`wantsMove`).
   2. While `Activating` is open, the prompts are the activating player's.
5. Tasks:
   1. [x] `TestImagineNamesNoHiddenCard`: every step of `cloneSetups`, every seat.
   2. [x] Fix (owner, 2026-11-18: rename to the redealt card): `relabelHidden` sets `Activating.Ability.Card` to the card dealt to its source, when the source is a hand the seat cannot see.
   3. [x] The copy then holds a mode or targets picked for another card: the test plays 60 random steps on each such copy (168 of them), with `CheckInvariants`; no panic, no refusal.
   4. [x] ADR 033, Decision 2.13.5 – 2.13.6; wiki Rules-engine.
6. Owner notes (2026-11-18)
   1. Owner marks 19.221 solved.

### [ ] 19.222 A room used off turn is refused by R-CARD-36, not R-CARD-33

1. Goal: the refusal cites the rule that says it directly.
2. Report (owner, 2026-11-18, 24.6 review)
   1. Cain activates Bomb Bum on Isaac's turn; refused by R-CARD-36.
   2. R-CARD-33: only the active player uses a room's activated abilities.
   3. R-CARD-36: a room's "you" is the active player (Requiem).
3. Cause (the engine)
   1. `activate.go` denies a room off turn with R-CARD-36.
   2. The situation stack check copies it (`situation_stack.go`).
4. Tasks:
   1. The refusal and the stack error cite R-CARD-33.
   2. Places about a room's "you" keep R-CARD-36.
   3. Check every "only the active player" refusal, all sets (5.24).
   4. Tests check the rule ID, from the rules text (5.25).
5. Done (2026-11-18)
   1. `activate.go` and the situation stack error cite R-CARD-33.
   2. Checked: `refuseOnlyYourTurn` is used only there; no other such refusal.
   3. Kept R-CARD-36: a room's "you" (triggers, `rooms.go`, `allowed.go`).
   4. `TestOnlyTheActivePlayerUsesRooms` now checks the rule ID.
   5. It passed for the wrong reason: Cain had no priority (R-PRIO-01).
   6. Now Isaac's room use waits on the stack and Isaac passes first.
   7. Blood Donation's copy of that check, with the same flaw, is removed.
   8. The Bomb Bum situation file expects R-CARD-33.
6. Renumbered from 19.197 at the merge with bots (owner, 2026-11-18).

### [ ] 19.223 No valid target is refused by R-ABIL-06, a fizzle rule

1. Goal: a card or ability with no valid target is refused by its own rule.
2. Report (24.12 bulk move, 2026-11-18)
   1. Lil Battery with no spent item is refused by R-ABIL-06.
   2. R-ABIL-06: a target gone on resolution fizzles; not a refusal.
   3. No rule says a card can't be played without a valid target.
3. Owner (2026-11-18): forbid it; else anything plays anytime.
   1. Newcomers would not understand a card with nothing to do.
4. Cause (the engine)
   1. `targetsAvailable` in `activate.go` denies with R-ABIL-06.
   2. It serves loot plays and activations alike, all sets.
5. Tasks:
   1. New rule R-ABIL-40; Q-55 records the House basis.
   2. `targetsAvailable` cites R-ABIL-40, both denials.
   3. Fizzles on resolution keep R-ABIL-06.
   4. Tests and situation files that expect the refusal: R-ABIL-40.
   5. Search every refusal with R-ABIL-06, all sets (5.24).
6. Done (2026-11-18)
   1. R-ABIL-40 in `abilities.md`; Q-55 and its "Rulings to revisit" row.
   2. `targetsAvailable` cites R-ABIL-40 in both denials.
   3. Checked: no other refusal cites R-ABIL-06; the rest are fizzles.
   4. The D6 test and the Lil Battery file expect R-ABIL-40.
   5. Wiki `Client.md` cites R-ABIL-40.
7. Renumbered from 19.198 at the merge with bots (owner, 2026-11-18).

### [x] 19.224 Wrong reward: Boil gives 3 loot, not 3¢

1. Goal: Boil pays what its printed card shows.
2. Report (owner, 2026-11-18)
   1. Boil's reward is wrong; it must be 3¢.
3. Cause (card data)
   1. The printed card shows 3¢ (`images/en/g2/boil.webp`).
   2. foursouls.com shows "3x" with the loot icon.
   3. `scraper build` copied it into `data/g2.json` as 3x Loot.
   4. `cardgen` gave the engine card `RewardLoot`, 3.
   5. Not a possible steal: Boil steals nothing (unlike 19.24).
   6. So `scraper build` had no reason to stop on it.
4. Tasks:
   1. Override in `pkg/card_db/overrides/g2.json`; rebuild `data/g2.json`.
   2. Engine card: 3¢.
   3. Check every monster's printed reward box, all sets (5.24).
   4. Rules engine version up: a kill of Boil pays differently.
5. Done (2026-11-18)
   1. Override sets Boil's printed reward box: 3¢.
   2. `scraper build -origin g2` changed only Boil in `data/g2.json`.
   3. `boil.go`: `RewardCents`, 3.
   4. `TestBoilReward`: a kill pays 3¢ and no loot; fails on the old card.
   5. Checked all 170 monsters with a reward, every set (5.24).
   6. Each printed reward strip next to its `card_db` value, by eye.
   7. Boil was the only one that differed.
   8. Every monster has a reward in `card_db`; none to check apart.
   9. Rules engine 0.5.6.
   10. Old records replay apart from a Boil kill on.
   11. Engine and data only; no screen change, no screenshots.
6. Owner notes (2026-11-18)
   1. Owner marks 19.224 solved.

### [x] 19.225 A forced attack is refused by R-ABIL-12, a static ability rule

1. Goal: a forced attack's refusal cites the rule that says it.
2. Report (24.14 bulk move, 2026-11-18)
   1. Monster Manual on the Leech; Isaac ends the turn first.
   2. Refused by R-ABIL-12: static abilities, always true.
   3. Monster Manual's ↷ is an activated ability (R-ABIL-27 effect).
   4. R-ATK-03: a forced attack on a target must be obeyed.
3. Cause (the engine)
   1. `prompt.go` denies an end of turn with R-ABIL-12.
   2. Three denials: `MustAttack`, `MustAttacks`, the random attack (Q-31).
4. Tasks:
   1. Each denial cites the rule that fits: R-ATK-03, R-ABIL-21, …
   2. Check every card that sets them, all sets (5.24).
   3. The Monster Manual file then checks `"rule": "R-ATK-03"`.
   4. File: `cards/b2/testdata/situations/monster_manual/forces-an-attack-on-the-monster.json`.
5. Done (2026-11-18)
   1. `MustAttack` and `MustAttacks` denials cite R-ATK-03.
   2. Checked cards: Monster Manual, Ambush, Lust for Blood, Sisters Vis.
   3. Also Friendly Ball, Blind Rage, Blood Lust, Curse of Blood Lust.
   4. Each forces an attack; R-ATK-22 builds on R-ATK-03 too.
   5. The random minion attack cites R-KRAMPUS-13, its own rule (Q-31).
   6. The Monster Manual file expects R-ATK-03.
   7. Other R-ABIL-12 denials are a card's static "can't"; they fit.
6. Owner notes (2026-11-23)
   1. Owner marks 19.225 solved.

### [x] 19.226 The Bone's soul is refused by R-ABIL-09, a controller rule

1. Goal: the refusal cites the rule that says it.
2. Report (24.14 bulk move, 2026-11-18)
   1. The Bone becomes a soul and "loses all abilities".
   2. Its ↷ is then refused by R-ABIL-09.
   3. R-ABIL-09: only the controller uses an item's abilities.
   4. The Forgotten is its controller.
   5. R-CARD-38: such a soul keeps its abilities unless it says so.
   6. So the card text and R-CARD-38 say why, not R-ABIL-09.
3. Cause (the engine)
   1. `activatable` in `activate.go` denies a soul with R-ABIL-09.
   2. Unless `soulKeepsAbilities`; so the role decides, not the text.
4. Tasks:
   1. A soul with no abilities: cite the rule that fits (R-CARD-38).
   2. Check every refusal with R-ABIL-09, all sets (5.24).
   3. `TestTheBoneSoulHasNoAbilities` then expects that rule.
   4. Then it can move to a situation file.
5. Done (2026-11-18)
   1. `activatable` denies an item soul with no abilities by R-CARD-38.
   2. Other R-ABIL-09 denials: a card the player doesn't control; they fit.
   3. `TestTheBoneSoulHasNoAbilities` moved to a step in
      `the_bone/deals-damage-then-becomes-a-soul.json`.
6. Owner notes (2026-11-23)
   1. Owner marks 19.226 solved.

### [x] 19.227 The next roller gets no Throw button; everyone sees "throwing…"

1. Goal: the player the game waits on always gets the Throw button.
2. Report (owner, 2026-11-18)
   1. Sometimes the second player to roll gets no Throw button.
   2. That player waits; every other player sees them "throwing…".
   3. The first-player roll, no tie, on a dedicated server.
   4. Their own die shakes; no button.
   5. Close and reconnect: the button comes.
3. Cause (the client)
   1. `sent` is the step an intent was sent at (`act` in `store.ts`).
   2. The buttons wait while `sent` equals the step shown.
   3. Leaving a game never cleared it; only a `welcome` did (19.86).
   4. A dedicated server keeps the connection between games: no `welcome`.
   5. The next game counts steps from 0 again.
   6. A seat asked at the old `sent` step is blocked for good.
   7. 2 players: the second roller is asked at step 1.
   8. A reconnect sends a `welcome`; that is why it helps.
4. Not the cause of 19.53 and 19.162
   1. Those e2e pages are new: `sent` starts empty.
   2. They are left open as they were.
5. Tasks:
   1. Leaving a game clears every state keyed on its steps.
   2. 5.26: check every step-keyed client state.
   3. Vitest: the next game's step 1 lets the player act.
6. Fix (2026-11-18)
   1. `stopPlayback` in `store.ts` clears the step-keyed state.
   2. Every way out of a game runs it: Leave, `table`, `saved`, an ending notice.
   3. Cleared: `sent`, `aimed`, `aiming`, `selected`, `explained`, `behind`.
   4. Cleared: `serverStep`, `explainedStep`; `forgetDeals` in `animations.ts`.
   5. Checked, no change: `TurnActions`, `EndTurn` (component state; unmounts).
   6. Checked, no change: `ChoiceBack` kept card (one flight), `ModeDialog` key.
   7. Vitest: `a left game forgets its steps`; `forgetDeals` in `animations.test.ts`.
   8. Wiki: `Client.md`, next to the 19.86 line.
7. Owner notes (2026-11-18)
   1. Owner marks 19.227 solved.

### [x] 19.228 `--diagnose` names every WebKit GPU "Apple GPU"

1. Goal: the report names the GPU that really draws.
2. Report (owner, 2026-11-18, 0.6.2, Linux)
   1. Intel `i915`, WebKitGTK 2.54.2; every variant says "Apple GPU".
3. Cause
   1. WebKit masks `WEBGL_debug_renderer_info` on every system.
   2. It returns a fixed "Apple GPU" to pages.
   3. So the `llvmpipe` check (ADR 035 item 4.4) never fires on WebKit.
4. Tasks:
   1. On WebKit, take the GPU from Go, not WebGL; ADR 035 in place.
   2. 5.26: check every other use of the WebGL renderer string.
5. Fix (2026-11-18, with 25.3)
   1. `diag.Masked`: Linux and macOS (WebKit) hide the renderer.
   2. The table says "hidden by WebKit" there; Windows keeps the name.
   3. The `llvmpipe` flag only where the name is real.
   4. New flag: `LIBGL_ALWAYS_SOFTWARE=1` in the environment.
   5. The GPU from Go: the system lines already name driver and vendor.
   6. 5.26: `probe.ts` is the only reader of the WebGL renderer.
   7. Test: `TestBestAndFlags` (Linux ignores it, Windows flags it).
   8. ADR 035 items 3.10, 4.4.1 in place.
6. Owner notes (2026-11-19)
   1. The 0.6.3 Linux report shows "hidden by WebKit" in every row.
   2. Owner marks 19.228 solved.

### [ ] 19.229 Linux: the app hangs when the first roll's dice fall

1. Goal: a computer that can't play sound still plays the game.
2. Report (owner, 2026-11-19, 0.6.3, Linux)
   1. A game hangs as the "who goes first" dice fall on the table.
   2. Log: `GStreamer element autoaudiosink not found. Please install it`.
   3. Then, in `WebKitWebProcess`: `GLib-GObject-CRITICAL`, a NULL instance.
   4. `gst-libav` was installed; `gst-plugins-good` likely not.
   5. `--diagnose` passed the MP3 check: `canPlayType` knows the decoder only.
3. Findings so far (not yet confirmed)
   1. No game code waits on a sound; `playSound` only listens for its end.
   2. So the page's web process itself likely hangs on the first sound.
   3. `autoaudiosink` is in the GStreamer good plugins.
4. **Owner** check: install `gst-plugins-good`; does the hang go away?
5. Tasks, once confirmed:
   1. The game must not hang without an audio sink (5.24: every sound).
   2. Linux: Go finds the GStreamer sink before the window opens.
      1. Missing: sounds off, and a notice names the package.
   3. `--diagnose` flags a missing audio sink, not only a decoder.
   4. Wiki First-start: the Linux packages include the good plugins.
6. Confirmed (owner, 2026-11-19)
   1. With `gst-plugins-good` installed the game plays through the roll.
   2. So a missing audio sink hangs the page's web process.
7. Owner (2026-11-19): do tasks 5.3 and 5.4 now.
   1. 5.4: list every package found: WebKitGTK, good plugins, libav.
   2. Tasks 5.1, 5.2 (sounds off, a notice) wait for the owner.
8. Done (2026-11-19)
   1. `diag.ReadAudio`: plugin files in the GStreamer folders and `GST_PLUGIN_*`.
   2. Report line "Sound:"; flags name the packages per distro.
   3. The probe's MP3 flag only where Go can't tell (not Linux).
   4. Packages: wiki First-start, `release/README.txt`, `diag.Packages`.
   5. Test: `TestAudio`; ADR 035 item 2.7; UC-48 item 2.3.

### [x] 19.230 Big cards and dice show over the game's settings

1. Goal: the game menu and its settings cover everything on the table.
2. Report (owner, 2026-11-19)
   1. Settings opened from the game menu during a match.
   2. Big cards and dice are drawn on top of the settings.
3. Cause (the client, ADR 015)
   1. The game menu and its settings use the `overlay` layer (90).
   2. `zoom` (100), `effects` (110) and `trail` (120) are above it.
   3. That order is for game events over a dialog the game opens.
   4. The menu is opened by the player; it should cover them.
4. Tasks:
   1. A `game-menu` layer above `trail`, under the aiming arrow.
   2. The game menu, its end question and its settings use it.
   3. 5.26: check every other `overlay` window.
   4. e2e: the settings cover a zoomed card.
5. Fix (2026-11-19)
   1. `--z-game-menu` (125): under `aim`, over `trail`, `effects`, `zoom`.
   2. `GameMenu.tsx`: menu, end question, settings take `game-menu-overlay`.
   3. 5.26: checked, no change: lost, paused, game over (game states).
   4. 5.26: checked, no change: End turn question, reconnect badge, notices.
   5. They stay under effects: a game event must be seen (ADR 015 item 6.2).
   6. e2e: `the game settings cover a zoomed card (19.230)`.
   7. It fails without the fix: the zoom is drawn on top.
   8. ADR 015 item 7 and Neutral 3; wiki `Layers.md` row `game-menu`.
6. Owner notes (2026-11-19)
   1. Owner marks 19.230 solved.

### [ ] 19.231 e2e: the draft "who has picked" test reads offers before they come

1. Goal: the draft tests wait for the offers before they read them.
2. Report (the 19.230 gate, 2026-11-19, WebKit)
   1. `draft.spec.ts` "others see who has picked, not what" timed out.
   2. It waited for `offer-`: an empty card id.
   3. Seed 2697923921; evidence in `.cache/e2e-evidence/19.230-draft-webkit/`.
3. Cause (the test; the app was right)
   1. The page snapshot shows the five offers on screen.
   2. `offersOf` reads the store once; line 108 called it with no wait.
   3. A slow WebKit page had no `setup` frame yet: no offers.
   4. The first test polls first (`expect.poll`); this one did not.
4. Tasks:
   1. One helper waits for n offers, then returns them (18.10).
   2. 5.26: every `offersOf` call in the e2e tests.
5. Fix (2026-11-19)
   1. `offersReady(page, n)` in `draft.spec.ts`: polls, then reads.
   2. 5.26: all four `offersOf` reads checked.
   3. Lines of the first test: already after a poll; now use the helper.
   4. The "who has picked" test: both reads now wait.
   5. `draft.spec.ts` with `--repeat-each 3`: 18 passed, both browsers.

### [~] 19.232 Trick or Treat: no way to see how much more damage a player takes

1. Goal: a player sees how much extra damage they take now.
2. Report (owner, 2026-11-19)
   1. Trick or Treat, Trick side: Ghostly Trickery rolls 1–2.
   2. "Damage you would take is increased by 1 till end of turn."
   3. Each attack start rolls again; the +1s add up.
   4. Nothing on the table shows the total; only history lines.
3. Cause (the engine view, V-41)
   1. `IncreaseDamageTaken` adds a `StatDamageTaken` boost.
   2. `playerSources` sends HP, ATK and roll sources only.
   3. `statKeys` has no key for `StatDamageTaken`.
   4. So the client never gets it; Daddy Haunt (b2) is hidden too.
4. Display (owner, 2026-11-19)
   1. A badge on the character card, as HP and ATK: red, "+N".
   2. Shown only while the total is above 0.
   3. Its title: "Each time you take damage, you take N more".
   4. Zoom line: "Damage taken +3 = +2 Trick/Treat (this turn) + 1 Daddy Haunt".
   5. Sources of one card add up: one "+2" line, not two "+1" lines.
   6. Not on the rule card: it is shared; the effect is on one player.
   7. Not in the attack line: it changes every damage, bombs too (owner).
5. Tasks:
   1. Engine: key `damage_taken` in `statKeys`; `playerSources` adds its parts.
   2. `protocol.ts`: the new stat name; `stats.ts` effect and lines.
   3. `Card.tsx`: the badge; its words in `en.json` (ADR 021).
   4. 5.24: every card that changes damage a player takes, all sets.
   5. 5.26: other player stats with an amount and no view.
      1. At least: attack tax, cheaper $ abilities, max hand size.
      2. The owner wants them all shown; see item 6.
   6. Tests: Go view test with Ghostly Trickery twice and Daddy Haunt.
   7. Vitest `stats`; e2e in `challenge-trick.spec.ts` from a saved game.
   8. Before and after screenshots (rule 4).
   9. UC-42, ADR 028 or wiki Client if their text changes.
6. Other player effects (owner, 2026-11-19)
   1. Find one way to show every effect on a player.
   2. Most now show nowhere once their card is gone.
   3. Proposal and its ADR wait for the owner; then sub-steps.
7. Moved (owner, 2026-11-19): the same logic as every other player effect.
   1. Decision: ADR 037; plan: 18.28–18.32.
   2. The fix is 18.29.

### [x] 19.233 A Roll- result skips the order of same-time roll triggers

1. Goal: a roll ability's result and a "when you roll N" trigger are ordered by R-ABIL-15.
2. Report (24.15 bulk move, 2026-11-23)
   1. Cursed Horf in a slot; Isaac rolls a 2 for Mystery Sack.
   2. Both trigger as the roll resolves (R-DICE-06, R-ABIL-24).
   3. Cursed Horf resolves first: Isaac dies, the penalty finds no loot card.
   4. Then the Sack's "Loot 1" resolves: the dead Isaac keeps the card.
   5. Nobody was asked the order.
3. Cause (the engine)
   1. `stack.go` pushes the result trigger (`RollFor`) as the roll resolves.
   2. The roll triggers are placed after it, at the next priority.
   3. So they always resolve first; `ChooseTriggerOrder` never sees the pair.
4. Rules
   1. R-ABIL-24: the result is a trigger; the roller controls it.
   2. R-ABIL-15: triggers at once are ordered; each player orders their own.
   3. Cursed Horf's trigger is the active player's (R-CARD-10).
   4. Open: does the result trigger count as "at once" with them?
5. Tasks:
   1. Decide with the owner; a Q-item if the rules text is unclear.
   2. Check every roll trigger against every Roll- ability, all sets (5.24).
   3. The file then checks the loot and its discard.
   4. File: `cards/b2/testdata/situations/cursed_horf/rolling-a-2-deals-2-damage.json`.
6. Owner (2026-11-23): Isaac picks the order, as for other triggers at once.
7. Done (2026-11-23)
   1. `stack.go`: the result trigger joins `PendingTriggers` (R-ABIL-15).
   2. One shared place: every Roll- card against every roll trigger, all sets.
   3. Same controller: asked; another player's: turn order, no question.
   4. `Clone` copies its new fields; `CloneRules` lists them.
   5. Cursed Horf file: Horf first, so the Sack loots before the death.
   6. It checks the question, the order, and A Penny! in the loot discard.
   7. Tests that roll with Mystery Sack or The Butter Bean answer the order.
   8. They keep the old order: the result first, the other trigger resolves first.
   9. Go: Charged Baby, Crystal Ball, Holy monsters, Hourglass, Fruitcake, …
   10. Files: 15 in `cards/b2/testdata/situations/`, R-ABIL-15 in each source.
8. Owner notes (2026-11-23)
   1. Owner marks 19.233 solved.

### [x] 19.234 Situation files: a monster check with only `card` checks nothing

1. Goal: every `expect` entry checks what the wiki says it means.
2. Report (24.17 bulk move, 2026-11-23)
   1. `{"card": "fly"}` in `expect.monsters` checks nothing.
   2. `"dead": false` also passes for a card in a deck or anywhere else.
   3. The wiki says `dead: false` means a slot holds the card.
   4. Seen in the Peep and Mom files of 24.17.
   5. Owner (2026-11-23): fix it now.
3. Cause (the situation runner, `situation_expect.go`)
   1. `checkMonster` checks the slot only for `slot` or a number field.
   2. `dead: false` is `!found && leftPlay`: false also off the table.
   3. So a file can pass while it checks less than it says.
4. Tasks:
   1. A monster entry without `dead: true` needs the card on top of a slot.
   2. With `slot`, that slot; without, any slot, in slot order.
   3. The mismatch says it is in no slot and lists the slot cards.
   4. `dead: true` keeps its meaning.
   5. 5.26: every other check with only its key, a false or an empty value.
   6. Go tests: a pass and a fail for each fix.
   7. Rerun every situation file; fix each failing one from the rules (5.25).
   8. A rules bug found that way: its own 19 item.
   9. Wiki `Situation-payload.md`; ADR 034 if it drifts.
   10. Wiki: the missing `setup.bonus_souls` line (24.16).
5. Done (2026-11-23)
   1. `checkMonster`: without `dead: true` the card must top a slot.
   2. With `slot`, that slot; else any slot, in slot order.
   3. Else: "monster fly is in no slot, options [...]", the slot cards.
   4. `dead: false` now says the same as no `dead`.
   5. `dead: true` unchanged: in no slot, and in a discard or souls.
6. 5.26: other checks with only a key, a false or an empty value
   1. Fixed: a player entry with only `player` checked nothing.
   2. Fixed: an empty `after`, `monsters`, `counters`, `events` checked nothing.
   3. Fixed: an empty `decks`, `discards`, `deck_bottoms` map, too.
   4. Also a player's empty `counters` list; each is now a mismatch.
   5. Fixed: `decks` or `deck_bottoms` `[]` for a deck passed always.
   6. Now `[]` expects that deck to be empty, as other card lists.
   7. Fixed: an `events` seat no player has; `none` passed always.
   8. Fine: player `dead: false` and `over: false` compare the value.
   9. Fine: counters with `count` 0 need the card; none on it.
   10. Fine: `prompt: {}` checks a question is open (documented).
   11. Fine: `prompt.options: []` never matches a question.
   12. Fine: `[]` in `discards`, `resolved`, `resolved_rolls`, `winners`.
   13. Fine: `[]` in `items`, `hand_cards`, `soul_cards`, `deactivated`.
   14. Fine: `events` without `none` needs one; `allowed` false a refusal.
   15. Fine: a `slot` with `dead: true` fails on the slot's card.
7. Situation files that failed after the fix: 1 of 343.
   1. `the_d10/covers-a-monster-on-a-3.json`, step 1.
   2. It checked the covered Fly as `dead: false`.
   3. A covered card is not in play (R-ZONE-10): in no slot.
   4. It had checked only that the Fly was in no discard or souls.
   5. Now: an empty monster discard, no souls for either player.
   6. The end check still shows the Fly back in slot 1 (R-ZONE-11).
   7. The other 48 `card`-only and 8 `dead: false` entries hold.
   8. No rules bug found; no new item.
8. Tests and docs
   1. Go: `TestSituationExpectChecksFail`, `…ResolvedAndEvents`, `…DeckBottoms`.
   2. A pass and a fail for each fix; `rightExpect` adds `{"card": "boss"}`.
   3. Wiki `Situation-payload.md`: Checks, the example, `setup.bonus_souls`.
   4. ADR 034: no drift; unchanged.
9. Owner notes (2026-11-23)
   1. Owner marks 19.234 solved.
   2. The totals table correction (219 to 224 items) is fine.

### [x] 19.235 A setup with Krampus in a slot lets the active player skip it

1. Goal: a situation setup in the action phase keeps Krampus's duty.
2. Report (24.19 bulk move, 2026-11-23)
   1. Setup: Isaac active, open action phase, Krampus in slot 1, 1 attack left.
   2. Isaac ends his turn without attacking; it is allowed.
   3. Krampus: "The active player must attack this once each turn if able."
   4. R-ATK-03, R-ATK-22: the forced attack must be obeyed.
   5. The wiki says a setup starts after the start-of-turn triggers.
   6. So Krampus's start-of-turn duty should hold in that turn.
   7. `TestKrampus` relied on it: Isaac's own end of turn passed first.
3. Cause (the situation setup)
   1. Krampus sets `Turn.MustAttack` by two triggers in `krampus.go`.
   2. `AtStartOfEachTurn` and `WhenThisEntersPlay`.
   3. A setup puts cards in slots with no trigger and no turn start.
   4. So the duty is never set for the setup's own turn.
4. Tasks:
   1. Decide with the owner: the setup sets each start-of-turn duty, or a field.
   2. Check every start-of-turn "must attack" card, all sets (5.24).
   3. E.g. Blind Rage, The Harbingers, challenge minions (Q-31).
   4. The Krampus file then may check Isaac's own refused end of turn.
   5. File: `cards/fsp2/testdata/situations/krampus/must-be-attacked.json`.
   6. It starts in Isaac's end phase, so it does not rely on this bug.
5. Owner notes (2026-11-23)
   1. A field, not derived from the cards in the slots.
   2. A card in a slot does not prove its duty is in force.
   3. A player may have stopped it, e.g. with an eternal card's ability.
   4. So the setup names the duties that hold this turn.
   5. Without the fields no duty is in force, as before.
6. Done (2026-11-23)
   1. Setup fields: `must_attack`, `must_attacks`, `must_attack_deck`.
   2. They set `Turn.MustAttack`, `MustAttacks`, `MustAttackDeck`; no own logic.
   3. `must_attack`: a ref the active player may attack now; else options.
   4. A player's character counts only while players can be attacked (R-ATK-20).
   5. Set after a declared attack counted: the turn as the setup starts.
   6. Allowed in `start`, `loot`, `action`; start-of-turn triggers are done (R-TURN-03).
   7. `phase: end`: an error naming R-ATK-03; the end is declared.
   8. Negative numbers are errors.
   9. No field for the random minion attack (R-KRAMPUS-13, Q-31).
   10. It is a "while" effect; only `RandomAttackMade` is turn state.
   11. Its one hand-set use is a challenge Go test; challenges stay Go (24.3).
   12. The dump writes the duties into `setup`; no todo for them.
   13. A `must_attack` the setup can't name stays a todo.
   14. New file: `krampus/isaac-must-attack-it-this-turn.json`.
   15. Isaac's end refused (R-ATK-03); only Krampus offered; then he may end.
   16. Go tests: `situation_duty_test.go`, a dump test, a strict-read case.
   17. Wiki `Situation-payload.md`: Attack duties; ADR 034 10.23, 10.24.
   18. A stacked attack roll on the `must_attack` card: an error, R-ATK-22.
7. Checked (5.24): every card that sets a duty, all sets.
   1. Start of turn: Krampus (fsp2), The Harbingers, Blind Rage (r).
   2. Other triggers: Portal, Conquest, Envy, Ambush (b2); Gaper, I Am Error! (g2).
   3. Also Gutted Fatty, Challenge Room, Lust for Blood, Friendly Ball (r).
   4. Also Blood Lust (r), Curse of Blood Lust, Boss Rush! (fsp2).
   5. Activated: Monster Manual (b2), Sisters Vis (r, a question only).
   6. Challenge: Pilfering Krampus (Normal), `MustAttackRandom`.
   7. Helpers: `mustAttackThis` (fsp2, r), `ForceAttacks`, `AddDeckAttack`.
8. Checked files and tests: none built a duty by hand but one.
   1. b2 files: ambush, conquest, envy, portal, monster_manual (2).
   2. fsp2 files: krampus (2), curse_of_blood_lust, boss_rush, head_of_krampus (2).
   3. b2 blood_lust (2), mega_battery: no duty in them.
   4. Each sets its duty by the card's own action; it tests the card.
   5. So none changed; a field there would skip what they test.
   6. r Go tests: blind_rage, blood_lust_r, challenge_room, friendly_ball.
   7. Also gutted_fatty, lust_for_blood, sisters_vis, the_harbingers.
   8. Also dogma, the_clicker; g2: gaper, i_am_error.
   9. All reach the duty by a turn start or a card; none set by hand.
   10. Challenge `pilfering_krampus_norm_test.go` sets two by hand.
   11. `RandomAttackMade` and `MustAttack`; it starts a challenge, so stays Go.
9. Owner notes (2026-11-23)
   1. Owner marks 19.235 solved.

### [x] 19.236 ? Card with nothing to copy is refused by R-ABIL-04

1. Goal: the refusal cites the rule that says it.
2. Report (24.19 bulk move, 2026-11-23)
   1. No item with a ↷ ability is in play; Isaac plays ? Card.
   2. Refused by R-ABIL-04: targets are picked as the ability goes on the stack.
   3. R-ABIL-40: a loot card with no valid target can't be played.
   4. So R-ABIL-40 says why, not R-ABIL-04.
3. Cause (the engine)
   1. `prompt.go` denies the copy with R-ABIL-04 (`refuseNothingToCopy`).
   2. Other R-ABIL-04 uses there are questions, not refusals.
4. Tasks:
   1. The denial cites R-ABIL-40.
   2. Check every copy refusal and every R-ABIL-04 denial, all sets (5.24).
   3. The file then checks `"rule": "R-ABIL-40"`.
   4. File: `cards/fsp2/testdata/situations/questionmark_card/needs-an-item.json`.
5. Done (2026-11-23)
   1. `prompt.go` denies a copy with nothing to copy by R-ABIL-40.
   2. Checked: no other refusal cites R-ABIL-04; its other uses are questions.
   3. The ? Card file checks `"rule": "R-ABIL-40"`.
6. Owner notes (2026-11-23)
   1. Owner marks 19.236 solved.

### [x] 19.237 Lord of the Pit is usable with no attack to cancel

1. Goal: a card that cancels an attack needs an attack to cancel.
2. Report (24.20 bulk move; owner, 2026-11-23)
   1. Lord of the Pit: "↷: Cancel an attack. That player may attack an additional time this turn."
   2. With no attack going on it taps and does nothing.
   3. 24.20 allowed it: "Cancel an attack" names no target.
   4. Owner: only allow a valid attack; with none there is nothing to cancel.
   5. So the attack is what it acts on: its target (R-ABIL-05).
   6. No attack: refused by R-ABIL-40, as Q-55.
3. Cause (the engine)
   1. `targetsAvailable` sees only `TargetSpec`s.
   2. A card that cancels an attack has none; the attack is checked on resolution.
   3. So nothing refuses it while no attack is in progress.
4. Tasks:
   1. One shared check in the engine: an attack the ability acts on.
   2. `targetsAvailable` sees it; the refusal is R-ABIL-40, "no valid target".
   3. Decide which attack states count as in progress, from the rules.
   4. Check every card that cancels an attack, all sets (5.24).
   5. Situation files: refused with no attack; works during one.
   6. Lord of the Pit's `no-attack-no-extra-attack.json` expects the refusal.
   7. Q-55: an attack to cancel counts as a target.
5. Done (2026-11-23)
   1. `Ability.Attack` and `Mode.Attack`: the attack it acts on (`AttackNeed`).
   2. Kinds: an attack; your attack; an attack on a monster; your attack on a monster.
   3. `Game.AttackFor` decides it; `targetsAvailable` and `availableModes` ask it.
   4. None: denied by R-ABIL-40, "no valid target"; a mode is not offered.
   5. Card effects re-check with `AttackFor` on resolution (R-ABIL-06).
   6. Rules engine 0.5.7; CHANGELOG Unreleased.
6. In progress: which attack states count
   1. From the declaration, before the target (R-ATK-02, R-ATK-04).
   2. Through the target, its rolls and their damage on the stack (R-ATK-11).
   3. Till it ends: a death, 0 HP, a cancel, the turn's end (R-ATK-14).
   4. An ended attack is gone (`Attack.On` false); nothing to cancel.
   5. "On a monster": once the target is a monster (R-ATK-04).
   6. A deck attack counts once a monster is revealed (R-ATK-05, Q-24).
   7. An attack on a player, item or room is not "on a monster".
   8. "Your attack": only the active player attacks (R-ATK-01).
7. Checked (5.24): every card that cancels or ends an attack, all sets.
   1. g2 Lord of the Pit, "Cancel an attack.": fixed, an attack.
   2. g2 The Bible, mode "Cancel your attack.": fixed, your attack.
   3. Its other modes still need a curse or a Mom!; with none, refused.
   4. r IBS, mode "Cancel your attack on a monster.": fixed.
   5. Its "Gain 3¢." mode stays; so IBS is offered with that mode only.
   6. r Emergency Contact: fixed, an attack on a monster.
   7. r Gello: already a target, "a monster being attacked"; unchanged.
   8. fsp2 1-Up: a trigger, and it prevents death too; unchanged.
   9. r The Harbingers: a trigger on its own death; unchanged.
   10. r Turdlings, r Angelic Intervention: triggers during an attack; unchanged.
   11. Triggers are never played or used, so R-ABIL-40 does not apply.
   12. b2 Mom's Hand, g2 Steven, fsp2 Cursed Eye: end the turn; triggers.
   13. fsp2 20/20: already a target, an attack roll; unchanged.
   14. r Red Key: "can't be activated during an attack", the reverse; unchanged.
   15. b2, challenge: no card cancels an attack.
   16. Helpers: `CancelAttack`, `CancelAttackAfterDamage`, `endAttack` callers.
8. Tests: situation files, each failed with the check off.
   1. Lord of the Pit: `no-attack-no-extra-attack.json` now refused.
   2. Also `cancels-a-declared-attack.json`, `refused-after-the-attack-ended.json`.
   3. The Bible: `refused-with-nothing-to-act-on.json`, `no-cancel-without-an-attack.json`.
   4. Also `refused-on-another-players-attack.json`.
   5. Emergency Contact: `refused-with-no-attack.json`, `refused-before-the-target.json`.
   6. Also `cancels-an-attack-on-a-monster.json`.
   7. IBS: `only-gain-3-cents-with-no-attack.json`.
9. Bots and clients: no change needed.
   1. `Allowed` tries each intent through `check`, so through `targetsAvailable`.
   2. Bots pick from `Allowed`; the client gets `Allowed` in each update.
   3. `Blocked` shows the refusal's words: "no valid target".
   4. A player with only such a card no longer gets a window to act in (`CanAct`).
10. Docs
   1. R-ABIL-40: an attack it cancels counts as a target.
   2. Q-55 item 6; its "Rulings to revisit" row names Lord of the Pit.
   3. Wiki `Adding-a-card.md`: the `Attack` field.
   4. 24.20 item 11: reversed by 19.237.
   5. `Situation-payload.md`: no change.
11. Gates (2026-11-23)
   1. `make lint test` and `make site` passed; site: engine 0.5.7.
   2. `make e2e`: 636 passed, 2 failed; evidence in `.cache/e2e-evidence/19.237/`.
   3. Neither deal had a card changed here; both are unrelated.
   4. aim.spec.ts:406 (chromium): a shop item's hover mark stayed after the mouse left.
   5. Hover presence is client to client; no engine refusal in it.
   6. playback.spec.ts:1975 (webkit, seed 114790418): Pass came live after the banner went.
   7. Eden with The D10, Samson with Blood Lust; a timing check under load.
   8. Each passed alone on the first rerun, the same seed too; no new item.
12. Owner notes (2026-11-23)
   1. Owner marks 19.237 solved.

### [x] 19.238 ? Card copies an ability with no valid target

1. Goal: ? Card copies only an ability with a valid target, as Placebo.
2. Report (owner, 2026-11-23)
   1. ? Card: "As you play this, choose an item. This copies one of that item's ↷ abilities."
   2. It may copy Lord of the Pit with no attack in progress.
   3. It offers a copied ability whose targets don't exist.
   4. Picking one leads to a target prompt with only Cancel.
   5. Owner: "match with Placebo".
3. Cause (the engine)
   1. `tapAbilitiesInPlay` lists every ↷ ability of the items in play.
   2. `lootPlayable` only checks that the list is not empty.
   3. Neither asks `targetsAvailable`, so R-ABIL-40 is skipped (Q-55).
   4. Placebo checks each copied ability in `activatable`, so it refuses them.
4. Tasks:
   1. The copy prompt offers only abilities with a valid target.
   2. None: playing ? Card is refused by R-ABIL-40.
   3. Check every user of the list: aims, situation stack, bots, client, the answer.
   4. Check every copy mechanism, all sets (5.24).
   5. Situation files: refused; only the other item offered; copy during an attack.
   6. The copy fizzles when the attack ends first (R-ABIL-06, R-MECH-32).
5. Done (2026-11-23)
   1. New `copyableTapAbilities(p, self)`: `tapAbilitiesInPlay` through `targetsAvailable`.
   2. The same check Placebo's copies get in `activatable`; no second copy of the rule.
   3. The copy pays no cost (`finishActivation`, `Loot`), so only targets count.
   4. The copy prompt (`apply`, IntentPlayLoot) offers only that list.
   5. `lootPlayable`: no ↷ ability in play: R-ABIL-40, `refuseNothingToCopy` (19.236).
   6. ↷ abilities, none with a valid target: R-ABIL-40, `refuseNoTarget`.
   7. "No valid target now" says why; "No item with a ↷ ability" would be false.
   8. Rules engine 0.5.8; CHANGELOG Unreleased.
   9. Q-55 item 7: a copied ability needs a valid target too.
6. Checked: every user of the list and the flag.
   1. `prompt.go` `apply` and `lootPlayable`: changed.
   2. `choice.go` `ChooseCopyAbility`: starts the chosen one from the filtered list; unchanged.
   3. `aims.go:41`: ? Card asks no target first, so no aim; unchanged.
   4. `situation_stack.go:107`: ? Card can't start on the stack; unchanged.
   5. `Allowed` and `Blocked` ask `check`, so `lootPlayable`; bots and client follow.
   6. Bot `choiceWeights` (`ChooseCopyAbility`): weighs the offered options; unchanged.
   7. Server `asksFirst` (rollback): the purpose only; unchanged.
7. Checked (5.24): every copy mechanism, all sets.
   1. fsp2 ? Card (`CopiesTapOnPlay`): fixed.
   2. b2 Placebo (`CopiesTapAbilities`): `activatable` checks each copy; unchanged.
   3. It skips eternal items, so it never copies Lord of the Pit.
   4. b2 Blank Card: copies a played loot with its chosen targets; unchanged.
   5. b2 Modeling Clay, b2 Diplopia, r Birthright, r Undefined: become a copy.
   6. Their own target is a `TargetSpec`, checked already; unchanged.
   7. The copy's abilities are then used through `activatable`; unchanged.
   8. r Glitch (`GainAbilities`): gained abilities use `activatable`; unchanged.
   9. g2, challenge: no other card copies an ability.
8. Tests
   1. Cross-set files: `cards/testdata/situations/interactions/`.
   2. The fsp2 runner loads b2 and fsp2 only; Lord of the Pit is g2.
   3. So the layout's cross-set tree (ADR 034 5.3); `cards/situations_test.go` wires it.
   4. `questionmark-card-lord-of-the-pit-refused-with-no-attack.json`: R-ABIL-40.
   5. `questionmark-card-lord-of-the-pit-mystery-sack-offers-only-the-sack.json`.
   6. `questionmark-card-lord-of-the-pit-cancels-an-attack.json`: 1 attack, then the Fly dies.
   7. The first two failed with the check off; the third is the working case.
   8. Go: `TestQuestionmarkCardCopyFizzlesWhenTheAttackEnds` (fsp2).
   9. Cain's Lord of the Pit cancels first; the copy fizzles; 1 attack, not 2.
   10. Go, as Cain responds mid-stack (24 owner answer 7).
9. Docs
   1. Q-55 item 7; R-ABIL-40 already covers it ("a loot card … with targets").
   2. Cross-set tree now wired, as `Situation-payload.md` says; no wiki change.
10. Gates (2026-11-23)
   1. `make lint test` and `make site` passed; site: engine 0.5.8.
   2. `make e2e`: 637 passed, 1 failed; evidence in `.cache/e2e-evidence/19.238/`.
   3. playback.spec.ts:1975 (chromium, seed 114790418): the 19.237 flake.
   4. Eden with The D10, Samson with Blood Lust; no ? Card; unrelated.
   5. It passed alone on the first rerun, the same seed; no new item.
11. Owner decision (2026-11-24)
   1. The cross-set tree `cards/testdata/situations/` is the place for these files.
   2. It holds only `interactions/`; a card's own files stay in its set's tree.
   3. `enginetest.RunInteractionSituations` checks that; the layout test covers it.
12. Owner notes (2026-11-25)
   1. Owner marks 19.238 solved.

### [ ] 19.239 Card zoom credit test fails with Russian card names

1. Goal: `the zoom credits the card artist` passes in every language.
2. Report (agent in 12.12, 2026-11-24)
   1. `make screenshots LOCALE=ru` fails `cards.spec.ts:67`.
   2. It expects 1 credit line; Russian shows 2.
   3. Russian cards also credit their translators (CD-06).
   4. Fails since 16.5 made Russian a card-name language; not new in 12.12.
3. Cause (the e2e test)
   1. The test assumes English: "English credits no translators" (line 66).
   2. In `LOCALE=ru` the zoom adds the translators' line; the app is right.
4. Tasks:
   1. The test checks the artist line in any language.
   2. The translators' line is checked only where the language has one.
   3. Check every e2e spec for the same English-only credit check (5.26).
   4. `make screenshots LOCALE=ru` and `make e2e` pass.

### [ ] 19.240 Eden start test checks the English card name

1. Goal: the Eden start-of-game test passes in every language.
2. Report (agent in 12.12, 2026-11-24)
   1. `make screenshots LOCALE=ru` fails the Eden test in `start.spec.ts`.
   2. Line 62 expects the caption with the literal card name `'Eden'`.
   3. With Russian card names the caption names Eden in Russian.
   4. Fails since 16.5; not new in 12.12.
3. Cause (the e2e test)
   1. A hard-coded English card name, not `cardName('eden')`.
   2. The app shows the right name; the test is wrong.
4. Tasks:
   1. The test takes the name from the card data, as other specs do.
   2. Search every e2e spec for literal card names in shown text (5.26).
   3. Fix them all in the same change.
   4. `make screenshots LOCALE=ru` and `make e2e` pass.

### [x] 19.241 Boss Rush!: the extra attack may go at any target

1. Goal: Boss Rush!'s extra attack goes only at the bosses it revealed.
2. Report (owner, 2026-11-24, from 18.35)
   1. Card: "must make an additional attack on one of them this turn".
   2. The engine lets the player attack any monster, the deck, or a player.
   3. The attack button's tooltip (18.35) says "You must attack", no target.
3. Cause (the card code)
   1. `revealTwoBosses` in `cards/fsp2/common.go` calls `ForceAttacks(1, false)`.
   2. That owes an attack on any target; it names no monster.
4. Placement stays as it is (owner question, 2026-11-24)
   1. "One or more monster slots": both bosses may share one slot.
   2. In one slot the top boss covers the other (R-ZONE-10).
   3. Then only the top boss can be attacked; the extra attack is on it.
   4. In two slots the player picks either boss.
5. Tasks:
   1. The owed attack names both bosses, as Monster Manual names one.
   2. A boss that left play or lies covered is no target.
   3. No boss left to attack: the owed attack ends.
   4. Tooltip and red frame name the bosses (18.35, `mustAttackLine`).
   5. Search every set for "an additional attack on" a named group (5.24).
   6. Situation tests: one slot, two slots, a boss killed first.
6. Cause, in full (the engine)
   1. `ForceAttacks(1, false)` adds an attack and `MustAttacks` 1.
   2. `MustAttacks` is a count on any target; nothing names the bosses.
   3. `PlaceFromDeck` gave back no object, so the bosses' new IDs were lost (R-ZONE-01).
   4. Friendly Ball and Lust for Blood! named one card in `MustAttack`.
   5. They also set `MustAttacks` 1: with their card gone, any target was still owed.
7. Result (2026-11-24)
   1. New turn field `must_attack_one_of`, `omitempty` (ADR 031 item 5).
   2. `ForceAttackOn(ids...)` in `monsters.go`: one more attack, owed on one of ids.
   3. `owedTargets` in `guards.go`: the one place for named duties.
      1. `MustAttack` and `MustAttackOneOf`, each in play and attackable.
      2. A covered boss is not in play (R-ZONE-10); a dead one is gone.
   4. The target question, the end-turn refusal and `startAttack` use it.
      1. The question offers only the owed cards; the attacker picks (R-ATK-03).
      2. An attack on one of them meets the duty.
      3. None left: the duty ends; the extra attack stays, free.
   5. `PlaceFromDeck` returns the placed object; Boss Rush! names both.
   6. Situation setup `must_attack_one_of`; the dump writes it (ADR 034 10.25).
   7. Protocol encoder: the new field; `random_attack_made` was missing too, now sent.
   8. Client: `Forced.targets` lists every named card on top of its slot.
      1. Each gets the dashed red frame (`mustTargets`).
      2. Banner and tooltip: "You must attack: Monstro or Widow" (`banner.either`).
      3. Old records keep `must_attack` with `must_attacks`: drawn as before.
   9. Rules engine 0.5.9; CHANGELOG Unreleased.
8. Checked (5.24): every "additional attack" and forced attack, all sets.
   1. fsp2 Boss Rush!, "on one of them": fixed, both bosses.
   2. r Friendly Ball, "an additional attack on it": fixed, `ForceAttackOn`.
   3. r Lust for Blood!, "an additional attack against them": fixed, `ForceAttackOn`.
   4. b2 Monster Manual, "must attack that monster": no extra attack; `MustAttack`, unchanged.
   5. fsp2 Krampus, r The Harbingers, "attack this once each turn": `MustAttack`, unchanged.
   6. b2 Portal, Envy, Conquest; r Gutted Fatty, Challenge Room (a roll): any target, unchanged.
   7. r Blood Lust, fsp2 Curse of Blood Lust: any target, unchanged.
   8. b2 Ambush!; g2 Gaper, I Am Error!; r Blind Rage: the monster deck, unchanged.
   9. challenge Pilfering Krampus: a random minion (`MustAttackRandom`), unchanged.
   10. r Gello, "may make an additional attack": not owed, unchanged.
   11. Helpers: `ForceAttacks`, `ForceAttackOn`, `owedTargets`, `askAttackTarget`.
   12. Also `startAttack`, the end-turn check in `prompt.go`, `PlaceFromDeck`.
   13. Client: `forcedAttack`, `mustTargets`, `mustAttackLine`, `mustAttackTip`.
   14. Client: `Card` (frame), `TurnActions` (button), `Board` (deck frame).
9. Tests
   1. Situations in `cards/fsp2/testdata/situations/boss_rush/`:
      1. `one-slot-only-the-top-boss-may-be-attacked`: Widow only; then the turn ends.
      2. `two-slots-either-boss`: Monstro or Widow; the turn can't end.
      3. `a-boss-killed-first`: Chaos Card kills Monstro; Widow only.
      4. `no-boss-left`: Tech X kills both; the turn ends, the attack unused.
      5. `the-duty-as-a-setup-field`: `setup.must_attack_one_of`.
   2. Go: `TestFriendlyBall` checks the duty names the leech.
   3. Go: `TestAppendTurnMatchesJSON` in `internal/protocol`.
   4. Vitest `prompt.test.ts`: two slots, one slot, one dead, none left.
   5. e2e `must-attack.spec.ts`: Boss Rush!'s two bosses framed, tooltip names both.
10. Open point for the owner
   1. A covered boss comes up as a new object once the top one dies (R-ZONE-01).
   2. So it is not "one of them" any more; the duty may end then.
   3. Today that is only when the top boss dies before the extra attack.
11. Docs: UC-46 3f; wiki `Client.md`, `Rules-engine.md`, `Situation-payload.md`, `Effect-blocks.md`.
12. Screenshots: `.cache/screenshots/19.241/before/` and `after/`.
   1. `must-attack-boss-rush`, `-hover`; `*-noimages.png`.
   2. Before: the state the old engine left (`must_attacks` 1).
13. Gates: `make lint`, `make test`, `make frontend` (793 Vitest) pass.
   1. `make e2e` run 1: 664 passed, 22 skipped.
14. Owner decision (2026-11-24): the covered boss still counts.
   1. Card: "on one of them"; the covered boss is one of the two revealed.
   2. When: both bosses in one slot; the top one dies before the extra attack.
   3. E.g. a Bomb, Chaos Card, or another player's damage kills it.
   4. Then the boss under it comes up; the attack is still owed on it.
   5. Tasks:
      1. The duty names the bosses' cards, not their objects.
      2. So a boss that comes up uncovered is still a target.
      3. A boss in a discard, a deck or souls is still no target.
      4. Situation test: one slot, the top boss killed by a Bomb.
      5. Same check for Friendly Ball and Lust for Blood! (5.24).
   6. Result (2026-11-24)
      1. Turn field `MustAttackOneOfCards`, `must_attack_one_of_cards`, `omitempty`.
      2. It replaces `MustAttackOneOf` (object IDs) in the engine.
      3. `ForceAttackOn(ids...)` keeps its signature; it stores the ids' cards.
      4. `owedTargets` in `guards.go` stays the one place (5.24).
         1. `MustAttack`: the object, in play and attackable, as before.
         2. The card list: every current attack target with one of those cards.
         3. So a boss that comes up uncovered is a target (R-ZONE-01).
         4. A boss covered, in a discard, a deck or souls is none.
      5. `startAttack`: an attack on one of those cards meets the duty.
      6. The view sends the new field; old records keep `must_attack_one_of`.
         1. ADR 031 item 5: a new field, the old one's meaning unchanged.
         2. Client `forcedAttack` reads both; `cardsOnTable` finds the cards.
      7. Setup `must_attack_one_of` names cards; a ref twice is an error.
         1. The dump writes only cards attackable now.
         2. A setup builds no covered card, so a covered one is left out.
      8. A saved state from 0.5.9 loses its `must_attack_one_of` duty.
         1. 0.5.9 was never released; no `StateMeaning` raise.
      9. Rules engine 0.5.10; CHANGELOG Unreleased.
   7. Checked (5.24)
      1. fsp2 Boss Rush!: both bosses' cards; the uncovered one counts.
      2. r Friendly Ball: the leech's card; it may be covered and come up too.
      3. r Lust for Blood!: the character's card; it never changes zone.
      4. Its owed target now also needs `PlayerAttackDC`, as every player target.
      5. Helpers: `ForceAttackOn`, `owedTargets`, `startAttack`, `askAttackTarget`.
      6. Also the end-turn check in `prompt.go`, `setUpDuties`, the dump.
      7. Client: `forcedAttack`, `onTable`, `mustTargets`, `mustAttackLine`.
   8. Tests
      1. Situation `boss_rush/the-covered-boss-still-counts`.
         1. Widow on Monstro in slot 2; Gold Bomb!! kills Widow (3 HP).
         2. Monstro comes up; the turn can't end; the attack offers only Monstro.
         3. Sources: card text, R-ZONE-10, R-ZONE-01, R-ATK-03.
      2. Go: `TestFriendlyBall` checks the card "leech" is named.
      3. Go: `TestAppendTurnMatchesJSON` with the new field.
      4. Vitest `prompt.test.ts`: by card; one that came up; Lust for Blood!.
      5. e2e `must-attack.spec.ts`: the save edit sets the new field.
   9. Docs: UC-46 3f; ADR 034 10.26; wiki `Client.md`, `Rules-engine.md`.
      1. Also `Situation-payload.md`, `Effect-blocks.md`.
   10. No screen change: the frames and lines look as before; no screenshots.
   11. Gates: `make lint`, `make test`, `make frontend` (794 Vitest) pass.
      1. `make e2e` run 1: 663 passed, 1 failed: `playback.spec.ts:1975` (19.237 flake).
      2. Evidence: `.cache/e2e-evidence/19.241b-run1/`.
      3. Run 2: 664 passed, 22 skipped.
15. Owner notes (2026-11-25)
   1. Owner marks 19.241 solved.

### [x] 19.242 A card's own condition is refused by R-ABIL-07, a cost rule

1. Goal: such a refusal cites the rule that says it.
2. Report (24.23 bulk move, 2026-11-25)
   1. Red Key: "This can't be activated during an attack."
   2. Used during a declared attack: refused by R-ABIL-07.
   3. R-ABIL-07: text before a colon is a cost.
   4. The sentence is no cost; it is not before a colon.
   5. R-ABIL-08: abilities are usable with priority, "unless stated".
   6. So R-ABIL-08 and the card text say why, not R-ABIL-07.
   7. Friendly Ball: both ↷ abilities are refused by R-ABIL-07 too.
   8. First: "under this if there are no cards under this".
   9. Second: "put a monster from under this", with none under it.
3. Cause (the card code)
   1. `engine.If` makes a condition a cost (`condCost`, `ability.go`).
   2. `activatable` denies an unpaid cost with R-ABIL-07 (`activate.go`).
   3. Only `red_key.go` and `friendly_ball.go` use `engine.If`.
4. Tasks:
   1. Each such refusal cites the rule that fits.
   2. Red Key: R-ABIL-08 ("unless stated").
   3. Friendly Ball's second ability: R-ABIL-40, if "a monster from under this" is its target (R-ABIL-05).
   4. Check every `engine.If` and `condCost` use, all sets (5.24).
   5. The files then check the rule; today they check `allowed` only.
   6. `cards/r/testdata/situations/red_key/not-during-an-attack.json`.
   7. `cards/r/testdata/situations/friendly_ball/catches-and-releases-a-monster.json`.
5. Owner question
   1. Friendly Ball's first ability with a card under it.
   2. "If there are no cards under this" reads as part of the effect.
   3. By the text it may be used: it taps and does nothing.
   4. The engine refuses it; the file keeps that until the owner decides.
6. Owner answers (2026-11-25)
   1. Red Key: follow the card; it can't be used during an attack (R-ABIL-08).
   2. Friendly Ball's second: no monster under it, no valid target (R-ABIL-40).
   3. Friendly Ball's first: usable only with no card under it.
   4. With a card under it, it is refused, not tapped for nothing.
   5. Owner also asked how a card under Friendly Ball shows on screen.
   6. It doesn't: the client view has no cards under an item.
   7. Screenshots: `.cache/screenshots/19.242/before/` (not tracked).
7. Done (2026-11-25)
   1. `engine.If` and `condCost` are gone; nothing else used them.
   2. New `Ability.Needs`: conditions that are no cost (R-ABIL-07).
   3. One type, `Need`, with two constructors.
   4. `OnlyIf(say, ok)`: a limit the card states; refused by R-ABIL-08.
   5. `activatable` checks it before the costs; the card's key says why.
   6. `ActsOn(ok)`: a thing it acts on that no `TargetSpec` names.
   7. `targetsAvailable` checks it: R-ABIL-40, "No valid target now".
   8. So ? Card's copy is checked too (`copyableTapAbilities`, 19.238).
   9. Red Key: `OnlyIf`, "Not during an attack"; R-ABIL-08.
   10. Friendly Ball's first: `OnlyIf`, "Needs no cards under this"; R-ABIL-08.
   11. Friendly Ball's second: `ActsOn` a card under it; R-ABIL-40.
   12. Key `card.friendly_ball.needs_card` removed; `refuse.no_target` instead.
   13. Rules engine 0.5.11; CHANGELOG Unreleased.
8. Why R-ABIL-08 for Friendly Ball's first
   1. R-ABIL-08: usable with priority and the cost, "unless stated".
   2. "If there are no cards under this" is such a statement (owner answer 3).
   3. No rule fits better: R-ABIL-07 is a cost; R-ABIL-40 is targets.
   4. Its target, a monster not being attacked, is a `TargetSpec` already.
   5. Same rule as Red Key: one mechanism, `OnlyIf`.
9. Why a need, not a target spec, for the second
   1. "A monster from under this" is its target (R-ABIL-05).
   2. A `TargetSpec` would ask for it and light it while dragging (aims).
   3. A card under an item is not shown in the client (owner keeps that open).
   4. So `ActsOn` counts it as a target without a prompt, as `Attack` does.
   5. No rule change: R-ABIL-40 already covers "an ability with targets".
   6. Q-55: no change.
10. Checked (5.24): every `engine.If`, `condCost` and R-ABIL-07 denial.
   1. r Red Key: changed, `OnlyIf`.
   2. r Friendly Ball, both abilities: changed, `OnlyIf` and `ActsOn`.
   3. No other card in b2, g2, fsp2, r or challenge used `engine.If`.
   4. `activatable`: the only R-ABIL-07 denial, the costs loop; now real costs only.
   5. Costs left: `Tap`, `PayCents`, `PayHPCost`, `DestroySelf`, `RemoveCounters`.
   6. Also `DiscardChosen`, `GiveChosen`, `DestroyChosen`: all paid before a colon.
   7. `costSay` in `blocked.go`: the `condCost` case removed.
   8. `finishActivation`, `hasTap`: read `Costs` only; unchanged.
   9. `cards_test.go` `TestTapMatchesAbilities`: `Costs` only; unchanged.
   10. b2 Placebo: copies go through `activatable`, so `Needs` apply; unchanged.
   11. fsp2 ? Card: `copyableTapAbilities` asks `targetsAvailable`; `ActsOn` applies.
   12. A copy is played, not activated, so `OnlyIf` is not checked; as before.
11. Bots and client: no change needed.
   1. `Allowed` tries each intent through `check`, so `activatable`.
   2. Bots pick from `Allowed`; the client gets `Allowed` in each update.
   3. `Blocked` shows the refusal's `say`: the card's key, or "No valid target now".
   4. Keys follow ADR 021; `server-keys.json` rewritten.
12. Tests: each failed with the needs check off.
   1. `red_key/not-during-an-attack.json`: R-ABIL-08.
   2. Sources: card text, R-ATK-02, R-ABIL-08.
   3. `friendly_ball/catches-and-releases-a-monster.json` checks the rules.
   4. Step 1, second with nothing under it: R-ABIL-40.
   5. Step 5, first with the Leech under it: R-ABIL-08.
   6. Sources added: R-ABIL-05, R-ABIL-08, R-ABIL-40.
   7. These steps already covered both refusals; no extra Friendly Ball file.
   8. A setup can't put a card under an item, so steps are the way.
   9. New `interactions/questionmark-card-friendly-ball-offers-only-the-catch.json`.
   10. ? Card offers only Friendly Ball's first; nothing is under ? Card.
   11. Sources: both cards, R-ABIL-05, R-ABIL-40, Q-55.
13. Docs: wiki `Effect-blocks.md`, `Adding-a-card.md`: `Needs`.
   1. Rules text: no change.
14. Gates (2026-11-25)
   1. `make lint test` and `make site` passed; site: engine 0.5.11.
   2. `make e2e`: 662 passed, 2 failed; evidence in `.cache/e2e-evidence/19.242/`.
   3. growth.spec.ts:59 (chromium): a timeout in the long-game check; no card in it.
   4. playback.spec.ts:1975 (chromium, seed 114790418): the 19.237 flake.
   5. Neither has Red Key, Friendly Ball or ? Card; unrelated.
   6. Both passed alone on the first rerun, the same seed too; no new item.
15. Owner notes (2026-11-25)
   1. Owner marks 19.242 solved.

### [x] 19.243 ? Card copies Red Key during an attack

1. Goal: a copied ability keeps the limits its card states.
2. Report (owner, 2026-11-25, after 19.242)
   1. Red Key: "This can't be activated during an attack."
   2. ? Card copies a ↷ ability; it is played, not activated.
   3. So its copy of Red Key works during an attack.
   4. Owner: the copy keeps the limit; it is refused during an attack.
3. Cause
   1. 19.242 put stated limits in `Ability.Needs` (`OnlyIf`, R-ABIL-08).
   2. `activatable` checks them; a played copy never reaches it.
   3. `copyableTapAbilities` checks only targets (`targetsAvailable`).
4. Tasks:
   1. ? Card offers no copy whose stated limit is unmet.
   2. With none left, ? Card is refused (R-ABIL-08 or R-ABIL-40, say which).
   3. One shared check with `activatable`; no second copy of the rule (5.24).
   4. Check every copy path, all sets: Placebo, ? Card, others (as 19.238).
   5. A file: ? Card during an attack offers no Red Key copy.
5. Done (2026-11-25)
   1. New `copyRefusal(r, p, self)`: why ? Card may not copy ability r.
   2. It asks `unmet(…, "R-ABIL-08", …)`, then `targetsAvailable`.
   3. The same two checks `activatable` makes; no second copy of the rule.
   4. Costs aside: the copy pays none (R-MECH-11).
   5. `self` is the ? Card: "this" in a copied limit is the ? Card (R-MECH-11).
   6. So Friendly Ball's first copy still passes; Q-56 unchanged.
   7. `copyableTapAbilities` (the copy prompt) filters through it.
   8. New `nothingToCopy`: `lootPlayable`'s ? Card check, moved and widened.
   9. Rules engine 0.5.12; CHANGELOG Unreleased.
6. Rule cited when nothing is left to copy
   1. No ↷ item in play: R-ABIL-40, "nothing to copy" (19.236, unchanged).
   2. Every copy held back by a stated limit: R-ABIL-08, the card's own key.
   3. E.g. Red Key alone, during an attack: "Not during an attack".
   4. Otherwise (some lack a target): R-ABIL-40, "No valid target now".
   5. Why R-ABIL-08: the copy is refused by what the card states (owner).
   6. That is R-ABIL-08's "unless stated", as for Red Key itself.
   7. R-ABIL-40 would say "no valid target"; Red Key has no target, so false.
   8. Mixed: a copy lacks a target, so R-ABIL-40, as 19.238.
7. Checked (5.24): every copy path, all sets.
   1. fsp2 ? Card (`CopiesTapOnPlay`): changed.
   2. b2 Placebo (`CopiesTapAbilities`): `activatable` checks `Needs`; unchanged.
   3. Placebo with Red Key during an attack: refused by R-ABIL-08 already.
   4. b2 Blank Card: copies the loot just played, same moment, same check.
   5. So a Blank Card copy of ? Card copies an allowed ability; unchanged.
   6. b2 Modeling Clay, b2 Diplopia, r Birthright, r Undefined: become a copy.
   7. The copy's abilities are used through `activatable`; unchanged.
   8. r Glitch (`GainAbilities`): gained abilities use `activatable`; unchanged.
   9. Only Red Key and Friendly Ball use `Needs`, both r.
   10. g2, challenge: no other card copies an ability.
8. Bots and client: no change needed.
   1. `Allowed` (`actions.go`) and the play check call `lootPlayable`.
   2. Bots pick from `Allowed`; the client gets it in each update.
   3. `Blocked` shows the refusal's say: "Not during an attack".
   4. Bot `ChooseCopyAbility` weighs only the offered options.
9. Tests (cross-set, `cards/testdata/situations/interactions/`)
   1. `questionmark-card-red-key-refused-during-an-attack.json`: R-ABIL-08.
   2. `questionmark-card-red-key-mystery-sack-offers-only-the-sack-during-an-attack.json`.
   3. `questionmark-card-red-key-offered-outside-an-attack.json`.
   4. Sources: both cards, R-ATK-02, R-ABIL-08, R-MECH-11.
   5. The first two failed with the limit check off.
   6. The third is the working case; it can't fail with the check off.
   7. It guards against a check that refuses Red Key's copy always.
   8. `questionmark-card-friendly-ball-offers-only-the-catch.json` still passes.
10. Docs
   1. Q-55 item 8: a copy keeps the limits its card states.
   2. Wiki `Effect-blocks.md`, `Adding-a-card.md`: `OnlyIf` for ? Card too.
11. Gates (2026-11-25)
   1. `make lint test` and `make site` passed; site: engine 0.5.12.
   2. `make e2e`: 663 passed, 1 failed; evidence in `.cache/e2e-evidence/19.243/`.
   3. rooms.spec.ts:72 (webkit, seed 2367047448): Samson's Blessing not seen in 5 s.
   4. A room test; no ? Card or Red Key; unrelated.
   5. It passed alone on the first rerun, the same seed; no new item.
12. Owner notes (2026-11-25)
   1. Owner marks 19.243 solved.

### [x] 19.244 A card under an item is not shown

1. Goal: players see the card under an item, as on a real table.
2. Report (owner, 2026-11-25, 19.242)
   1. Friendly Ball puts a monster under it.
   2. Nothing on the table shows it; its zoom shows only the ball.
   3. So no one knows what is under it, or what the second ↷ releases.
   4. Before: `.cache/screenshots/19.242/before/` (not tracked).
3. Cause
   1. `Object.Under` lives only in the engine state.
   2. The view (`CardView`, `view.go`) never sends it.
4. Owner design (2026-11-25)
   1. The card under the item peeks out from under it.
   2. A hover on it, or on the item, shows its full card.
5. Tasks:
   1. View: the cards under an item, public to all players.
   2. Client: the peeking card on every item that has cards under it.
   3. Every place that draws items: table, playback, history (5.26).
   4. Layers (ADR 015) and animations (ADR 012) by their rules.
   5. e2e test; before and after screenshots in `.cache/screenshots/19.244/`.
   6. A use case for the new visible behavior.
6. Done (2026-11-25)
   1. Engine: `CardView.Under` (`under`), refs of the cards under it.
   2. Public: every player and spectator; tested for both players.
   3. Server: `encode_card.go` sends it; a sample card sets it.
   4. TS: `CardView.under` in `protocol.ts`.
   5. No rule change, so no engine version bump (as 19.106, 19.157).
   6. Client: `PlayCard` (`PlayerArea.tsx`) wraps a card in a `card-holder`.
   7. The holder is always there: a catch never remounts the item.
   8. Each card under it peeks out on its right, turned 4°.
   9. `--peek` 2rem (table), 1.5rem (small); padding keeps the room.
   10. Hover on the peek zooms that card (its own `Card` zoom).
   11. Item zoom: `Zoom.under`; `CardZoom` shows each beside it, "Under it".
   12. Long press and right click carry `under` too (`useZoom`).
   13. Layers: no z-index; the peek comes first, the item lies on top.
   14. So no new layer, no `Layers.md` row, no `layers.spec.ts` pair.
   15. Animations: none added; the release keeps the slot's `card-pop`.
   16. Text cards: the peek shows the right part of the drawn face.
7. Checked (5.26)
   1. `PlayerArea` `PlayCard`: own and others' items and curses; changed.
   2. Characters (`OwnArea`, `OpponentArea`): nothing goes under them.
   3. `Board.tsx` slots: only Friendly Ball calls `PutUnder`; no holder there.
   4. Playback and records use `GameScreen` and `PlayerArea`; covered.
   5. `HistoryStrip`, `StackPanel`, `ChoiceDialog`, `ChoiceBack`: refs only.
   6. `Effects`, `Pile`, `Tuck`, `HandCard`: no card in play.
   7. Website (`frontend/src/site`): draws no table.
8. Tests
   1. `TestViewShowsTheCardsUnderAnItem` (engine view): both players, spectator.
   2. `TestSampleCardsSetEveryField` covers `Under` in the encoder.
   3. e2e `under.spec.ts`: catch Fly, peek for both, both zooms, release.
   4. No Vitest: no new logic outside components; `viewFields.test.ts` sees the read.
9. Docs: UC-49; `docs/wiki/Client.md`; CHANGELOG.
10. Screenshots (not tracked)
   1. Before: `.cache/screenshots/19.244/before/` (from 19.242).
   2. After: `.cache/screenshots/19.244/after/screen-under-*.png`.
11. Gates (2026-11-25)
   1. `make lint test` and `make site` passed; site: engine 0.5.12.
   2. `make frontend`: 794 Vitest passed; `make e2e`: 666 passed.
   3. `wails build -m -tags embed` (no `cardimages`) built.
12. Owner design change (2026-11-25)
   1. The item stays in its place, in line with the other items.
   2. The card under it lies a little higher, behind the item.
   3. Its top part shows above the item: the name and some art.
   4. The rest of it is hidden by the item, as on a real table.
   5. The side peek is replaced.
   6. The row's sideways scroll must not clip the raised part.
13. Done (design change, 2026-11-25)
   1. The side peek is gone: no `--peek`, no turn, no right padding.
   2. A card under an item lies behind it, raised by `--band`.
   3. `--band`: 1.875rem (table), 1.375rem (side column).
   4. Only its top band shows: the name and a little art.
   5. The item keeps its place, in line with the row.
   6. Several under one card: each a band higher; first put under on top.
   7. Today only Friendly Ball holds one card.
   8. Hover on a band zooms that card; the item zoom is unchanged.
   9. Long press and right click as before (`useZoom`).
   10. Text cards: the band shows the drawn name, readable.
14. Clipping fix
   1. `overflow-x: auto` on `.player-cards` clips above the row too.
   2. `cardsRow` marks a row `has-under`; `--under-n` is its most under one card.
   3. Such a row has `margin-top: -band·n` and `padding-top` as far.
   4. So its cards keep their place; the row reaches up over the band.
   5. The row takes `pointer-events: none`; its cards and bands take `auto`.
   6. So the strip never blocks what lies under it.
   7. The row still scrolls sideways (wheel and swipe over its cards).
   8. Side columns do not clip (`overflow: visible`).
   9. There the card above the row is the character: a band hid its stats.
   10. So a side row makes room: no negative margin, bigger `row-gap`.
   11. A side row moves down by the band while a card is under one.
15. Layers (ADR 015)
   1. The own row's band reaches onto the board, drawn later; it was hidden.
   2. New layer `under` (5): a holder with cards under it.
   3. Between `action-bar` and `sky`; every window covers it.
   4. The holder is a stacking context: the item lies on its bands.
   5. Row in `Layers.md`; pair in `layers.spec.ts`: band over the board.
   6. Animations: none added or changed (ADR 012).
16. Checked (5.26)
   1. Own items row: the band over the board's rim; the ball unmoved.
   2. Top opponent: the band in the hand row's free room; under no window.
   3. Side opponents: under the character, its stats in view.
   4. Curses rows use `PlayCard` and `cardsRow` too.
   5. Full own row: scrolls; the last card's band shows once scrolled.
   6. Windows 1024×600, 1280×720, 1920×1080: `expectFits`, bands shown.
   7. Playback and records draw `PlayerArea`: covered.
17. Tests
   1. `under.spec.ts`: Friendly Ball catch, band for both players.
   2. The ball's box is the same before, during and after the catch.
   3. Hover on the band zooms Fly; the ball zoom shows "Under it".
   4. The band takes the pointer at its middle (not covered, not clipped).
   5. Second test: every seat, a full row, three window sizes.
   6. Its names changed to Nim, Pel: Ivo, Jun clashed in the saves list.
   7. `layers.spec.ts`: band over the board; the item over its band.
18. Screenshots (not tracked): `.cache/screenshots/19.244/after-2/`.
   1. `screen-under-band.png`, `screen-under-band-other.png`.
   2. `screen-under-band-zoom.png`, `screen-under-ball-zoom.png`.
   3. `screen-under-released.png`, `screen-under-before.png`.
   4. `screen-under-seats.png` (full row), `-small`, `-large`, `-zoom`.
   5. `screen-under-band-text.png`, `-other-text.png`: text cards.
   6. `screen-layers-under-board.png`.
19. Gates (2026-11-25)
   1. `make lint test` passed; `make frontend`: 794 Vitest passed.
   2. `make e2e`: 667 passed, 3 failed; evidence in `.cache/e2e-evidence/19.244-2/`.
   3. two-sided and under: both continued a save named "Ivo, Jun".
   4. Fixed by new names in `under.spec.ts`; both passed alone.
   5. aim 20.6 drag tilt (roll 4.39 < 5): timing; passed alone.
   6. `wails build -m -tags embed` built; `wailsjs` churn reverted.
20. Owner notes (2026-11-25)
   1. Side columns: the items row moves down by the band; keep it.
   2. A row with a card under: scrollbar drag may not work; keep it.
   3. Owner marks 19.244 solved.

### [x] 19.245 TestLongGameEnds fails about two runs in three

1. Goal: the server's long-game limit test passes every run.
2. Report (main session, 2026-11-25, gate for Q-27/Q-28)
   1. `make lint test` failed twice in `internal/server`.
   2. `TestLongGameEnds`: `limits_test.go:134: no games message`.
   3. Alone, `-run '^TestLongGameEnds$'`: it fails in about 5.4 s, or passes in 0.4 s.
   4. On `main`: 4 of 6 runs failed; on 0a1da025: 2 of 3.
   5. So it is not new on the step branch; no code change caused it.
   6. Log: `.cache/gate-evidence/q2728-internal-server.log` (not tracked).
   7. 2026-12-02, gate for 26.2: `TestHostEndsGame` failed the same way.
   8. `limits_test.go:188: no games message`, after 5 s; `make test` exit 2.
   9. It passed on the rerun, and 5 of 5 alone.
   10. Log: `.cache/gate-evidence/26.2-internal-server.log` (not tracked).
3. Cause: not found yet.
   1. The test moves a fake clock past 24 hours.
   2. Each player gets the idle notice, then waits for a games message.
   3. The games message does not come within the wait.
   4. Found 2026-12-15 (gate for 3.11, Q-63): the test, not the server.
   5. `endWith` hands the players back to the lobby, then sends the notice (19.198).
   6. The hub sends the lobby's games list on its own goroutine.
   7. So the list may come first; `next` skips it while it waits for the notice.
   8. Then the wait for the list finds nothing: "no games message".
4. Tasks:
   1. [x] Find why the games message is missing or late.
   2. [x] Fix the server or the test; wait for the exact state (5.16.10).
      1. Test helper `noticeAndLobby`: the notice and the list, in either order.
   3. [x] Check the other limit tests for the same pattern (5.26).
      1. `TestLongGameEnds` and `TestHostEndsGame` had it; both use the helper.
      2. `challenge_test.go`, `hub_test.go`: they wait for the list alone; safe.
5. Done when:
   1. Both tests pass every run: 6 of 6 alone after the fix (2 of 4 failed before).
6. Owner notes (2026-12-15)
   1. Owner marks 19.245 solved.


### [x] 19.246 Turn banner pass test fails in a full e2e run

1. Goal: `playback.spec.ts` "a turn starts with its banner; a pass during it is accepted (20.8)" passes every full run.
2. Report (main session, 2026-12-03, gate for 26.4)
   1. `make frontend e2e` failed twice in a row; Chromium, seed 114790418.
   2. 675 passed, 1 failed, both runs.
   3. `playback.spec.ts:2003`: `waitForFunction` timed out after 5 s.
   4. It waits for Pass to be live while the turn banner still shows.
   5. Alone, same seed: 3 of 3 passed.
   6. Not checked yet on the branch without 26.4.
   7. 26.4 adds site e2e tests only; it does not touch the app.
   8. Evidence: `.cache/e2e-evidence/19.246-1/` and `19.246-2/` (not tracked).
   9. Run 1's log also shows a vite `InvalidStateError`; not linked (see Cause).
3. Cause
   1. Test timing; the app is right.
   2. The turn's view is drawn 1 s into the banner (`feel.turn.wait`).
   3. Pass goes live then; the banner goes at 1.75 s.
   4. So both show for 0.75 s only.
   5. The test saw the new turn through `settle`, from the test side.
   6. Then it checked both banners and waited 0.6 s more.
   7. Only then its in-page wait began.
   8. Probe, same seed, quiet machine, 3 runs:
      1. Pass live at 1.03 s after the banner showed.
      2. Banner gone at 1.75 s.
      3. The test's wait began at 1.67 s: 80 ms to spare.
   9. A full run's load took that margin; the wait never saw both.
   10. The snapshot at the timeout agrees: turn 2, Pass live, no banner.
   11. The records hold no turn 2: still open, cut off at step 3.
   12. The vite `InvalidStateError` is not related.
       1. It is 19.190: a presence message on a socket still connecting.
       2. Only run 1 logged it, twice, 5 minutes after the failure.
       3. Both times beside WebKit tests, not this Chromium test.
       4. Run 2's log has none, and the test failed the same.
4. Tasks:
   1. [x] Find why Pass is not live while the banner shows, under load.
   2. [x] Check whether it fails without 26.4's changes.
   3. [x] Fix the client or the test; wait for the exact state (5.16.10).
   4. [x] Check other tests that wait on the banner for the same pattern (5.26).
5. Fix (2026-12-03)
   1. `watchTurn` (`playback.spec.ts`) watches a page from before End turn.
   2. A `MutationObserver` reads the store and the page on every change.
   3. It clicks Pass on the first change Pass is live under the banner.
   4. That is the task that draws the turn; no test-side delay counts.
   5. It also notes the other page's banner and the turn's loot draw.
   6. Those were test-side checks of short windows too.
   7. The fixed 0.6 s of waits went.
   8. Shot `turn-banner-grow` went: it never showed the grow, only the hold.
   9. Frontend-tests wiki: a check in a short window runs in the page.
6. Without 26.4
   1. Not run on a worktree: one run proves nothing either way.
   2. The margin is 80 ms on any tree; 26.4 does not touch it.
   3. 26.4 adds only `site.spec.ts` tests; they sort after `playback.spec.ts`.
   4. So the tests beside this one were the same as on HEAD.
   5. In run 1 the site tests ran later (log line 591; the failure, 482).
7. Other places checked (5.26)
   1. `turn-banner`: no other test or helper uses it.
   2. Every `waitForFunction`: `game.ts` idle, `hover.spec.ts`, `first-roll.spec.ts`.
   3. Also `playback.spec.ts` draw in a burst, `sounds.spec.ts`, `untilResynced`.
   4. None waits from the test side for a window that closes on a timer.
   5. `first-roll.spec.ts` records banners in the page already.
   6. Every Pass wait: `actions`, `choice`, `games`, `stack` specs, `turn.ts`.
   7. None is tied to an animation.
   8. Effect checks after a fed update start with the effect; not this.
8. Checks (2026-12-03)
   1. A 1.5 s pause added after `settle`: 12 of 12, both browsers.
   2. The old test fails there by its design: the banner is gone.
   3. 15 repeats, both browsers, 10 workers: 30 of 30.
   4. `make lint`: exit 0.
   5. `make frontend e2e`, 26.4's files in the tree: exit 0; 676 passed.
9. Owner notes (2026-12-03)
   1. Owner marks 19.246 solved.

### [x] 19.247 Strike test: the target box moves mid-strike, webkit

1. Goal: `playback.spec.ts` "an attack strikes fast, hits on contact and settles back" passes every full run.
2. Report (main session, 2026-12-03, gate for 26.9)
   1. `caffeinate -i make frontend e2e` failed twice in a row, webkit.
   2. `playback.spec.ts:407`: mid-strike the monster's box is not `home`.
   3. Height 113.85 vs 114.27: under 1 px.
   4. Alone, `--repeat-each 3`: 3 of 3 passed.
   5. 26.9 changes only `frontend/src/site/**`, `en.json` and docs.
   6. The open part of 19.132 (5.1 to 5.5): mid-strike, before any hit, cause not found.
   7. Evidence: `.cache/e2e-evidence/26.9-1/` and `26.9-2/` (not tracked).
   8. Run 2 also failed once in `pause.spec.ts:28` (`untilResynced`); it did not repeat.
3. Cause
   1. Test timing; the app is right.
   2. The game's first draw pops every card in (`card-pop`).
      1. A WAAPI scale from 60 % to full, 0.25 s, about the card's middle.
      2. It starts at normal speed, before the first-player roll.
      3. The roll's speed "off" does not stop it.
   3. Probe, quiet machine, webkit: `startGame` returned 193 ms into it.
      1. 14 cards still popping; about 60 ms left.
   4. The test read the target's `home` in that tail, then the mid-strike box.
   5. Both runs' boxes fit a scale about one centre:
      1. Run 1: `home` 0.9964 of 81.8125 × 114.2656; mid-strike exactly that.
      2. Run 2: `home` 0.985, mid-strike 0.9916: still growing.
      3. Centres equal to 0.001 px in both runs.
      4. 81.8125 × 114.2656 is the slot's settled card, in the probe too.
   6. So "all four values differ" in 19.132 was this pop, not a layout change.
   7. Chromium's 0.003 px in the 20.23 gate fits its last frames.
   8. Proof: the pop slowed 10× in the page.
      1. Without a wait: fails as in the evidence, `home` small, same centre.
      2. With the fix: passes.
4. Tasks:
   1. [x] Find what changes the target's box mid-strike under load.
   2. [x] Fix the client or the test; wait for the exact state (5.16.10).
   3. [x] Check other tests that compare boxes during an animation (5.26).
5. Fix (2026-12-03)
   1. `untilCardsStill` (`e2e/tests/game.ts`), in the page.
      1. Waits for every card's own animation that ends.
      2. A loop, such as a glow, is not waited for.
   2. `startGame` with `animations: true` ends with it, every page.
   3. `saveEditContinue` too: the table is drawn anew there.
   4. The strike test keeps its exact check: nothing moves the target before contact.
   5. Frontend-tests wiki: a baseline box waits until the cards stand still.
6. Other places checked (5.26)
   1. Every exact box check: `hand.spec.ts` 243, `under.spec.ts` 113, 114, 163, 235.
   2. Also `table.spec.ts` 293, 314.
   3. `under.spec.ts` plays at speed "off": no pop.
      1. Its 400 ms wait for a pop waits for nothing; left as is.
   4. `table.spec.ts` compares the board, not a card.
   5. `hand.spec.ts` 243: the hand card's holder, which the pop does not scale.
   6. It reads after `saveAndContinue`, now covered too.
   7. Box checks with a margin of 1 px or more: `playback`, `aim`, `arrow`, `strip` specs.
      1. A pop's tail moves a corner by under 1 px and no centre.
      2. They read after `startGame`, which now waits for the pop.
7. Checks (2026-12-03)
   1. The strike test, 30 repeats, both browsers, 5 workers: 60 of 60.
   2. All of `playback.spec.ts`, 3 repeats, both browsers, 5 workers: 246 of 246.
   3. `make lint`: exit 0.
   4. `make frontend e2e`, 26.9's files in the tree: exit 0; 710 passed.
8. Owner notes (2026-12-03)
   1. Owner marks 19.247 solved.

### [x] 19.248 Host with Wi-Fi off: the screen hangs

1. Goal: Host works with no network, or says why it cannot.
2. Report (owner, 2026-12-04)
   1. macOS laptop, Wi-Fi turned off.
   2. LAN, Host a game, with bots; the owner presses **Host**.
   3. The interface is stuck after the press.
   4. The whole window turns grey and stays so.
3. Cause (the code)
   1. No network: `server.LocalAddresses` finds no address.
   2. It returns a nil slice; Wails sends it as `null`.
   3. `startHosting` (`bridge/index.ts`) passes `addresses: null` on.
   4. `TableScreen` calls `hosting.addresses.map`: a TypeError.
   5. React unmounts the whole tree: only the grey background is left.
   6. `connect` and `server.Start` do not wait on the network.
4. Tasks:
   1. [x] Find the cause.
   2. [x] Go: `LocalAddresses` returns an empty slice, never nil.
   3. [x] Bridge: a missing `addresses` becomes `[]`.
   4. [x] Table screen with no address: says friends cannot join now.
   5. [x] Check every binding slice the client maps or reads (5.26).
   6. [x] Tests: Go (empty, not nil), Vitest (bridge), e2e (no address).
   7. [x] Docs: use case UC-03, wiki.
   8. [x] Screenshots: the Table screen with no address, before and after.
5. Decisions (2026-12-04)
   1. With no address the game still hosts at 127.0.0.1; bots play.
   2. The address panel stays, with one line instead of the list.
   3. The line's text is a new locale key, with a translator note.
6. Done when:
   1. With no address, Host shows the table; bots join; the game starts.
7. Fix (2026-12-04)
   1. `server.LocalAddresses`: an empty list, never nil.
      1. Also when `net.Interfaces` fails.
      2. The pick moved to `lanAddresses`, tested on fake interfaces.
   2. `Host.info`: `[]` with no game hosted too.
   3. Bridge `startHosting`: `hostingAt` reads a missing or null list as `[]`.
      1. Both branches: a new host and one that runs already.
   4. `TableScreen`: no address, one line in the panel.
      1. `lobby.seats.no_address`, with a translator note in `en.json`.
      2. "Friends join at" and the list show only with an address.
   5. `ru.json` has no `lobby.seats` keys; none added.
   6. Fake bridge: `?noaddress` sends the list as null.
   7. Tests: Go `TestLanAddresses`, `TestLocalAddressesNeverNil`, `TestInfoAddressesNotNull`.
   8. Vitest `bridge/index.test.ts`; e2e in `bots.spec.ts`.
   9. Docs: UC-03 2b; wiki Client, Server, Frontend tests, Playing with bots.
8. Other places checked (5.26)
   1. Every binding's return value and its list fields, Go and bridge.
   2. `About.Notice`: a fixed list; parts never nil.
   3. `Setup.CardSets`, `Challenges`: fixed lists in the engine; never empty.
   4. `Assets.Cards`: lists made non-nil in `cardinfo.build`; `artists` optional.
   5. `Assets.Backs`, `Dice`, `Mats`, `Icons.sky`, `Sounds`: never nil.
   6. `Prefs.Settings`: `recent` never nil; `host.sets` null on purpose.
   7. `Records.List`, `Open`: every list made non-nil.
   8. `Records.Step`: `events` null on purpose, typed `GameEvent[] | null`.
   9. `Join.CheckSeat`, `ServerStatus`, `Updater.Check`: no lists.
   10. `Join.FindGames`: the list was non-nil already.
   11. Fixed: a found server's `games` was nil for an answer with none.
       1. `lan.collect` makes it `[]`; `findGames` maps it.
       2. Our server never answers with none; another app might.
       3. Test `TestAnswerWithNoGames`.
   12. Server messages: every list field without `omitempty` in `protocol.go`.
   13. Typed `T[] | null` in `protocol.ts` and read with `??`: most of them.
   14. Typed as a plain list: `setup.seats`, `pause.away`, `rollback_vote.voters`.
       1. `seats`: one per seat, never empty.
       2. `away`: sent only while someone is away.
       3. `voters`: a vote opens only with voters; a voter's leave ends it.
   15. Fixed: `explained.blocked` was nil with no reason.
       1. E.g. a usable card, another's card, or a game that is over.
       2. `GameScreen` reads `explained.length`: the same crash.
       3. Server `explained` gives `[]`; test `TestExplainedNeverNull`.
   16. Not checked: the rules website's wasm calls (no Go binding).
9. Checks (2026-12-04)
   1. Before: the Table screen with `?noaddress` was all grey.
   2. The new e2e test alone, both browsers: 2 of 2.
   3. `make build vet test lint`: exit 0.
   4. `make frontend e2e`: exit 0; Vitest 912 passed; e2e 734 passed, 22 skipped.
10. Owner notes (2026-12-04)
   1. Owner marks 19.248 solved.

### [x] 19.249 Settings screen: Esc does not go back

1. Goal: Esc on the Settings screen goes back to the menu, as Back does.
2. Report (owner, 2026-12-04)
   1. On the Settings screen, Esc does nothing.
3. Cause (the code)
   1. `SettingsScreen` has no `useEscape` (`keys.ts`).
   2. Other menu screens have it: menu, LAN, Host, Games, Records.
4. Tasks:
   1. [x] `SettingsScreen`: Esc does what Back does.
   2. [x] Check every screen with a Back button (5.26).
      1. `UpdateScreen` and `CardGallery` too.
      2. Esc in an open dropdown only closes the dropdown.
   3. [x] e2e test: Esc on Settings shows the menu.
   4. [x] Docs: UC-10 and every use case of a screen that gains Esc.
5. Decisions (owner request, 2026-12-04)
   1. Esc never saves; it is the same as Back.
   2. The Welcome screen (first start) gets no Esc: it has no level up.
   3. The in-game settings keep their own Esc (the game menu).
6. Done when:
   1. Every menu screen with a Back button goes back on Esc.
7. Fix (2026-12-04)
   1. `SettingsScreen`: `useEscape` with the same `back` as its Back button.
   2. `UpdateScreen` had no Esc either; it gets the same.
   3. Esc never saves: `back` only shows the menu.
   4. A typed nickname is dropped, as with Back.
   5. `SettingsForm` is unchanged: the in-game form gets no Esc (Decision 3).
   6. An open native dropdown takes Esc itself; the page never sees it.
   7. Wiki: Client (menu screens, game menu Settings, Update screen).
   8. Use cases: UC-10 6b, UC-43 8a.
8. Other places checked (5.26)
   1. Main menu: Esc closes the Play group; no Back button.
   2. LAN and Online screens (`JoinScreen`): Esc already.
   3. Games list, host setup: Esc already.
   4. Records: Esc already; a watched record leaves by `ReplayBar`.
   5. Settings: fixed here.
   6. Update: fixed here.
   7. Welcome: no Esc, by Decision 2.
   8. Card gallery: a dev screen (`?screen=cards`), no Back button.
   9. Lobby table and character pick: Leave, not Back; leaving a game stays a press.
   10. In-game settings: left as they are (Decision 3); `GameMenu` has no Esc.
   11. `useEscape` itself: no change needed.
9. Checks (2026-12-04)
   1. The two new tests alone, both browsers: 4 of 4.
   2. `make lint`: exit 0.
   3. `make frontend e2e`: exit 0; Vitest 908 passed; e2e 720 passed, 22 skipped.
10. Owner notes (2026-12-04)
   1. Owner marks 19.249 solved.

### [x] 19.250 Continue a saved game: on the LAN screen

1. Goal: a saved LAN game is continued from the LAN screen.
2. Report (owner, 2026-12-04)
   1. **Continue a saved game** is on the Host screen.
   2. The owner wants it on the LAN screen, beside **Host a game**.
3. Cause (the code)
   1. `HostScreen` shows it when not `remote`; it calls `hostSaved`.
   2. The LAN screen (`LanConnect`, `JoinScreen.tsx`) has only **Host a game**.
4. Tasks:
   1. [x] Move the button to the LAN screen, beside **Host a game**.
   2. [x] It saves the LAN screen's nickname first, as Host did.
   3. [x] Remove it from the Host screen.
   4. [x] Locale key: `host.continue_saved` keeps its text; note updated.
   5. [x] e2e tests that press it: from the LAN screen.
   6. [x] Docs: UC-03, UC-09, UC-17; wiki pages that name it.
   7. [x] Screenshots: LAN and Host screens, before and after.
5. Decisions (owner request, 2026-12-04)
   1. The two buttons sit in one row, Host a game first.
   2. A server's saves stay in its Games list (no change).
   3. Esc and Back from the saved games list: the LAN screen, as now.
6. Done when:
   1. The LAN screen has both buttons; the Host screen has none.
7. Fix (2026-12-04)
   1. `LanConnect` (`JoinScreen.tsx`): a `row` with Host a game, then Continue.
   2. Continue saves the LAN screen's nickname, then calls `hostSaved`.
   3. It is off while the screen is busy, as Join and Connect are.
   4. `HostScreen`: the button and its `hostSaved` are gone.
   5. Back and Esc from the saved games list: `quit('join')`, the LAN screen; no change.
   6. `en.json`: `host.continue_saved` note names the LAN screen; text kept.
   7. e2e: `saveEditContinue`, `save.spec.ts`, `start.spec.ts` press it on the LAN screen.
   8. `lobby.spec.ts` N-17 test: from the LAN screen.
   9. New test: both buttons in one row, Host a game first; nickname saved; Host screen has none.
   10. Docs: UC-03 1g, UC-09 4c, 4d, 4e, UC-17 1a.
   11. Wiki: Client (save, LAN screen), Internal builds; `screen-lan.png` taken anew.
8. Other places checked (5.26)
   1. Host screen on a server (`remote`): never had it; UC-19 5b still holds.
   2. Online screen: no hosting here; a server's saves are in its Games list.
   3. Games list: its saved games and Continue unchanged (Decision 2).
   4. `GameMenu` Save and leave: unchanged.
   5. Every e2e press of `host.continue_saved`: the four above.
   6. `lobby.spec.ts` create on a server: still checks no Continue there.
   7. `ru.json`: text unchanged; the note lives only in `en.json`.
   8. Wiki shots `screen-host.png`, `screen-host-challenge.png`: never showed it.
   9. `store.hostSaved`: no change.
9. Checks (2026-12-04)
   1. The changed lobby tests alone, both browsers: 14 of 14.
   2. `make lint`: exit 0.
   3. `make frontend e2e`: exit 0; Vitest 908 passed; e2e 722 passed, 22 skipped.
10. Owner notes (2026-12-04)
   1. Owner marks 19.250 solved.

### [x] 19.251 Fan-game notice: any key or click skips it

1. Goal: the start notice can be skipped at once.
2. Report (owner, 2026-12-04)
   1. The notice always stays 5 s.
   2. The owner wants any key or mouse button to skip it.
3. Cause (the code)
   1. `Splash.tsx` only waits for its 5 s timer (L-01).
4. Tasks:
   1. [x] Any key, or any mouse button, ends the notice.
   2. [x] The next screen shows once, by key, click or timer.
   3. [x] A link in the notice opens it and does not skip.
   4. [x] e2e test: a key, and a click, skip the notice.
   5. [x] Docs: UC-01; `Frontend-tests.md` (`?nosplash`).
5. Decisions (owner request, 2026-12-04)
   1. L-01 still holds: the notice shows on every start.
   2. A link click opens the link only (House; revisit with the owner).
   3. A key held from before the notice showed does not skip (`repeat`).
6. Done when:
   1. A key or a click on the notice shows the next screen at once.
7. Fix (2026-12-04)
   1. `Splash.tsx`: `keydown` and `pointerdown` on `window` end the notice.
   2. A `doneRef` guard: `onDone` runs once, by key, click or timer.
   3. A key with `e.repeat` does not skip (Decision 3).
   4. Any mouse button skips: left, right, middle.
   5. A `pointerdown` inside a link does not skip (Decision 2).
   6. The link's click still calls `openExternal`.
   7. The timer and both listeners go on unmount.
   8. Fake bridge: `BrowserOpenURL` lists pages in `window.fakeBrowsed`.
   9. e2e (`shell.spec.ts`): a key skips; the timer then keeps Settings.
   10. e2e: a left, right and middle click each skip.
   11. e2e: a link click and a repeat key: the menu only after 5 s.
   12. The old splash test still waits the 5 s.
   13. Docs: UC-01 5a, 5b, 5c.
   14. Wiki: Client (Menu screens), First start, Frontend tests (`?nosplash`).
8. Other places checked (5.26)
   1. Other screen timers: `MainMenu` banner, LAN search; none makes the player wait.
   2. `NoticeOverlay`: a server notice (N-20) with its own OK; unchanged.
   3. `?nosplash`: unchanged; the e2e tests that use it are untouched.
   4. Tests that open `/?fake` without it: only `shell.spec.ts`.
   5. Those press no key or click before the menu, but the new tests.
   6. `App.tsx` `showMenu`: no change; the guard is in `Splash`.
   7. A `--diagnose` probe: `showMenu` still shows nothing then (ADR 035).
   8. L-01 in `docs/ideas.md`: still holds (Decision 1); unchanged.
9. Checks (2026-12-04)
   1. The splash tests alone, both browsers: 12 of 12.
   2. `make lint`: exit 0.
   3. `make frontend e2e`: exit 0; Vitest 908 passed; e2e 732 passed, 22 skipped.
10. Owner notes (2026-12-04)
   1. Owner marks 19.251 solved.

### [x] 19.252 Game menu: Esc does not close it

1. Goal: Esc in the game menu goes one level up, as on menu screens.
2. Report (owner, 2026-12-06)
   1. In a game, the player opens **Menu**; Esc does not close it.
3. Cause (the code)
   1. `GameMenu` has no Esc handler (19.249, checked place 10).
   2. 19.249 Decision 3 left the in-game form without Esc.
4. Tasks:
   1. [x] `GameMenu`: Esc goes one level up.
      1. Menu: closes it, as **Cancel**.
      2. End game question: the menu, as **Back**.
      3. Settings: the menu, as **Back**; nothing saved.
   2. [x] Esc in the menu never reaches the table under it.
      1. An aim or a hand card drag stays as it was.
   3. [x] e2e test: each level; the action menu (no aim: Fix 11, 12).
   4. [x] Check every in-game window for the same gap (5.26).
   5. [x] Docs: UC-10, UC-35; wiki Client, Layers if needed.
5. Decisions (owner request, 2026-12-06)
   1. Replaces 19.249 Decision 3: the in-game form now takes Esc.
   2. Esc does not open the menu: only closes (House; revisit with the owner).
6. Done when:
   1. Esc closes the open game menu, one level at a time.
7. Fix (2026-12-06)
   1. `GameMenu`: `onKeyDown` on its dialog, as `EndTurnQuestion` does.
   2. Esc: settings or end question to the menu; the menu closed.
   3. Esc never saves: the form's Back only shows the menu.
   4. The open menu takes focus at every level (`tabIndex` -1).
   5. So `useKey` (Esc of an aim, B, A, E, Space) leaves it alone.
   6. Its Esc stops there: an action menu under it stays.
   7. `Overlays.css`: no focus outline on the menu's backdrop.
   8. `ActionMenu`: the menu and the ability dialog close on Esc (5.26).
   9. e2e (`settings.spec.ts`): each level, and the scale not saved.
   10. e2e (`table.spec.ts`, Bone test): Esc closes both; nothing picked.
   11. While aiming, a click on **Menu** ends the aim; the menu stays shut.
   12. So no aim can sit under the open menu; no aim test.
   13. Docs: UC-10 6c, UC-13 2s, UC-35 2b.
   14. Wiki: Client (game menu Settings, action menu).
8. Other places checked (5.26)
   1. Action menu and ability dialog: no Esc; fixed here.
   2. End turn question: Esc already (`TurnActions`).
   3. Aim and a lifted hand card: Esc already (`useKey`).
   4. Prompts that send a cancel (mode dialog, put back): the game waits.
   5. Esc there would send a move; left as they are (House).
   6. Rollback vote Cancel: sends `cancel` to the server; left as it is.
   7. Look dialog OK ends the look for the game; left as it is.
   8. Connection lost, server notice: no level up; unchanged.
   9. Replay: `ReplayBar` Esc leaves; it has no game menu.
   10. Layers: unchanged; no new window.
9. Checks (2026-12-06)
   1. The new and changed tests alone, both browsers: 6 of 6.
   2. `make lint`: exit 0; Vitest 912 passed.
   3. `make frontend e2e`, run 1: the Vite server (Node 26.13) crashed.
      1. V8 abort "Lazy deopt after a fast API call"; 582 failed after it.
   4. Run 2: exit 2; 733 passed, 3 failed, 22 skipped.
      1. `growth.spec` long-game check, chromium: timeout.
      2. `hidden-effects.spec` Sibling Rivalry, chromium: no aim mark.
      3. `start.spec` two Edens, webkit: timeout.
   5. Those three alone, twice each, both browsers: 10 passed, 2 skipped.
   6. Evidence kept outside the repo for both runs.
10. Owner notes (2026-12-06)
   1. Owner marks 19.252 solved.
   2. Committed on the owner's word after Check 4's three failures.

### [x] 19.253 Continue a saved game: random seats shuffle it again

1. Goal: a loaded save starts with each player in their saved seat.
2. Report (27.3 agent, 2026-12-14)
   1. Found while adding team seating to `Hub.start`; not seen in play.
3. Cause (the code)
   1. A save keeps the table's options, `RandomSeats` included (`saves.go`).
   2. The loaded table's seats are the saved game's seats.
   3. `table.gameSeats` (was `Hub.start`) shuffles them when `RandomSeats` is on.
   4. So players may continue in another player's seat and hand.
   5. In a 2 vs 2 save, also in the other team.
4. Tasks:
   1. [x] Skip the shuffle for a loaded save.
   2. [x] Server test: a save with random seats keeps every seat.
5. Done when:
   1. The test passes; it fails without the fix.
6. Fix (2026-12-14)
   1. `table.gameSeats` (`hub.go`): a loaded table returns its seats as they are.
   2. No shuffle and no team order; the save's options keep Random seats.
   3. Test `TestLoadedRandomSeatsKept` (`saves_test.go`): free-for-all and A B A B.
      1. 4 players, Random seats, a test seed that moves the saved seats.
      2. Expected: the save's own seats (UC-09 4, N-11, ADR 040 item 2.5).
      3. Each player: same seat, character and hand; same seat names and teams.
      4. Without the fix both cases fail: every player in another seat.
   4. Docs: ADR 040 item 3.6; UC-37 5b; UC-09 6a; wiki Server.
7. Other places checked (5.24, 5.26)
   1. `Hub.start`: `engineSetup` for a loaded save; the engine state comes from the save.
   2. `resumeLoaded`: teams from the saved state (`Game.Teams`); no reorder.
   3. Record path: `resumeLoaded` takes the save's record file; seat names unchanged.
   4. Bots: seated in their saved seats at load; `shuffleSeats`' seat-0 swap no longer runs.
   5. `NewRoom` bot-on-seat-0 check: a save's seat 0 is its host, a human.
   6. `promoteHost`: only for a table that is not loaded (`bot`, `leaveTable`).
   7. `swap`: refused at a loaded table (`error.swap_saved`).
   8. `seatLoaded`, `claim`: by token, then nickname; seats never move.
   9. Rejoin in the game: `Room.seatOf` by token; seats fixed.
   10. Restart: a loaded table is not kept; a running game keeps its seats (`restoreRoom`).
   11. `restoreRoom`: seats as written; no shuffle there.
   12. Lobby: the loaded table's summary still says "random seats".
       1. It names the saved game's setup; left as it is (no client change).
   13. 19.254 (client seat): a loaded table's lobby seat is now its game seat.
8. Checks (2026-12-14)
   1. The new test alone: fails before the fix, passes after.
   2. `make lint test`: exit 0.
9. Owner notes (2026-12-15)
   1. Owner marks 19.253 solved.

### [x] 19.254 Random seats and A B A B: a player plays another's seat

1. Goal: each player's app knows its game seat when the game starts.
2. Report (27.5 agent, 2026-12-14)
   1. e2e: Ann hosts 2 vs 2 A B A B; Bo joins lobby seat 1; two bots.
   2. The first-player roll never ended: the game waited for Bo.
   3. Bo's page took seat 1, a bot's; Bo's game seat is 2.
   4. Evidence: `teams.spec.ts` first run, error context kept outside the repo.
3. Cause (the code)
   1. The client's seat is `table.you`, the lobby seat (`seatOf`, `store.ts`).
   2. `Hub.start` reorders seats: Random seats (UC-37), then the team order.
   3. `NewRoom` sets `client.seat` to the game seat.
   4. No message tells the client its new seat: `Update` has none.
   5. So any human whose seat moved sees another seat as theirs.
   6. Seen with A B A B; Random seats with 2+ humans should do the same.
   7. Not seen before: no e2e test starts Random seats with 2 humans.
   8. Confirmed for Random seats in a free-for-all, 2 humans (e2e, seed 2).
      1. Bo, lobby seat 1, plays game seat 0; Bo's page showed Ann's seat.
   9. Since Random seats came: `ffbefa07` (18.12, 2026-10-28).
      1. That commit shuffled the room seats; the client kept `table.you`.
      2. A B A B (27.3, `ea9ac434`) added a second way to move a seat.
   10. A reconnect in the game had it too: the table stays, so `table.you`.
4. Tasks:
   1. [x] The server tells each client its game seat at the start.
   2. [x] The client uses it (`seatOf`).
   3. [x] e2e: a guest whose seat moves (A B A B, Random seats) plays its own seat.
5. Done when:
   1. The e2e test passes; it fails without the fix.
6. Fix (2026-12-14)
   1. Protocol: `Update.you` and `Setup.you`, the client's game seat.
      1. Fields only added; the version stays 7 (ADR 006, 5.4).
      2. Golden file: both lines gain `you`; `protocol.ts` has them.
   2. Server: `Room.update` and `sendSetup` set it from `client.seat`.
      1. One source: the seat the room plays the client as.
      2. So every update has it: start, resync, rollback, rejoin, restart.
      3. A draft's or ban's `setup` has it before the first update.
   3. Client: `lobby.seat` keeps the last `you` (`onMessage`, `lobby.ts`).
      1. Set on `setup` and `update` at once, before playback shows it.
      2. Cleared on `table`, `saved`, leaving and a game's end notice.
      3. A lost connection in the game keeps it (`lost`).
   4. `seatOf`: `lobby.seat`, else `table.you`, else the welcome's seat.
      1. `viewerOf` and every screen read the seat through `seatOf`.
   5. Why on every message, not once at the start:
      1. A rejoin, resync or restart sends no start message.
      2. A field on each update cannot be missed or arrive late.
      3. The `table` message was not reused: it sends the app to the table screen.
   6. e2e helper `seen` (`turn.ts`) reads the game seat the same way.
   7. Docs: ADR 006 item 4.7; ADR 040 item 3.7; UC-37 6a; UC-54 6b.
   8. Wiki: Client (`seatOf`), Server (setup).
7. Other places checked (5.24, 5.26)
   1. Client, all through `seatOf` or `viewerOf`:
      1. `GameScreen`: own area at the bottom, hand, Throw, Start wait.
      2. Prompts, Choice and Look dialogs, played card, stack wait.
      3. History "you" lines and moves (`entriesFor`, `moveOf`, `rolledBack`).
      4. Effects on you, looks (`lookedAt`, `Pile`), playback `ctx.you`.
      5. Rollback vote panel, pause and vote overlay, end screen.
      6. Presence layer (own arrow skipped), drop layer.
      7. Info panels (bots panel), `PickScreen` (ban turn, offers).
      8. Game menu: Save only for seat 0, the server's host seat (`save`).
         1. Before the fix a moved host saw Save and got `not_host`.
   2. Client, the lobby seat is right there:
      1. `TableScreen` (ready, "(you)"), `isTableHost`, `botLevels`.
   3. Client, no live seat:
      1. Replay: its own seat (`replay.seat`); `viewerOf` is -1.
      2. Saved-seat memory (`keepSeat`, `forgetSeat`): token and game, no seat.
      3. Restart: the welcome's seat is the game seat (`Room.seatOf`).
   4. Server, each maps a client to its game seat:
      1. `NewRoom` (`client.seat`), `attach` (token), `hello` rejoin.
      2. `intent`, `presence`, `vote`, `rollback`, `save`, `drop`: `client.seat`.
      3. `restoreRoom` after a restart: seats as kept; `attach` again.
      4. A loaded save: lobby seats are the saved game seats (19.253).
   5. e2e helpers: `seen` now reads the game seat.
      1. Specs that read `table.you` start games where no seat moves.
      2. `games.spec.ts` `teamOver`: the host, lobby and game seat 0.
8. Checks (2026-12-14)
   1. `TestGameSeatSent` (`seat_test.go`): Random seats, A B A B, A B A B draft.
      1. Expected: ADR 040 item 3.4 (lobby seat 1 plays seat 2), UC-37 5.
      2. The guest's seat is the one whose hand the update shows (A-07).
      3. Also after a rejoin: the welcome and the update name it.
      4. Without the server fix all three fail: `you` stays 0.
   2. Vitest: `seatOf` takes the game seat; `onMessage` keeps and clears it.
      1. Without the `seatOf` fix the new test fails.
   3. e2e `teams.spec.ts` guest test now A B A B; new `random-seats.spec.ts`.
      1. Both pass in both browsers; without the fix both fail.
      2. Bo's own area was another seat's.
   4. `make lint test`, run 1: exit 2; `TestLongGameEnds` timed out ("no games message").
      1. Not this change: it fails 1 in 40 alone on the HEAD before it too.
   5. `make lint test`, run 2: exit 0.
   6. `make frontend e2e`: exit 0; Vitest 932 passed, 1 skipped.
      1. Playwright: 744 passed, 26 skipped.
9. Owner notes (2026-12-15)
   1. Owner marks 19.254 solved.

### [x] 19.255 Timer runs out on an owed attack: the game stands

1. Goal: a player who owes an attack still moves when the timer runs out.
2. Report (owner, 2026-12-14)
   1. A game with the response timer on (N-07).
   2. An effect says the active player must attack a monster.
   3. The player does nothing; the timer runs out.
   4. Asked: does the player then attack by themselves?
3. Cause (the code)
   1. `timeUp` applies `forcedIntent` (`internal/server/flow.go`).
   2. For priority it is only Pass or End turn.
   3. End turn is refused while an attack is owed (R-ATK-03, R-KRAMPUS-13).
   4. Pass is refused for the active player in the action phase (R-TURN-09).
   5. So no forced answer: `timeUp` applies nothing.
   6. The timer is not restarted; it stays at zero.
   7. The game waits for that player with no limit.
   8. A kicked seat is worse (N-08): `autoIntent` gets no answer either.
   9. Nobody can move for an empty seat: the game stands for good.
   10. Bots are safe: `botFallbacks` takes an allowed action.
   11. `TestBotsMustAttackFallback` covers bots only.
4. Tasks:
   1. [x] `forcedIntent`: when Pass and End turn are refused, attack.
   2. [x] The target choice then takes the first option, as any choice.
   3. [x] Every duty: `MustAttack`, `MustAttackOneOfCards`.
   4. [x] Also `MustAttacks`, `MustAttackDeck`, the random attack (Q-31).
   5. [x] Server tests: timer out and kicked seat, each duty.
   6. [x] Check every other wait that can block the forced answer (5.24).
      1. Result in "Other places checked" below: only the owed attack.
   7. [x] Docs: the N-07 and N-08 use cases; wiki Server if needed.
   8. [x] A failed forced answer restarts the timer; never stuck at zero.
   9. [x] Random games: a forced answer exists at every step, as `Allowed` is checked.
5. Decisions
   1. The forced attack's target: the first option, as any choice (owner, 2026-12-15).
6. Done when:
   1. Timer out or a kicked seat with an owed attack: the attack goes.
   2. The game never stands with no one able to move.
7. Other places checked (2026-12-14, the code)
   1. End turn is refused only by the owed attack.
      1. R-ATK-03: `owedTargets` (`MustAttack`, `MustAttackOneOfCards`).
      2. R-ATK-03: `MustAttacks` (`MustAttackDeck` is a part of it).
      3. R-KRAMPUS-13: `randomAttackDue` (Q-31).
   2. Pass is refused only by R-TURN-09: active player, open action phase.
   3. So the only stuck priority: active player, open action phase, owed attack.
   4. That attack is always allowed then.
      1. Every duty checks `canAttack`: an attack left, the attack tax paid.
      2. The attack checks the same two (R-TURN-07, R-ABIL-12).
      3. A player who can't attack may end the turn ("if able").
   5. Discard: `Count` is the hand minus the hand limit; never too big.
   6. Choose: option 0 always works.
      1. Fuzz checks a waiting player always has an allowed intent.
      2. Offer of ¢ (ADR 041): option 0 declines; safe.
      3. Start-of-game choices: each still choosing gets option 0 (20.22).
   7. Order and throw: always one allowed intent.
   8. Server waits outside the engine have their own timers.
      1. Ban turn: `banTimeout` ends the turn.
      2. Rollback vote: its own timer ends it.
      3. Pause for a player who left: the kick vote (N-08).
   9. Timer and kick share `forcedIntent`: one fix covers both.
8. Fix (2026-12-15)
   1. `forcedIntent`: Pass, End turn, then Attack, the first one allowed.
   2. Attack is allowed there only while it is owed.
      1. Otherwise the active player may end the turn.
   3. The target question then takes option 0, as before.
   4. A random attack (Q-31) needs no question: the game picks.
   5. `timeUp`: no answer went, so `after` restarts the timer.
   6. Bots: `botFallbacks` gets the attack as the forced answer now.
   7. Tests in `internal/server/forced_test.go`.
      1. Timer and kicked seat, each duty: the turn ends, the first target taken.
      2. `TestTimerRestartsWithNoAnswer`: a new deadline.
      3. `TestForcedAnswerEveryStep`: 9 random games, every set and challenge.
   8. Without the fix, every new test fails; with it, all pass.
   9. `TestBotsMustAttackFallback`: the forced answer is the attack now.
   10. Docs: UC-06 6c, 6d; UC-07 2g; wiki Server.
9. Checks (2026-12-15)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. No frontend change: `make frontend e2e` not needed.
10. Owner notes (2026-12-15)
   1. Owner marks 19.255 solved.

### [ ] 19.256 A copied "becomes a soul" takes another card from the discard

1. Goal: a copy of Pandora's Box's ↷ makes the copying card the soul.
2. Report (found in 3.10, 2026-12-15; owner asked to log it)
   1. Placebo copies Pandora's Box's ↷ and rolls a 6.
   2. The ruling: Placebo becomes a soul worth 0 (S-DCR row 27, Q-61).
3. Cause (the code)
   1. The 6 calls `SoulFromDiscard` with the card name `pandoras_box`.
   2. It takes the newest Pandora's Box from the treasure discard.
   3. With none there, nothing happens.
   4. With one there, the player gains a box they never used, worth 1.
   5. Experimental Treatment does the same with its own name.
4. Tasks:
   1. [x] The soul is the card the ability belongs to, not a name.
   2. [x] Its soul value is its own: 0 without a soul icon (S-DCR row 27).
   3. [x] Check every copier: Placebo, ? Card, Golden Trinket, Glitch, Modeling Clay.
   4. [x] Check every `SoulFromDiscard` call and other name lookups (5.24).
   5. [x] Situation tests from the ruling, with a box in the discard.
   6. [x] "This" is the ability's source, followed into the discard (`Game.Follow`, Q-78).
      1. One shared engine helper; both cards use it; no name lookup.
      2. The copier was destroyed by the copied cost: it is in the discard too.
   7. Owner: fix it now (2026-12-15).
5. Done when:
   1. A copied "becomes a soul" never takes another card.
6. Fix (2026-12-15)
   1. New `Game.ThisInDiscard` (`monsters.go`): "this" followed into its discard.
      1. It follows the ability's source with `Game.Follow`.
      2. A copy's source is the copier, so it finds the copier.
   2. New effect `GainThisSoul` (`ability.go`): that card becomes the soul.
      1. "Gain it" is gaining: Curse of the Soulless stops it (Q-60).
      2. As a soul it keeps its abilities (R-CARD-38).
   3. Pandora's Box and Experimental Treatment use it; no name lookup.
   4. `BecomeSoul` for an event in discard (Q-78) uses the same helpers.
   5. `soulsOf` (`turn.go`): a soul is worth its printed value.
      1. Before, every soul was worth at least 1.
      2. Now a card without a soul icon is worth 0 (S-DCR row 27).
   6. Sticky Nickel's "give this" uses `ThisInDiscard` too (5.24).
   7. `SoulFromDiscard` stays for the challenge whole-game tests only.
7. Cards and helpers checked (2026-12-15, the code)
   1. Copiers:
      1. Placebo: copies the box's ↷; it is destroyed, then becomes the soul.
      2. Modeling Clay: a copy of either card; the clay becomes the soul.
      3. Golden Trinket: gains either ability; it goes to the loot discard.
         1. It becomes the soul from there, worth 0.
      4. ? Card: on the stack it can't be destroyed; no roll, no soul.
      5. Glitch: eternal; it can't be destroyed or pay "Destroy this".
      6. Placebo and ? Card copy only ↷: not Experimental Treatment ($).
   2. Name lookups of "this": every card file naming its own ref.
      1. Pandora's Box, Experimental Treatment: fixed.
      2. Sticky Nickel: took the newest Sticky Nickel in the loot discard.
         1. Now its own card only; no other card has the bug.
      3. Peep ("a card named The Bloat"): a real name; not "this".
   3. Engine: `SoulFromDiscard` was the only name lookup into a discard.
   4. Other "becomes a soul": `BecomeSoul`, `SoulWhenDestroyed`.
      1. Both already take their own object; unchanged.
   5. Souls worth 0 before: only test setups.
      1. A dead monster becomes a soul only with a soul icon (R-DEATH-08).
      2. Bonus souls and Charmed Monstro have a value of 1.
8. Tests
   1. `placebo/copies-pandoras-box-6-placebo-becomes-the-soul`.
      1. Placebo is the soul, worth 0; the box in discard stays.
   2. `pandoras_box/on-6-this-box-becomes-the-soul`: worth 1; the other stays.
   3. `experimental_treatment/copied-by-modeling-clay-6-the-clay-becomes-the-soul`.
   4. Without the fix the Placebo and Modeling Clay files fail.
   5. `TestViewSaysWhatEachSoulIsWorth`: a soul with no value is worth 0.
   6. Test setups with "fly" souls now use Monstro, worth 1.
      1. Krampus situation files, `souls()` in `krampus_test.go`.
      2. Whole-game tests take only monsters worth 1.
      3. `TestTrickWholeGames` hard: seed 7, a won game again.
   7. `TestCheckEventsPlayerDamageAndSouls`: a soul worth 1.
9. Open (for the owner)
   1. The client draws a soul worth 0 as one filled crystal (`soulCards`).
      1. Its counter still says 0; how to show such a soul is not decided.
10. Checks (2026-12-15)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. No frontend change: `make frontend e2e` not needed.

### [x] 19.257 Effect-icons e2e test times out once in webkit

1. Goal: the Soul Heart effect-icon test passes every run in both browsers.
2. Report (main session, 2026-12-15, gate for 3.11 Q-76)
   1. Full `make e2e`: `effect-icons.spec.ts:149` failed in webkit only.
   2. It waited 150 s for `.own-character .card.hl-aim` after Soul Heart was clicked.
   3. The page snapshot shows the hand without Soul Heart: the play started.
   4. Seed 3141168545, from the title: the same deal passed in chromium that run.
   5. Alone, webkit, `--repeat-each=3`: 15 of 15 passed.
   6. Evidence: `.cache/gate-evidence/3.11-q76/` (not tracked).
3. Cause: not found yet; a timing race under a full run's load is likely.
4. Tasks:
   1. Find what the aim highlight waits on after the click.
   2. Wait for the exact state (5.16.10), not the highlight's timing.
5. Cause (40.3, 2026-12-29): the app, as 19.276; very likely.
   1. An image that fails to load gives way to a drawn face.
   2. Pressed at that moment, it is gone at the release: the browser sends no click.
   3. Repeated each time, both browsers, by failing the image between press and release.
   4. Only in builds with no images, or where one is missing.
   5. Item 2.3 is wrong: the snapshot is the other player's page; nothing was played.
6. Fix: no image takes the pointer (`style.css`); the element around it gets the click.
   1. Covers every image with a fallback: cards, backs, icons, coin, sword, dice.
   2. e2e: `cards.spec.ts` "a card whose image fails under the press…"; fails without the fix.

### [ ] 19.258 A discarded The Harbingers goes to the monster discard

1. Goal: The Harbingers put into discard leaves the game (R-CARD-40).
2. Report (found in 3.11 batch 1, 2026-12-15)
   1. Test `dogma-the-harbingers-discarded-leaves-the-game` failed.
   2. Isaac declares an attack on Dogma; The Harbingers is in slot 2.
   3. Dogma's trigger puts it into discard: it lands in the monster discard.
   4. Isaac kills Dogma: The Harbingers does not come back.
   5. The ruling: it is not part of the monster deck, so it leaves the game (S-DCR row 19).
3. Cause (the code)
   1. `Game.discard` puts every card on its deck's pile.
   2. An outside card has no pile; R-ZONE-06 removes it from the game.
   3. `PlaceFromOutside` sees the card in the discard as in the game.
4. Tasks:
   1. [x] An outside monster card put into discard goes outside the game.
   2. [x] Check every path into the monster discard (5.24).
   3. [x] Tests from the ruling.
5. Done when:
   1. Dogma brings The Harbingers back after it was discarded.
6. Fix (2026-12-15)
   1. `Game.discard` (`zones.go`): an outside card bound for the monster discard goes outside.
   2. Its own card decides, not a copy (`Game.CardOf` is not used).
7. Cards and helpers checked (2026-12-15, the code)
   1. Every pile entry goes through `Game.discard`; no other path appends to a pile.
   2. Callers for the monster discard: `DiscardMonster`, `finishEvent`, `dropCurses`, monster deaths, `MillTop`.
   3. Outside monster cards: The Harbingers, The Beast, the challenge bosses.
      1. Challenge bosses are held in their slots; never discarded (R-CHAL-04).
   4. Outside treasure cards (starting items, Dead Weight) are unchanged.
      1. No ruling for them; `the_bone/soul-can-be-destroyed` keeps the treasure discard.
   5. Go-only test monsters `mixed_bag`, `bare_mob` are outside cards too.
      1. Their two challenge files now expect an empty monster discard (R-ZONE-06).
8. Tests
   1. `dogma-the-harbingers-discarded-leaves-the-game` (`cards/r`, interactions).
   2. `dogma-the-harbingers-in-play-nothing-comes`: with none outside, nothing comes.
   3. Without the fix the first file fails.
9. Checks (2026-12-15)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. No frontend change: `make frontend e2e` not needed.

### [ ] 19.259 ? Card may copy Decoy's swap

1. Goal: ? Card can't copy Decoy (S-DCR row 14).
2. Report (found in 3.11 batch 1, 2026-12-15)
   1. Test `questionmark-card-decoy-cannot-be-copied` failed.
   2. Cain's Decoy is the only ↷ item; Isaac's ? Card offers to copy it.
   3. The ruling (Yuggy): you can't give what you don't control.
      1. Nobody controls a loot card on the stack.
      2. "It's the same reason why ? Card can't copy the ability of Decoy."
   4. The copy would steal the item and give nothing back.
3. Cause (the code)
   1. `copyRefusal` checks limits and targets only.
   2. Decoy's ability states no need for "this" to be your item.
4. Tasks:
   1. [x] Decoy needs "this" in play under your control (`ActsOn`, R-ABIL-40).
   2. [x] Check every ↷ ability that swaps or gives "this" (5.24).
   3. [x] Tests from the ruling.
5. Done when:
   1. ? Card never offers Decoy's ability.
6. Fix (2026-12-15)
   1. Decoy's ability has a need: "this" is an item in play its user controls.
   2. `copyRefusal` reads it, so ? Card does not offer Decoy.
   3. With Decoy the only ↷ item, ? Card is refused by R-ABIL-40.
7. Cards and helpers checked (2026-12-15, the code)
   1. Loot copiers: only ? Card (`CopiesTapOnPlay`).
   2. Item copiers keep "this" an item they control: Placebo, Modeling Clay, Golden Trinket, Glitch.
   3. ↷ abilities that swap or give "this":
      1. Decoy: the whole effect is the swap; fixed.
      2. Magic Skin, Keeper's Penny: the gain part works; "give this" does nothing (`GainControl`).
      3. Keeper's Sack ($), Incubus, Finger!: not ↷ swaps of "this".
8. Tests
   1. `questionmark-card-decoy-cannot-be-copied` (`cards`, interactions).
   2. `questionmark-card-magic-skin`: the treasure is gained; the give does nothing.
   3. Without the fix the first file fails.
9. Checks (2026-12-15)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. No frontend change: `make frontend e2e` not needed.

### [ ] 19.260 Boss Rush!: the player can't choose the bosses' order

1. Goal: the active player picks the order the two bosses go into slots.
2. Report (found in 3.11 batch 1, 2026-12-15)
   1. S-DCR row 33 (Yuggy): both bosses may share a slot.
   2. "You would get to choose the order": which boss ends on top.
   3. The engine places them in the order revealed; the second is on top.
3. Cause (the code)
   1. `revealTwoBosses` (`cards/fsp2/common.go`) asks one slot per boss, in reveal order.
   2. No question asks which boss goes first.
4. Tasks:
   1. [x] A question for the order, as Yuggy rules.
   2. [x] New message key and translations; bots answer it.
   3. [x] Boss Rush situation files answer the new question.
5. Not fixed in 3.11 batch 1: a new prompt, keys and every Boss Rush test change.
   1. Reported to the main session; waits for the owner.
6. Owner decision (2026-12-16): fix it now.
   1. First an order question, as "put them in any order": which boss goes on top.
   2. Then a slot for each boss, as now.
   3. Use the existing order question (`Question.Order`); no new prompt kind.
7. Fix (2026-12-16)
   1. `revealTwoBosses` first asks an order question, key `ask.order_bosses`.
   2. Top first, as every order question: the first boss is on top in one slot.
   3. Then a slot question per boss, in that order.
   4. The bosses are placed bottom first, so the first one ends on top.
   5. `deckLook`: a look at a deck only for its top cards.
   6. So the bosses, set aside at the deck's bottom, are no look at its top.
8. Result
   1. The player picks which boss is on top; only that one can be attacked.
   2. Row 33 of S-DCR is **Fixed**.
9. Keys, translations, bots
   1. `ask.order_bosses` in `en.json`; `server-keys.json` rewritten.
   2. `ru.json` has no card questions yet (`ask.*`); none added.
   3. Bots answer every order prompt already (`orders`, `internal/bot/candidates.go`).
10. Cards and helpers checked (5.24, 2026-12-16, the code)
   1. Only Boss Rush! places several revealed monsters at once.
   2. Dad's Note: the player picks each card in turn, so the order is theirs.
   3. Book of the Dead: one card.
   4. Peep, The Rainmaker, Red Key, Ouija Board, The D10, Key: one card each.
   5. `deckLook` callers: `Looks`, `Peek` and order questions; all others are deck tops.
11. Tests
   1. New `boss_rush/monstro-on-top-in-one-slot` (S-DCR #33): the order prompt, then Monstro on top.
   2. `boss_rush/one-slot-only-the-top-boss-may-be-attacked`: Widow on top (S-DCR #33).
   3. `boss_rush/two-bosses-in-one-slot`: Widow on top as ordered (S-DCR #33).
   4. `TestBossRushOrderPromptIsNoDeckLook`; without the `deckLook` fix it fails.
   5. Every other Boss Rush situation answers the order: 6 files; also `TestBossRushOwnSlotInvariants`.
12. Checks (2026-12-16)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. `make frontend`: exit 0.
   4. `make e2e`: 748 passed, 2 failed (exit 2); not this change.
   5. Both: `challenge-table.spec.ts` "the boss can be attacked once souls are enough".
   6. Chromium and WebKit: Krampus is no attack target.
   7. Its `giveSouls` makes souls of any monster cards; most are worth 0 since 19.256.
   8. So 5 souls are not reached; needs its own bug item.
   9. That failure is 19.275 (e2e helper), fixed: `make e2e` 750 passed.

### [ ] 19.261 Blank Card's copy keeps the loot's targets

1. Goal: a copied loot gets new targets and choices (R-MECH-09).
2. Report (found in 3.11 batch 2, 2026-12-15)
   1. Test `blank_card/the-copy-gets-new-targets` failed.
   2. Isaac uses Blank Card, then plays Bomb! on Cain.
   3. No question asks the copy's target; both hit Cain.
   4. The ruling: a copy gets new targets (S-DCR row 38, Sevenut).
3. Cause (the code)
   1. `finishActivation` pushes the copy with the loot's `Chosen` and `Mode`.
4. Tasks:
   1. [x] The copy asks its own mode and targets, with no cancel.
   2. [x] Check every loot copy (5.24).
   3. [x] Tests from the ruling.
5. Done when:
   1. The copy of Bomb! may hit another player.
6. Fix (2026-12-16)
   1. `Activation.Copy`: `startCopy` asks the copy's mode and targets after the loot is pushed.
   2. Nothing is paid; no cancel option; no valid target means no copy (R-ABIL-40).
7. Cards and helpers checked (2026-12-16, the code)
   1. Only Blank Card copies a loot on the stack (`CopyNextLoot`).
   2. ? Card copies a ↷ ability and picks its targets as it is played already.
8. Tests
   1. `blank_card/the-copy-gets-new-targets`; without the fix it fails.
   2. `viii_justice/a-copy-counts-as-it-went-on-the-stack` now answers the copy's target too.
9. Checks (2026-12-16)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. No frontend change: `make frontend e2e` not needed.


### [ ] 19.262 Cancelling everything stops a death penalty

1. Goal: a death penalty is paid even if the stack is cancelled (R-DEATH-14).
2. Report (found in 3.11 batch 2, 2026-12-15)
   1. Test `TestRulingPenaltyIsNotCancelled` failed.
   2. Isaac dies with Greed's Gullet; its trigger waits above his penalty.
   3. Cain plays O. The Fool: Isaac keeps his 1¢ and the Gullet.
   4. The ruling: penalties don't use the stack (S-DCR row 45, Yuggy).
3. Cause (the code)
   1. The penalty waits on the stack as `StackPenalty` (R-DEATH-13).
   2. `CancelStackItem` removes it like any item.
4. Tasks:
   1. [x] A cancelled penalty item is paid at once.
   2. [x] Check every path that cancels stack items (5.24).
   3. [x] Tests from the ruling.
5. Done when:
   1. O. The Fool cancels the Gullet's trigger, not the penalty.
6. Fix (2026-12-16)
   1. `CancelStackItem`: a `StackPenalty` is paid, not cancelled.
7. Cards and helpers checked (2026-12-16, the code)
   1. Every cancel goes through `CancelStackItem`: `EndTurnNow` (O. The Fool, Mom's Hand, Pitfall, Steven, Cursed Eye), Gnawed Leaf, cancel-a-loot.
   2. `endAttack` drops only attack items; Blank Card's copy drops only its loot.
8. Tests
   1. `TestRulingPenaltyIsNotCancelled` (`cards/b2/interactions_test.go`); without the fix it fails.
9. Checks (2026-12-16)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. No frontend change: `make frontend e2e` not needed.


### [ ] 19.263 Joker asks for the player as it resolves

1. Goal: Joker's player is chosen as it goes on the stack (R-ABIL-04, R-ABIL-05).
2. Report (found in 3.11 batch 2, 2026-12-15)
   1. Test `joker/the-chosen-player-may-respond` failed.
   2. Joker has no target; it asks "whose hand" on resolution.
   3. The ruling: the player is chosen on play and may respond (S-DCR row 50, Yuggy).
3. Cause (the code)
   1. `joker.go` asks the player with `pickAnotherPlayer` inside its effect.
4. Tasks:
   1. [x] The player is a target: `Choose(TargetOtherPlayer)`.
   2. [x] Check every loot and activated ability that asks a target on resolution (5.24).
   3. [x] Tests from the ruling.
5. Done when:
   1. Joker on the stack names its player; that player may respond.
6. Fix (2026-12-16)
   1. Joker's player is a target; only the stolen card is asked on resolution.
   2. Its `Takes` is gone: the target names the victim (`TestTakes` updated).
   3. `pickAnotherPlayer` (`cards/g2/common.go`) had no other user; removed.
7. Cards and helpers checked (2026-12-16, the code)
   1. Every loot card with a question: only Joker asked a first-sentence player late.
   2. XV. The Devil's steal is its second sentence: on resolution (R-ABIL-05).
   3. Player-picking helpers (`DamageAPlayer`, `PickAPlayer`, `KillAPlayer`, `GiveThisAway`): triggers (3.12) or roll results.
8. Tests
   1. `joker/the-chosen-player-may-respond`; without the fix it fails.
   2. The two old Joker files pass unchanged.
9. Checks (2026-12-16)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. No frontend change: `make frontend e2e` not needed.


### [ ] 19.264 An active player dead in the start phase still loots

1. Goal: an active player dead before the loot step skips it (R-DEATH-16).
2. Report (found in 3.11 batch 2, 2026-12-15)
   1. Test `interactions/bomb-the-curse-death-skips-the-loot-step` failed.
   2. Isaac dies to Bomb! in his start phase; The Curse's trigger still resolves.
   3. Then Isaac loots 1 in his loot step.
   4. The ruling: straight to the end phase; no loot step (S-DCR row 57, Yuggy).
3. Cause (the code)
   1. `windowClosed` goes from the start window to the loot step.
   2. It reads `Turn.DeathEnd` only in the action phase.
4. Tasks:
   1. [x] A start or loot window with `DeathEnd` goes to the end phase.
   2. [x] Tests from the ruling.
5. Done when:
   1. Isaac dead in his start phase draws no loot.
6. Fix (2026-12-16)
   1. `windowClosed`: the start and loot windows go to the end phase after the active player's death.
7. Tests
   1. `interactions/bomb-the-curse-death-skips-the-loot-step`; without the fix it fails.
8. Checks (2026-12-16)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. No frontend change: `make frontend e2e` not needed.


### [ ] 19.265 "As" abilities go on the stack

1. Goal: "as each turn starts/ends" is a replacement: no stack, no response (R-ABIL-30).
2. Report (found in 3.11 batch 2, 2026-12-15)
   1. A draft test for S-DCR row 55 (Yuggy) failed.
   2. As the Capricious's turn starts, Glitch's ability resolves from the stack.
   3. Players get priority before it; the ruling gives them none.
3. Cause (the code)
   1. Glitch's two "as" abilities are `Triggered` (`cards/r/glitch.go`).
   2. Trick/Treat's "As each turn starts, you may flip this" too (`cards/challenge/trick_or_treat.go`).
   3. The engine has no kind for an "as" that asks a question off the stack.
4. Tasks:
   1. [x] An "as" ability kind: done in the turn step, before the triggers.
   2. [x] Glitch and Trick/Treat use it.
   3. [x] Tests from the ruling.
   4. [ ] Krampus's present roll: waits for the owner (item 10).
5. Not fixed in 3.11 batch 2: a new ability kind in the turn steps.
   1. Reported to the main session; waits for the owner.
6. Owner decision (2026-12-16): fix it now.
   1. "As …" happens at once: no stack, no priority, no response (S-DCR row 55).
   2. Its question is still asked, in the turn step, before that step's triggers.
   3. Every "as" ability of every set uses the new kind (5.24).
7. Fix (2026-12-16)
   1. New ability kind `AsAbility`; its `Trigger` names the turn moment.
   2. `turnMoment` (`turn.go`) runs in the start and end trigger steps.
   3. It does the matching "as" abilities at once: `doAsAbilities` (`triggers.go`).
   4. An `Ask` among them asks through the queue, as any question.
   5. Then the action `ActTurnTriggers` emits the moment's event and opens priority.
   6. With no "as" ability the step runs as before.
   7. Several at once: R-ABIL-15 order, without asking.
   8. `TriggerGained` is gone: the gained card is there when the triggers trigger.
   9. New rule R-ABIL-41; R-TRICK-11, Q-43 and Q-66 updated.
   10. The website names the kind "as" (`internal/website`, `site/engine.ts`).
8. Result
   1. Glitch's two abilities and Trick or Treating are asked off the stack.
   2. No priority before them; they come after recharging, before the triggers.
   3. A Goat Head or Eden's Blessing gained by Glitch still triggers that turn (Q-66).
   4. S-DCR rows 52 and 55 are **Fixed**.
   5. No new state field, prompt or key: save, load, records, client and bots as before.
   6. A saved game at the question loads from the queued `Asking` (direct effect).
9. Cards and helpers checked (5.24, 2026-12-16, the code and card_db)
   1. `Text:` in every set, and card_db texts, for "As " and "as this".
   2. Glitch (`cards/r/glitch.go`): both abilities, now `AsAbility`.
   3. Trick/Treat, both sides (`trick_treat_normhardultra.go`): `AsAbility`.
   4. Trick (competitive, `trick_treat_comp.go`): "At the start of each turn"; no engine code yet.
   5. ? Card: "As you play this, choose an item": a choice on play, already off the stack.
   6. Cain (b2): "If you control this as the game starts, you go first": a setup rule (R-SETUP).
   7. Pilfering Krampus, all 4 difficulties (`krampus.go`, `presentRoll`): not changed; item 10.
10. Open for the owner: Krampus's present roll
   1. "As each turn starts, the active player rolls-" is an "as" ability.
   2. R-KRAMPUS-12 (House, Q-41) makes it a trigger on the stack.
   3. Off the stack, its roll still goes on the stack (R-DICE).
   4. Then the start-of-turn triggers go on the stack above it and resolve first.
   5. Or the step waits for the roll to resolve before the triggers trigger.
   6. Which one is a rules choice; not guessed here.
11. Tests
   1. `TestGlitchAsTurnStartsOffTheStack` (S-DCR #52, #55): no stack, no priority; recharged; Purple Heart after.
   2. `TestGlitchAsTurnEndsOffTheStack` (S-DCR #52, #55): before Eden's Blessing's end trigger.
   3. `TestGlitchAsQuestionSurvivesALoad`: saved at the question, loaded, answered.
   4. `TestTrickFlipOffTheStack` (S-DCR #52, #55, R-TRICK-11).
   5. Q-66 cases pass unchanged: glitch/a-gained-end-trigger-works-that-turn.
   6. `TestTurnStartPriority` answers an "as" question before the priority it checks.
   7. e2e games play the Base Game only: the Capricious is never dealt there.
12. Checks (2026-12-16)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. `make frontend`: exit 0.
   4. `make e2e` run 1: 2 failed; a ban I added named a card not in its sets; reverted.
   5. Run 2: 1 failed, WebKit `rooms.spec.ts` (room use, action phase); no "as" card there.
   6. That spec alone on WebKit, 3 repeats: passed; load flake.
   7. Run 3: exit 0, 750 passed.
   8. Evidence: `.cache/gate-evidence/19.265-*`.

### [ ] 19.266 A gained -Guppy- does not count for Soul of Guppy

1. Goal: an item that gains a Guppy item's abilities is a Guppy item (R-ABIL-22, R-ABIL-38).
2. Report (found in 3.11 batch 3, 2026-12-16)
   1. Test `interactions/golden-trinket-guppys-paw-soul-of-guppy` failed.
   2. Isaac has Guppy's Paw; Golden Trinket puts its gold counter on the Paw.
   3. Isaac now controls two Guppy items; Soul of Guppy stays in its slot.
   4. The ruling: -Guppy- is an ability and is copied too (S-DCR row 58, Yuggy).
3. Cause (the code)
   1. `cardkit.GuppyItems` reads only `g.Def(id).Guppy`: the card the item acts as.
   2. It skips gained cards (`GainsAbilities`, `Object.Gained`).
4. Tasks:
   1. [x] One engine check for the Guppy tag over every face of an object.
   2. [x] `GuppyItems` uses it.
   3. [x] Check every keyword read from `Def` alone (5.24).
   4. [x] Tests from the ruling.
5. Done when:
   1. Golden Trinket with gold on a Guppy item counts as a second Guppy item.
6. Fix (2026-12-16)
   1. `Game.Guppy`: the tag of any face (`eachFace`): printed, copied or gained.
   2. A card that lost all abilities has no tag, as with Eternal (Q-23).
   3. `cardkit.GuppyItems` uses it; so Glitch with a Guppy shop item counts too.
7. Cards and helpers checked (2026-12-16, the code)
   1. Guppy readers: only `GuppyItems` (Soul of Guppy) reads an item in play.
   2. `guppiesInDeck` (Cursed Chest, Devil Deal): deck cards, their own text; right as is.
   3. Eternal: `Game.Eternal` reads the copied card; a gained Eternal can't happen.
      1. Golden Trinket picks only non-eternal items; Glitch is eternal itself.
   4. Unattackable: `CanBeAttacked` reads every face already.
   5. Curse and Indomitable: events and monsters; nothing gains them.
8. Tests
   1. `interactions/golden-trinket-guppys-paw-soul-of-guppy`; without the fix it fails.
9. Checks (2026-12-16)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. No frontend change: `make frontend e2e` not needed.


### [ ] 19.267 A Punching Bag destroyed outside an attack gives no reward

1. Goal: an attackable item destroyed any way gives the active player its rewards (R-MECH-05).
2. Report (found in 3.11 batch 3, 2026-12-16)
   1. Test `punching_bag/destroyed-outside-an-attack-pays-the-active-player` failed.
   2. Isaac destroys Cain's Punching Bag with Chaos Card on his turn.
   3. The bag goes to discard; nobody gains its 5¢.
   4. The ruling: destroyed any way, its reward goes to the active player (S-DCR row 70, Sevenut).
3. Cause (the code)
   1. Only a kill runs the death steps with rewards (`monsterDeath`).
   2. `DestroyObject` discards the item and gives nothing.
4. Tasks:
   1. [x] `DestroyObject` gives an attackable item's rewards to the active player.
   2. [x] Check every attackable card and every way to destroy an item (5.24).
   3. [x] Tests from the ruling.
5. Done when:
   1. Isaac gains 5¢ when he destroys Cain's Punching Bag with Chaos Card.
6. Fix (2026-12-16)
   1. `DestroyObject`: an attackable item runs the rewards step after its discard.
   2. The active player gets the rewards (R-CARD-13); doubling applies as for a kill.
7. Cards and helpers checked (2026-12-16, the code)
   1. Attackable cards: Punching Bag (item), Anima Sola (eternal item), Gus (room).
   2. Anima Sola can't be destroyed; Gus is a room, put into discard, never destroyed.
   3. Every destroy of an item goes through `DestroyObject`.
      1. Chaos Card, Spindown Dice, Berkano, the death penalty, rerolls (`RerollItem`).
   4. A kill in an attack still runs the death steps (`monsterDeath`), as before.
8. Tests
   1. `punching_bag/destroyed-outside-an-attack-pays-the-active-player`; without the fix it fails.
   2. `punching_bag/killed-gives-the-attacker-5-cents` passes unchanged.
9. Checks (2026-12-16)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. No frontend change: `make frontend e2e` not needed.


### [ ] 19.268 A new room with no "enters play" ability still opens a window

1. Goal: the room step gives priority only for a new room's triggers (R-TURN-11, R-TURN-17).
2. Report (found in 3.11 batch 4, 2026-12-16)
   1. Test `TestRulingNoPriorityAfterTheRoomStep` (`cards/r/interactions_test.go`) failed.
   2. Isaac killed the Fly and replaces Blessing Of Greed; Laser Eye! comes in.
   3. Laser Eye! has no "enters play" ability, yet Isaac gets priority in the room step.
   4. So he could still use his loot play after the room changed.
   5. The rulings: no priority after the room step (S-DCR row 104).
   6. Only a room's trigger gives a response (S-DCR rows 56 and 90, Yuggy).
3. Cause (the code)
   1. `advanceFrom(StepRoom)` opens a window whenever a room was replaced.
   2. It does not look at whether anything went on the stack.
4. Tasks:
   1. [x] Open the window only with the new room's triggers on the stack.
   2. [x] Check every step from the hand size step on (5.24).
   3. [x] Tests from the rulings.
5. Done when:
   1. A new Laser Eye! gives nobody priority; a new Dice Room's trigger still does.
6. Fix (2026-12-16)
   1. `advanceFrom(StepRoom)`: a window only with something on the stack or waiting to go on it.
   2. Otherwise the turn goes on to the cleanup step.
7. Steps and helpers checked (2026-12-16, the code)
   1. `StepHandSize` goes straight to the room step; no window.
   2. `StepRoom`: the room question (`askRoomStep`), then this window; fixed.
   3. Challenges: `coopRooms` replaces rooms through the same window; fixed with it.
   4. `StepCleanup`: heals and passes the turn; no window.
   5. A room's own "enters play" trigger (Dice Room) still gets the window.
8. Tests
   1. `TestRulingNoPriorityAfterTheRoomStep`; without the fix it fails.
   2. `TestRulingDiceRoomTriggerPassesPriority` passes unchanged.
9. Checks (2026-12-16)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. No frontend change: `make frontend e2e` not needed.

### [ ] 19.269 A soul worth 0 is drawn as a filled crystal

1. Goal: a soul worth 0 is visible, and shows it counts nothing.
2. Report (found in 19.256, 2026-12-15)
   1. Placebo copies Pandora's Box and rolls 6: Placebo is a soul worth 0.
   2. The soul total shows 0; the player area shows one filled crystal.
3. Cause (the code)
   1. The view leaves out a soul worth 0 (`omitempty`).
   2. `soulCards` (`frontend/src/table.ts`) reads a missing worth as 1.
   3. Old records have no worth; they must still count 1.
4. Owner decision (2026-12-16)
   1. Draw one more crystal for it, grey and empty.
   2. It stays visible and can be picked.
   3. Why: "destroy a soul" may pick the 0 soul and keep a valuable one.
5. Tasks:
   1. [x] A view field that tells worth 0 apart from no worth; only added (records).
   2. [x] The grey crystal; it never counts toward the win.
   3. [x] Check every place that draws or counts soul crystals (5.26).
   4. [x] Vitest and e2e; before and after screenshots.
6. Done when:
   1. A 0 soul shows as a grey crystal; old records look the same as before.
7. Fix (2026-12-16)
   1. `CardView.zero_souls` (`omitempty`): set on a soul in play worth 0.
   2. The view sets it next to `souls` (`view.go`); `encode_card.go` writes it.
   3. `soulCards` skips such a soul; `zeroSouls` lists it (`table.ts`).
   4. `Souls` draws one more crystal on top for each (`.soul-slot.zero`).
   5. Grey rim, grey gem, no glow; it zooms and is picked like any soul.
   6. The count ("Souls: 3 of 4") and the filled slots leave it out.
   7. A view without the field (old records) still counts 1 a soul.
8. Places checked (2026-12-16, 5.26)
   1. `Souls` and `SoulCrystal` (`PlayerArea.tsx`): own and opponent areas share them.
   2. The challenge "Souls: n of m" is that row's label: `player.souls`, unchanged.
   3. `soulSlots`: counts only the soul value; the zero crystal is added after.
   4. Items row (`isSoul`): a 0 soul is still a soul, kept out of the items.
   5. Playback `gained_soul`: flies to the player's zones; no crystal count.
   6. Bonus souls on the board (`Board.tsx`): no worth, not crystals.
   7. Website (`site/`): has no table or crystals; nothing to change.
   8. Engine: `zero_souls` is a view field, not state: no `enginetest/clone.go` entry.
9. Tests
   1. `table.test.ts`: `soulCards` and `zeroSouls`, a 0 soul and an old view.
   2. `view_test.go`: `TestViewSaysWhatEachSoulIsWorth` checks `zero_souls`.
   3. `encode_card_test.go`: a card with `zero_souls` encodes as encoding/json.
   4. e2e `table.spec.ts`: "a soul worth 0 is one more crystal" (real server).
      1. A save gives 3 one-soul bosses and Pooter as a soul (`giveZeroSoul`).
      2. 5 crystals, 3 filled, 1 grey; "Souls: 3 of 4"; it zooms and is picked.
      3. With 4 filled and the grey one the row fits the area.
   5. Without the fix the e2e test fails: 4 filled crystals, no grey one.
10. Screenshots (`.cache/screenshots/19.269/`)
    1. `before/soul-zero.png`: 3 souls and Pooter show 4 filled crystals.
    2. `after/soul-zero.png`: 3 filled, one grey on top.
    3. `after/soul-zero-four.png`: 4 filled and the grey one.
11. Checks (2026-12-16)
    1. `make test`: exit 0.
    2. `make lint`: exit 0.
    3. `make frontend e2e`: exit 0 (752 passed, 26 skipped).

### [ ] 19.270 "Counters" counts only general counters

1. Goal: "counter" in a card text means any kind of counter (S-DCR row 74).
2. Report (found in 3.11 batch 3, 2026-12-16)
   1. Sevenut: "Counter" refers to all counter types.
   2. The engine counts only general counters: 29 places read `CountersOf("")`.
   3. Tech X with 2 general and 1 gold counter can't pay "Remove 3 counters".
3. Owner decision (2026-12-16): follow Sevenut.
   1. "Counter(s)" in a text: any kind, gold too.
   2. A named kind ("gold counter", "level"): only that kind.
   3. Reverses 18.15 owner answer 5.1 (Tech X).
   4. Bum-Bo! stays: its levels are a named kind (R-MECH-41, row 62).
   5. Mixed kinds to remove: the paying player picks which (main session default).
4. Tasks:
   1. [x] One engine helper for "any counter"; every card text checked (5.24).
   2. [x] Removing from mixed kinds asks the player which.
   3. [x] R-MECH-12 says so; row 74 and 18.15 point here.
   4. [x] Test `golden_trinket/a-gold-counter-pays-no-tech-x-cost` follows the ruling.
   5. [x] A gold counter removed this way ends Golden Trinket's link to that item.
5. Done when:
   1. Every "counter" text counts every kind; named kinds count only themselves.
6. Fix (2026-12-16)
   1. `counters.go`: `Object.AnyCounters` and `CounterKinds` count every kind.
   2. Marks are no counters: a card's own bookkeeping (`engine.Mark`).
      1. Lemegeton's owed items, Social Goals' notes, bonus souls' "the first time".
   3. Cost `RemoveCounters(n)` takes any kind; `canPay` counts every kind.
   4. Effect `RemoveCountersFromThis(n)`; `RemoveAllCounters`; `RemoveAnyCounters`.
   5. Adding stays general: "put a counter on this" puts a general one.
   6. Bum-Bo!'s levels are now level counters (`LevelCounter`), not general ones.
      1. `ActAddCounters` puts them; Bum-Bo! reads only them.
      2. Before, a general counter (Playdough Cookie) was a level.
      3. An unnamed "remove a counter" (Marbles) may still take a level: levels are counters.
      4. Blood Puppy used level counters already.
7. The question (main session default: the paying player picks)
   1. New purpose `ChooseCounters` (22): "Remove which counter?" (`ask.remove_which_counter`).
   2. Options: "remove a counter", "remove a {name} counter", and Cancel for a cost.
   3. One counter at a time, only while the choice matters.
   4. Not asked with one kind, or when every counter left goes.
   5. A cost asks after its targets, before it pays (`Activation.Counters`).
   6. An effect asks while it resolves (Cambion Conception, Jar of Flies).
   7. Bots answer it; they never pick Cancel (`policy.go`).
8. Cards checked (2026-12-16, the code)
   1. Costs, any kind now: Tech X, The Poop, Sacrificial Dagger, Battery Pack, Sumptorium.
   2. Costs, any kind now: Eternal D6, Hallowed Ground, Jar of Flies.
   3. Costs, eternal (no gold can come): The Bone, Hemoptysis, Bag of Crafting.
   4. Counts, any kind now: Rock Bottom, Chocolate Milk, Cursed Soul, Magic Skin.
   5. Counts, any kind now: Ultra Flesh Kid!, Judas' Shadow, Keeper's Penny, Bag Lunch.
   6. Counts, eternal or a monster: Abyss, Hypercoagulation, The Harbingers.
   7. "The Nth counter is put on this": Alabaster Box, Soul of Lust, Pride, Wrath.
   8. Cambion Conception: counts any kind and asks which 6; it no longer drops a gold counter.
   9. The Dead Cat: counts any kind; it no longer drops a gold counter.
      1. A prevention can't ask: general counters go first, gold last (House).
   10. "Remove all": Chocolate Milk, Hypercoagulation take every kind.
   11. Marbles, Playdough Cookie: every kind, marks left out.
   12. Named kinds, unchanged: Golden Trinket (gold), Blood Puppy (level).
   13. Named kinds, unchanged: Mischievous The Haunt (trick), fear on players.
   14. Krampus presents: only general counters can be on them; unchanged.
9. Tests (source `S-DCR #74`)
   1. `golden_trinket/a-gold-counter-pays-tech-x-cost` (was `…-pays-no-tech-x-cost`).
      1. Tech X with 2 counters and gold pays "Remove 3"; Cain dies.
      2. The Trinket then has no Tech X ability (R-ABIL-08).
   2. `tech_x/a-mixed-cost-asks-which-counters`, `tech_x/may-keep-its-gold-counter` (`b2`).
   3. `cambion_conception/asks-which-6-to-remove`, `…/a-gold-counter-counts-toward-6` (`b2`).
   4. `the_dead_cat/a-gold-counter-prevents-damage`, `…/removes-a-plain-counter-before-gold` (`b2`).
   5. `the_poop/a-gold-counter-pays-its-cost` (`b2`).
   6. One `a-gold-counter-…` file each (`r`): Sacrificial Dagger, Battery Pack, Sumptorium.
   7. The same: Eternal D6, Hallowed Ground, Jar of Flies, Rock Bottom, Chocolate Milk.
   8. The same: Cursed Soul, Magic Skin, Ultra Flesh Kid!, Judas' Shadow, Keeper's Penny.
   9. The same: Bag Lunch, Alabaster Box (Golden Trinket's gold is its 2nd counter).
   10. `playdough_cookie/a-plain-counter-is-no-bum-bo-level`.
   11. `marbles/social-goals-notes-are-no-counters`.
   12. `golden_trinket/a-gold-counter-is-no-bum-bo-level` checks level counters now.
   13. Bum-Bo! files name `level` now: `bum_bo/*`, `golden_trinket/*`, `interactions/crooked-penny-bum-bo`.
   14. `TestBotPicksACounterKind` (`internal/bot`).
   15. Without the fix, every new file fails but 3: the kept gold, Bag Lunch, Playdough Cookie.
10. Checks (2026-12-16)
   1. `make test`: exit 0.
   2. `make lint`: exit 0 (a first run caught a shadowed `err` in the bot test).
   3. `make frontend e2e`: exit 0; 752 passed, 26 skipped.
11. Saved games (main session, 2026-12-16)
   1. `StateMeaning` raised to 4: Bum-Bo!'s levels moved to level counters.
   2. A game kept over a server restart from before ends instead of going on wrong.


### [ ] 19.271 A declared purchase goes on after its buyer dies

1. Goal: the active player's death stops their declared purchase (R-DEATH-12).
2. Report (found in 3.11 batch 5, 2026-12-16)
   1. Test `bomb/kills-the-buyer-before-the-item-is-chosen` failed.
   2. Isaac (1 HP left) declared a purchase; Cain's Bomb! kills him in response.
   3. The game then asks for a shop item: the purchase is still on.
   4. The ruling: the purchase does not go through (S-DCR rows 138 and 157, Yuggy).
3. Cause (the code)
   1. `playerDeath` ends the active player's attack, not the purchase.
   2. `Purchase.On` stays set; a later action phase asks for the item.
4. Tasks:
   1. [x] The active player's death clears the declared purchase.
   2. [x] Check every way a turn ends early (5.24).
5. Done when:
   1. A buyer killed in response gets no item; the turn goes to its end phase.
6. Fix (2026-12-16)
   1. `playerDeath`: the active player's death also clears `Purchase`.
7. Places checked (2026-12-16, the code)
   1. `EndTurnNow` (O. The Fool, Pitfall!) clears it already.
   2. A death ward (`useDeathWard`) ends the turn through `EndTurnNow`.
   3. The attack and end declarations stopped already (R-DEATH-12).
8. Tests
   1. `bomb/kills-the-buyer-before-the-item-is-chosen` (`cards/b2`); without the fix it fails.
9. Checks (2026-12-16)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. No frontend change: `make frontend e2e` not needed.

### [ ] 19.272 Cancelling everything stops a monster's rewards and soul

1. Goal: a monster's death steps can't be cancelled (R-DEATH-10).
2. Report (found in 3.11 batch 5, 2026-12-16)
   1. Test `TestRulingTheFoolCannotStopTheRewards` (`cards/b2/interactions_test.go`) failed.
   2. Isaac kills Chub; The Midas Touch's trigger waits above its rewards step.
   3. Cain plays O. The Fool: Isaac gains neither Chub's 7¢ nor its soul.
   4. The ruling: rewards and death steps don't use the stack (S-DCR row 139, Yuggy).
3. Cause (the code)
   1. A death step waits on the stack under triggers (`StackDeathStep`).
   2. `CancelStackItem` removes it like any other item.
   3. The death penalty had the same fault; 19.262 fixed only `StackPenalty`.
4. Tasks:
   1. [x] A cancel runs a waiting death step instead of removing it.
   2. [x] Check every way a stack item is cancelled (5.24).
5. Done when:
   1. O. The Fool above a rewards step: the rewards and soul still come.
6. Fix (2026-12-16)
   1. `CancelStackItem`: a `StackDeathStep` runs (`deathStep`), as a penalty pays.
7. Places checked (2026-12-16, the code)
   1. `EndTurnNow` is the only cancel that reaches a death step.
   2. Damage prevention, death prevention, Dead Weight and loot cancels pick their own kinds.
   3. Not covered: a roll reward (a dice roll on the stack) is still cancelled.
8. Tests
   1. `TestRulingTheFoolCannotStopTheRewards` (`cards/b2/interactions_test.go`); without the fix it fails.
   2. `pitfall/a-killed-boss-still-gives-its-soul` (`cards/r`) passes unchanged.
9. Checks (2026-12-16)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. No frontend change: `make frontend e2e` not needed.

### [ ] 19.273 A loot that cancels your attack does not target you

1. Goal: cancelling a player's attack targets that player (S-DCR row 166).
2. Report (found in 3.11 batch 5, 2026-12-16)
   1. Test `interactions/emergency-contact-gnawed-leaf` (`cards/r`) failed.
   2. Cain plays Emergency Contact on Isaac's attack.
   3. Isaac's Gnawed Leaf does not trigger; the attack is cancelled.
   4. The ruling: "your attack would count as 'you' being targeted" (Yuggy, Mega Bean).
3. Cause (the code)
   1. Gnawed Leaf looks only at a stack item's chosen targets.
   2. The attack a loot acts on is no chosen target (`Ability.Attack`).
4. Tasks:
   1. [x] One engine helper: does a stack item target a player (`Game.TargetsPlayer`).
   2. [x] Every "targets you" card uses it (5.24).
5. Done when:
   1. Gnawed Leaf may cancel Emergency Contact played on its owner's attack.
6. Fix (2026-12-16)
   1. `TargetsPlayer`: chosen targets, or the attack its ability or mode acts on.
   2. An attack is the active player's (R-ATK-01).
   3. Gnawed Leaf uses it.
7. Cards checked (2026-12-16, the code)
   1. Gnawed Leaf: "targets you or something you control"; fixed.
   2. I Can't Believe It's Not Butter Bean: items and dice rolls only; no player.
   3. Attack cancels: Emergency Contact (loot); IBS, The Bible, Lord of the Pit are items.
   4. Mega Bean is not in the game.
8. Tests
   1. `interactions/emergency-contact-gnawed-leaf` (`cards/r`); without the fix it fails.
   2. `gnawed_leaf/cancels-the-first-loot-aimed-at-isaac` passes unchanged.
9. Checks (2026-12-16)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. No frontend change: `make frontend e2e` not needed.

### [ ] 19.274 An attackable item in a room slot can be attacked

1. Goal: "this item can be attacked" works only while the card is an item (S-DCR row 169).
2. Report (found in 3.11 batch 5, 2026-12-16)
   1. Test `punching_bag/in-a-room-slot-it-cannot-be-attacked` (`cards/r`) failed.
   2. Punching Bag in a room slot is offered as an attack target.
   3. The ruling: in a room slot it is no item, so it can't be attacked (Yuggy).
   4. No card in our sets puts a treasure in a room slot; only a situation setup can.
3. Cause (the code)
   1. `attackTargets` offers any room whose card is `Attackable`.
   2. It does not check that the card is a room card (Gus).
4. Tasks:
   1. [x] A room is offered only if it is a room card.
   2. [x] Check every place that reads `Attackable` (5.24).
5. Done when:
   1. A Punching Bag in a room slot is no attack target; Gus still is.
6. Fix (2026-12-16)
   1. `attackTargets`: a room's top card must be a room card.
7. Places checked (2026-12-16, the code)
   1. Items: `attackTargets` checks the item role already.
   2. A destroyed one's reward (`zones.go`, 19.267) checks the item role too.
   3. Rooms: `attackTargets`; fixed.
   4. Familiars are not in the game.
8. Tests
   1. `punching_bag/in-a-room-slot-it-cannot-be-attacked` (`cards/r`); without the fix it fails.
   2. `gus/cain-helps-kill-it` passes unchanged.
9. Checks (2026-12-16)
   1. `make test`: exit 0.
   2. `make lint`: exit 0.
   3. No frontend change: `make frontend e2e` not needed.

### [ ] 19.275 e2e souls helpers make souls worth 0

1. Goal: a test that gives n souls gives souls worth n.
2. Report (the 19.260 gate, 2026-12-16)
   1. Full `make e2e`: 2 failed, chromium and webkit.
   2. `challenge-table.spec.ts` "the boss can be attacked once souls are enough".
   3. Krampus is never offered as an attack target.
   4. Evidence: `.cache/gate-evidence/19.260-e2e/`.
3. Cause (the evidence and the code)
   1. `giveSouls` makes the top 5 monster-deck cards souls.
   2. The page shows "Souls: 2 of 5": only Chub and Gluttony have a soul icon.
   3. Since 19.256 a soul counts its printed value; 0 without an icon.
   4. `soulsOf` (`turn.go`), ruling S-DCR #27; the engine is right.
   5. Before 19.256 every soul counted at least 1, so it never showed.
4. Tasks:
   1. [x] Each soul a helper makes is worth 1.
   2. [x] Check every e2e place that makes souls in a save (5.26).
5. Done when:
   1. The Krampus test passes in both browsers.
6. Fix (2026-12-16)
   1. One `giveSouls` in `e2e/tests/saves.ts`; the copies are gone.
   2. It takes the topmost bosses of the monster deck from a list.
   3. The list: Base Game bosses with one soul icon (`b2.json`).
   4. The e2e has no card data; every game deals the Base Game.
   5. Too few found: it fails and says how many.
7. Places checked (2026-12-16, `e2e/tests`)
   1. `challenge-table.spec.ts`: `giveSouls`; failed; fixed.
   2. `challenge-trick.spec.ts`: same copy; passed by luck (2 souls); fixed.
   3. `effect-icons.spec.ts`: one soul for Might for the Meek; same pop; fixed.
   4. `table.spec.ts`: souls in a sent view with their value; no save; fine.
   5. `challenge-host.spec.ts`, `games.spec.ts`: make no souls.
   6. `saves.ts` `giveCard`: hand, item and monster cards only.
8. Tests
   1. The three tests above use the shared helper.
9. Checks (2026-12-16)
   1. The Krampus test alone, both browsers: passed.
   2. `challenge-*.spec.ts`, `effect-icons.spec.ts`: 32 passed.
   3. `make lint`: exit 0.
   4. `make frontend`: exit 0.
   5. `make e2e`: 750 passed, 26 skipped (exit 0).

### [x] 19.276 e2e: a card's action menu never opens under a full WebKit run

1. Goal: a click on an own card opens its menu in a full `make e2e`.
2. Report (30.3 gates, 2026-12-21)
   1. Run 1: `rooms.spec.ts:72`, WebKit, 120 s timeout.
      1. It waited for `getByRole('menu')` after the Blood Donation click.
      2. Evidence: `.cache/e2e-evidence/gate2/` (not in git).
   2. Run 2: `hidden-effects.spec.ts:180` (Blank Card), WebKit, 150 s timeout.
      1. Same wait: the menu after the Blank Card click.
      2. Evidence: `.cache/e2e-evidence/gate3/` (not in git).
   3. Both specs follow a save and continue, then click an own card.
   4. Both alone, WebKit, 3 repeats each: 6 passed.
   5. 19.265 run 2 saw `rooms.spec.ts` fail at the room use too.
   6. No tutorial guide runs in either spec.
3. Cause: not found yet.
4. Tasks:
   1. Read the page traces: was the click sent, and did `select` run?
   2. Check whether `click` hits the card before it stands still.
5. Cause (40.3, 2026-12-29): the app.
   1. An image that fails to load gives way to a drawn face.
   2. Pressed at that moment, it is gone at the release: the browser sends no click.
   3. Repeated each time, both browsers, by failing the image between press and release.
   4. Only in builds with no images, or where one is missing.
6. Fix: no image takes the pointer (`style.css`); the element around it gets the click.
   1. Covers every image with a fallback: cards, backs, icons, coin, sword, dice.
   2. e2e: `cards.spec.ts` "a card whose image fails under the press…"; fails without the fix.

### [ ] 19.277 e2e: no dead monster flight in a `make screenshots` run

1. Goal: `playback.spec.ts:1105` passes in `make screenshots` too.
2. Report (30.3, 2026-12-21)
   1. `make screenshots`, Chromium, real images: 380 passed, 1 failed.
   2. `a dead monster flies from its slot to the monster discard (19.73)`.
   3. The skull showed; `effect-fly` never did within 5 s.
   4. The same spec passed in the `make e2e` gate just before.
   5. Evidence: `.cache/e2e-evidence/shots/` (not in git).
3. Cause: not found yet.

### [ ] 19.278 e2e: no must-attack mark on one page in a full run

1. Goal: `duties.spec.ts:109` passes in a full run.
2. Report (agent, ADR 044 probe, 2026-12-21)
   1. Full run on the production bundle, Chromium, 5 workers.
   2. 759 passed, 1 failed: `duties.spec.ts:109`.
   3. `must-attack` never showed on the monster within 5 s.
   4. The card still had the `blank` class: drawn without its face.
   5. The same test alone, 5 repeats: 5 passed.
   6. Evidence: `.cache/e2e-evidence/bundle-probe/` (not in git).
3. Cause: not found yet.
4. Tasks:
   1. Check which page missed the mark: the active one or the other.
   2. Check whether the feed reached a page before its table was drawn.
5. Seen again (30.4, 2026-12-21)
   1. `mise run e2e` run 2, chromium; 766 passed, 2 failed, this one of them.
   2. The spec alone, chromium, 3 runs: it passed each time.
   3. Evidence: `.cache/e2e-evidence/30.4-run2/` (not in git).
6. Cause and fix: as 19.279; the feed raced a page still behind.

### [ ] 19.279 e2e: a roll result on the stack waits behind the first-player roll

1. Goal: `duties.spec.ts:169` passes in Chromium.
2. Report (30.4 agent, 2026-12-21)
   1. `mise run e2e`, chromium; 766 passed, 2 failed, this one of them.
   2. Line 188: "Book Of Sin: roll result 4" never showed within 5 s.
   3. The stack still showed "Xia rolled 5 — first player roll".
   4. "Waiting for Xia, You": the first-player roll was not over.
   5. Seed 3202362767; WebKit passed the same test in the same run.
   6. Evidence: `.cache/e2e-evidence/30.4-run1/`, `30.4-run2/` (not in git).
   7. Fails every time: full run 2, and the spec alone, chromium, 3 of 3.
   8. Fails the same on `52572f87` (before 30.4), in a clean worktree: 2 of 2.
   9. `e2e-tests.tsv`: it passed at 15:11 UTC that day, fails from 16:00 on.
3. Cause: not found yet; not the 30.4 change.
4. Tasks:
   1. Check whether the test's setup waits for the first-player roll to end.
   2. Find what changed between the 15:11 pass and the 16:00 failure.
5. Cause (main agent, 2026-12-21)
   1. `activePage` returns once the active page can end its turn.
   2. The other page may still be behind the real game.
   3. `duties.spec` then feeds both pages a made-up update.
   4. A real update reaches the lagging page later and replaces it.
   5. Which test loses depends on timing: 109, 124, 157 and 169 all failed.
   6. Not 30.4 and not a time of day: plain load and timing.
6. Fix
   1. `untilSameStep` in `e2e/tests/turn.ts`: every page ready, one step, empty stack.
   2. `activePage` waits for it before it returns.
   3. One shared place: every spec that feeds after `activePage` gets it.
   4. Checked: the 14 specs that feed updates; `stack.spec.ts:147` failed the same way once.
   5. `duties.spec.ts` alone, 3 runs: 7 of 7 each time (failed 1–2 of 7 before).
7. Also fixes 19.278 (same cause).

### [x] 19.280 e2e: a loaded challenge save never shows Ready, once, WebKit

1. Goal: `challenge-table.spec.ts:232` passes in every full run.
2. Report (main agent, 2026-12-21)
   1. `mise run e2e` for the 30.5 Judas seat name; 771 passed, 1 failed.
   2. WebKit only; timed out at 180 s.
   3. `saveEditContinue` (`saves.ts:160`) waited for "Ready" after loading the save.
   4. Chromium passed it in the same run, in 8.6 s.
   5. Earlier runs that day: passed in both browsers, 6 times.
   6. Alone, WebKit, right after: passed in 12.4 s.
   7. The change under test only renames a `script` bot's seat; no challenge seats one.
   8. Evidence: `.cache/e2e-evidence/30.5-judas/` (not in git).
3. Cause: not found yet.
4. Tasks:
   1. Check in the evidence where the load stopped: the lobby, the seats, or the page.
5. Cause (40.3, 2026-12-29): the click on Continue was lost, as Join's in 19.14; very likely.
   1. The kept page still showed Continue, had no error and no seat.
   2. A probe with games that come and go: WebKit lost 1 of 320 clicks.
   3. The click of the failed run itself was not logged.
6. Fix
   1. e2e: `continueSave` finds the row by the game's id, sends the click to the button, and waits for the table.
   2. App (owner, 2026-12-29): Saved games stand above the Games list, from the top of the window.
   3. e2e: `save.spec.ts` "Continue stays put…"; fails on the old screen.

### [x] 19.281 Card data: Book of Belial lacks its ↷ icon

1. Goal: Book of Belial's text shows the ↷ its printed card has.
2. Report (main agent, 2026-12-22)
   1. Found while reading the Russian cards for 29.3.
   2. The Russian and the English card both print ↷ before "Add or subtract 1".
   3. `data/b2.json` has the line without `{Tap Effect}`.
3. Cause (card data)
   1. `scraper build` took the line from the site without its icon.
   2. The engine card has the ↷ (`book_of_belial.go`); only the shown text lacked it.
4. Tasks:
   1. Override in `pkg/card_db/overrides/b2.json`; same line in `data/b2.json`.
   2. Check every card that recharges itself, all sets (5.24).
5. Done (2026-12-22)
   1. Override sets the English text with `{Tap Effect}`; data edited to match.
   2. Search: every face whose text recharges it but has no `{Tap Effect}` or ↷.
   3. Two hits: Book of Belial and Glitch (`r`).
   4. Glitch's printed card has no ↷ (`images/en/r/glitch.webp`); its data is right.
   5. Display text only: no engine, record or protocol change.

### [ ] 19.282 Go test: the bot stall limit fails under a parallel e2e run

1. Goal: `TestBotsGame` passes while another task loads the machine.
2. Report (main agent, 2026-12-22)
   1. `mise run test` for 29.5: `TestBotsGame/1002` failed.
   2. "the bot driver held the room 108.68ms, over the stall limit 100ms".
   3. A 29.2 agent ran `mise run e2e` at the same time: 44 test processes.
   4. Alone, right after: passed in 60 s.
   5. The change under test: Russian card text only; bots never read it.
   6. Evidence: `.cache/evidence-29.5/test-29.5.log` (not in git).
3. Cause (agent, 2026-12-22)
   1. The limit timed the driver's longest hold in wall time.
   2. The driver does only the copy for a thinker (`world.For`): about 2 ms alone.
   3. Under load the same code took 30–84 ms, and 108 ms in the report.
   4. `bot.Choose` already ran off the room; no code held it too long.
   5. The timing check was weak too: thinking moved into the room held it 75–112 ms.
   6. So 2 of the 4 games still passed under the 100 ms limit.
4. Tasks:
   1. **Owner**: keep the limit and run gates alone, or measure CPU time.
   2. Owner (2026-12-22): fix it.
5. Fix
   1. `thinkWatch` in `bots_test.go` wraps `world.For` (`Hub.worldFor`, `Room.worldFor`).
   2. It counts each world a bot imagines with a room method on the stack.
   3. `Choose` imagines `World(0)` first, so every move counts.
   4. Any world imagined in the room fails `TestBotsGame`; so does no world at all.
   5. The longest hold is logged only; the server's stall log is unchanged.
   6. CPU time lost: macOS has no thread clock in Go; process time counts other games.
6. Done (2026-12-22)
   1. `TestThinkWatch`: a copy hook that runs `Choose` in the room is caught.
   2. `think` without its goroutine, by hand: all 4 games failed the count.
   3. `GOMAXPROCS=1`: passed.
   4. `-count=3` beside the engine tests: passed, 45 s and 43 s.
   5. Plus 20 CPU burners, load 27: passed in 87 s; holds up to 84 ms.
   6. Docs: 23-bots 23.8 task 11, wiki `Server.md`.
   7. Commit `c44ea70b`.

### [x] 19.283 Mega Satan! revealed at setup takes a normal monster slot

1. Goal: an Indomitable card revealed at setup takes a new slot (R-ABIL-23).
2. Report (step 31.2, 2026-12-22)
   1. Found comparing setup with the TS-Four-Souls engine.
   2. 4 players, Mega Satan! on top of the monster deck at setup.
   3. Result: 2 monster slots; slot 1 holds Mega Satan!, slot 2 Gemini.
   4. Card text: "If they would be put in a monster slot, expand monster slots by 1".
   5. So 3 slots: Mega Satan! in a new one, 2 normal slots filled.
   6. Evidence: `.cache/ts-compare/probe/` (not in git).
3. Cause (the code)
   1. `setup.go` `fillSlots` has no Indomitable check.
   2. `combat.go` `refillSlots` skips it while `Turn.Number == 0`.
   3. No rule or ruling exempts setup (R-SETUP-04).
4. Tasks:
   1. [x] Setup puts an Indomitable card in a new slot; the slot still fills.
   2. [x] Check every way a card reaches a monster slot (5.24).
5. Done when:
   1. A test: Mega Satan! on top at setup gives 3 slots.
6. Cards checked (2026-12-22, the code)
   1. Mega Satan! is the only Indomitable card in the monster deck.
   2. The Harbingers starts outside the game (R-CARD-40).
7. Fix (2026-12-22)
   1. `setup.go` `fillSlots`: both slots made first; an Indomitable card takes a new slot.
   2. The slot it was revealed for draws again, so 2 normal slots fill.
   3. `combat.go` `refillSlots`: the `Turn.Number > 0` exception is gone.
8. Ways into a monster slot checked (2026-12-22, the code)
   1. `fillSlots` (setup) and `refillSlots`: fixed here.
   2. `coverMonsterSlot` had the check already.
      1. Its callers: `PlaceFromOutside`, `placeRevealed`, `PlaceFromDeck`.
      2. Also `CoverMonsterSlot`, `FromUnder`, a situation stack's slot card.
   3. `uncover`: a covered card is never Indomitable (it can't be covered).
   4. Situation `monsters`: the file's own board; final boss and minion slots: not monster slots.
9. Tests (source: card text, R-ABIL-23, R-SETUP-04)
   1. `TestMegaSatanAtSetup` (`cards/r/mega_satan_test.go`): 2 and 4 players, 3 slots.
   2. It fails without the fix: 2 slots.

### [x] 19.284 A timed copy over a lasting copy ends as the printed card

1. Goal: when a timed copy ends, the item is the lasting copy again (R-MECH-08).
2. Report (step 31.3, 2026-12-22)
   1. Modeling Clay copies Diplopia (lasting: "This change is indefinite").
   2. Its ↷ then copies Breakfast till end of turn.
   3. Next turn it is Modeling Clay again, not Diplopia.
   4. Same with Clay → Undefined ("till the start of your next turn").
   5. Evidence: `.cache/ts-compare/probe31.3/clay-diplo.json`, `clay-undefined.json`.
3. Cause (the code)
   1. `Object.CopyOf` is one field.
   2. `turn.go` clears it at the end of a turn and at the start of your turn.
   3. So the lasting copy under the timed one is lost.
4. Tasks:
   1. [x] Keep the lasting copy; a timed copy ends back to it.
   2. [x] Check every `CopyOf` writer (5.24).
5. Done when:
   1. Tests: Clay → Diplopia → passive; Clay → Undefined → shop item.
6. Cards checked (2026-12-22, the code)
   1. `CopyOf` writers: Modeling Clay, Diplopia (`b2`); Undefined, Birthright (`r`).
   2. Birthright copying an item that is a timed copy then: same fix.
7. Fix (2026-12-22)
   1. New `copy.go`: `Game.BecomeCopy(id, card, till)`, one place for every copy.
      1. Till: `CopyForGood`, `CopyEndOfTurn`, `CopyTillYourTurn`.
      2. A timed copy covers the copy before it; that one shows again later.
      3. A copy for good covers every older copy for good.
   2. New field `Object.CopiesUnder` (`copies_under`): the covered copies, oldest first.
      1. Only added: a save with one copy looks as before.
      2. `enginetest/clone.go` lists it.
   3. `turn.go`: both ends of a copy call `Object.endCopies`; the newest left shows.
   4. All four writers call `BecomeCopy`: Modeling Clay, Birthright for good.
      1. Diplopia till end of turn; Undefined till the start of your turn.
   5. Card texts searched in every set: no other "becomes a copy".
   6. Leaving play ends every copy: the new object has none (R-ZONE-01).
8. Tests
   1. `modeling_clay/as-diplopia-a-timed-copy-ends-back-to-diplopia` (`b2`).
   2. `interactions/modeling-clay-undefined-timed-copy-ends-back-to-undefined`.
   3. `TestCopiesEndInLayers` (`copy_test.go`): three layers, a copy for good on top.
   4. Both situations fail without the fix.

### [x] 19.285 Magic Marker clamps a number instead of refusing the change

1. Goal: Magic Marker never changes a number by more than 1.
2. Report (step 31.3, 2026-12-22)
   1. A Dime's "Gain 10¢" with −1 gives 6¢: a change of 4.
   2. A 6 with +1 stays 6: no change, and the card is used up.
   3. Card text: "Change a number … by 1 … can't go below 1 or above 6."
   4. Evidence: `.cache/ts-compare/probe31.3/mm-dime.json`.
3. Cause (the code)
   1. `marker.go` `MarkNumber`: `min(max(value+delta, 1), 6)`.
   2. `NumbersOf` offers every number above 0.
4. Tasks:
   1. [x] Offer only changes whose result is 1 to 6 and differs by 1.
   2. [ ] Whether 10 → 9 is allowed: owner question Q-83.
5. Done when:
   1. A test: 10 is not changed to 6; 6 +1 is not offered.
6. Cards checked (2026-12-22, the code)
   1. Magic Marker is the only user of `MarkNumber`.
   2. The card is left out of games (19.96).
7. Fix (2026-12-22)
   1. `marker.go`: `MarkDeltas` lists +1 and −1 when the result is 1 to 6.
      1. From the number's value now, so a marked 4 → 5 may go on to 6.
   2. `MarkableNumbers`: the numbers with a change left; a 10 has none.
   3. `MarkNumber` makes no change `MarkDeltas` does not list; no clamp.
   4. Magic Marker's three questions use them; a card with none is no target.
   5. A record index may now name another option; the card is in no game (19.96).
   6. Q-83 stays open: this follows the card text (result 1 to 6); 7 → 6 is allowed.
8. Tests (`cards/r/testdata/situations/magic_marker/`)
   1. `a-dime-10-is-no-option`: A Dime still gives 10¢.
   2. `a-6-goes-only-down`, `a-1-goes-only-up`: one option each.
   3. All three fail without the fix.

### [x] 19.286 Dry Baby and a prevent shield: no order choice

1. Goal: the affected player picks the order of damage replacements (R-ABIL-33).
2. Report (step 31.6, 2026-12-22)
   1. Isaac has Dry Baby and The Poop's shield ("prevent the next 1").
   2. He takes 3 damage: the shield takes 1, Dry Baby leaves 1; 1 taken.
   3. Dry Baby first (to 1), then the shield: 0 taken.
   4. No order question is asked.
   5. Evidence: `.cache/ts-compare/probe31.7/drybaby-poop.json`.
3. Cause (the code)
   1. `combat.go` `resolveDamage`: `shield` first, then each `DamageMod`.
   2. Both are replacements: "would take" (R-ABIL-29), "prevent" (R-ABIL-30).
   3. 19.17 asks the order for ¢ replacements, not for damage.
4. Tasks:
   1. Ask the order when more than one damage replacement applies.
   2. Check every shield and every `DamageMod` (5.24).
5. Done when:
   1. A test: Dry Baby first, then the shield: 0 taken.
6. Cards checked (2026-12-22, the code)
   1. `DamageMod`: Dry Baby, The Dead Cat (`b2`); Callus, Gnawed Leaf (`r`).
   2. Shields: The Poop, Yum Heart, Soul Heart, Host Hat, Dagaz, The Duke Of Flies (`b2`).
   3. Shields: Holy Chest (`fsp2`); The Jar, Black Heart (`r`).
   4. One-instance shields: Guppy's Hairball, Guppy's Paw, V. The Hierophant (`b2`).
7. Fix (2026-12-22)
   1. `damage_order.go`: the next shield and each `DamageMod` card are damage steps.
   2. Two or more that change the damage: the target is asked `ChooseDamageOrder`.
   3. A shield always counts: it is used up; a mod is tried on a copy of the game.
   4. Each option is the card; its outcome is the damage then taken (as 19.17).
   5. Each step applies once (R-ABIL-32); one hit still uses one shield.
   6. `StatDamageTaken` keeps its place (step 14): after a shield that went first, before mods.
   7. The answer finishes the damage, then priority opens for the active player.
   8. Client: `outcomeLines` shows "You take N damage"; key `prompt.replacement_damage`.
   9. Bots: an order with the least damage (`internal/bot/policy.go`).
   10. Dry Baby counts as a replacement: "would take … is reduced" changes the event (R-ABIL-29).
   11. No open question covers it; Q-95 (Dead Cat with too few counters) is unchanged.
8. Checked (2026-12-22, the code)
   1. Every shield card above goes through `Game.Shields`: one step.
   2. Every `DamageMod` card above is a step: Dry Baby, The Dead Cat, Callus, Gnawed Leaf.
   3. "Prevent N of that damage" (`PreventOfThatDamage`) is a trigger on the stack (Q-71): not ordered.
   4. Death wards (Holy Mantle, 1-Up) replace a death, not damage: not in this order.
   5. Monsters have no `DamageMod`; `armored` and `guarded` stay as they were.
9. Done when met
   1. Situations `b2/dry_baby/order-dry-baby-then-the-poop` (0 taken), `order-the-poop-then-dry-baby` (1).
   2. `TestDryBabyShieldOrder`: both outcomes; the shield is used either way.
   3. `TestDryBabyDeadCatOrder`: counters 6 or 8; the previews remove none.
   4. `TestDryBabyShieldOneDamage`: 1 damage asks nothing.
   5. `frontend/src/actions.test.ts`: the damage outcome lines.

### [x] 19.287 Mom's Eye Shadow moves an attack the player must make

1. Goal: Eye Shadow can't pick a monster the attacker can't attack (S-DCR #110).
2. Report (step 31.6, 2026-12-22)
   1. Isaac must attack Krampus; he declares the attack on Krampus.
   2. Cain's Mom's Eye Shadow picks the Fly; the Fly is attacked and dies.
   3. Evidence: `.cache/ts-compare/probe31.7/eyeshadow-krampus.json`.
3. Cause (the code)
   1. `guards.go` `attackChosen` blocks the redirect only for Monster Manual.
   2. It does not check `owedTargets` (Q-76 fixed only the Manual).
4. Tasks:
   1. The redirect offers only monsters the attack may go to (R-ATK-03, R-ATK-22).
   2. Check every attack duty (5.24).
5. Done when:
   1. A test: Eye Shadow can't move an owed Krampus attack.
6. Duties checked (2026-12-22, the code)
   1. `Turn.MustAttack` (`mustAttackThis`): Krampus (`fsp2`), The Harbingers (`r`).
   2. `MustAttackOneOfCards`: Boss Rush!, Friendly Ball, Lust for Blood!.
   3. Deck duties: Ambush!, Gaper, I Am Error!, Blind Rage; a redirect needs a monster, so none.
   4. Monster Manual: fixed in Q-76.
   5. Random duty (`MustAttackRandom`): Pilfering Krampus (`challenge`); the game picks, so no redirect.
7. Done (2026-12-22)
   1. `guards.go` `redirectOptions`: one list for every duty.
   2. An owed attack: only the other owed monsters; Manual or random: none.
   3. One option left: no Eye Shadow prompt at all.
   4. `askRedirect` takes that list (`combat.go`).
   5. Test: `moms_eye_shadow/no-pick-against-an-owed-attack` (`fsp2`).
   6. R-ATK-03 and S-DCR row 110 name it.

### [x] 19.288 An extra loot play or attack gained before the action step is lost

1. Goal: "this turn" gains made in the start phase last till the end of the turn.
2. Report (step 31.6, 2026-12-22)
   1. The Lost uses her ↷ in her loot step: 1 loot play in the action phase, not 2.
   2. The same in her start phase: 1.
   3. The same in the action phase: 2 (right).
   4. XI. Strength on yourself in your loot step: 1 attack, not 2.
   5. Card texts: "Play an additional loot card this turn"; "may attack an additional time this turn".
   6. Evidence: `.cache/ts-compare/probe31.7/lost-*.json`, `strength-start.json`.
3. Cause (the code)
   1. `turn.go` `enterStep` `StepAction` sets `LootPlays, Attacks, Purchases = 1, 1, 1`.
   2. `AddLootPlays`, `AddAttacks` and the duties add to those fields before it.
   3. R-TURN-05 and R-TURN-07 give the action phase its one each; they don't remove gains.
4. Tasks:
   1. The action step adds its one, or gains before it wait for it.
   2. Check every effect that adds to the turn's counts (5.24).
5. Done when:
   1. Tests: The Lost in her loot step has 2 loot plays; XI. Strength gives 2 attacks.
6. Cards checked (2026-12-22, the code)
   1. `AddLootPlays`: every character ↷ (`cardkit`), Bag-O-Trash, Succubus, Ceremonial Blade, The Capricious.
   2. Attacks: XI. Strength, Shop Upgrade!, We Need To Go Deeper!, Key, Tick.
   3. Duties (`ForceAttacks`, `ForceAttackOn`): Ambush!, Gaper, I Am Error!, Boss Rush!, Friendly Ball, Lust for Blood!, Challenge Room.
   4. A duty set before the action step keeps `MustAttacks` but loses its attack.
   5. No card adds to `Turn.Purchases`; the same line resets it.
   6. All of them add to the `Turn` fields, so one fix in `enterStep` covers them.
   7. Other players' gains (`ExtraLootPlays`) never were reset there.
7. Done (2026-12-22)
   1. `turn.go` `StepAction` adds 1 to each count instead of setting 1.
   2. A new turn still starts at 0 (`startNextTurn`); setup at a phase too.
   3. Tests (`g2` `the_lost`): a loot play gained in the loot step, and in the start phase.
   4. Test (`b2` `xi_strength`): an attack gained in the loot step.
   5. Each checks the counts in the action phase (a pass there is refused, R-TURN-09).

### [x] 19.289 Knight's damage on a 1 is not combat damage

1. Goal: Knight's roll-1 damage is combat damage, as the card says.
2. Report (step 31.6, 2026-12-22)
   1. Card text: "The attacking player also deals combat damage to this on attack rolls of 1."
   2. Isaac with Brimstone rolls 1 on Knight; Knight takes 2.
   3. Brimstone ("each time you deal combat damage to a monster") does not trigger.
   4. Evidence: `.cache/ts-compare/probe31.7/knight-brimstone.json`.
3. Cause (the code)
   1. `cards/g2/knight.go` uses `DealDamageTo`; only `DealCombatDamageTo` marks combat.
4. Tasks:
   1. Knight deals combat damage, from the attacking player.
   2. Check every card that deals combat damage by its text (5.24).
5. Done when:
   1. A test: Knight with Brimstone on a 1; Brimstone triggers.
6. Cards checked (2026-12-22, the code)
   1. Knight is the only card that deals "combat damage" by its own text.
   2. Roundy, Mushroom and the g2/r helpers trigger on combat damage; they deal plain damage, as printed.
   3. Cards that miss it now: Brimstone, Mom's Knife, Soy Milk, The Wiz, Abel, Book of Virtues.
7. Fix (2026-12-22)
   1. `knight.go` deals its damage with `DealCombatDamageTo`, from the active player.
   2. The damage event is "combat", so every combat-damage trigger sees it.
   3. It is an attack item: it leaves the stack if the attack ends first (R-ATK-15).
   4. Search: every card text with "deal(s) … combat damage", all sets.
   5. Only Knight deals combat damage by its own text; the rest trigger on it.
   6. Others deal "damage" as printed; `DealCombatDamageTo` stays for Q-68 pass-ons (`cardkit`).
8. Done when met
   1. Situation `g2/knight/combat-damage-triggers-brimstone`: Cain takes 1.

### [x] 19.290 Boss Rush! never reshuffles the monster discard

1. Goal: Boss Rush! goes on into the shuffled discard when the deck runs out (R-ZONE-05).
2. Report (step 31.6, 2026-12-22)
   1. Monster deck: Dip, Monstro; every other monster card in the discard.
   2. Boss Rush! finds Monstro only and asks for one slot.
   3. A physical deck is empty after the reveals; it refills, and a second boss comes.
   4. Evidence: `.cache/ts-compare/probe31.7/bossrush/probe_test.go` (`TestBossRushReshuffle`).
3. Cause (the code)
   1. `cards/fsp2/common.go` `revealTwoBosses` sets each found boss at the deck bottom.
   2. So the deck is never empty; it stops when the top is a found boss.
4. Tasks:
   1. [x] Revealed bosses leave the deck; an empty deck refills (R-ZONE-05).
   2. [x] The stop rule when no second boss exists: owner question Q-81.
   3. [x] Check every "reveal till" and "top N" deck look (5.24).
5. Done when:
   1. A test: one boss in the deck, one in the discard: both are found.
6. Places checked (2026-12-22, the code)
   1. "Reveal till": Boss Rush! and Trick or Treat 3-4 (challenge; cards go to the bottom).
   2. `DeckTop(n)` never refills: Black Candle (6), Hagalaz, `r` top-10 reveal, look-at-top cards.
   3. Those read fewer cards than printed when the deck is short; check with the fix.
7. Fix (2026-12-22)
   1. New engine helper `RevealTill(d, n, match)` (`zones.go`).
   2. Matches still wait at the deck's bottom till placed (19.260).
   3. Only matches left: the deck counts as empty.
   4. It then refills from the shuffled discard, on top of them (R-ZONE-05).
   5. Boss Rush! (`fsp2/common.go` `revealTwoBosses`) uses it.
8. Stop rule (Q-81 stays **Owner**; main session default: option (a))
   1. The deck refills once.
   2. When it runs out again every card was revealed; the reveal stops.
   3. The milled cards come back in the refill and show once more; all are non-bosses.
9. Places checked again (2026-12-22, the fix)
   1. Trick or Treat 3-4, Ghostly Trickery: `RevealUntilMonster` refills already (Q-47).
   2. `DeckTop(n)` looks: unchanged.
      1. Black Candle, Hagalaz, `r` top-10 reveal, Ouija Board, Red Key, Spelunker Hat.
      2. Also Friendly Sack, More Options, `PutBackInOrder`, Sleight of Hand.
      3. Their cards go back or stay; the deck never empties.
      4. A short deck shows what it holds; no rule or ruling says it refills.
10. Tests (source: card text, R-ZONE-05; stop rule: Q-81 default)
   1. `TestBossRushRefillsTheDeck` (`cards/fsp2/boss_rush_test.go`): 2 bosses found.
   2. It fails without the fix: one slot question for Monstro only.
   3. `TestRevealTillRefills`, `TestRevealTillStops` (`reveal_till_test.go`).

### [x] 19.291 Crystal Ball and Red Candle count a roll already on the stack

1. Goal: the two cards count only rolls made after they were used.
2. Report (step 31.6, 2026-12-22)
   1. Isaac's roll of 4 waits on the stack; he uses Crystal Ball and names 4: he loots 3.
   2. The same with Red Candle: the 4 deals 1 damage.
   3. Card texts: "Before a dice is rolled, choose a number. If the next roll is …"; "each time that number is rolled".
   4. A thrown roll is rolled before it goes on the stack (R-DICE-02).
   5. Evidence: `.cache/ts-compare/probe31.7/crystal-on-stack.json`, `candle-on-stack.json`.
3. Cause (the code)
   1. `cards/b2/crystal_ball.go` triggers on any `EvRollResolved` while a number is set.
   2. `cards/fsp2/red_candle.go` lingers on `EvRollResolved` too.
   3. Neither checks that the roll was thrown after the activation.
4. Tasks:
   1. Count only rolls thrown after the ability resolved.
   2. A window before each throw: owner question Q-85.
   3. Check every "next roll" card (5.24).
5. Done when:
   1. Tests: a roll on the stack does not count; the next roll does.
6. Cards checked (2026-12-22, the code)
   1. "Before a dice is rolled": Crystal Ball (`b2`), Red Candle (`fsp2`) only.
   2. Telepathy For Dummies: "your next roll" after a start-of-turn roll; fine.
   3. Polycephalus, Parabite, Round Worm: next-attack-roll boosts read at resolution (R-ATK-19).
   4. Helpers: `EvRollResolved` triggers; `cardkit.UsedOn`, `MarkUsedOn` (kept for other cards).
7. Done (2026-12-22)
   1. Q-85 answered by the owner: no window before a throw; this fix stands alone.
   2. `Game.Throws` counts throws, rerolls too (R-DICE-13).
   3. `Game.RollThrows`: each thrown roll on the stack and its throw; not in views.
   4. `EvRollResolved` now sets its `StackID` (an old field) to find it.
   5. One rule in the engine: `ThrowMark` when choosing, `ThrownAfter` on the roll (`stack.go`).
   6. Crystal Ball keeps the mark in `Object.ChosenAt`; a roll thrown before keeps the guess.
   7. Red Candle: `cardkit.MarkChosenNumber`, `ChosenNumberRolled` (`Boost.Since`).
   8. A roll set up on the stack (situations) counts as thrown before.
   9. Clone rules list the new fields (`enginetest/clone.go`).
   10. Tests: `crystal_ball/a-roll-thrown-already-is-not-the-next` (`b2`).
   11. Test: `red_candle/a-roll-thrown-already-deals-nothing` (`fsp2`).

### [x] 19.292 Card data: X. Wheel of Fortune reads "3." and "4." for "3:" and "4:"

1. Goal: its roll results read as the printed card.
2. Report (owner, 2026-12-22)
   1. Found by 29.11: its roll lines stay English with Russian selected.
   2. The printed card: "3: Loot 3." and "4: Lose 4¢." (`images/en/b2/x_wheel_of_fortune.webp`).
   3. `data/b2.json` has "3. Loot 3." and "4. Lose 4¢.".
   4. Owner: fix it as on the printed card.
3. Cause (card data)
   1. `scraper build` took the site's text; the site has the typo.
   2. The engine card's own text has the colons; only shown text and a comment differ.
4. Tasks:
   1. Override in `pkg/card_db/overrides/b2.json`; same line in `data/b2.json`.
   2. The engine card's comment, written from the data.
   3. Check every roll line of every card, all sets (5.24): "N." where "N:" is meant.
5. Done (2026-12-22)
   1. Override and `data/b2.json`: "3: Loot 3.", "4: Lose 4¢."; the engine comment too.
   2. Search: every effect line, every set and language, with "N." at a line start.
   3. Two hits: Wheel of Fortune and Social Goals (`r`).
   4. Social Goals prints "1." to "5." (`images/en/r/social_goals.webp`); its data is right.
   5. Test: `words.test.ts`, "3: Loot 3." shows "3: Возьми 3 добычи." (29.11 follow-up commit).
   6. Display text only: no engine, record or protocol change.

### [ ] 19.293 e2e qps: God Head's 1 or 6 shows no dice

1. Goal: `choice.spec.ts:593` passes in `LOCALE=qps` screenshots.
2. Report (main agent, 2026-12-22)
   1. Found by 29.10: `LOCALE=qps mise run screenshots`, Chromium.
   2. "God Head asks for a 1 or 6 with dice in the chooser's look (18.27)".
   3. The options "1" and "6" lack the class `choice-dice` (line 620).
   4. Passes in English and `LOCALE=ru`.
   5. Fails the same at `559400b6`, before step 29's client changes.
   6. Evidence: `.cache/evidence-29.10-qps/` (not in git).
3. Cause: not found yet; the app or the test misses the dice look in `qps`.
4. Tasks:
   1. Find whether the dialog or the test reads the options' text.

### [ ] 19.294 e2e qps: Red Candle's number "4" is not found

1. Goal: `hidden-effects.spec.ts:206` passes in `LOCALE=qps` screenshots.
2. Report (main agent, 2026-12-22)
   1. Found by 29.10, as 19.293.
   2. "Red Candle: the chosen number is a die on its card, on no character".
   3. The button named "4" in `card.red_candle.choose_a_number` is never found (line 220).
   4. The test times out at 2.5 min.
   5. Fails the same at `559400b6`, before step 29's client changes.
   6. Evidence: `.cache/evidence-29.10-qps/` (not in git).
3. Cause: not found yet; likely the same as 19.293 (a number choice in `qps`).
4. Tasks:
   1. Check with 19.293: one cause may cover both.

### [ ] 19.295 e2e qps: "Costs 10 cents" is written in English in the test

1. Goal: `playback.spec.ts:2256` passes in `LOCALE=qps` screenshots.
2. Report (main agent, 2026-12-22)
   1. Found by 29.10, as 19.293.
   2. "a buy previews its cost on the cents counter while hovered (20.11)".
   3. Line 2269 looks for a status named "Costs 10 cents", plain English.
   4. In `qps` the label is the pseudo line, so it is not found.
   5. Fails the same at `559400b6`, before step 29's client changes.
   6. Evidence: `.cache/evidence-29.10-qps/` (not in git).
3. Cause (e2e test): the name is a literal, not `tr(…)` of its key.
4. Tasks:
   1. Take the name from its line with `tr`; search other specs for the same (5.26).

### [ ] 19.296 e2e qps: menu scroll check hangs with the real images

1. Goal: `page.spec.ts:59` passes in `LOCALE=qps` screenshots.
2. Report (main agent, 2026-12-22)
   1. Found by 29.10, as 19.293.
   2. "menu screens never scroll, even in a small window": 30 s timeout, every run.
   3. Passes in English with `SCREENSHOTS=1`, and in `qps` without it.
   4. Passes in `qps` with `SCREENSHOTS=1 TEXT_CARDS=1`: no private images or fonts.
   5. So it hangs only when `realAssets` serves the real images and fonts in `qps`.
   6. The page shows the main menu; the step that hangs is not logged.
   7. Evidence: `.cache/evidence-29.10-qps/` (not in git).
3. Cause: not found yet; perhaps the real font makes the longer `qps` lines overflow.
4. Tasks:
   1. Run it with a trace and find the step that waits.

### [x] 19.297 A death ward used in response to a death saves nothing

1. Goal: Holy Mantle and Holy Card stop a death already on the stack (Q-80).
2. Report (step 31 research, 2026-12-22)
   1. Q-80 answered from the sources.
   2. S-OFF Death: a death is stopped if prevented "by the time it resolves".
   3. S-OFF Prevent: "prevent death" removes that death from the stack.
   4. S-YUG (Reddit, 2021-07-05): the Lost dies, then uses Holy Mantle to live.
   5. Our engine: the ward waits for a second death this turn.
   6. Evidence: `.cache/ts-compare/probe31.7/bossrush/mantle_test.go` (not in git).
3. Cause (the code)
   1. `stack.go` `push` checks `useDeathWard` only as a death goes on the stack.
   2. A ward made later never sees the death already there.
4. Tasks:
   1. [x] A ward also acts on a death already on the stack.
   2. [x] Check every "would die … prevent" card the same way (5.24).
5. Done when:
   1. A test: Holy Mantle used in response to a death: the player lives.
6. Cards to check
   1. Holy Mantle, Holy Card (`g2`): the ward.
   2. Broken Ankh, Guppy's Collar (`b2`), 1-Up, Headless Horseman (`fsp2`).
7. Done (2026-12-22)
   1. `WardDeath` (`ability.go`) calls the new `wardPendingDeath` (`stack.go`).
   2. A death of the ward's player on the stack is cancelled at once.
   3. Then `useDeathWard` runs: 1 HP, "prevented", on their turn the turn ends.
   4. The topmost such death is "the next time": it resolves first.
   5. The `push` check stays for deaths that come later.
   6. Rule R-DEATH-20 appended to `docs/rules/death.md`.
   7. Tests (`cards/g2/holy_mantle_test.go`); a situation can't stop at a death:
      1. `TestHolyMantleInResponseToDeath`: the Lost lives, Isaac's turn goes on.
      2. `TestHolyCardInResponseToOwnDeath`: Isaac lives; his turn ends.
      3. Both fail without the fix.
8. Cards and helpers checked (2026-12-22, the code)
   1. Data search "would die", "prevent death", all sets: seven cards.
   2. `StatDeathWard` is set only by `WardDeath`: Holy Mantle, Holy Card. Fixed.
   3. Broken Ankh, Guppy's Collar: "would die" triggers on `EvDeathPending`.
      1. `PreventYourDeath` cancels the death on the stack; fine.
   4. 1-Up: the same, with `PreventYourDeathHealFull`; fine.
   5. Headless Horseman: `PreventThisDeath` cancels its death on the stack; fine.
   6. The Harbingers: its "would die" trigger cancels the stack item; fine.
   7. Hornfel prevents damage, not death; not this bug.

### [x] 19.298 A second "additional attack on X" duty replaces the first

1. Goal: each forced attack stays owed; the attacker picks the order (Q-82).
2. Report (step 31 research, 2026-12-22)
   1. Q-82 answered from the sources.
   2. S-OFF Attacking: several forcing effects may be active at once.
   3. Then the attacker picks which forced target to attack.
   4. S-DCR row 119 (Yuggy, 2023-11): with several forced targets, the active player picks.
   5. Our engine: Friendly Ball then Lust for Blood!: only the second is owed.
3. Cause (the code)
   1. `monsters.go` `ForceAttackOn` clears `Turn.MustAttackOneOfCards`.
   2. Its comment: "A new duty replaces the old one."
4. Tasks:
   1. Keep a list of duties; each ends when its attack is made.
   2. The attacker picks among owed targets (R-ATK-03).
   3. Check every forced-attack card (5.24).
5. Done when:
   1. A test: two duties in one turn: both attacks owed, in either order.
6. Cards to check
   1. `ForceAttackOn`: Friendly Ball, Lust For Blood! (`r`), Boss Rush! (`fsp2`).
   2. Other duties: Monster Manual, Krampus, The Harbingers, Blind Rage.
7. Done (2026-12-22)
   1. Each duty kind keeps a list; a new duty is added, never replaces.
   2. `Turn.MustAttackMore`: more "must attack this" monsters (Krampus, The Harbingers).
   3. `Turn.ManualMore`: a second Monster Manual use; still before other duties (Q-76).
   4. `Turn.MustAttackMoreOf`: more "additional attack on" duties, one card list each.
   5. Fields only added; old records keep their meaning.
   6. `monsters.go`: `ForceAttackOn`, `OweAttack`, `OweManualAttack`; cards use them.
   7. `owedTargets` joins every duty; the attacker picks (R-ATK-03).
   8. An attack meets every object duty on its target and one card duty.
   9. That card duty is the one with the fewest cards.
   10. Eye Shadow: Manual's monsters are now an owed pool (`redirectOptions`).
   11. Situation fields `must_attack_more`, `must_attack_more_of`; the dump writes them.
   12. Client: `forcedAttack` reads the new fields; no new screen or line.
   13. Tests: interactions/friendly-ball-lust-for-blood-both-attacks-owed, krampus-the-harbingers-both-owed.
   14. Tests: boss_rush/a-later-duty-stays-owed, `TestSeveralDutiesStayOwed`, dump and Vitest.
   15. R-ATK-03, Q-82 and S-DCR row 119 name it.
8. Cards and helpers checked (2026-12-22, the code)
   1. `ForceAttackOn`: Friendly Ball, Lust For Blood! (`r`), Boss Rush! (`fsp2`): fixed.
   2. `mustAttackThis` (`r`, `fsp2` common): The Harbingers, Krampus: fixed.
   3. Monster Manual (`b2`): fixed.
   4. `ForceAttacks` (counts): Portal, Envy, Ambush!, Conquest, Blood Lust, Gutted Fatty, Challenge Room, I Am Error!, Gaper: they add.
   5. `MustAttackDeck` (Blind Rage, Ambush!): a count; adds up already.
   6. `MustAttackRandom` (Pilfering Krampus): one random duty; the game picks.
   7. `AttackAtOnce` (Q-62): a flag; any attack meets it.
   8. Bots: answer the target question's options; no change.

### [x] 19.299 Ultra Greed!: the killer gains the soul too

1. Goal: the killer gains the rewards; the active player gains the soul (Q-88).
2. Report (step 31 research, 2026-12-22)
   1. Q-88 answered from the sources.
   2. S-OFF Monster Death: rewards (step 3) and the soul (step 5) are separate.
   3. Step 5: the active player gains the soul (R-DEATH-08).
   4. S-DCR row 177 (Yuggy, 2026-04): "rewards, but not souls".
   5. S-RED (2026-07-29) on this card: killer the 40¢, active player the soul.
3. Cause (the code)
   1. `combat.go` `receiver` gives a `RewardsToKiller` card's soul to the killer.
   2. `soulStep` uses `receiver` for the soul.
4. Tasks:
   1. [x] The soul goes to the active player; only rewards follow `RewardsToKiller`.
   2. [x] Check every "gains its rewards" card (5.24).
5. Done when:
   1. A test: another player's roll kills Ultra Greed!: they gain 40¢, the active player the soul.
6. Cards to check
   1. Ultra Greed! (`r`): the only `RewardsToKiller` card.
   2. Sibling Rivalry (`r`): "also gains the rewards"; no soul.
   3. The Revenant (`r`): "gains its reward"; no soul.
7. Done (2026-12-22)
   1. `combat.go` `soulStep` gives the soul to `Turn.Active`.
   2. `receiver` now covers rewards only; its comment says so.
   3. Situation `ultra_greed/the-player-who-kills-it-gains-its-rewards`:
      1. Samson kills it: Samson 40¢, no soul; Isaac (active) the soul.
      2. Sources: R-DEATH-08, S-DCR #177, Q-88.
8. Cards and helpers checked (2026-12-22, the code)
   1. `ActBecomeSoul` is enqueued only by `soulStep`; Krampus only reads it.
   2. Data search "gains its reward", "gains the rewards", "kills this gains": three cards.
   3. Ultra Greed!: fixed; its rewards still go to the killer.
   4. Sibling Rivalry: `ShareRewards` adds rewards only; never a soul.
   5. The Revenant (Anima Sola's back): loots for the active player; eternal, no soul.
   6. Other `Killer()` readers (Black Bony, Sloth, Conjoined Twin, Soul of Lust, Social Goals): no soul.

### [x] 19.300 Red Key is refused before the attack's target is chosen

1. Goal: Red Key may answer an attack declaration (Q-98).
2. Report (step 31 research, 2026-12-22)
   1. Q-98 answered from the sources.
   2. S-YUG (Reddit, 2023-03-27): a response to a declaration may rearrange the decks.
   3. It "will therefore take place before the attack begins".
   4. Card: "This can't be activated during an attack."
   5. Our engine refuses it (`red_key/not-during-an-attack`).
3. Cause (the code)
   1. `cards/r/red_key.go` checks `g.Attack.On`.
   2. `combat.go` `declareAttack` sets it before the declaration window.
4. Tasks:
   1. "During an attack" starts when the target is chosen.
   2. Check every "during an attack" check (5.24).
5. Done when:
   1. A test: Red Key in the declaration window is allowed; after the target, refused.
6. Places to check
   1. Red Key (`r`): the only card with this text.
   2. `g.Attack.On` reads in `cards/` (Curved Horn, `cardkit`, rooms): attack-time limits.
7. Done (2026-12-22)
   1. `combat.go` `Game.DuringAttack`: an attack with its target, a deck attack's too.
   2. Red Key's limit reads it; the declaration window is allowed.
   3. ? Card's copy of Red Key follows, as the same `OnlyIf` (19.243).
   4. Test: `red_key/after-the-declaration-before-the-target` (allowed, then attacks the new monster).
   5. Test: `red_key/not-during-an-attack` now has a roll on the stack: refused.
   6. The two ? Card files moved to a roll on the stack too.
   7. R-ATK-04 and Q-98 name it; no client change.
8. Cards and helpers checked (2026-12-22, the code)
   1. Card data search "during an attack": only Red Key.
   2. Curved Horn (`b2`), `cardkit` first-roll needs: need a roll, so a target.
   3. Rooms (`r` `rooms.go`), `cardkit` and `g2` slot checks: compare `Attack.Target`.
   4. `AttackFor` ("cancel an attack": Lord of the Pit, The Bible): the attack exists.
   5. It may be cancelled from its declaration (R-ATK-04, 19.237); unchanged.
   6. `turnSay`, `CancelAttack`, prompts: a declared attack still blocks the turn's end.

### [ ] 19.301 The Magician's number dice show the chooser's dice, not the roller's

1. Goal: a die-value answer for a roll shows the dice of who rolled it.
2. Report (owner, 2026-12-22, match record `…190525-g1_…_krampus.fsrec`)
   1. Seat 0 played I. The Magician on seat 1's attack roll (step 405).
   2. The 1–6 picker showed seat 0's own dice image.
3. Cause (the record and the code)
   1. Step 407: prompt `card.i_the_magician.change_the_roll_to`, options `ask.dice`.
   2. The prompt never says whose roll the values are for.
   3. `ChoiceDialog.tsx` `OptionDice` always draws the viewer's dice (V-19).
4. Tasks:
   1. The prompt gets `roller`: whose dice its dice options show.
   2. A question of an ability that targets a dice roll: that roll's controller.
   3. `ActChooseDie` (several dice, R-DICE-11): the roll's controller.
   4. No roll yet (Crystal Ball, Red Candle): no `roller`; the chooser's dice.
   5. `OptionDice` draws the `roller`'s dice; else the viewer's.
   6. Check every dice-value question (5.24, 5.26).
5. Done when:
   1. Go test: the Magician on another player's roll sends that player as `roller`.
   2. Vitest: the dice options use the roller's dice look.
6. Places to check
   1. I. The Magician (`b2`), Godhead (`b2`): change a target roll.
   2. Crystal Ball (`b2`), Red Candle (`fsp2`): a number before a roll.
   3. `actions.go` `ActChooseDie`: Mutant Spider's several dice.
   4. Every `ask.dice` reader in the client.
7. Done (2026-12-23)
   1. `Prompt.Roller` (`roller`): whose dice the dice options show.
   2. View only: `view.go` `promptRoller` sets it; state and checksums stay.
   3. A `ChooseAnswer` whose ability targets a dice roll: that roll's controller.
   4. `ChooseDie` (R-DICE-11): the controller of the roll in `Indexes[0]`.
   5. No roll target: no roller (Crystal Ball, Red Candle).
   6. `encode_view.go` `appendPrompt` writes it; protocol version stays (added field).
   7. Client: `optionDiceSeat` in `dice.ts`; `OptionDice` draws that seat's look.
   8. Go tests: `cards/dice_roller_view_test.go`.
      1. The Magician and Godhead on Cain's roll: roller Cain, chooser Isaac.
      2. Crystal Ball: no roller.
      3. Cursed Lil Haunt: Cain chooses Isaac's dice; roller Isaac.
      4. Sources: the card texts, V-19 (roadmap.md).
   9. Vitest: `dice.test.ts`, roller's look; none: the chooser's.
   10. e2e: `choice.spec.ts` "The Magician on another player's roll …" (not run here).
       1. Screenshot `19.301-magician-dice`.
   11. Docs: UC-13 5s, wiki Client (dice value choices), ideas V-57.
8. Places checked (2026-12-23, the code)
   1. `ask.dice` options: `DiceOption` in `msg.go`, `cardkit.DieFaces`, `ActChooseDie`.
   2. `DieFaces` users: The Magician, Crystal Ball (`b2`), Red Candle (`fsp2`).
   3. Godhead (`b2`): `DiceOption` on a target roll; covered.
   4. ManyDice: Mutant Spider (`fsp2`), Cursed Lil Haunt, Classic Roller (`r`).
   5. All reach `ActChooseDie`; covered.
   6. A copy (? Card) asks through the same `Ask` with its targets; same rule.
   7. Client `diceImage` callers: Card, Throw, Effects, StackPanel use the roller or owner.
   8. Only `ChoiceDialog` `OptionDice` used the viewer's seat; fixed.
   9. `ask.dice` reader: `optionDice` in `actions.ts` only.

### [ ] 19.302 A gained present shows again in its slot once the item leaves play

1. Goal: a present a player gained stays marked given.
2. Report (owner, 2026-12-22, match record `…190525-g1_…_krampus.fsrec`)
   1. Seat 0 gained Friendly Ball from the treasure present (step 709).
   2. Seat 0 lost it (step 806, destroyed).
   3. The card then showed in the treasure present slot and in discard.
3. Cause (the record and the code)
   1. `view.go` sets the present's `Player` only while its item is in play.
   2. After step 806: `flipped`, `player: -1`, `card: friendly_ball`.
   3. `challenge.ts` reads flipped with no player as face up, not yet given.
4. Tasks:
   1. Given means its card left the outside zone (`PresentToGive` agrees).
   2. `Player` is who gained it, wherever the item went.
   3. View only: the state and checksums stay.
5. Done when:
   1. Go test: a gained present whose item is destroyed stays given.
6. Places to check
   1. `PresentView` readers: `challenge.ts`, `Board.tsx`, situations' `checkPresents`.
7. Done (2026-12-23)
   1. `view.go`: a flipped present whose card left the outside zone is given.
   2. `Player` is that card's last controller; a moved-away object keeps it.
   3. Test: `present_view_test.go`: a gained present destroyed stays given by Isaac.
   4. It fails on the old view (`Player: -1`, face up).
   5. UC-42 7a: the place keeps ✓; ADR 028 10 already says so.
   6. No screenshot: no e2e reaches a destroyed gained present.
8. Places checked (2026-12-23, the code)
   1. `challenge.ts` `present`: flipped with a player is given; no change.
   2. `Board.tsx` `PresentCard`: draws ✓ for given; no change.
   3. `PresentToGive`: outside zone means not given yet; the view now agrees.
   4. `checkPresents` `to`: asks for an item in play on purpose; unchanged.
   5. `imagine.go`: only face-down presents; unchanged.

### [ ] 19.303 Krampus: the forgo question has two red Yes and No buttons

1. Goal: each answer says what it does; keeping the reward looks plain.
2. Report (owner, 2026-12-22, match record `…190525-g1_…_krampus.fsrec`)
   1. A monster died; the game asked whether to put the reward on a present.
   2. Two red buttons; unclear which keeps the reward and which loses it.
3. Cause (the record and the code)
   1. Step 66: purpose 20 (`ChooseMayReplace`), options `ask.yes`, `ask.no`.
   2. `takeReplacement` always sends Yes and No.
   3. `ChoiceDialog.tsx` draws every text answer as the same red button.
4. Tasks:
   1. `Replacement` may name its two answers: take it, decline it.
   2. Default stays Yes and No.
   3. Krampus "take": "Put {n} counters on the ¢ present" (per kind).
   4. Krampus "decline": "Gain {n}¢" (per kind: loot, treasures, the soul).
   5. The client draws a `ChooseMayReplace` decline answer plain, as "View board".
   6. New keys in `en.json` and `ru.json`.
   7. Check every `Replacement.May` card (5.24) and the dialog's other text answers (5.26).
5. Done when:
   1. Go test: the forgo question sends the named answers.
   2. Vitest or e2e: the decline answer has the plain look.
   3. Before and after screenshots in `.cache/screenshots/19.303/`.
6. Places to check
   1. `Replacement.May` users: only All I Want for Christmas (Krampus).
   2. Every text answer of `ChoiceDialog.tsx`.
7. Done (2026-12-23)
   1. `actions.go` `Replacement.Answers`: names the take and decline answers.
   2. Without it: Yes and No, as before.
   3. Answer 0 still takes, answer 1 declines; old answers do the same.
   4. Krampus take: "Put N counter(s) on the ¢ / loot / treasure / soul present".
   5. Krampus decline: "Gain N¢", "Loot N", "Gain N treasure(s)", "Gain the soul X".
   6. The question names both, in their order: "…: put N counters on the ¢ present, or gain N¢?"
   7. Russian lines for the question and both answers (`ru.json`).
   8. Client: `Purpose.mayReplace`; `choice.ts` `plainAnswer`.
   9. The decline is `button.choice-plain`, styled as "View board".
   10. Go: `forgoes-the-fly-cent-for-a-counter` checks both answers' labels.
   11. Go: `TestForgoCentsSaveMidQuestion` too; sources card fly, R-KRAMPUS-07.
   12. Eleven Krampus situations pick the named answers instead of `ask.yes` / `ask.no`.
   13. Vitest `plainAnswer`; e2e 14.25 clicks the take, checks the plain decline.
   14. The prompt's labels are state: a whole-state checksum with this question open differs.
   15. Watching records is unchanged (stored views); only an old record's engine replay differs.
8. Places checked (2026-12-23, the code)
   1. `Replacement.May`: Krampus only; no other card makes a replacement optional.
   2. `cardkit.May` and other yes/no questions (`ChooseAnswer`): an effect, not a kept reward; red.
   3. Gift (`ChooseGift`): Decline and Accept; red, as before.
   4. Cancel answers (target, mode, counters): red, as before.
   5. Mode dialog and card options: not text buttons; unchanged.
   6. Bots (`internal/bot` `choiceWeights`): any option of a `ChooseMayReplace`, by index.
   7. Krampus test bot `greedyPick`: declines by purpose, answer 1.
   8. e2e: only `challenge-table.spec.ts` names the forgo answers.
   9. `games.spec.ts`, `bots.spec.ts`: pick by place or by bots; no key.
   10. `imagine.go`: renames card values in any option; covers "Gain the soul X".

### [ ] 19.304 CI rules website: the smoke test stops at its usage line

1. Goal: `TAGS=cardimages mise run site` runs the smoke test on the thumbnails.
2. Report (owner, 2026-12-23)
   1. GitHub CI, the rules website job, on `main`.
   2. The size check passed: 5071877 bytes gzip, budget 6000000.
   3. Then `usage: node smoke.mjs <wasm_exec.js> <site.wasm.gz> [images]`, exit 2.
3. Cause: the make-to-mise port (ADR 045, `1d79d4d4`).
   1. The Makefile passed the word `images` to `smoke.mjs`.
   2. The mise task passes `$images`, which holds the build tag `cardimages`.
   3. `smoke.mjs` accepts only `images`; so it exits 2.
   4. Without `TAGS=cardimages` no third argument is passed; so only CI saw it.
4. Tasks:
   1. `mise.toml` `site`: pass `images` when the build has thumbnails.
   2. Check the port's other conditional arguments.
5. Done (2026-12-23)
   1. `mise.toml` `site`: `${images:+images}`, as the Makefile's `$(if …,images)`.
   2. `TAGS=cardimages mise run site`: 287 thumbnails checked, exit 0.
   3. `mise run site`: 0 thumbnails, exit 0, as before.
6. Places checked (2026-12-23, `1d79d4d4^:Makefile`)
   1. Every `$(if …)` and `$(filter …)` of the Makefile.
   2. `bots` `BOT_TEAMS`, `i18n` `LOCALE`, `internal` `PLATFORM`: ported right.
   3. `site` budget and submodule check: ported right.

### [ ] 19.305 The history strip: a monster's rewards tile has no image

1. Goal: every strip tile shows an image: a card, a die, a mark or a skull.
2. Report (owner, 2026-12-23)
   1. After a monster dies, the strip shows tiles with no image.
   2. Any match record shows it.
3. Cause (the record `…190525-g1_…`, step of Wrath's death, and the code)
   1. A monster's death steps are stack items of kind 7 (`StackDeathStep`).
   2. Labels `event.rewards` and `event.soul`; the strip headlines them.
   3. They carry no `card`; the monster is in `target_card`.
   4. `stackIcon` gives kind 7 the `card` icon.
   5. `ItemIcon` draws only `it.card`, so the frame stays empty.
   6. All 19 records: every other headline has a card, a die, a mark or a skull.
4. Tasks:
   1. `ItemIcon` draws the card a death step is about: `target_card`.
   2. The stack panel uses `ItemIcon` too; it gets the same fix.
   3. Check every stack kind and every strip tile kind (5.26).
5. Done when:
   1. Vitest: every stack kind, as the server sends it, has an icon.
   2. e2e: a rewards tile on the strip shows the monster's card.
   3. Before and after screenshots in `.cache/screenshots/19.305/`.
6. Done (2026-12-23)
   1. `stack.ts` `iconCard`: the item's card, else `source_card`, else `target_card`.
   2. `ItemIcon` (`StackPanel.tsx`) draws it; the strip and the stack panel share it.
   3. A rewards or soul step now shows the dead monster.
   4. Vitest `iconCard`: each kind as the records send it has an icon.
   5. e2e `strip.spec.ts`: a rewards tile shows the monster; every tile has an icon.
   6. It fails on the old code (no `.card` in the top tile).
   7. Wiki `Client.md` (history strip) and UC-12 3e say so.
7. Places checked (2026-12-23, 19 match records and the code)
   1. Strip tiles: kinds 0–2 have `card`; roll a die; damage a mark.
   2. Death, penalty: a skull; a death with a `died` event becomes the kill, with its card.
   3. Kill and buy tiles: every `died`, `object_died`, `purchased` has `card`.
   4. Kind 7 (rewards, soul): the only empty one; fixed.
   5. `StackPanel` played card: loot items only, always with a card.
   6. Rules website `StackView`: text with an optional thumbnail; no empty frame.

### [ ] 19.306 Friendly Sack shows its 3 cards twice

1. Goal: Friendly Sack's cards show once, in its choice.
2. Report (owner, 2026-12-23)
   1. In one game Friendly Sack showed the list of cards twice.
3. Cause (the code)
   1. Friendly Sack's first effect calls `LookAt` on the top 3 loot cards.
   2. Its second effect asks which card to keep; the options are those cards.
   3. Both run in one resolution: one update brings the look and the choice.
   4. The look opens the "You look at" window (`lookedAt`, V-07).
   5. The choice dialog shows the same 3 cards as its options.
   6. 19.130's filter checks only the previous update's choice (`s.game`).
   7. A choice that comes in the same update as the look is missed.
4. Tasks:
   1. The look window also skips cards the update's own choice shows.
   2. Keep the event and its history line.
   3. Check every card that looks, then asks (5.26).
5. Done when:
   1. Vitest: a look that comes with a choice about the cards opens no window.
   2. e2e: Friendly Sack shows its cards in the choice only; fails without the fix.
   3. Before and after screenshots in `.cache/screenshots/19.306/`.
6. Done (2026-12-23)
   1. `shownByChoices` (`actions.ts`): the last choice's cards and the new one's.
   2. The store passes it to `lookedAt`; the look window skips those cards.
   3. The engine is unchanged; the history still tells each look.
   4. Vitest `shownByChoices`: the new choice's cards; the last choice's stay.
   5. e2e `choice.spec.ts` (19.306): fails on the old code ("You look at" open).
   6. UC-18 2f; wiki `Client.md` (Choosing cards).
7. Places checked (2026-12-23, the code)
   1. Every `LookAt` caller in the engine's cards.
   2. Friendly Sack: the only look in its own effect before a question on the cards.
   3. Inside the answer (19.130's case): The Moon, OneOnTop, Sack Head, Forever Alone.
   4. Also Dead Bird, Mom's Eye, Incubus, Joker, Hanged Man, Ouija, lookAtADeck.
   5. Looks with no question: More Options, XXI The World.
   6. X-Ray Vision: a hand, then a deck question; other cards, so its window stays.
   7. The client: `lookedAt` has one caller, the store; the fix covers any card.

### [x] 19.307 An imagined world can name an ability the dealt loot card lacks

1. Goal: a bot's imagined world never panics on a hidden loot card being played.
2. Report (agent, 2026-12-23)
   1. Found by 34.4's new ability check in `TestImagineKeepsTheView`.
3. Cause (the code)
   1. 19.221's `relabelHidden` renames `Activating.Ability.Card` to the dealt card.
   2. It keeps the old ability index.
   3. A dealt trinket with no ability (e.g. Rib of Greed) gives an ability that does not exist.
   4. `finishActivation` in that world then panics.
4. Tasks:
   1. Set the index from the dealt card's loot ability.
   2. No such ability: swap with the first hidden card of the same pool that has one.
   3. Nothing leaks: everyone sees the card has a loot ability.
5. Done when:
   1. `TestImagineKeepsTheView` passes with the ability check of 34.4.
6. Done (2026-12-23)
   1. `dealActivatedLoot` (`pkg/rules_engine/imagine.go`), engine commit 21bd6da.
   2. Copied tap abilities (`CopiesTapOnPlay`) are left as they are.
7. Places checked (2026-12-23, the code)
   1. `relabelHidden`: the only place that renames a card under a running ability.

### [x] 19.308 "You deal combat damage" fires for the active player, not the dealer

1. Goal: "each time you deal combat damage" fires for the player who dealt it.
2. Report (engine review EV-56, 2026-12-23)
   1. The trigger has four definitions in r, fsp2, g2 and cardkit.
   2. Owner: "you" is who dealt the damage (2026-12-23, House, from R-ATK-21).
3. Cause (the code)
   1. `cards/r/common.go:366`: the dealer (`e.By`); right.
   2. `cards/fsp2/common.go:196`, `cards/g2/common.go:185`: the active player.
   3. `cards/cardkit/kit.go:489` (`WhenYouDealCombatDamage`): the active player.
   4. They differ on extra attack rolls (R-ATK-21): a helper deals combat damage.
   5. The Wiz reads "each time you deal combat damage", with no "to a monster".
   6. Its code counts only damage to a monster.
4. Tasks:
   1. One shared trigger in cardkit, by the dealer; delete the set copies.
   2. "To a monster" cards: only damage to a monster, never to an attacked player.
   3. The Wiz: any combat damage it deals, to a monster or a player (R-ATK-20).
   4. Check every card that triggers on combat damage, in every set (5.24).
5. Done when:
   1. Situation files: a helper's combat damage fires the helper's card, not the active player's.
   2. The Wiz fires on combat damage to an attacked player.
6. Done (2026-12-23)
   1. `cardkit/triggers.go`: one rule by the dealer, in two forms.
   2. Abel, Brimstone, Soy Milk, Mom's Knife: "to a monster"; The Wiz, Book of Virtues: any.
   3. `DamageAnotherThanEvent` leaves out a damaged player too.
   4. Situation files: Sisters Vis with Soy Milk and Mom's Knife, Backstabber with The Wiz, Abel on a player.
7. Places checked (2026-12-23, the code)
   1. Every card triggering on combat damage in b2, r, g2, fsp2 (34.16 report).
   2. Cards keyed on their own object or on the damaged player: unchanged.

### [x] 19.309 "The attacking player" means the active player on a helper's roll

1. Goal: on a helper's attack roll, "the attacking player" is that helper.
2. Report (owner, 2026-12-23)
   1. Owner: the attacking player is the roller (House, from R-ATK-21; as 19.308).
3. Cause (the code)
   1. Lust, Parabite, Knight and Mushroom read the active player.
   2. Helpers of R-ATK-21 roll their own attack rolls and deal their own combat damage.
4. Tasks:
   1. One shared way to name the attacking player of a roll or its damage.
   2. Every card with "the attacking player" in every set uses it (5.24).
5. Done when:
   1. Situation files: a helper's roll against each card affects the helper.
   2. The active player's own roll still affects the active player.
6. Closed (2026-12-23): not a bug; the engine follows an official ruling.
   1. S-OFF Attacking: players an ability tells to roll "aren't the attacking player".
   2. Q-87 (The Revenant) settled the same words from it: the active player.
   3. Owner (2026-12-23): follow the official rule; answer 6 is withdrawn.
   4. The engine is unchanged; a branch with the change was dropped.

### [x] 19.310 e2e: Famine's skip test stays on the Games list after a load (webkit)

1. Goal: find why one page never reached the loaded game's table.
2. Report (agent, 2026-12-23)
   1. Full `mise run e2e` on `step-34-engine-review` (b1314302): 1 failed, 785 passed.
   2. `hidden-effects.spec.ts:74`, webkit only: timeout waiting for Ready in `saveEditContinue`.
   3. The page snapshot shows the Games list; the loaded table is 2/2 and its Join is off.
   4. Rerun of the test, 4 times per browser: 8 passed.
   5. The server log has no load error, no panic, no pacing line.
3. Evidence: `.cache`-free copy kept outside the repo (scratchpad `e2e-evidence2`).
4. Cause: not found yet; under the full suite's load only.
5. Tasks:
   1. Find what the page did between the save and the load; which seat it held.
   2. Wait for the exact state in `saveEditContinue`, not a sign of it (5.16.10).
6. Cause (40.3, 2026-12-29): the click on Continue was lost, as Join's in 19.14; very likely.
   1. The entry describes the same picture as 19.280; its evidence is gone.
   2. A probe with games that come and go: WebKit lost 1 of 320 clicks.
   3. The click of the failed run itself was not logged.
7. Fix
   1. e2e: `continueSave` finds the row by the game's id, sends the click to the button, and waits for the table.
   2. App (owner, 2026-12-29): Saved games stand above the Games list, from the top of the window.
   3. e2e: `save.spec.ts` "Continue stays put…"; fails on the old screen.

### [x] 19.311 The update encoder never sends `random_attack` and `waiting.players`

1. Goal: the hand-written update encoder sends every field encoding/json sends.
2. Report (agent, 2026-12-24, 35.11)
   1. Found while hand-writing more encoders (GR-43).
   2. `appendView` has no `random_attack` (added in 18.35).
   3. `appendPrompt` has no `players` (added in 20.22).
   4. A view with both set: encoding/json writes them; `appendView` drops them.
3. Cause (the code)
   1. `internal/protocol/encode_view.go`, `encode_update.go`: fields added to the engine later.
   2. The golden tests set only the fields known in 18.17; nothing checked new ones.
   3. Effect: Pilfering Krampus's random attack never showed as a forced attack (`prompt.ts` `forcedAttack`).
   4. Records lack the two fields too (`ViewJSON`).
4. Tasks:
   1. Write both fields.
   2. A test that fails when any field of any type in an update is unset in the golden sample.
5. Done when:
   1. The golden update sets every field, by reflection; it matches encoding/json.
6. Done (2026-12-24)
   1. Both fields written; `TestFullUpdateSetsEveryField` walks every struct in an update.
   2. `FuzzAppendUpdate` fills updates from fuzz bytes and compares with encoding/json.
7. Places checked (2026-12-24, the code)
   1. Every `append*` encoder in `internal/protocol` against its engine type's fields.
   2. Records: `ViewJSON` is the same encoder; old records only lack the fields.

### [x] 19.312 A saved nickname that `DropFormat` fixes can still be refused

1. Goal: `DropFormat` leaves no format character that `CleanName` refuses (its doc).
2. Report (agent, 2026-12-24, 35.18)
   1. Found by `FuzzCleanName` (GR-73).
   2. `DropFormat("\U000e0020\u200d😀")` is `"\u200d😀"`; `CleanName` refuses it.
   3. Effect: such a saved nickname is dropped at load; the app asks for a new one.
3. Cause (the code)
   1. `internal/protocol/protocol.go` `DropFormat` judges each rune by its old neighbours.
   2. The tag before the joiner is dropped; the joiner then starts the name.
4. Tasks:
   1. Drop again until nothing changes; then every format character left is in an emoji.
5. Done when:
   1. The fuzz case is a seed of `FuzzCleanName` and a `TestDropFormat` case.
6. Done (2026-12-24)
   1. `DropFormat` repeats its pass until the name stays the same.
7. Places checked (2026-12-24, the code)
   1. `cleanText`, `inEmoji`, `DropFormat`: the only format-character checks.
   2. Callers: `settings.loadedNickname` only.

### [x] 19.313 A lobby message sent right after a hello that rejoins a game seats the client twice

1. Goal: a client sits in one place: a lobby table or a game, never both.
2. Report (agent, 2026-12-24, 35.18)
   1. Found by the random sequence test (`TestSequences`, seed 5192; GR-75).
   2. P1 sends hello with the token of its running game g4, then at once create.
   3. The hub gives the seat in g4 back; the create then opens table g5 with P1 in seat 0.
   4. P1 then gets g4's updates and sits at g5; g4's seat keeps P1 once g5 starts.
3. Cause (the code)
   1. `Client.Receive` sends to the lobby while the client has no room.
   2. Both messages wait in the hub queue; the hello puts the client in g4.
   3. `Hub.handle` then runs the create as a lobby message: it never looks at the room.
   4. The app waits for its welcome first; a hostile or hasty client need not.
4. Tasks:
   1. A message the hub gets for a client that is in a room goes to that room.
5. Done when:
   1. `TestQueuedAfterRejoin` and the sequence test's seat check pass.
6. Done (2026-12-24)
   1. `Hub.handle` posts it to the client's room, as `Receive` would send it now.
7. Places checked (2026-12-24, the code)
   1. `Hub.handle`: every lobby type; hello too (a second hello goes to the room, as before).
   2. `Hub.start`: a message queued before a game starts now goes to the new room.
   3. `Hub.disconnect` and `Leave`: they already send to the room first.

### [x] 19.314 An HTTP asker of a stopped lobby waits its whole wait, then says "not answering"

1. Goal: an asker of a stopped hub hears "server stopping" at once (`askHub`'s doc).
2. Report (agent, 2026-12-24, 35.18)
   1. Found by `TestAskHub503s` (GR-74), written from `askHub`'s doc.
   2. The hub stopped; `/seat` waited 2 hub seconds and answered 503 "lobby not answering".
   3. The sequence test saw the same in rooms: `Room.send` said true for an ended room.
3. Cause (the code)
   1. `ask` sends into the hub's queue or sees `done`: a stopped hub's queue has room.
   2. Go's select picks either ready case at random; then nobody answers.
   3. `ask`'s second wait has no `done` case.
   4. `Room.send` has the same select; no caller uses its bool outside tests.
4. Tasks:
   1. Look at `done` first; wait on it after the send too.
5. Done when:
   1. `TestAskHub503s` passes; `-count=20` with no flake.
6. Done (2026-12-24)
   1. `ask`: `done` before the send and in the wait; an answer that came first still wins.
   2. `Room.send`: false for a shut room before it tries.
7. Places checked (2026-12-24, the code)
   1. `ask` (`/seat`, `/record`, LAN, `/status` askers), `Room.send`: fixed.
   2. `Hub.send`: no result; a request left in a stopped queue is dropped, as meant.
   3. `Server.Shutdown`'s restart warning: same select; a stopped hub costs at most `restartWarning` (300 ms) once; left.
   4. `mailbox.put`: a closed flag, not a select; fine.

### [x] 19.315 A held reveal ends 2.5 s late in WebKit

1. Goal: playback goes on as soon as a revealed card has shown.
2. Report (the 37.15 subagent, 2026-12-28)
   1. `playback.spec.ts` "a deck attack places the monster in its slot" failed once, in WebKit.
   2. The dice came after 4.6 s; the reveal ended by the store's time limit, 4.0 s, not 1.5 s.
   3. Chromium is right. The macOS and Linux apps draw with WebKit.
   4. Evidence: `.cache/e2e-evidence/37.15/`.
3. Cause (measured)
   1. The reveal ended by Motion's `onAnimationComplete`.
   2. A held card moves for the first quarter, then stays still.
   3. WebKit then gives the end late, or not until something else draws.
   4. The animation itself is "finished" on time; only its event is late.
   5. The same keyframe shape on a plain page ends on time, so it needs the app's page.
      1. Why there was not found; the fix does not depend on it.
4. Fixed (2026-12-28): the reveal ends by a timer, as draws, lunges and hits do.
5. Places checked: every effect Motion ends.
   1. `fly`, from the middle too, `place`, `popup`, `banner`, both dice: on time.
   2. `steal` and `give`: on time.
   3. The other player's big card ends by no event: playback goes on by a timer.
6. Test: `motion.spec.ts` "every effect ends when its motion does".
   1. On the old code it fails in WebKit for the held reveal only (2.2 s).

### [x] 19.316 e2e: a guest's page never reaches the Online screen, once, WebKit

1. Goal: know why a page gets stuck, then fix it.
2. Report (main session, 2026-12-28, full run after 37.11 and 37.13)
   1. `table.spec.ts:307`, WebKit only: 909 passed, 1 failed.
   2. `startGame` waited 28 s for the guest's nickname field.
   3. The host's page was fine; tests beside it took about 4 s.
   4. Rerun of the test: 18 of 18 passed.
   5. The same path alone, 6 at a time, 212 times in WebKit: never stuck.
   6. Evidence: `.cache/e2e-evidence/37.11/full1/` (not in git).
3. Cause: not found yet.
   1. The evidence has the host's page only, so nobody saw the guest's.
   2. Like 19.280 and 19.310, both older than step 37: one WebKit page, a full run.
4. Tasks:
   1. [x] A failed test keeps what every page shows (`fixtures.ts`, `pages/`).
   2. At the next such failure, read the stuck page's file.
5. Seen again (the 37.24 subagent, 2026-12-28), WebKit: 237 passed, 1 failed.
   1. `controls.spec.ts:163` waited 150 s for "Start Controls", after the click on Learn.
   2. It was still at the menu, before any table.
   3. The page's file is lost: the next run started before it was copied (CLAUDE.md 5.19).
6. Cause found (main session, 2026-12-28): the app, not the test.
   1. The main menu's Play group hid its buttons with `overflow: hidden` as it opened.
   2. Such a box still scrolls to a button a script or the keyboard goes to.
   3. As it grew it slid back, up to 146 px, and the button left the pointer.
   4. Pressed on "Learn to play", released 1 ms later between two buttons: no click.
   5. Caught once in 480 openings in WebKit, with the pointer's events logged.
   6. A player meets it with Tab right after Play; the mouse alone does not scroll.
   7. It fits both reports: the click in the open group, then still the menu.
      1. Their own evidence is gone, so that it was this is not proven.
7. Fix: `overflow: clip`, which does not scroll (`MainMenu.css`).
   1. 1440 openings in WebKit: no click lost.
   2. Test: `shell.spec.ts`; it fails in both browsers on the old rule.
8. Same mechanism elsewhere (CLAUDE.md 5.26): every `overflow: hidden` checked.
   1. No other box changes its height with buttons inside.
   2. The table, with each window open: the focus on every button scrolls nothing.
9. 19.280 and 19.310 are not this: they stop at a loaded game, not in the menu.

### [x] 19.317 The Lost Soul's sound does not hold the next effect

1. Goal: the soul sound holds a beat, as 18.14 agreed.
2. Report (the 37.16 subagent, 2026-12-28)
   1. The `sound` effect ended after 0.6 ms, not 0.6 s.
3. Cause: `Effects.tsx` gave `setTimeout` seconds, not milliseconds; so since 18.14.
4. Fixed (2026-12-28): `* 1000`.
5. Places checked: every `setTimeout` of an effect with a time from `feel.ts`; the others are right.
6. Test: `motion.spec.ts` "every effect ends when its motion does", "a sound alone".
   1. On the old code: 0.8 ms.

### [x] 19.318 e2e: two playback tests read single frames of short motions

1. Goal: both pass on a loaded machine.
2. Report (the 37.22 subagent, 2026-12-28; WebKit, load average 30 to 40)
   1. "a dead soul monster flies…" (19.73): the 0.45 s flight fell between two checks.
      1. In 8 repeats it failed once on the old code and once on the new.
   2. "another player's loot card rises…" (15.74): it reads the last frame of a 0.4 s move.
      1. With slow frames that frame is up to 40 px off; the limit is 40.
   3. Evidence: `.cache/e2e-evidence/37.22/` (not in git).
3. Cause: the tests; no fault of the app was seen.
4. Tasks:
   1. Read the motion's own end (its keyframes), not the last frame seen.
   2. Watch for the flight inside the page, not from outside.
5. Done (main session, 2026-12-28), tests only.
   1. Both dead monster tests wait for the effects the page itself recorded (`flown`).
   2. The loot card's test plays at the "slow" speed.
      1. Its last frame is then closer to the end.
      2. Its motion has no keyframes to read: Motion draws it frame by frame.
   3. 60 of 60 passed with 10 workers, load average 25.

### [x] 19.319 e2e: a whole game fails the slow-down check when it ends in a busy stretch

1. Goal: the check fails a page that slows with the game, and only that.
2. Report (the 37.29 check, 2026-12-29; `mise run e2e-games`, 4 players)
   1. "script growth late / early 2.28, limit 2" on one page of four.
   2. 1.6 ms a step early, 3.6 late; the game itself finished.
   3. Evidence: the match record in `.cache/e2e-games/` (not in git).
3. Cause: the check (22.9), most likely; the failed game's own readings were not kept.
   1. Two more games were read every 100 steps: today's code, and the code before step 37.
   2. No page slowed with the game's length: 0.9 to 1.3 times at the end.
   3. Both had stretches of a few hundred steps at up to 3 times the cost, which passed.
   4. The late window was the last 300 steps, so such a stretch filled it.
   5. Those 8 pages cut at each possible end: 31 of 584 fail, up to 3.06 times.
4. Fix: the late window is the last third of the game, at least 300 steps.
   1. The same cuts: 0 of 584 fail, the highest 1.89.
   2. A planted growth to 3 times is caught in 92% of the cuts, before 96%; to 5 times in all.
   3. The limit stays 2.
5. Also: a game logged a seed that was not its deal's.
   1. The deal used `seed: 0`, so the logged seed could not repeat it.
   2. Now each game draws one seed for the deal and the moves.
6. Test: `growth.spec.ts`, a busy end passes and a steady growth fails.

### [x] 19.320 A long Pass label hangs over the board's edge with a wide font

1. Goal: Pass is in reach in every language, font and scale.
2. Report (the 0.10.0 release run, 2026-12-29; Linux, WebKit)
   1. `scale.spec.ts`, tables for 2 and for 4: `qps`, 1024×768, 150 %.
   2. "`.stack-pass`: 15 of 25 points": its lower part is cut off.
   3. Chromium passed there; it takes another font.
3. Cause: the app's layout, not WebKit.
   1. Pass broke after each word: four lines, 125 px high.
   2. The turn badge above it never shrank: four lines too.
   3. Together they pass the end of the info column, which clips (37.5).
   4. With Verdana as the system font both browsers fail on macOS, word for word.
   5. English and Russian fit in every font tried; their words are short.
4. Fix (2026-12-29)
   1. Pass is up to 7rem wide: two or three lines, not one for each word.
   2. The stack gives way first, down to its header; then the turn badge scrolls.
   3. English and Russian look the same as before, in three fonts at four scales.
5. Places checked: the info column's other parts; the history and the played card give way already.
6. Test: `scale.spec.ts` "a wide font keeps the controls…", for 2 and 4 players.
   1. Seen failing on the old layout, in both browsers.
   2. Passes in Linux WebKit too, in Docker.
7. Screenshots: `.cache/screenshots/19.320/before/` and `after/`.

### [x] 19.321 e2e: the focus ring test gives focus to a button that has it

1. Goal: the test asks for the ring in the same state in every browser.
2. Report (the 0.10.0 release run, 2026-12-29; Linux, WebKit)
   1. `buttons.spec.ts` "every button moves, dims and shows the focus": no ring.
3. Cause: the test; the app shows the ring.
   1. The test clicks the button first.
   2. WebKit on Linux gives a clicked button the focus; on macOS it does not.
   3. `focus()` on the element that has the focus does nothing, so no ring.
   4. Seen in Linux WebKit in Docker: with `blur()` first the ring shows.
4. Fix (2026-12-29): the test takes the focus away first.
5. Places checked: every `focus()` in `e2e/`; no other follows a click on its element.
6. Seen failing, then passing, in Linux WebKit in Docker.

### [x] 19.322 A pressed button with several parts rises again in WebKit

1. Goal: every button stays down while it is pressed.
2. Report (main session, 2026-12-29), while looking for the second failed release run
   1. `buttons.spec.ts` with Verdana as the system font, macOS WebKit.
   2. The ability dialog's line "$ Remove 2 counters…": pressed, it is up, not down.
   3. CI did not fail on this: its log names another test (19.323).
3. Cause: as for the icons in 37.30.
   1. The button sinks, and another part of its text comes under the pointer.
   2. WebKit takes that for a move and drops the pressed state.
   3. Pressed at 29 points along the line: 5 lose it; with no pointer on the parts, 0.
   4. 37.30 took the pointer from icons only.
4. Fix (2026-12-29): nothing inside a button takes the pointer (`looks.css`).
   1. Card buttons keep it: their card opens the zoom.
5. Places checked: every pointer handler in `components/` and `screens/`; only a card's sits inside a button.
6. Test: `buttons.spec.ts` "a button of several parts stays down wherever it is pressed".
   1. Seen failing without the fix in macOS WebKit.
   2. Passes in both browsers, and in Linux WebKit in Docker.

### [x] 19.323 e2e: the drag tilt test reads a springing card twice

1. Goal: the test passes at any speed of the machine.
2. Report (the second 0.10.0 release run, 2026-12-29; Linux, WebKit)
   1. `aim.spec.ts` "a dragged card tilts by its motion…": roll 4.1°, wanted over 5°.
   2. The one failure of 504 tests; it passed in the run before.
3. Cause: the test; the card tilted as it should.
   1. The card springs back to flat as soon as it stops.
   2. The test waited for the pitch, then read the roll in a second call.
   3. On a slow machine the roll had sunk under 5° by then.
4. Fix (2026-12-29): the page records the highest pitch and roll, each frame.
5. Places checked: every `expect.poll` in `e2e/` followed by a second read; no other springs back.
6. Checked with a wait of 0.3 s before the read: in WebKit the old test fails, the new one passes.

### [x] 19.324 e2e: tests of short motions fail when a frame comes late

1. Goal: these tests pass at any speed of the machine.
2. Report (agent, 2026-12-29; the whole WebKit suite on Linux in Docker, 3 of 490 failed)
   1. `calm.spec.ts` "with reduced motion every effect…": a tuck took 1447 ms, wanted over 1450.
   2. `stack.spec.ts` "a resolved stack row fades out…" (15.51): no frame showed the row half faded.
   3. The third failure is 19.325.
3. Cause: the tests; the app was right.
   1. An animation counts from its frame's time (`document.timeline`), not from `performance.now()`.
      1. Measured: a frame 60 ms late makes it end 60 ms "early", 120 ms late 120 ms.
   2. The row fades in 0.2 s; one frame later than that skips the whole fade.
      1. Repeated: one planted 260 ms frame fails the same check.
4. Tasks:
   1. Measure an effect from its frame's time.
   2. Play the stack row slowly, and measure again when a frame came late.
   3. Check every other test that compares times or needs a frame mid-motion.
5. Fix (2026-12-29), tests only.
   1. `calm.spec.ts`, `motion.spec.ts`: the start is the frame's time.
   2. `calm.spec.ts`: how long a text can be read counts up to the next frame.
      1. Found on a page made to stutter: a gift read 248 ms, wanted over 300.
   3. `stack.spec.ts`: speed "slow"; a look with a frame over 160 ms late is taken again.
   4. `playback.spec.ts` "a +3¢ counts 1, 2, 3": each step is timed from the change.
      1. From step to step, a first step drawn late left 131 ms, wanted over 150.
6. Places checked: every lower time limit and every half-faded check in `e2e/tests/`.
   1. The big card's popup and the End turn cue: a timer after the start, 100 ms of room.
7. Checked on Linux WebKit with a late frame planted in each test.
   1. All four old tests fail, the new ones pass.

### [ ] 19.325 e2e: a fourth player's Games list came after 5 s, once, WebKit on Linux

1. Goal: find what held the page.
2. Report (agent, 2026-12-29; the same run as 19.324)
   1. `table.spec.ts` "four players sit left, top and right…": no Join for the new game in 5 s.
   2. The page snapshot, taken after, shows the game first in the list, Join on.
   3. That page gave no screenshot; the other three did.
3. Evidence: kept outside the repo (scratchpad `evidence-linux-full`).
4. Cause: not found yet; seen once, near the end of a 1.1 h run on 2 CPUs and 2 GB.
   1. The run had the Mac's limits (5 s); CI's are twice that.

### [x] 19.326 e2e: the lobby test runs out of time when the first-player roll ties

1. Goal: the first-player roll takes no longer when it ties.
2. Report (agent, 2026-12-29; full `mise run e2e` on `f99ec47c`, chromium, 1 failed of 1010)
   1. `lobby.spec.ts` "two apps reach the same lobby…": over 30 s, still in the roll.
   2. Its page read "Tie: roll again", with the last throw's banner on screen.
3. Cause: the test; the game was right.
   1. It throws the dice itself, animated, so each tie adds seconds (as 19.120).
   2. 19.120 turned the animations off in `startGame`, not in `throwFirstRoll`.
   3. The deal is random: the test sends no seed (ADR 032).
4. Tasks:
   1. `throwFirstRoll` turns the animations off itself, for every caller.
   2. The lobby test gets its own fixed deal.
5. Fix (2026-12-29), tests only: both tasks.
6. Places checked: every caller of `throwFirstRoll`: `startGame`, `lobby`, `teams`, `bots`, `memory`.
7. Checked on the failed run's own deal, on a calm machine.
   1. Before: 29.8 s of the 30 s limit. After: 1.8 s, WebKit 2.2 s.

### [x] 19.327 e2e: Back on the Games list is lost just after a save

1. Goal: setup never presses Back while the list above it moves it.
2. Report (the 40.5 subagent, 2026-12-29; `mise run e2e-stress`, WebKit, 1 of 1,740)
   1. `actions.spec.ts` "a full turn with the mouse…": no "Continue a saved game" in 30 s.
   2. The page still showed the Games list; Back had been clicked, with no error.
   3. Evidence: `.cache/e2e-runs/2026-12-29T14-57-42-877Z/` (not in git).
3. Cause: the lost click of 19.280, on another button.
   1. The Games screen shows with the server's `saved` message.
   2. The list with the save comes up to 0.25 s later (`lobbyGap`); it moves Back down by 130 px.
   3. Measured: the saves came 0.08 to 0.23 s after the screen.
   4. A press before it with the release after it did nothing, 5 of 5, both browsers.
4. Tasks:
   1. The click goes to the button, as for Continue and Join.
5. Fix (2026-12-29), tests only: `leaveGames` in `menu.ts`.
6. Places checked: every Back in `e2e/tests/`.
   1. On a list that changes: `saves.ts`, `save`, `start`, `lobby` (four times).
   2. `lobby` "the LAN screen keeps the typed address…" keeps the real click: its list never changes (`onlyGames`).
7. A player can lose the same click in that quarter of a second, or while games open.
   1. Not changed: a second click works. For the owner, with 40.3's question 3.
