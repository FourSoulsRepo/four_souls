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

1. The tutorial covers the player's first turn and the start of Judas's.
   1. Changed (owner, 2026-12-19): first turn only at first; see answer 7.
   2. It ends when the player's Butter Bean! cancels Judas's loot card.
2. Characters: Isaac for the player, Judas for the opponent.
   1. 30.1 picks the other cards so one turn shows every control.
   2. Needs: a loot card, a ↷ item, a shop buy, an attack and a kill.
   3. A kill that gives a soul, so the souls crystal fills.
   4. Judas, not Eve (owner, 2026-12-21): Eve's The Curse discards a random card.
      1. Judas's Book of Belial is a ↷ the `script` bot never uses.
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
7. The scenario (owner, 2026-12-19):
   1. The player plays A Dime!!.
   2. The player buys an item from the shop.
   3. The player kills the boss and gains its soul.
   4. The player ends the turn.
   5. Judas plays a loot card.
   6. The player plays Butter Bean! in response and cancels it.
   7. The player plays Butter Bean!, not the bot: to learn how.

## Script (30.1)

The design is ADR 043; tables "At the table" and "Where the state is" there.

1. Setup
   1. Base Game V2; Isaac (seat 0, the player), Judas (seat 1, `script` bot).
   2. No bonus souls, rooms, giving ¢, rollback, timer, record.
2. Deck tops (`Setup.Tops`), top first
   1. Treasure: `breakfast`, `synthoil`, then `dinner` (shop refill).
   2. Monster: `little_horn`, `pooter`, then `fly` (slot refill).
   3. Loot, in the order 30.2 needs for this deal:
      1. Isaac's hand: `a_dime`, `butter_bean`, `two_cents`.
      2. Judas's hand: `bomb` and two coin cards.
      3. Isaac's loot-step card: `a_penny`.
      4. Little Horn's 2 loot: `three_cents`, `four_cents`.
      5. Judas's loot-step card: a coin card.
3. Dice (`Setup.Rolls`), in order
   1. First-player roll: Isaac 1, Judas 6; the lowest goes first (R-SETUP-11; 30.2).
   2. Attack on Little Horn: 6 (hit), 6 (hit, kill).
4. Judas's one move (the `script` bot)
   1. In her action phase she plays Bomb! on Isaac.
   2. Everything else: she passes.
5. Why these cards
   1. A Dime!!: 3 + 10 = 13¢, enough for the buy; 3¢ after it.
   2. Breakfast: +1 HP, so HP changes on the character.
   3. Little Horn: a boss with a soul, 2 HP, DC 6, no text.
   4. Bomb! on Isaac: a reason to cancel it.
   5. On Judas's turn Isaac has no loot play (R-TURN-05, R-CARD-08).
      1. Isaac's ↷ gives one on any player's turn.
      2. So the player learns to use the character too.
   6. Isaac's coin cards pick no targets; Butter Bean! targets Bomb!.
6. Steps (A: text with Next; B: an action ends it)
   1. A. What the tutorial is; Skip and Exit.
   2. A. The table at a glance: you, Judas, the board.
   3. A. The app dealt characters and starting items: Isaac and The D6.
   4. B. First-player roll: Throw (Space); Judas throws by herself.
   5. B. Turn start: the app recharges and draws; Pass (Space) to the action phase (30.5).
   6. A. Your HP and ATK on the character.
   7. A. Your ¢.
   8. A. Your souls crystals: empty; 4 win.
   9. A. Your hand; your items row.
   10. A. "Left this turn": loot plays, buys, attacks.
   11. A. Judas's area: her ¢, hand count, souls.
   12. A. Shop, monsters, decks and discards.
   13. A. Stack panel; history strip; game menu.
   14. B. Hover Little Horn: the card zoom.
   15. B. Play A Dime!! by click or drag; it goes on the stack.
   16. B. Pass (Space); "Waiting for" Judas; it resolves; 13¢.
   17. A. 2 Cents! is refused: the reason says no loot play is left.
   18. B. Buy, pick Breakfast, Pass; 3¢; HP 3 on Isaac.
   19. B. Attack, aim at Little Horn.
   20. B. Throw: 6; Pass; a hit; damage shows on Little Horn.
   21. B. Throw: 6; Pass; Little Horn dies.
   22. A. The soul and 2 loot came by themselves; the slot refilled.
   23. B. Hover your souls crystal: Little Horn shows.
   24. B. End turn (E).
   25. A. Judas's turn: the app does her turn start; the turn badge moves.
   26. B. Judas plays Bomb! on you; it waits on the stack for your answer.
   27. A. You have no loot play on her turn; Isaac's ↷ gives one.
   28. B. Click Isaac; his ↷ goes on the stack; Pass; it resolves.
   29. B. Play Butter Bean!, aim at Bomb! on the stack.
   30. B. Pass; Bomb! is cancelled; your HP stays 3.
   31. A. On others' turns: Pass, or Wait for my turn.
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

### [x] 30.2 Tutorial game on the server

1. Goal: the app starts a two-player tutorial game from a fixed start.
2. Tasks:
   1. The start state from the ADR's chosen source.
   2. Isaac and Judas; fixed hands, deck tops and dice for the whole script.
   3. The opponent seat plays the script (ADR from 30.1).
   4. Only the app's own server starts one; a dedicated server refuses.
   5. No match record (owner's answer 4).
   6. A binding to start it; the bridge exposes it (`frontend/src/bridge/`).
   7. Engine: `Setup.Tops` and `Setup.Rolls` (ADR 043, Decision 3).
      1. `Clone` and `CloneRules` copy what they need.
      2. `ForceRolls` doc: tutorials use it too.
   8. Bot level `script` (ADR 043, Decision 4); ADR 033 names it.
      1. Its one move: Bomb! on Isaac in Judas's first action phase.
   9. `internal/tutorial/controls.go`: the setup of "Script (30.1)".
   10. Server: `Config.Tutorials`, create option `tutorial` (ADR 043, Decision 1).
   11. Wiki: `Server.md`, `Bots.md`, `Rules-engine.md`.
3. Done when:
   1. Go test: the tutorial game plays the whole script to its end.
   2. The same script gives the same state on every run.
   3. A dedicated server refuses a tutorial create.
4. Result (2026-12-21)
   1. Engine 0.5.15: `Setup.Tops` and `Setup.Rolls` (`topDecks`, shared with situations).
      1. Tops go on after the shuffle; a copy in the deck moves up.
      2. The first-player roll takes forced rolls too (`throwFirst` uses `d6`).
      3. `Clone` still leaves forced rolls out; the real game keeps them.
   2. Bot level `script` (`bot.Scripted`); `Input.Script` holds the tutorial's moves.
   3. `internal/tutorial`: `Find`, `Tutorial.Setup`; `controls.go` is the script.
   4. Deal order found in `NewGame`:
      1. Shop, then monster slots fill from the tops, slot 0 first.
      2. Loot: seat 0 draws 3, then seat 1 (R-SETUP-10).
      3. First-player roll: seat order; the lowest goes first.
   5. So the script's dice 6 and 1 became Isaac 1, Judas 6 (Script 3.1).
   6. Loot tops: Isaac `a_dime butter_bean two_cents`, Judas `bomb two_cents a_penny`.
      1. Then `a_penny`, `three_cents four_cents`, `a_nickel`.
   7. Judas's Book of Belial asks for a deck at her turn start.
      1. The bot answers option 0: the treasure deck's top goes to discard.
      2. That card is random: the seed orders the decks below the tops.
   8. Server: `Config.Tutorials`, create option `tutorial`, errors `tutorials_off`, `no_tutorial`.
      1. The game starts at once; no record, no save, no rollback, no timer.
   9. `bindings/host`: `StartTutorial`, `StopTutorial`; bridge `startTutorialServer`.
   10. Tests: `internal/tutorial` plays the script; server and host tests.

### [x] 30.3 Guide on the table

1. Goal: the client shows tutorial steps over the real table.
2. Tasks:
   1. A step list: text, the element to point at, the state that ends it.
   2. Elements named by a stable attribute, e.g. `data-tour="souls"`.
   3. A spotlight or panel as the ADR says; a "Next" for text-only steps.
   4. A step that asks for an action ends when the store shows its result.
   5. Controls outside the step are dimmed and refuse input (owner's answer 3).
   6. "Skip tutorial" and "Exit" on every step.
   7. A new layer in `layers.css`; row in `Layers.md`.
   8. The `script` bot shows as "Bot 1 (Tutorial)", not "script" (30.2).
      1. A level name in `botLevelName` (`frontend/src/lobby.ts`); English and Russian.
3. Done when:
   1. Vitest: steps advance on the right store states only.
   2. e2e: a test script of three steps runs on the fake table.
4. Result (2026-12-21)
   1. `frontend/src/tutorial/`: `guide.ts` (step format, runner), `checks.ts`, `spotlight.ts`.
      1. A step: `id`, `text`, `target`, `also`, `keys`, `done`.
      2. `done` is a store check, as the e2e waits; none: "Next".
      3. A list ends with a text step (`problems`).
   2. Store: `guide`, `startGuide`, `guideNext`, `guideSkip`, `guideExit`.
      1. Every new state on screen checks the step.
   3. `components/Guide.tsx`: dim, ring, bubble; layer `tutorial` (75).
      1. Above the throw, menus and choices; under a dragged card and the overlays.
   4. Input
      1. A transparent catch layer takes the pointer outside the holes.
      2. Holes are a `clip-path`; a text step's hole takes no input.
      3. `setKeyGate` plus a capturing listener: only the step's keys.
   5. "Skip tutorial" goes to the last step; "Exit" leaves for the menu.
   6. `data-tour` ids: wiki `Client.md`, "Tour ids".
   7. The `script` bot: "Bot 1 (Tutorial)" (`bot.level.script`).
   8. Tests: Vitest for the runner, checks, spotlight and store.
      1. e2e `tutorial.spec.ts`: the dev-only `testGuide` on a real game.
      2. `layers.spec.ts`: the throw under the dim; zoom and End turn question above.
   9. Found: an end-of-turn trigger asks the player for a Pass.
      1. So an End turn step lists `pass` in `also` and Space in `keys`.
   10. Owner review (2026-12-21)
      1. Skip goes to the last step; Exit leaves the game: kept.
      2. Bot names stay untranslated in Russian.
      3. Bubble buttons: the game's cut-out buttons; Next is gold.
      4. The dim is 85%, not 70%.
      5. A dragged card may drop anywhere on the board: kept.

### [x] 30.4 Main menu entry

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
4. Result (2026-12-21)
   1. Learn to play opens `LearnScreen` (screen `learn`); the "Soon" tag is gone.
      1. One line per entry of `src/tutorial/tutorials.ts`; for now `controls`.
      2. Back and Esc go to the menu.
   2. Store: `tutorial`, `startTutorial`, `tutorialOffered`.
      1. Start: tutorial server, connect with no saved seat, `create` with `options.tutorial`.
      2. Then the guide's steps; no rejoin seat is kept (`keepSeat`).
   3. Leaving: `quit` also stops the tutorial server.
      1. Exit, Finish on the last step, the game menu's Leave, a game-ending notice.
   4. Step list `src/tutorial/controls.ts`: one welcome step until 30.5.
   5. First start: after the nickname, `WelcomeScreen` offers it once.
      1. "Start the tutorial" or "Not now"; either sets `tutorial_offered`.
      2. Go `settings.TutorialOffered`.
   6. e2e: `cmd/server -test_tutorials` (flag or ENV only), as `-test_seeds`.
      1. The fake `StartTutorial` points at the test server; `fakeTutorial` shows it runs.
      2. ADR 043 items 1.10 and 6.5–6.6 appended.
   7. Use case UC-55 "Play the controls tutorial", In progress until 30.8.
      1. UC-01 11b: Learn to play opens the list.
   8. Tests: Vitest store (leave stops the server, offer kept); `learn.spec.ts`.
   9. Owner review (2026-12-21)
      1. No `tutorial_offered` in the settings: the offer shows on start.
      2. Also for a player with a nickname from an older app; no nickname asked then.
      3. Finish ends the tutorial; the test flag; the offer as a view: kept.

### [x] 30.5 Table tour and the start of the game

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
4. Result (2026-12-21)
   1. `src/tutorial/controls.ts`: 17 steps, Script 1 – 13 and the last step.
      1. welcome, table, deal, throw, turn-start.
      2. stats, coins, souls, hand, items, left, opponent, board.
      3. stack, history, menu, done.
      4. Script 9 became two steps: hand, items; the bubble hid the items row.
      5. Script 14 (hover Little Horn) goes to 30.6 with the zoom.
   2. Found: the turn start asks the active player for a Pass twice.
      1. The start step and the loot step; the engine asks Isaac first.
      2. So Script 5 is an action step: Pass (Space) until `turnFree`.
      3. The throw step ends on turn 1; both throws take about 5 s.
   3. Texts name a control by its own key: `{pass}` is `t('stack.pass')`.
      1. Russian has no line for Pass, Throw, Buy yet: the screen and text say "Pass".
   4. The bubble keeps clear of the step's other holes (`bubbleAt`, ADR 043 5.12).
   5. Judas is "he" in the texts: the character is male; Script says "she".
   6. The history strip lists resolved cards, buys and kills, not the roll.
      1. The text says what fills it; no tile exists at this point.
   7. No new `data-tour` ids; wiki `Client.md` "The controls tutorial".
   8. Tests: Vitest `controls.test.ts`, `spotlight.test.ts`; e2e `controls.spec.ts`.
      1. `learn.spec.ts`: the welcome text has values; Skip, then Finish.
   9. Use case UC-55: the steps under 7; 7d.
   10. Owner review (2026-12-21)
      1. The bot's seat shows as "Judas" ("Иуда"), not "Bot 1 (Tutorial)".
      2. English control names in Russian texts: kept until those lines are translated.
      3. The Pass step as an action; the generic last step until 30.7: kept.

### [x] 30.6 The player's turn

1. Goal: the player does every main action of a turn in the app.
2. Tasks:
   1. Play a loot card; see it on the stack, then resolve.
   2. Isaac's ↷ comes in 30.7, on Judas's turn.
   3. Buy from the shop: the Buy action, the pick, the paid ¢.
   4. Attack: the Attack action, aim at a monster, roll the die.
   5. Combat rounds until the kill; the reward and the soul.
   6. The souls crystal fills; point at it again.
   7. Card zoom and the "why not" reason, once each.
3. Done when:
   1. e2e: every action step done by the guide's asked control.
   2. Screenshots: aim, dice roll, the soul gained.
4. Result (2026-12-21)
   1. `src/tutorial/controls.ts`: 31 steps; Script 14 – 23 before the last step.
      1. zoom, play, resolve, refused, why.
      2. buy, pick, bought, attack, aim, roll, kill, soul, soul-zoom.
      3. Script 17 became two steps: refused (click 2 Cents!) and why (text).
      4. Script 18 became three: buy, pick, bought (text: 3¢, HP 3).
      5. Script 19 became two: attack, aim.
   2. Found: priority passes after the Buy and the Attack (R-SHOP-02, R-ATK-02).
      1. So buy and attack also let Pass (Space) through; they end on the pick.
   3. Found: each attack roll asks for three Passes: the roll, the damage, the window after.
      1. roll ends when the next attack roll waits and Little Horn has 1 damage.
      2. kill ends in the open action phase with 1 soul.
   4. Found: a step that ended on a zoom closed it at once.
      1. The next step's dim covers the card; the zoom ends on that pointer-over.
      2. So a hover step ends when its zoom closes again (`zoomSeen`).
      3. The text says "then move the pointer off it" (ADR 043 5.14).
      4. A zoom open when the step began does not count.
   5. Only a click asks the server why a card is refused (15.29).
      1. So refused is an action; why quotes `refuse.no_loot_plays`.
   6. Checks: `owns`, `damaged`, `zoomSeen`, `toldWhy`, `attackRoll`.
      1. `Seen`: own items, monster damage, the zoom, cards zoomed this step, reasons.
      2. Store: `guideLooked`; a zoom or a reason also checks the step.
   7. play cuts out the board too: a held card is played anywhere on it.
      1. End turn sits on the board and stays usable then.
   8. The last step's text: the table and the main actions of the turn; 30.7 rewrites it.
   9. No new `data-tour` ids: `card-<ref>` covers the cards; wiki `Client.md`.
   10. Tests: Vitest `checks.test.ts`, `controls.test.ts`, `store.test.ts`; e2e `controls.spec.ts`.
      1. Values from the script and card text: 13¢, 3¢, HP 3, 1 damage, 1 soul, 5 cards, Fly.
   11. Open for the owner
      1. The board lit on play lets End turn through (7.1); its question still asks.
      2. The refused reason shows in English in Russian, as Pass (30.5 review 2).
   12. Owner review (2026-12-22)
      1. The play step lights A Dime!! and the board; End turn and Pass are blocked.
         1. A new step field `block` (ADR 043 5.15).
      2. The refused step ends when 2 Cents!'s zoom closes, so the "why" bubble shows clear.
      3. The reason in English in Russian, and the hover wording: kept.

### [x] 30.7 End of the turn and a response

1. Goal: the player ends the turn and answers Judas with Butter Bean!.
2. Tasks:
   1. End turn: the button and its hotkey.
   2. Judas's turn start, done by the app; the turn badge.
   3. Judas's Bomb! on the stack; "Waiting for" names the player.
   4. Isaac's ↷ for a loot play on her turn.
   5. Butter Bean! aimed at Bomb! on the stack; Pass; cancelled.
   6. Pass and Wait for my turn, as text.
   7. The last step: what was shown; back to the menu; the server stops.
3. Done when:
   1. e2e: the whole tutorial from the menu to its last step.
4. Result (2026-12-22)
   1. `src/tutorial/controls.ts`: 41 steps; Script 24 – 32 before and as the last step.
      1. end-turn, their-turn, bomb, pass-wait, no-loot.
      2. tap, tap-resolve, bean, cancel, cancelled, done.
      3. Script 25 and 26 became their-turn (an action) and bomb (text).
      4. Script 28 became two: tap (Isaac, then Use) and tap-resolve (Pass).
      5. Script 30 became two: cancel (Pass) and cancelled (text: HP 3).
   2. Script 31 (Pass, Wait for my turn) moved before Script 27: pass-wait.
      1. The button shows only on another's turn, before it ends (`waitTurn`, N-16).
      2. Judas ends his turn as soon as Bomb! is cancelled; the button is gone then.
      3. While Bomb! waits for Isaac, the game stands still and the button shows.
   3. Found: a click on Isaac opens his action menu (Use, Cancel) under the dim.
      1. So tap cuts out `action-menu` too (ADR 043 5.16).
   4. Found: Judas's Bomb! shows large in the middle for about 3 s (20.9).
      1. It covers the middle over the dim; the e2e shot waits for it to go.
   5. tap and bean let no Pass through: it would let Bomb! resolve (ADR 043 5.17).
      1. bean lights the stack panel for the aim, so Pass is in `block`.
   6. Checks: their-turn ends on Bomb! and Isaac asked; tap-resolve on `may(playLoot)`.
      1. cancel ends when neither Bomb! nor Butter Bean! is on the stack.
   7. The last step: what was shown; Finish goes to the menu; the server stops.
   8. New `data-tour` ids: `wait-turn`, `played`, `action-menu`; wiki `Client.md`.
   9. Tests: Vitest `controls.test.ts`; e2e `controls.spec.ts` from the menu to Finish.
      1. Values from the script, card text and rules: turn 2, Bomb! only, Isaac spent (R-ABIL-10), HP 3.
   10. Use case UC-55: steps 7.12 – 7.18.
   11. Open for the owner
      1. Script 31 before the answer, not after it (item 2).
      2. Use (`actions.use`) and Wait for my turn show in English in Russian, as Pass.
   12. Owner review (2026-12-22)
      1. Script 31 before the answer: the owner had no view; kept, for the reason in item 2.
      2. A Russian line holds Russian only; no English words mixed in.
         1. The 13 table lines the texts quote got Russian lines: Pass, Throw, Use, End turn and the rest.
         2. So the buttons on screen read the same as the texts.
         3. Allowed Latin: "Four Souls", hotkey letters like (E), and "D6", the card's Russian name.
         4. Vitest `controls.test.ts` checks every step's Russian text.
      3. This replaces 30.5 review 10.2 and 30.6 review 12.3: no English in Russian texts.
   13. Found by the Russian run (2026-12-22)
      1. The longer Russian bubble covered Isaac's Use menu; the run stopped there.
      2. Cause: Isaac's hole and the menu's merge into one wider box.
      3. Each side was placed next to Isaac alone, so every side touched that box.
      4. Fix in `bubbleAt`: sides stand around the target and every hole it touches.
      5. With no clear side, the one that covers the least wins.
      6. Vitest `spotlight.test.ts` has the 1024 × 768 case from the run.

### [x] 30.8 Docs

1. Goal: the tutorial documented for players and developers.
2. Tasks:
   1. Use case "Play the controls tutorial"; row in `docs/use-cases/INDEX.md`.
   2. Wiki player page; rows in `Home.md` and `_Sidebar.md` (players group).
   3. Wiki `Client.md`: the guide, the step list, how to add a step.
   4. `docs/ideas.md`: LR-12 marked done.
   5. CHANGELOG line under Unreleased.
3. Done when:
   1. Docs match the app (18.3).
4. Result (2026-12-22)
   1. UC-55 Implemented, and its `INDEX.md` row.
      1. 7.19: "Step N of 41"; 4b: a failed start from the offer; 7e: the server ends the game.
   2. Wiki `Controls-tutorial.md` (players group), in `Home.md` and `_Sidebar.md`.
      1. Its image `screen-tutorial-play.png`: with card images, as `Screenshots.md` asks.
   3. Wiki `Client.md`: `block` in the step format.
      1. The bubble placement as `bubbleAt` is now (30.7): around touched holes, least cover.
      2. Tour ids, checks and "Adding a step" matched the code.
   4. `docs/ideas.md`: LR-12 done in step 30.
   5. CHANGELOG: one line under Unreleased.
   6. The image is listed in `Screenshots.md`.
   7. Owner (2026-12-22): the wiki image shows card images, not text cards.
      1. The fake's test cards drew Isaac and A Dime!! without art.
      2. New fake flag `?realcards` leaves them out; `controls.spec.ts` uses it.
      3. The image was taken again: every card shows its art.

### [x] 30.9 Check with a table player

1. Goal: the tutorial works for its real audience.
2. Tasks:
   1. The owner, or a player who knows only the table game, plays it.
   2. Their notes become items here or in `19-bugs.md`.
3. Done when:
   1. Stop for the owner's review of the step.
4. Owner's play-through (2026-12-22): notes, each to fix.
   1. Step 4 (Throw): the owner pressed Exit instead of Throw; the bubble's buttons mislead.
   2. Step 4: the bubble stays up while the dice roll; it misleads.
   3. Skip tutorial and Exit: not in every bubble; somewhere in a corner.
   4. Step 11 (what is left): the "Loot 1" badge has no outline; it looks hidden.
   5. Step 13 (board): the ring is on the shop, but the text starts with the monsters.
   6. After Use on Isaac, steps go on by themselves before step 38; no time to read.
   7. After Butter Bean! is played, steps go on by themselves too.
5. Plan for the notes (main agent, 2026-12-22)
   1. Notes 1 and 3: Skip tutorial and Exit leave the bubble.
      1. They stand in a small bar in a screen corner, on every step.
      2. The corner must not cover a control a step lights; check every step's screenshot.
      3. The bubble keeps only Next, or Finish on the last step.
   2. Note 2: the bubble hides while a die rolls on the table; it comes back after.
      1. Every step, not only step 4: the attack rolls too.
   3. Note 4: step 11 rings the "Loot N" badge as well as Buy and Attack.
      1. Find why `loot-left` in `also` gave it no visible cut-out; fix that.
   4. Note 5: the ring and the text name the same places, in the same order.
      1. E.g. three short steps: monsters, shop, decks; or one ring around all three.
      2. Pick one; note it in the Result.
   5. Notes 6 and 7: no step may go by before the player could read it.
      1. Find why steps 37 and 39 end with no Pass: who passes, and why.
      2. A step whose end comes without the player's action shows its text anyway.
      3. It then waits for Next, or it becomes a text step about what the app did.
      4. Check every action step for the same: a state the bot or the app reaches alone.
   6. Retake the screenshots of every changed step, English and Russian.
   7. The owner plays it again after the fixes.
6. Result (2026-12-22)
   1. Notes 1 and 3: Skip tutorial and Exit stand in a corner bar.
      1. Top-left, on every step; the bubble keeps only Next or Finish.
      2. An action step's bubble has no button now.
      3. Every step's shot checked: no lit control in that corner.
      4. The opponent step lights Judas's whole area; the bar is on its empty end.
      5. Layer: inside `tutorial`; its `Layers.md` row; the bubble avoids the bar.
   2. Note 2: the bubble hides while a die's effect plays.
      1. `store.playing` of kind `dice`: a throw or a changed roll.
      2. Every step: the first-player roll and both attack rolls.
   3. Note 4, cause: the ring went only around the step's target.
      1. `loot-left` in `also` got a hole, but no ring.
      2. Its hole touched the turn actions' hole; both merged into one box.
      3. Fix: a new step field `ring`; the ring goes around both.
   4. Note 5: three steps, monsters, shop, decks (the choice).
      1. One place a step, as the rest of the tour; the text names it.
      2. The list has 43 steps now; tap-resolve is 39, cancel 41.
   5. Notes 6 and 7, cause: the server's automatic pass (N-05, `autoIntent`).
      1. While Isaac's ↷ or Butter Bean! waits, Isaac can do nothing else.
      2. No loot play yet, or none left; Isaac spent; no roll for The D6.
      3. `CanAct` is false, so the server passes for him.
      4. The `script` bot passes; the card resolves; no key is needed.
      5. The steps showed only for the bot's think time.
      6. No bug: N-05 is the agreed rule (ADR 006, Decision 7.7).
   6. Notes 6 and 7, fix: a new step field `hold`.
      1. tap-resolve and cancel hold; Next works once the card resolved.
      2. Their texts say that the app passes for the player.
      3. A hold step takes no input; its Next shows disabled until then.
   7. Every other action step checked with a probe of the script's Go test.
      1. In each, Isaac can still act, so the game waits for his key.
   8. Tests: Vitest `guide.test.ts`, `controls.test.ts`.
      1. e2e: the bar in the corner, the bubble hidden in a roll, the holds.
   9. Docs: ADR 043 items 5.19 – 5.22, UC-55 7.20 – 7.22.
      1. Wiki `Controls-tutorial.md`, `Client.md`, `Layers.md`.
      2. `screen-tutorial-play.png` taken again, with card images.
   10. Open for the owner
      1. The bar's corner: top-left.
      2. Three board steps, not one ring around all three.
   11. Owner's answers (2026-12-22)
      1. The top-left corner: good.
      2. Three board steps: good.
      3. The bubble flashing back between the two first-player dice: not OK.
   12. Fix for 11.3: a new step field `hideAfterRoll`.
      1. From the step's first die the bubble stays hidden until the step ends.
      2. Only the throw step: nothing to press between Isaac's die and Judas's.
      3. The attack rolls keep the old way: their text says to Pass after.
      4. e2e checks every frame from Isaac's die until the step leaves.
      5. ADR 043 5.20, UC-55 7.21, `Client.md`, `Controls-tutorial.md`.
