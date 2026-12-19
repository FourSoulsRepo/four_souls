# Step 30. Controls tutorial

Goal: a player who knows the rules learns to play them in the app.

Ideas: LR-12; related: LR-03, LR-05 (step 11).

Order: 30.1 to 30.9.

## Owner request (2026-12-19)

1. A tutorial for players who already know Four Souls and its rules.
2. It teaches the app, not the rules: how to control the game.
3. The player knows only the table version.
   1. They do not know where the app does by hand what they did.
   2. They do not know which button does what they did by hand.
4. A set-up game, two players for simplicity.
5. Step by step: from the start of the game to the end of the turn.
6. It shows where to find souls, ¢ and the rest of the state.
7. A roadmap item, split into sub-steps.

## What exists

1. Main menu: Play opens LAN, Online and a greyed "Learn to play" (`menu.learn`).
2. Solo play: the app's own server, bots on free seats (UC-47, ADR 033).
3. Fixed deals: test seeds only, never on the app's own host (ADR 032).
4. Situation files build a game state from JSON (ADR 034).
   1. Characters, hands, items, deck tops, forced dice, counters.
5. Saves: an unfinished game loads into a lobby (6.11).
6. Window layers: one ordered list (ADR 015, `layers.css`).
7. Named store waits for e2e: `e2e/tests/turn.ts`.
8. Step 11 plans rules lessons (11.6) and practice games (11.5).
   1. This step is not them: it teaches controls, not rules.

## Rules for this step

1. Branch: `step-30-controls-tutorial`, from `main`.
2. Design: the ADR from 30.1.
3. Sub-steps run in fresh subagents, one at a time (CLAUDE.md 5.21).
   1. 30.1 is written in the main conversation (CLAUDE.md 5.21.2).
4. The player already knows the rules.
   1. Texts name the table action, then the app's control.
   2. Never explain a rule; link the rules page at most.
5. Every tutorial text in English and Russian; `make i18n`.
6. A UI sub-step's report links its screenshots (`make screenshots`).
7. Gates: `make lint test`; client sub-steps also `make frontend e2e`.
8. Every build and test also passes without the private images (CLAUDE.md 6).
   1. Without them the tutorial shows text cards and still works.
9. Animations: `anim:` tags and `Animations.md` rows (CLAUDE.md 5.18).
10. New windows: rows in `Layers.md`, tests in `layers.spec.ts` (CLAUDE.md 5.20).

## Owner answers (2026-12-19)

1. The tutorial covers the player's first turn only.
   1. It ends when the player ends that turn.
   2. The opponent's turn is not shown.
2. Characters: Isaac for the player, Eve for the opponent.
   1. 30.1 picks the other cards so one turn shows every control.
   2. Needs: a loot card, a ↷ item, a shop buy, an attack and a kill.
   3. A kill that gives a soul, so the souls crystal fills.
3. The player never leaves the script.
   1. Only the asked action is allowed; other controls are dimmed.
   2. Free play is what a regular game is for.
   3. "Skip tutorial" and "Exit" stay available on every step.
4. A tutorial game makes no match record.
5. Client only: the app's own server; never a dedicated server.
6. Offered on the first start; always under "Learn to play".
   1. "Learn to play" lists tutorials; this one is the first.
   2. Later tutorials teach the rules to new players (11.6).
   3. For now the app assumes players who know the rules.
7. Eve answers once, with her ↷ and Butter Bean! (owner, 2026-12-19).
   1. It cancels the player's first loot card.
   2. So the player's second loot play is needed, not only shown.

## Script (30.1)

The design is ADR 043; tables "At the table" and "Where the state is" there.

1. Setup
   1. Base Game V2; Isaac (seat 0, the player), Eve (seat 1, `script` bot).
   2. No bonus souls, rooms, giving ¢, rollback, timer, record.
2. Deck tops (`Setup.Tops`), top first
   1. Treasure: `breakfast`, `synthoil`, then `dinner` (shop refill).
   2. Monster: `little_horn`, `pooter`, then `fly` (slot refill).
   3. Loot, in the order 30.2 needs for this deal:
      1. Isaac's hand: `a_nickel`, `a_dime`, `two_cents`.
      2. Eve's hand: `butter_bean` and two coin cards.
      3. Isaac's loot-step card: `a_penny`.
      4. Little Horn's 2 loot: `three_cents`, `four_cents`.
3. Dice (`Setup.Rolls`), in order
   1. First-player roll: Isaac 6, Eve 1.
   2. Attack on Little Horn: 6 (hit), 2 (miss), reroll 6 (hit, kill).
4. Why these cards
   1. Little Horn: a boss with a soul, 2 HP, DC 6, no text.
   2. A miss of 2 lets The D6 show a response to a roll.
   3. Butter Bean! cancels A Nickel!: Isaac keeps 3¢, short of 10¢.
   4. Isaac's ↷ gives a second loot play: A Dime!!, 13¢, then 3¢ after the buy.
   5. Breakfast: +1 HP, so HP changes on the character.
   6. Isaac's loot is coin cards only: he picks no targets.
   7. Eve's ↷ shows that others play on your turn too.
5. Steps (A: text with Next; B: an action ends it)
   1. A. What the tutorial is; Skip and Exit.
   2. A. The table at a glance: you, Eve, the board.
   3. A. The app dealt characters and starting items: Isaac and The D6.
   4. B. First-player roll: Throw (Space); Eve throws by herself.
   5. A. Turn start: the app recharged items and drew your loot.
   6. A. Your HP and ATK on the character.
   7. A. Your ¢.
   8. A. Your souls crystals: empty; 4 win.
   9. A. Your hand; your items row.
   10. A. "Left this turn": loot plays, buys, attacks.
   11. A. Eve's area: her ¢, hand count, souls.
   12. A. Shop, monsters, decks and discards.
   13. A. Stack panel; history strip; game menu.
   14. B. Hover Little Horn: the card zoom.
   15. B. Play A Nickel! by click or drag; it goes on the stack.
   16. B. Pass (Space); "Waiting for" Eve.
   17. B. Eve answers: her ↷ goes on the stack above A Nickel!; Pass.
   18. B. Eve plays Butter Bean! on A Nickel!; Pass; it is cancelled; still 3¢.
   19. A. The stack and history show what Eve did.
   20. A. A Dime!! is refused: the reason says no loot play is left.
   21. B. Click Isaac: his ↷ adds a loot play; Pass to resolve.
   22. B. Play A Dime!!, then Pass; 13¢.
   23. B. Buy, pick Breakfast, Pass; 3¢; HP 3 on Isaac.
   24. B. Attack, aim at Little Horn.
   25. B. Throw: 6; Pass; a hit; damage shows on Little Horn.
   26. B. Throw: 2, a miss; before it resolves, click The D6.
   27. B. Aim at the roll on the stack; Pass; the reroll is 6.
   28. B. Pass; Little Horn dies; the soul and 2 loot come by themselves.
   29. B. Hover your souls crystal: Little Horn shows.
   30. A. On others' turns: Pass, or Wait for my turn.
   31. B. End turn (E); The D6 recharges at the end of the turn.
   32. A. Done: what was shown; back to the menu.

---

### [x] 30.1 Study and ADR

1. Goal: the design written (main conversation, CLAUDE.md 5.21.2).
2. Tasks:
   1. A table: what a table player does by hand, and the app's way.
      1. E.g. shuffle, deal, recharge, count ¢, track HP: the app does it.
      2. E.g. "no response", roll a die, tap an item: the control to use.
   2. A map of the table: each place the state shows, and its element.
      1. Souls, ¢, HP and ATK, hand, items, curses, effects.
      2. Shop, monsters, decks and discards, rooms if any.
      3. Stack panel, history strip, turn actions, End turn, game menu.
      4. Card zoom, the "why not" reason, the response timer.
   3. The script: the deal, the forced dice, the steps in order.
   4. The script follows the owner answers above.
   5. ADR options for the fixed start:
      1. A built-in situation file as the start state (ADR 034).
      2. A built-in save (6.11).
      3. A fixed seed for the tutorial game only (ADR 032 forbids it for clients).
   6. ADR options for the opponent: a scripted bot seat, or a bot (ADR 033).
   7. ADR options for the guide: spotlight overlay, side panel, or both.
3. Done when:
   1. The ADR Accepted with its `INDEX.md` row.
   2. The script in this file, as the list in 30.5 to 30.7 uses it.
4. Result (2026-12-19)
   1. ADR 043 Accepted, with its `INDEX.md` row.
   2. Start: a real game start with `Setup.Tops` and `Setup.Rolls`.
   3. Opponent: bot level `script`; it only throws and passes.
   4. Guide: spotlight and bubble on `data-tour` ids; layer `tutorial`.
   5. Server: a loopback tutorial server from `bindings/host`.
   6. Script: section "Script (30.1)" above; steps 1–32.

### [ ] 30.2 Tutorial game on the server

1. Goal: the app starts a two-player tutorial game from a fixed start.
2. Tasks:
   1. The start state from the ADR's chosen source.
   2. Isaac and Eve; fixed hands, deck tops and dice for the whole script.
   3. The opponent seat plays the script (ADR from 30.1).
   4. Only the app's own server starts one; a dedicated server refuses.
   5. No match record (owner's answer 4).
   6. A binding to start it; the bridge exposes it (`frontend/src/bridge/`).
   7. Engine: `Setup.Tops` and `Setup.Rolls` (ADR 043, Decision 3).
      1. `Clone` and `CloneRules` copy what they need.
      2. `ForceRolls` doc: tutorials use it too.
   8. Bot level `script` (ADR 043, Decision 4); ADR 033 names it.
      1. Its one move: Eve's ↷, then Butter Bean! on Isaac's first loot card.
   9. `internal/tutorial/controls.go`: the setup of "Script (30.1)".
   10. Server: `Config.Tutorials`, create option `tutorial` (ADR 043, Decision 1).
   11. Wiki: `Server.md`, `Bots.md`, `Rules-engine.md`.
3. Done when:
   1. Go test: the tutorial game plays the whole script to its end.
   2. The same script gives the same state on every run.
   3. A dedicated server refuses a tutorial create.

### [ ] 30.3 Guide on the table

1. Goal: the client shows tutorial steps over the real table.
2. Tasks:
   1. A step list: text, the element to point at, the state that ends it.
   2. Elements named by a stable attribute, e.g. `data-tour="souls"`.
   3. A spotlight or panel as the ADR says; a "Next" for text-only steps.
   4. A step that asks for an action ends when the store shows its result.
   5. Controls outside the step are dimmed and refuse input (owner's answer 3).
   6. "Skip tutorial" and "Exit" on every step.
   7. A new layer in `layers.css`; row in `Layers.md`.
3. Done when:
   1. Vitest: steps advance on the right store states only.
   2. e2e: a test script of three steps runs on the fake table.

### [ ] 30.4 Main menu entry

1. Goal: "Learn to play" lists tutorials; the first start offers this one.
2. Tasks:
   1. The greyed button becomes active; the "Soon" tag goes.
   2. It opens a list of tutorials; for now one entry.
      1. E.g. "Controls: for players who know the rules".
      2. Room for later rules tutorials (11.6).
   3. The entry starts the game of 30.2 and opens the table with the guide.
   4. Leaving returns to the main menu; nothing is left running.
   5. First start: the app offers the tutorial once; "Not now" closes it.
      1. The answer is kept in the settings; it never asks again.
3. Done when:
   1. e2e: the entry opens the tutorial table; Exit returns to the menu.
   2. e2e: the first start offers it; a second start does not.

### [ ] 30.5 Table tour and the start of the game

1. Goal: the player finds the state and sees what the app did for them.
2. Tasks:
   1. Tour steps: each place from the 30.1 map, one step each.
   2. Souls: the crystals, and hovering one shows the soul card.
   3. ¢, HP and ATK, loot in hand, the opponent's hand count.
   4. The first-player roll on the table.
   5. The start of the turn: recharge and loot draw done by the app.
   6. Where the history shows what happened.
3. Done when:
   1. e2e: the tour steps run to the first action step.
   2. Screenshots: two tour steps, English and Russian.

### [ ] 30.6 The player's turn

1. Goal: the player does every main action of a turn in the app.
2. Tasks:
   1. Play a loot card; see it on the stack, then resolve.
   2. Use a ↷ item; see it turn.
   3. Buy from the shop: the Buy action, the pick, the paid ¢.
   4. Attack: the Attack action, aim at a monster, roll the die.
   5. Combat rounds until the kill; the reward and the soul.
   6. The souls crystal fills; point at it again.
   7. Card zoom and the "why not" reason, once each.
3. Done when:
   1. e2e: every action step done by the guide's asked control.
   2. Screenshots: aim, dice roll, the soul gained.

### [ ] 30.7 Priority and the end of the turn

1. Goal: the player passes priority and ends the turn.
2. Tasks:
   1. Priority in the player's own turn: when the app waits for them.
   2. Pass and Skip all, where a stack item waits; the response timer.
   3. End turn: the button, and what the app does at the end.
   4. The tutorial ends there; the opponent's turn is not shown (owner's answer 1).
   5. The last step: a short list of what was shown; back to the menu.
3. Done when:
   1. e2e: the whole tutorial from the menu to its last step.

### [ ] 30.8 Docs

1. Goal: the tutorial documented for players and developers.
2. Tasks:
   1. Use case "Play the controls tutorial"; row in `docs/use-cases/INDEX.md`.
   2. Wiki player page; rows in `Home.md` and `_Sidebar.md` (players group).
   3. Wiki `Client.md`: the guide, the step list, how to add a step.
   4. `docs/ideas.md`: LR-12 marked done.
   5. CHANGELOG line under Unreleased.
3. Done when:
   1. Docs match the app (18.3).

### [ ] 30.9 Check with a table player

1. Goal: the tutorial works for its real audience.
2. Tasks:
   1. The owner, or a player who knows only the table game, plays it.
   2. Their notes become items here or in `19-bugs.md`.
3. Done when:
   1. Stop for the owner's review of the step.
