# 43. Controls tutorial

* **Status:** Accepted
* **Date:** 2026-12-19
* **Authors:** @HardDie

---

## Context

1. Step 30 (LR-12): a tutorial for players who know the rules.
   1. They have played only the table game.
   2. It teaches the app's controls, not the rules.
2. Owner answers (2026-12-19), step 30:
   1. Isaac for the player, Judas for the opponent; 2 players.
   2. The player's first turn, then Judas's turn up to one answer.
   3. The player never leaves the script.
   4. No match record.
   5. Client only: the app's own server, never a dedicated one.
   6. Offered on the first start; always under "Learn to play".
   7. "Learn to play" lists tutorials; rules tutorials come later (11.6).
   8. Judas plays a loot card; the player cancels it with Butter Bean!.
3. What exists:
   1. `engine.Setup.Characters` fixes the characters.
   2. Situation setups put cards on deck tops (`setUpDecks`).
   3. `Game.ForceRolls` fixes the next dice; tests and the sandbox only.
   4. Situations start after the first-player roll (`phase`).
   5. `bindings/host` starts the app's own server for friends.
   6. `Config.App.TestSeeds` is off on the app's host (ADR 032).
   7. Bots take free seats; levels in `pkg/server/internal/bot` (ADR 033).
   8. Window layers in `layers.css` (ADR 015).
   9. The first start asks for a nickname (`WelcomeScreen`).
4. A table player does many things by hand that the app does itself.
   1. The tutorial must say so, or the player waits for nothing.

## Considered options

1. **Start state: a real game start with a built-in script**
   1. Won.
   2. Fixed characters, deck tops and dice on a normal `NewGame`.
   3. The player sees the real first-player roll and turn start.
2. **Start state: a built-in situation file (ADR 034)**
   1. Lost. Situations start after the first-player roll.
   2. The turn start would be skipped; the player must see it.
3. **Start state: a built-in save (6.11)**
   1. Lost. A binary state to rebuild by hand after engine changes.
4. **Start state: a fixed seed only**
   1. Lost. A deal from a seed changes with any engine change (ADR 032).
   2. The script needs exact cards, not a lucky seed.
5. **Opponent: a scripted seat that only passes**
   1. Won. Judas throws, passes, and makes only the script's moves.
   2. Nothing she does can break the script.
6. **Opponent: a standard bot**
   1. Lost. It may respond with a loot card or an ability.
7. **Engine in the client (wasm), no server**
   1. Lost. Priority, pacing and animations would differ from a real game.
8. **Guide: a spotlight with a text bubble over the real table**
   1. Won. It points at the real element; the player learns its place.
9. **Guide: a side panel only**
   1. Lost. It cannot show where a thing is on the table.
10. **Script checks on the server too**
    1. Lost for now. The client already blocks other input.
    2. A move off the script only breaks a tutorial game.

## Decision

Use options 1, 5 and 8.

1. Server
   1. `bindings/host` gets a second start: the tutorial server.
   2. It listens on `127.0.0.1` only, on a free port.
   3. No LAN discovery; no records; no saves; host only.
   4. `Config.App.Tutorials` lets a create ask for a tutorial.
   5. Create option `tutorial`: the tutorial's id, e.g. `controls`.
   6. Without `Config.App.Tutorials` the create is refused.
   7. A dedicated server never sets it.
   8. The game starts when the player takes seat 0; no lobby.
   9. The server stops when the player leaves the tutorial.
   10. e2e only: `pkg/server/cmd/server -test_tutorials` sets `Config.App.Tutorials` (30.4).
       1. As `-test_seeds`: a flag or ENV, never a config file key.
2. Script on the server
   1. Package `pkg/server/internal/tutorial`: one Go file per tutorial.
   2. It gives the engine setup: characters, deck tops, dice.
   3. Base Game V2 only; no bonus souls, rooms, giving ¢.
   4. Rollback disabled; no response timer; no save.
3. Engine
   1. `Setup.Tops`: cards put on top of decks, by deck name.
      1. Same names and order as situation `decks`.
      2. Before the slots fill and the loot is dealt.
   2. `Setup.Rolls`: the next dice results, as `ForceRolls`.
   3. Both are set only by tests and tutorials.
4. Opponent
   1. Bot level `script`: never offered to hosts.
   2. It throws when asked, passes priority, answers option 0.
   3. It makes no move of its own choice.
   4. The script lists its moves and when; the controls tutorial has one.
      1. In Judas's first action phase: Bomb! on Isaac.
   5. Its seat shows as "Judas", as the step texts name it (owner, 2026-12-21).
      1. `seatName` gives a `script` bot `bot.script_name`.
5. Client guide
   1. A tutorial is a list of steps in `frontend/src/tutorial/`.
   2. A step: text key, the element it points at, and how it ends.
   3. It ends on "Next" or on a store state, as e2e waits do.
   4. Elements carry `data-tour="<id>"`; the step names the id.
   5. A spotlight cuts the element out of a dimmed layer.
   6. Only the cut-out takes the pointer.
   7. Hotkeys outside the step are blocked too.
   8. "Skip tutorial" and "Exit" on every step.
   9. A new layer `tutorial` in `layers.css`.
   10. A text step's cut-out only shows; an action step's takes the pointer (30.3).
   11. "Skip tutorial" goes to the last step; "Exit" leaves the game (30.3).
   12. The bubble keeps clear of the step's other cut-outs when it can (30.5).
   13. A control's name in a step text is its own key's text, e.g. `{pass}` (30.5).
   14. A hover step ends when its zoom closes again, not when it opens (30.6).
      1. The next step's dim would cover the card and close the zoom at once.
   15. `block` ids inside a cut-out stay dimmed and take no input (owner, 30.6).
      1. The play step lights the board as the drop area; End turn and Pass are blocked.
   16. A card used through its menu cuts out `action-menu` too (30.7).
      1. The menu opens under the dim, above the card.
   17. Steps on others' turns that ask for a click keep Pass dimmed (30.7).
      1. A Pass would let the card waiting for an answer resolve.
   18. The bubble stands around the target and every hole it touches (30.7).
      1. With no clear side, the side that covers the least.
   19. "Skip tutorial" and "Exit" stand in a corner bar, not in the bubble (30.9).
      1. Top-left, on every step; no step lights a control there.
      2. In the bubble the owner took Exit for the step's own button.
      3. Same layer `tutorial`; the bubble keeps clear of the bar.
   20. The bubble hides while a die rolls on the table (30.9).
      1. While `store.playing` is a `dice` effect; every step.
      2. A `hideAfterRoll` step keeps it hidden from its first die to its end.
      3. The throw step has it: no flash between Isaac's die and Judas's (owner).
   21. A step the app or the bot ends alone holds (30.9, `hold`).
      1. Its Next works once its `done` holds; it takes no input.
      2. E.g. the server passes for a player who can only pass (N-05).
   22. `ring` ids get the ring with the target (30.9).
      1. An `also` id is cut out but gets no ring.
6. Menu and first start
   1. "Learn to play" opens a list of tutorials.
   2. The first entry: "Controls: for players who know the rules".
   3. After the first-start nickname, the app offers it once.
   4. The answer is a setting; the offer never comes again.
   5. The setting: `tutorial_offered` (30.4).
   6. Exit, Finish and the game menu's Leave go to the main menu (30.4).
      1. The tutorial server stops; nothing is left running.
   7. Settings with no `tutorial_offered` get the offer on start (owner, 2026-12-21).
      1. Also with a nickname, e.g. from an older app; then only the offer shows.
7. By hand at the table, and in the app

| At the table | In the app |
|--------------|------------|
| Shuffle and deal decks, characters, starting items | The app |
| Roll for the first player | Throw (Space); each player throws |
| Recharge items at turn start | The app |
| Draw the loot-step card | The app |
| Count ¢ and HP; put damage counters | The app; shown on the player and the cards |
| Play a loot card | Click or drag it from the hand |
| Tap an item or the character | Click it; it turns |
| Say "no response" | Pass (Space) |
| Wait while others play | Wait for my turn |
| Say "I attack" and point | Attack, then aim at the monster |
| Say "I buy" and point | Buy, then pick the item |
| Roll a die | Throw (Space) |
| Pick a dice roll to change | Aim at the roll on the stack |
| Take a killed boss as a soul | The app; the soul crystal fills |
| Gain rewards | The app |
| Refill shop and monster slots | The app |
| Read a card across the table | Hover it: the zoom |
| Ask "why can't I?" | The reason on a refused control |
| End the turn | End turn (E) |
| Recharge "at the end of your turn" items | The app |

8. Where the state is

| What | Where on the table |
|------|--------------------|
| HP, ATK | Stats on your character card |
| ¢ | Coins in your area; others' coins in theirs |
| Souls | Crystals left of the character; hover shows the soul card |
| Loot in hand | Your hand, bottom; others show a count |
| Items, curses | Rows in each player's area |
| Effects on a player | Effect icons by the player (ADR 037) |
| Loot plays, buys, attacks left | "Left this turn" by the turn actions |
| Shop, monsters | Slots on the board |
| Decks and discards | Piles on the board |
| What waits to resolve | Stack panel; "Waiting for" names who |
| What happened | History strip |
| Leave, settings | Game menu |

## Consequences

### Positive

1. The tutorial runs the real table, server and engine.
2. Each engine change still plays the same script.
3. Any element can be pointed at by its `data-tour` id.
4. Later tutorials add a script file and a step list.

### Negative and risks

1. A table change may move or drop a `data-tour` id.
   1. The tutorial e2e test fails then; it runs in `mise run e2e`.
2. A card change in the script's cards may change the script.
3. A move off the script, e.g. by a missed hotkey, breaks the game.
   1. The player then has Exit; the server is not checked.
4. Two servers may run at once: the friends' host and the tutorial.

### Neutral

1. ADR 032 is unchanged: the tutorial picks cards, not a seed.
2. ADR 033 gets the `script` level in 30.2.
3. `Game.ForceRolls` doc changes in 30.2: tutorials use it too.
