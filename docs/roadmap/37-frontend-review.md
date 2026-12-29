# Step 37. Frontend review

Goal: the frontend is stable, fast and simple, with animation and layer lists that cannot lie.

Ideas: PR-01 (keep it simple); decisions: ADR 002, 008, 012, 015, 026, 027, 044.

Order: as listed under Sub-steps, most serious first; the owner may change it (question 1).

## State at the pause (owner, 2026-12-28; resumed the same day)

1. State: 23 of 28 fix sub-steps done, on `step-37-frontend-review`.
   1. All five H findings are fixed.
   2. Last full run: 943 passed, 27 skipped, 0 failed.
   3. Nothing is pushed; `main` has neither step 36 nor step 37.
2. Left, in this order: 37.23, 37.24, 37.27, 37.26, 37.29.
   1. Their questions (16, 17, 18) are answered.
   2. 37.26 needs a push to the engine repo: ask the owner first.
3. Waits for the owner:
   1. The Linux laptop: sky and sounds (37.20). If sound is worse, revert that one commit.
   2. A look with reduced motion on (37.16).
   3. The first push: the CI jobs of 37.11 have never run on GitHub.
   4. The wording in `Releases.md` for a failed release test (37.11).
4. Small choices for the owner (answered 2026-12-28, see 37.30):
   1. A destroyed card: fade in place (now), or fly to its discard (37.22)?
   2. Cancel, View board and both Give buttons do not sink when pressed (37.21).
   3. Pass, Give ¢ and End turn: three disabled looks (37.21).
   4. The focus ring on the table: the browser's, not the gold one (37.21).
   5. A log file: the crash screen has none to name (37.6).
5. Open test entries in `19-bugs.md`: 19.316 (a stuck WebKit page), 19.318.
   1. Both fixed on 2026-12-28 (37.29).

## Owner request (2026-12-27)

1. Review the frontend with up to 10 agents, each from one angle.
   1. Stable and fast.
   2. KISS: a part that does one job becomes its own module, with thorough tests.
   3. Best practice.
   4. Good lists of animations and layers; no double implementations.
   5. Easy to support and extend.
   6. Any other useful check.
2. The engine (step 34) and the Go code (step 35) were reviewed before.
3. Research first; this file is the roadmap for the fixes.

## How the review ran (37.1)

1. Ten agents, one angle each:
   1. Stability, render cost, load and memory, KISS, React and TypeScript.
   2. Animations, layers and CSS, duplication and extension, tests.
   3. The website, tutorial, accessibility and languages.
2. No tracked file changed: every probe ran on a scratch copy of the repo.
3. The main agent merged duplicates and checked the five H findings in the code.
   1. For FR-20 it checked the CSS cause; the agents measured the result.
4. "Confirmed": reproduced by a probe or proven from the code.
5. "Suspected": reasoned, not reproduced.
6. Limits
   1. Probes ran in Playwright's Chromium, often WebKit too; never the real Wails window.
   2. Nothing was measured on Linux's WebKitGTK.
   3. One Mac was shared by ten agents; trust ratios and counts over single times.
   4. Some states were set through the store, not played out.
7. Raw reports and probe code: `.cache/37-review/` (local, not tracked).
   1. `patches/<angle>.patch` holds the probes and prototypes.

## Summary

1. The base is good.
   1. Typecheck and lint are clean; 1,045 unit tests pass.
   2. No runtime import cycle, almost no dead code, no memory leak found.
   3. The animation and layer lists hold in normal play.
2. Five high-severity problems, all of them lost or wrong input or connection:
   1. A refused reconnect loops with no delay: 539 connections in 12 s (FR-01).
   2. Leaving during a reconnect turns reconnecting off until an app restart (FR-02).
   3. Table hotkeys act behind open windows: Space passes, A attacks (FR-18).
   4. A fast flick off a hand card can later play that card by itself (FR-19).
   5. At 150 % scale in the default window, the mouse cannot reach Buy or Attack (FR-20).
3. Leaving a game is the weak spot: the old game's effects and state live on (FR-03, FR-04).
4. Speed: every update draws the table twice; an own action, three times (FR-26).
   1. A full table costs about 12 ms of script for an update that changes nothing.
   2. A prototype cut that to about 4 ms.
5. The two inventory tests can be fooled.
   1. Animations: planted motions passed. Layers: 1 of 7 planted mistakes was caught.
6. Real double implementations: the cents flight, popups, the button (9), the dialog shell (10).
7. `store.ts` hides five small machines; 14 of 15 planted bugs there pass the unit tests.
8. Meaning copied by hand from Go has drifted in at least four visible places (FR-74 to FR-77).
9. CI never runs the UI tests (FR-92).

## Findings

Severity: H high, M medium, L low.
IDs `FR-NN` are stable; new findings are appended at the end of their table.
Paths are under `frontend/src/` unless they start with a repo folder.
A bare component name is in `components/` or `screens/`.
Line numbers are those of commit `e0113198`.

### A. Connection and leaving a game

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| FR-01 | H | A refused reconnect loops with no delay and hides the reason: an open socket counts as success before the server answers | `store.ts:872-901,945`; refusals: `pkg/server/room.go` `attach` (kicked), `hub.go` (version), `ws.go` (caps) | A player kicked while away: 539 sockets in 12 s on the real server; only "Reconnecting…" shows. A wrong protocol version: 649 in 10 s. The caps: by code. Confirmed |
| FR-02 | H | Leaving a game during a reconnect attempt turns reconnecting off until the app restarts; the Reconnect button does nothing too | `net.ts:16-55,80`; `store.ts:884-892` `retry.busy` | `disconnect()` leaves the `connect()` promise unsettled for good. Three agents found it on their own; next drop: 0 attempts in 60 to 120 s. Confirmed |
| FR-03 | M | Leaving a game does not stop the update being played: its effects show over the menu, then the old game is written back into the store | `store.ts:751-777` `stopPlayback` calls `playback.clear()`, not `cancel()`; `components/marks.ts`, `lunge.ts`, `turn.ts` timers | "Amy's turn" over the main menu. Confirmed |
| FR-04 | M | "What a game leaves on screen" is listed by hand in four places, and they differ; old cards can draw in the next game | `store.ts:580,751,807` and the initial state; `components/ChoiceBack.tsx:26,53`; `HandCard.tsx:478-492` | `dropped`, `flight` and `kept` are missed; the next game drew all three. Same mistake as 19.227. Confirmed |
| FR-05 | M | Leaving a screen does not cancel what it started: a late answer pulls the player to a table, or leaves the app connected on the menu | `store.ts:910-950` `open`; `rejoin`, `host`, `hostSaved`, `startTutorial`; `screens/JoinScreen.tsx:53-59`, `RecordsScreen.tsx`, `HostScreen.tsx` | Confirmed for join and rejoin; the other paths by code |
| FR-06 | M | A reconnect that finds no seat leaves the player at a dead table with live buttons | `lobby.ts` `onMessage`; `store.ts:1013-1018` | Confirmed with a fake server; the real server's path by code |
| FR-07 | M | The app may not notice a dead connection (sleep, network change); the table looks alive | `net.ts`: no timeout after open | Suspected: needs a dropped network path |
| FR-08 | L | `send` throws while the socket is connecting; a click in a reconnect is lost | `net.ts:77` and every caller | Extends 19.190, which is about presence only. Confirmed |
| FR-09 | L | A double click on a tutorial starts it twice | `store.ts:1501-1513`; `LearnScreen.tsx:38`, `WelcomeScreen.tsx:76` | Two sockets, one of them never ends (FR-02). Confirmed |
| FR-10 | L | A broken message is not handled in one place; invalid JSON throws in the socket handler | `net.ts:43` | By code |

### B. Errors, settings, replay

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| FR-11 | M | No error boundary: one render error empties the window while the seat stays connected | `main.tsx:34-38`, `App.tsx:63-73`, `site/main.tsx` | An injected fault: 0 children in the root, no message. No natural trigger found |
| FR-12 | M | An error while an update's effects are worked out loses the update and locks the table | `playback.ts` `play`, `playEffects` | Injected fault: `behind` stays true. No real event that throws was found |
| FR-13 | M | Settings are saved as a whole object from an old copy; two saves in flight lose one change | `store.ts:686,698,726,1291,1314,1319,1528`; `SettingsScreen.tsx:52,67`; `HostScreen.tsx`, `JoinScreen.tsx` | A slow save erased the seat token. Rare on a fast disk. Confirmed |
| FR-14 | M | A background save clears the error on screen | `store.ts:1278` | The "outdated" refusal disappears. Confirmed |
| FR-15 | M | Pausing a replay while a step loads makes the table skip that step | `store.ts:838-843` `autoplay` | A property test found it in 20 of 200 random runs. Setting `at` after the answer fixed 2,000 runs. Confirmed |
| FR-16 | L | Two quick forward steps can end on the wrong step when the answers swap | `store.ts:1393-1412` | Confirmed with random delays; rare in the app |
| FR-17 | L | When a replay step fails, playing stops but the button still says it plays | `store.ts:840-843` | Confirmed |

### C. Input, windows, scale

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| FR-18 | H | Table hotkeys act behind an open window: the guard looks only at the focused element, and most windows take no focus | `keys.ts:55-66` `aside`; `Overlays.tsx`, `GiveCents.tsx`, `RollbackVote.tsx`, `ChoiceDialog.tsx`, `CardDialog.tsx` | Space passed under "Close the app?" and a notice; A attacked under Give ¢. Both browsers. The other windows share the code but were not probed |
| FR-19 | H | A fast flick off a hand card loses the drag; a later hover with no button picks the card up, and one click plays it | `components/HandCard.tsx:374-436`: capture comes only with the first move on the card | Chromium and WebKit. How often real mice do it was not measured. Confirmed |
| FR-20 | H | A large interface scale breaks the table: stack text covers the own seat and takes its clicks; at 200 % the board has no size | `components/Table.css:48-60` `--u`; `Actions.css:573` `.stack`; `uiScale.ts:7-8` | 2 players, 1024×768, 150 %: 0 of 25 points of Buy and of Attack reachable. 200 %: shop and monsters 0×0 px. The keys B and A still work. Confirmed |
| FR-21 | M | Tab leaves the game menu; then the table's keys play behind it, against `Client.md` | `GameMenu.tsx:21-27` | WebKit after 1 Tab, Chromium after 6. Confirmed |
| FR-22 | M | The End turn question ignores Esc and E after a click on its text | `TurnActions.tsx:270-292` | Both browsers. Confirmed |
| FR-23 | M | A hand card grabbed again while it flies home does not follow the pointer | `HandCard.tsx:142-171,203` | About 0.2 s in the fan with the pointer 250 px away. Confirmed |
| FR-24 | L | A tapped card that leaves the hand stays "held": mouse zoom is off until the next pick-up | `HandCard.tsx:315-322` | By code; needs touch |
| FR-25 | L | The tutorial's Next, Skip and Exit cannot be reached by keyboard | `components/Guide.tsx:116-134` | Confirmed |

### D. Speed, load, memory

A synthetic 4-player table with 10 items each, 1280×800, no card images:

| Case | Today | Prototype of FR-26 and FR-27 |
|---|---|---|
| Update that changes nothing | 988 renders, 12.0 to 12.6 ms | 4.0 to 4.4 ms |
| Own action and its answer | 1,480 renders, 18 to 20 ms | 8.4 to 8.9 ms |
| Update with History open, 1,199 rows | 32 ms (WebKit 57 ms) | — |

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| FR-26 | M | Every update draws the whole table twice, an own action three times | `store.ts:1000` `behind`; `playback.ts:804,826` always awaits | Awaiting only when there are effects: 988 → 496 renders. Confirmed |
| FR-27 | M | Nothing between `Table` and about 65 cards is memoised, and every update is a fresh tree | `GameScreen.tsx:160,228`; `Interact.ts`; `PlayerArea.tsx`; `Card.tsx:101`; `Board.tsx` | Starting an aim: 494 renders. The prototype's memo ignored handlers; it must not ship. Confirmed |
| FR-28 | M | The open History panel draws every row of the game on each update | `InfoPanels.tsx:32,67` | 7.7 → 32 ms at 1,199 rows. Closed, the cost stays flat. Confirmed |
| FR-29 | L | No test guards the number of draws | `e2e/tests/growth.ts` | A doubled draw passes today |
| FR-30 | L | Every settings save rebuilds the whole card map | `store.ts` `saveSettings`, `loadSettings` | Suspected: not timed |
| FR-31 | M | The menu sky needs a working GPU, and nothing stops it without one | `components/Sky.css:14-24`; `sky.ts`; `App.tsx:66` | Drawn by software: 37 to 38 fps and a full core; still: 60 fps. `FOURSOULS_GPU_POLICY=never` players get this. Confirmed in Chromium |
| FR-32 | M | Translator notes and `server-keys.json` ship in the app and the site | `i18n.ts:4,13` | 189 kB in each; the site is 17 % smaller without them (gzip). Confirmed |
| FR-33 | M | Each one-shot sound asks Go for its file again; the loops already play from decoded memory | `sounds.ts:131,163,203` against `:265`; `bindings/assets/cards.go:67` | `dice-roll` 13 times in about 4 turns. A fix reverses 19.135 item 5.5 |
| FR-34 | L | Table pictures are 6 to 14 times wider than shown | `Card.tsx:249`, `Die.tsx:30`, `style.css:85` | 34 to 54 MB decoded; a new card waits under a frame |
| FR-35 | L | The long-game check cannot see a memory leak, nor a second game | `e2e/tests/growth.ts:17-49` | By code |
| FR-36 | L | Every language loads at start | `i18n.ts:13` | About 34 kB gzip for Russian on the site |
| FR-37 | L | The test-only card gallery ships in the release | `App.tsx:94`; `screens/CardGallery.tsx` | Under 1 kB. Confirmed |

### E. Animations

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| FR-38 | M | 16 rows ignore reduced motion: `fly`, `reveal`, `dice`, `dice-throw`, `roll-shot`, `hit-shot`, `death-skull`, `coin-shot`, `gift-coins`, `popup`, `card-pop`, `banner`, `row-move`, `source-icon`, `menu-group`, `card-flip` | `Effects.tsx`, `marks.ts`, `Card.tsx`, `Card.css:23`, `Rows.tsx`, `MainMenu.tsx` | 11 measured, 5 by code |
| FR-39 | M | The inventory test can be fooled | `animations.test.ts:217-237` | `useAnimate`, `el['animate']`, CSS transitions and a wrong id all passed. Confirmed |
| FR-40 | M | Motions with no row: the fan's re-layout, cards dimming in a pick, another's aimed hand back, the aim ring, the board border, the strip dim | `Table.css:100,711,1182,1314,1375`; `Card.css:699`; `InfoPanels.css:105` | By code |
| FR-41 | M | At least 15 times and curves sit outside `feel.ts`, against `Animations.md` | `Effects.tsx`, `marks.ts:14`, `Card.tsx`, `Rows.tsx:38`, `MainMenu.tsx:73`, `Why.tsx:5`, six CSS loops | By code |
| FR-42 | M | Similar events, no animation: `destroyed`, `lost_cents`, `gave_card`, `cursed`, `moved_to_deck` | `playback.ts:270-570` | Events injected: no effect. `gained_item` is a recorded choice (18.9) |
| FR-43 | M | The same animation written twice; see the table below | see below | By code |
| FR-44 | L | An own card with no stack row arrives twice, and no claim sees it | `HandCard.tsx:498-510`; `Card.tsx:217` | Built state only |
| FR-45 | L | `tuck` hides a deck's backs and never restores them | `Tuck.tsx:67-69` | 3 of 3 backs stayed hidden. Built state |
| FR-46 | L | A rollback and a replay jump keep the undone marks on screen | `store.ts:578-581,807-825` | Confirmed for rollback; replay by code |
| FR-47 | L | Speed "off" does not stop five CSS loops | `Table.css:106,1165`; `Actions.css:83`; `Throw.css:55,92` | Two probed, three by code |
| FR-48 | L | Small drift: `give` and `steal` weigh differently; `feel.tuck.gap` is unused; a stale comment | `playback.ts:702`; `feel.ts:442`; `Rows.tsx:12` | By code |

Double implementations:

| What | Verdict |
|---|---|
| `coin-shot` and `gift-coins` | Merge into one `CentsFlight` |
| The popup text, five copies in `Effects.tsx` | Merge into `FloatText` |
| `hit-shot` and `roll-shot` | Merge the flight; keep both ids and colors |
| `Fly` and `FlyFromMiddle` | Merge |
| Pose maths in `draw.ts`, `choice.ts`, `tuck.ts` | Merge into `pose.ts` |
| Grow-in: `choice-grow`, `start-banner`, `start-wait` | Merge the call; keep the ids |
| Breathing glows: hand, prompt, throw, End turn | One `@keyframes` with variables; keep four rows |
| Zone lookup, "is motion calm?" | Merge (FR-66) |
| Banners; `burst`, `zoom-grow`, `turn-banner`, `card-pop`; the card flights' paths | Keep: different looks on purpose (ADR 027) |

### F. Layers and CSS

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| FR-49 | M | A dead or kicked seat's `opacity` traps its layers: a dead player's dragged card is drawn under the board | `Table.css:494-497` | 0 of 5 points show the card; alive, 5 of 5. State set through the store |
| FR-50 | M | `layers.test.ts` can be fooled | `layers.test.ts:15-46` | Caught 1 of 7 planted mistakes. Confirmed |
| FR-51 | M | Nothing checks real stacking; 10 of 25 layers have no overlap test | `e2e/tests/layers.spec.ts` | `aim-why`, `aim`, `trail`, `effects`, `drag`, `look`, `deal`, `hand`, `action-bar`, `sky` |
| FR-52 | M | The cut-out button is drawn 9 times and has drifted | `style.css:108-187`; 7 blocks in `Actions.css`; `Throw.css:27` | Four disabled looks; some have no press state. Confirmed |
| FR-53 | M | The dialog shell is built 10 times; 1 has `aria-modal`, 4 handle Esc, 2 take focus | `Overlays.tsx` (5), `GameMenu.tsx` (3), `TurnActions.tsx`, `RollbackVote.tsx` | The cause of FR-18, FR-21 and FR-22 |
| FR-54 | M | The ink panel is drawn 3 times, plus 4 plain dark boxes | `screens.css:24`, `Overlays.css:30`, `Guide.css:47`; `Actions.css`, `Throw.css` | Confirmed |
| FR-55 | M | Colors are raw values: 288 distinct, 587 uses; copies drift | `#1d120a` 43 times; the pick glow has two blues | A script. Confirmed |
| FR-56 | L | Draft cards wear the paper button's tilt and shadow | `screens.css:349-370` | Their twin `.choice-card` does not. Confirmed |
| FR-57 | L | Three "local" z-index numbers join the window's order | `Actions.css:628,916`; `Table.css:1396` | No wrong picture seen |
| FR-58 | L | Dead rules `.lan-head`, `.records-line`; the vote's Cancel class has no rule | `screens.css:257,544`; `RollbackVote.tsx:89` | 557 classes checked |
| FR-59 | L | `Actions.css` and `Table.css` (1,500 lines each) style many components | the two files | `Actions.css` styles 11 |
| FR-60 | L | The strip's layer may be trapped in an old webview | `Table.css:48` `container-type` | Suspected; today's engines are fine |
| FR-61 | L | The menu's text title leaves the window at a large scale | `MainMenu.css` | −44 px at 1280×720, 150 %. Confirmed |

### G. KISS and modules

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| FR-62 | M | `store.ts` (1,607 lines) hides five machines in closures: retry, presence, replay, seat memory, guide | `store.ts:733-901,973,1589` | A prototype split: unit tests and 32 Chromium e2e tests passed |
| FR-63 | M | `history.ts` does four jobs; `entriesFor` has complexity 221 | `history.ts:209,704,880,1059` | Prototype split: 55 tests pass |
| FR-64 | M | The hand card's hold is a state machine over 10 refs, with no test of its transitions | `HandCard.tsx:70` | Measured |
| FR-65 | M | `Card.tsx` also holds zoom, flip and badges; the zoom data is built three times | `Card.tsx:101,338,415,475,515` | Complexity 78 |
| FR-66 | M | Zone lookup and "is motion calm?" are written again in many files | `lunge.ts`, `shake.ts`, `marks.ts`, `Effects.tsx`, `ChoiceBack.tsx`, `Tuck.tsx`, `Aim.tsx`, `aim.ts`, `presence.ts`, `HandCard.tsx` | Zone names built by hand in 17 files; the calm test in 18 |
| FR-67 | M | `Table` in `GameScreen.tsx` decides rules and draws | `GameScreen.tsx:96-215` | Complexity 73 |
| FR-68 | M | `effectsFor` has complexity 122, and no list says which events have no effect on purpose | `playback.ts:263`; the model: `history.ts:68` | 28 of 87 kinds handled; the rest say nothing |
| FR-69 | M | `site/draft.ts` (1,613 lines) mixes model, edits, link reader, payload and steps | `site/draft.ts` | It has 608 lines of tests; a split is safe |
| FR-70 | L | UI types and error words live in the store | `prompt.ts:8`, `sky.ts:9`; `messageOf` | By code |
| FR-71 | L | `HostScreen` is one 421-line function | `HostScreen.tsx:26` | Measured |
| FR-72 | L | Small copies: deck order (3), card-name fallback (14), player by id (8), two equal delay functions | `protocol.ts:341`, `cards.ts:51`, `actions.ts:381`; `choice.ts:36,83` | A script, then read |
| FR-73 | L | Dead exports: `othersPlaying`, `maxMoves`, `Curve`, `ruleId`; `errorText`'s `names` is never passed | `bridge/index.ts:340`, `site/stackLink.ts:28`, `feel.ts:30`, `site/markdown.ts:28`, `protocol.ts:314` | Confirmed |

Where a split would not help: `protocol.ts`, `feel.ts`, `lobby.ts`, `fakeBridge.ts`, Zustand slices, a full folder move.

### H. The Go contract and extending

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| FR-74 | M | A card type the client does not know becomes a loot card: The Harbingers ("Outside Card") flies in from the loot deck | `cards.ts:53` `kindOf`; Go's table: `cmd/cardgen/gen.go:31` | All 33 types compared; "Challenge Card" falls there too. Confirmed |
| FR-75 | M | "Becomes a soul" is told as "You gain the soul of …", against ruling Q-60 | `history.ts:556`; `playback.ts:398`; engine `TextBecameSoul` | The client never reads the code. Confirmed |
| FR-76 | M | An item that leaves the game (The Clicker) flies to the treasure discard | `playback.ts:293`; engine `setup.go:529` | By code; not seen in a game |
| FR-77 | L | The room step has no name in the turn badge; Curse of Fatigue's question says only "Choose" | `history.ts:1097` `stepName`; `actions.ts:29` | Confirmed |
| FR-78 | M | The client works out the owed attack again, with a different filter than the engine | `prompt.ts:255`; engine `guards.go:51` | Fixed on the client five times (19.180 to 19.298). A wrong mark is Suspected |
| FR-79 | M | Enum numbers and event `text` codes have no check against Go | `actions.ts:8-139`; `stack.ts:18`; `protocol.ts:341-414`; `history.ts`; `playback.ts`; `dice.ts`; `reconnect.ts` | FR-75 to FR-77 would each have failed such a check |
| FR-80 | M | A setting Go knows and the bridge does not is erased by the next save | `bridge/index.ts:106,167` | A probe; no setting is missing today |
| FR-81 | M | A new screen or effect kind compiles with nothing to draw it | `App.tsx:77`; `Effects.tsx:113`; `animations.ts:110`; `playback.ts:598,686` | Planted one of each. One lint rule catches the first two |
| FR-82 | M | Lobby and setup messages are checked by a stale list, or not at all | `protocol.test.ts` `notYet`; `golden.jsonl` | The shapes match today |
| FR-83 | M | Messages are untyped at each use, both ways | `protocol.ts:14`; `net.ts:38,76`; 15 casts, 22 `send` calls | No wrong cast found today |
| FR-84 | L | A sound is written by hand in 6 places | `bridge/index.ts:267`; `fakeBridge.ts:670` | The fake's copy has no check |
| FR-85 | L | The fake bridge has no types | `fakeBridge.ts:58,368` | No drift today |
| FR-86 | L | The generated Wails files have no freshness check | `frontend/wailsjs/` | Identical today |
| FR-87 | L | `Client.md` drifts: a name that is gone, 34 modules without a row | `docs/wiki/Client.md:7-29,76` | A script |

### I. TypeScript strictness

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| FR-88 | L | Eight strictness flags are off and give 0 errors | `frontend/tsconfig.json` | `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `noImplicitOverride`, `noUncheckedSideEffectImports`, `verbatimModuleSyntax`, `allowUnreachableCode: false` |
| FR-89 | L | `noUncheckedIndexedAccess` is off | 17 places outside tests | 70 errors, no real bug |
| FR-90 | L | 22 `as CSSProperties` casts hide misspelt names | 12 files | One declaration file removes them all |

### J. Tests

46 planted bugs: unit tests caught 23. Sampled e2e specs caught 7 of 15 survivors.

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| FR-91 | M | The store has the weakest tests: connect, retry, host, join, presence expiry have none | `store.ts:857-950,1037,1293-1370` | 61 % of lines; 14 of 15 planted bugs survive |
| FR-92 | M | CI never runs the UI tests | `.github/workflows/ci.yml` | Only the local gate does (CLAUDE.md 5.10) |
| FR-93 | M | The `ru.json` check can time out on a busy machine | `locale.ts:180-187` | 3.3 s of CPU; about 40 ms with the forms kept |
| FR-94 | M | `e2e/` has no typecheck and no lint; its hand-written store types have drifted | `e2e/`; `playback.spec.ts`, `game.ts:26`, `table.spec.ts` | 17 to 20 real type errors, no broken test |
| FR-95 | M | The real bridge is almost untested, though it holds logic | `bridge/index.ts:109,436,502-591` | 9 % of lines |
| FR-96 | L | Three e2e tests skip themselves when the deal does not suit them | `info.spec.ts:101`; `stack.spec.ts:51,459` | None skipped in the logged runs |
| FR-97 | L | 35 fixed waits serve only screenshots | `choice`, `playback`, `stack`, `fight`, `table` specs | 13 s a browser |
| FR-98 | L | The burst test repeats a unit test for about 27 s | `playback.spec.ts:45,1849` | Median of 6 runs |
| FR-99 | L | Hotkeys have no unit test | `keys.ts` | Never loaded by one |

### K. Website and languages

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| FR-100 | M | Text typed while the engine loads is lost | `site/CheckView.tsx:52-99` | Confirmed |
| FR-101 | M | A failed engine load is final: no Retry, and the notes still say "loading" | `site/Site.tsx:29,53-65` | Confirmed |
| FR-102 | M | A click on a rule link that is already the address does nothing; Back loses the reading place | `site/RulesView.tsx:11-19` | Confirmed |
| FR-103 | M | Next and Back in the wizard keep the old scroll | `site/BuildView.tsx:106` | The heading at −318 px. Confirmed |
| FR-104 | L | "This link is broken" stays beside a later good answer | `site/CheckView.tsx:47-94` | Confirmed |
| FR-105 | L | A link's data has no size limit | `site/link.ts:52-55` | 389 KB unpacks to 300 MB; busy for 20 s. Hurts only the opener |
| FR-106 | L | Repeated code: card lookup (5), copy link (2), expected answer (2) | `site/` views and steps | By code |
| FR-107 | L | Two copies of one item share a React key | `site/buildParts.tsx:26` | A hand-made link only |
| FR-108 | L | The dark theme's main button has 3.07:1 contrast; an unknown language in the link gets into `lang` | `site/site.css:28,212`; `Site.tsx:45` | Computed |
| FR-109 | L | Saved games show dates in the system's language, not the app's | `JoinScreen.tsx:406` | Suspected |

## Checked and fine

1. Memory: 14 games entered and left, 9.2 to 10.6 MB, flat at the end.
2. The idle table paints nothing; store selectors, presence, aim, drag, hover and JSON are cheap.
3. Cost does not grow with the game while the History panel is closed.
4. No raw HTML, no unsafe link; names and notes are escaped.
5. Live updates: 3,200 random sequences ended on the right update, in order.
6. 30,000 damaged messages: only `players: null` throws.
7. The website's engine survived 12 hostile payloads.
8. Every `eslint-disable` has a true reason; the React Compiler rules report 0.
9. The 50 animation rows match the code, apart from FR-40, FR-41 and FR-44.
10. Layers: 0 wrong pairs with nine windows and arrows open.
11. The tutorial: no missed trigger found in its 43 steps.
12. Languages: 1,806 keys, none missing in Russian.
13. No test code in the release, apart from FR-37.

## Rules for this step

1. Branch: `step-37-frontend-review`; gates as CLAUDE.md 5.7 to 5.10.
2. One sub-step per agent, one at a time (CLAUDE.md 5.21).
3. Each fix turns its probe into a regression test.
4. Fix every place with the same mechanism (CLAUDE.md 5.26).
5. Expected values come from the rules, a ruling or the owner's answer (CLAUDE.md 5.25).
6. A bug fixed here stays logged here; `19-bugs.md` gets no copy.
7. A move commit only moves; behavior changes go into their own commit.
8. Speed sub-steps measure before and after, back to back.
9. "No visible change" is checked with screenshots before and after.
10. Each sub-step updates `Client.md`, `Animations.md` or `Layers.md` with its files.
11. New texts go into every language file (ADR 021).
12. A sub-step marked **Owner** waits for the answer to its question.

## Open questions

1. **Owner:** is the order below right?
   1. Recommended: 37.2 to 37.7 first; they fix what players can hit.
2. **Owner:** what does a kicked player see on return? (37.2)
   1. Recommended: "You were voted out of this game", then the game list; no retries.
   2. Answer (2026-12-28): as recommended.
3. **Owner:** a large scale in a small window? (37.5)
   1. Recommended: limit the applied scale to what fits, and say so in Settings.
   2. A scrolling table would break drag and aim.
   3. Answer (2026-12-28): as recommended.
4. **Owner:** what does the crash screen offer? (37.6)
   1. Recommended: "Back to the table", "Main menu", and where the log is; nothing is sent.
   2. Answer (2026-12-28): as recommended.
5. **Owner:** what shows when a card leaves the game, like The Clicker? (37.9)
   1. Recommended: a short fade in place; no flight.
   2. Answer (2026-12-28): as recommended.
6. **Owner:** history words for "becomes a soul"? (37.9)
   1. Recommended: "{card} becomes a soul"; the icon and sound stay.
   2. Answer (2026-12-28): as recommended.
7. **Owner:** may `e2e/` get `@types/node`? (37.11)
   1. Recommended: yes, in `e2e/` only.
   2. Answer (2026-12-28): as recommended.
8. **Owner:** should CI run e2e? (37.11)
   1. Recommended: a small Chromium set on every push, everything nightly.
   2. The full run takes 9 to 14 minutes on the owner's Mac; CI time is unknown.
   3. Answer (2026-12-28): the small Chromium set on every push.
      1. The full suite runs on a release, not nightly.
      2. The release is published only when it passes.
9. **Owner:** the store's parts in `src/store/`, or flat? (37.13)
   1. Recommended: the folder.
   2. Answer (2026-12-28): as recommended.
10. **Owner:** with reduced motion, do flights and dice fade in place? (37.16)
    1. Recommended: yes, as draws already do.
    2. Answer (2026-12-28): as recommended.
11. **Owner:** at speed "off", do the "your move" glows stand still? (37.16)
    1. Recommended: yes: still, but visible.
    2. Answer (2026-12-28): as recommended.
12. **Owner:** may the sky stop by itself when the menu draws slowly? (37.20)
    1. Recommended: yes, for that session, with no new setting.
    2. Answer (2026-12-28): as recommended.
13. **Owner:** may one-shot sounds play from decoded memory, against 19.135 item 5.5? (37.20)
    1. Recommended: yes, after a try on the Linux laptop.
    2. Answer (2026-12-28): as recommended.
14. **Owner:** should draft cards lie straight? (37.21)
    1. Recommended: yes, like the start-of-game cards.
    2. Answer (2026-12-28): as recommended.
15. **Owner:** which silent events get an animation? (37.22)
    1. Recommended: `destroyed`, `lost_cents` and `cursed`; the others later.
    2. Answer (2026-12-28): as recommended.
16. **Owner:** a complexity limit in lint? (37.23)
    1. Recommended: 25, with a named exception for each function still over it.
    2. Answer (2026-12-28): as recommended.
17. **Owner:** `HandCard` as a reducer now, or at its next feature? (37.24)
    1. Recommended: now, but late; it is the riskiest input code.
    2. Answer (2026-12-28): as recommended.
18. **Owner:** may the engine send the owed attack ready made? (37.26)
    1. Recommended: yes; old records keep the old path.
    2. Answer (2026-12-28): as recommended.
19. **Owner:** may the app check for a dead connection by itself? (37.28)
    1. Recommended: yes, with the existing `resync` message.
    2. Answer (2026-12-28): as recommended.
20. **Owner:** later wishes, not planned here:
    1. Playing the table by keyboard alone.
    2. A language switch on the website.

## Sub-steps

### [x] 37.1 Review

1. Goal: ten review angles; findings in this file.
2. Done when:
   1. Every finding has an ID, a place and its evidence.
3. Done (2026-12-28).

### [x] 37.2 Connection attempts (FR-01, FR-02, FR-05, FR-06, FR-08, FR-09, FR-10)

1. Goal: every connection attempt ends, and only one counts at a time.
2. Tasks:
   1. **Owner:** question 2.
   2. `retry.ts`, from the prototype: state per run, injected timers.
   3. `disconnect()` settles a pending connect as "cancelled"; `connectFirst` then stops.
   4. A reconnect succeeds only on a seat or game message, not on `open`.
   5. A refusal ends the retry and shows its reason; "server full" keeps the backoff.
   6. An attempt number: leaving a screen, or a newer attempt, drops late answers.
   7. No seat after a reconnect: a "game is gone" notice, then the game list.
   8. `send` only on an open socket; it also closes 19.190.
   9. A message that cannot be read is logged, then `resync`.
3. Done when:
   1. Unit tests cover open, close, timeout, refusal, leave and a second attempt.
   2. e2e: a kicked player sees why, and the connection count stays small.
   3. e2e: leave during a stuck reconnect; a drop in the next game reconnects.
   4. The use cases for reconnecting match.
4. Done (2026-12-28).
   1. Question 2 answered: the recommended notice, then the game list.
   2. The refusal was lost in the server too: it closed before it sent.
      1. `wsconn` got `Finish`: send the queue, then close.
      2. Used for a kicked seat and for another protocol version.
      3. Checked every other `conn.Close()` in the server: none follows a reason.
   3. The unread refusal of an older server still keeps the waits.
   4. `RecordsScreen` and `HostScreen` also stop when the player left.

### [x] 37.3 Hand card presses (FR-19, FR-23, FR-24)

1. Goal: a hand card moves only while the player holds it.
2. Tasks:
   1. Follow the pointer from the press, not from the first move on the card.
   2. A move with no button down clears a stale press.
   3. A new grab cancels the flight home.
   4. A tapped card that leaves the hand is no longer held.
3. Done when:
   1. e2e in both browsers: a one-event flick drags; a later hover picks nothing up.
   2. A plain click, a tap and drag-to-aim still work.
4. Done (2026-12-28).
   1. FR-19: the pressed element captures the pointer at the press.
      1. A touch does the same by itself; a click still reaches the card.
      2. A move with no button down clears the press; a dragged card goes home.
   2. FR-23: a grab stops the flight home; the card is held from where it was.
      1. The same for a card that slides into a gap (`hand-gap`).
      2. A card stopped at the board's edge no longer slides with the gap.
   3. FR-24: a card that leaves the hand clears `store.held`, lifted or dragged.
   4. The click a drag swallows ends at the next press on the card, playable or not.
   5. Same mechanism checked (CLAUDE.md 5.26):
      1. `Card` (`useZoom`: cards, soul crystals, copy marks): fixed.
         1. A long press opened its zoom after its card had left.
      2. `Aim`: a new press clears its swallowed click; fine.
      3. `CardZoom`, `StackPanel`, `HistoryStrip`, `Splash`: no state from press to release.
      4. `Presence`, `InfoPanels`, `aim.ts`: hover and moves only; no press.
   6. Tests: `hand.spec.ts`, eight marked 37.3; each failed on the old code.
   7. The older test "a click picks a hand card up" clicked during the flight home.
      1. It passed because FR-23 kept the held card in the hand.
      2. It now waits for the flight to end.

### [x] 37.4 Windows and keys (FR-18, FR-21, FR-22, FR-25, FR-53, FR-99)

1. Goal: an open window owns the keyboard; the dialog shell exists once.
2. Tasks:
   1. `modal.ts`: a stack of open windows; table keys wait while one blocks the table.
   2. One `Overlay`: label, `aria-modal`, focus in and back, Tab inside, Esc.
   3. One `Ask` on top: title, text, buttons. Move all 10 places to them.
   4. The vote and "View board" let the table work, and say so.
   5. The key decision becomes a pure function with a table of tests.
   6. Enter presses Next in the tutorial.
3. Done when:
   1. e2e, both browsers: for every window, Space, A, B and E send nothing.
   2. `Layers.md` says for each window whether it blocks the table.
4. Done (2026-12-28).
   1. `modal.ts` lists the open windows; the top one gets the keys first.
      1. Top: the highest layer in `layers.css`, then the later element.
   2. `Overlay.tsx`: `Overlay`, `Ask`, and `AskBeside` for the vote.
   3. All 10 places use them.
   4. The choice windows, card dialogs, Give ¢, the look and the action menu keep their look.
      1. They call `useWindow` for the same keyboard rules.
   5. `useEscape` waits under a window too: Esc under a notice left the screen.
   6. Esc now also answers a notice (OK), the close question (Keep playing) and the look (OK).
   7. A choice, connection lost, paused and game over still ignore Esc.
   8. The vote takes no focus; its table sends nothing, as the game waits.
   9. Skip tutorial and Exit still have no key of their own.

### [x] 37.5 The table fits at every scale (FR-20, FR-61)

1. Goal: every control is reachable at every allowed scale and window size.
2. Tasks:
   1. **Owner:** question 3.
   2. The board's info column clips and scrolls inside the board.
   3. A pure function in `uiScale.ts` limits the applied scale; the saved value stays.
   4. The menu's text title shrinks.
3. Done when:
   1. e2e over scales and sizes, in English and `qps`: each control is reachable.
4. Done (2026-12-28).
   1. `scaleThatFits` in `uiScale.ts`: a slot card stays 44 px wide or more at 100 %.
      1. It counts the window, the players, rooms and a challenge.
      2. Steps of 5 %, never under 100 %; it follows a resize.
      3. 1024×768: 130 % for 2 players, 115 % for 3 or 4.
      4. Off the table: the limit of 2 players.
   2. Settings says under the slider what fits; the saved value stays.
   3. The stack panel scrolls under its header; nothing hangs below the board.
   4. The prompt banner lets the pointer through to the hand cards under it.
   5. The menu's title shrinks in a short window.
   6. `scale.spec.ts` hit-tests every control; `reach.ts` holds the lists.
   7. At 100 % a dealt table looks the same, pixel by pixel.
      1. A full stack changes: a played card's caption no longer hangs over the rim.
      2. Under about 640 px high, the menu's title is smaller; Exit was cut before.

### [x] 37.6 Leaving a game and failing safely (FR-03, FR-04, FR-11, FR-12, FR-46)

1. Goal: nothing of an old game stays, and one error never locks the app.
2. Tasks:
   1. **Owner:** question 4.
   2. `stopPlayback` cancels; `clear` leaves the `Playback` interface.
   3. `stopMarks()`: on leaving, on a rollback, on a replay jump.
   4. One `freshTable`, used by the initial state and every reset.
   5. An error in effects is logged and skipped; the view always shows.
   6. Error boundaries around the screen, the effects, the zoom and the site.
3. Done when:
   1. A test sets every table field, leaves, and finds a fresh table.
   2. e2e: leave in mid-effect; the menu is empty and `game` is null.
4. Done (2026-12-28).
   1. Question 4 answered: "Back to the table", "Main menu", where the log is.
      1. The app has no log file; the crash screen says so and shows the error.
      2. Details go to stderr through Wails' `LogError`.
   2. FR-03: `leaveGame` cancels the update playing now and calls `stopMarks`.
      1. `clear` left the `Playback` interface.
   3. FR-04: `freshTable` is the start state and every way out's.
      1. `flight` and `kept` moved from `ChoiceBack.tsx` into the store.
      2. Also kept before: `held`, `why`, `jumped`, `zoom`, `restarting`, `error`.
      3. A quit from a replay now ends the replay first.
   4. FR-11: `Boundary`; around the screen, the app, effects, zoom, sky, the website.
      1. It never draws again by itself, so a repeated crash cannot loop.
   5. FR-12: playback skips what fails; the view shows.
      1. The same for an error in the history rows.
   6. FR-46: a rollback and a replay jump take the marks off.
   7. Found on the way: a replay step played again skipped its reveal.
      1. The first show's animation claim was still there; `forgetClaims` drops it.
   8. Marks wait with `later` (`lunge.ts`), so `stopMarks` can stop them.
   9. Tests: `leave.test.ts`, `playback.test.ts`, `crash.spec.ts`, `site.spec.ts`.
      1. Each failed on the old code.

### [x] 37.7 Replay steps and settings saves (FR-13, FR-14, FR-15, FR-16, FR-17)

1. Goal: the replay bar and the table agree; no settings change is lost.
2. Tasks:
   1. The bar moves once the step is there; steps are asked for one at a time.
   2. The property test for the store joins the suite.
   3. `patchSettings(change)`: a queue that merges into the newest settings.
   4. Only a form's own save clears the error.
3. Done when:
   1. Random replay sequences pass, with answers in and out of order.
   2. Two overlapping saves keep both changes.
4. Done (2026-12-28).
   1. `takeStep` in the store takes every replay move, one at a time.
   2. `replayStep` is new: the bar's step buttons count from the move before.
      1. Else a second quick click would ask for the same step again.
   3. Show hands moves with the table too, as the step does.
   4. A failed step stops the autoplay; Play tries it again.
      1. A step that is there clears the old step's error.
   5. `settingsQueue.ts`: the queue; `patchSettings` replaced `saveSettings`.
   6. Callers moved: seat, server name, Recent, nickname, tutorial offer.
      1. Also the Settings, Host and LAN screens.
   7. The Settings form sends only the fields changed in it.
   8. `checkRejoin` forgets only the seat it asked about.
   9. `store.prop.test.ts`: 200 seeded runs each, one live and three replay tests.

### [x] 37.8 Website behavior (FR-100, FR-101, FR-102, FR-103, FR-104, FR-105, FR-108)

1. Goal: the website loses no text and recovers from a failed load.
2. Tasks:
   1. One hook for "this view wrote the address itself".
   2. Retry after a failed load; no waiting notes beside an error.
   3. A rule link always scrolls; Back returns to the reading place.
   4. A wizard step starts at its heading.
   5. A link stops at 1 MB of data; stale notes go; contrast and `lang`.
3. Done when:
   1. `site.spec.ts` has one test per item.
4. Done (2026-12-28).
   1. `useLinkData` serves the check, constructor and stack views.
   2. An address the page replaces now tells the shell.
      1. Before, the menu's "Build a situation" could keep the old draft.
   3. The menu's "Check a situation" opens an empty check page.
   4. Stale notes checked in all three views and on Review.
   5. Reading places live until a reload; then a rule opens at its start.
   6. Each new test failed on the site built from the old code.

### [x] 37.9 What drifted from Go (FR-74, FR-75, FR-76, FR-77)

1. Goal: the client tells what the engine did.
2. Tasks:
   1. **Owner:** questions 5 and 6.
   2. "Outside Card" is a monster; "Challenge Card" is in no deck.
   3. "Becomes a soul" gets its own history line (Q-60).
   4. A card that leaves the game flies to no pile.
   5. Names for the room step and Curse of Fatigue's question.
   6. The room deck in `topChoiceText`: Sack Head, XII. The Hanged Man (found in 37.12).
      1. The line names the deck, and top or bottom.
   7. `outcomeLines`: words for treasure, loot, a soul and a discard (found in 37.12).
   8. Drop the matching `unused` entries of `contract.test.ts`.
3. Done when:
   1. A test checks every type in all five data files against Go's table.
   2. Each code has a history and a playback test, with its rule named.
4. Done (2026-12-28).
   1. `cards.test.ts` compares every type in the five files with `cmd/cardgen/gen.go`.
   2. A rule card has no kind: no pile, no deck, a grey text face.
   3. "Becomes a soul" has the soul sound for every such card, not only Lost Soul.
   4. A card that leaves the game fades: the `leave` effect, `anim: card-leave`.
      1. The Clicker's old character leaves too, so it fades with the item.
      2. No history line: The Clicker's own line tells it.
   5. The room step reads "Room"; the question reads "Choose an item to recharge".
   6. The empty outcome is real: a real game reaches it for treasure and loot.
      1. Two Damocles, one a Modeling Clay copy, then a treasure gained.
      2. Two Lucky Toes, the same way, then a loot.
      3. A soul or a discard: not today; only Krampus's rule card rewrites those.
   7. The six groups of gaps left `unused` in `contract.test.ts`.
   8. Found, not fixed:
      1. Equality with Counterfeit Penny: the outcome says "You gain 4¢" twice.
         1. The second gain is another player's; `outcomeLines` never reads `player`.
      2. Krampus with Lucky Toe: both outcomes say "Nothing happens".
         1. The engine's preview takes the forgo that the player may decline.
      3. The Harbingers flies in from the monster deck, though it comes from outside the game.
         1. The event does not say so; it needs the engine (37.26).
      4. A destroyed bonus soul leaves the game with no animation (37.22).

### [x] 37.10 Free guards (FR-80, FR-81, FR-82, FR-83, FR-85, FR-86, FR-88, FR-89, FR-90, FR-93)

1. Goal: the compiler and lint catch what is silent today; no behavior change.
2. Tasks:
   1. The eight flags, then `noUncheckedIndexedAccess`.
   2. `switch-exhaustiveness-check`; no `default` in the three effect switches.
   3. One map of server messages and one of client messages; one cast, in `net.ts`.
   4. Both settings key sets must be equal; the fake bridge is typed.
   5. One golden line per message type; the `notYet` list goes.
   6. Lint compares `wailsjs/` with a fresh copy.
   7. Plural forms are kept per language.
3. Done when:
   1. A planted screen, effect kind and Go-only setting each fail a gate.
4. Done (2026-12-28).
   1. All nine flags are on; no real bug was behind their 71 errors.
   2. App code narrows; tests take a value with `must()` (`src/testing.ts`).
   3. A new screen or effect kind fails the typecheck and lint.
   4. `ServerMessages` and `ClientMessages` in `protocol.ts` type every message.
      1. The one cast is in `net.ts`; `send` takes only its type's data.
   5. Go's `TestGolden` asks for a line per `Type…` constant.
      1. New lines: `explain`, `explained`, `restarting`.
      2. The Go field check walks the server's other messages too.
   6. A Go-only setting fails lint first, through `scripts/check-wailsjs.sh`.
      1. With fresh `wailsjs/` it fails the typecheck.
   7. `fromGo` has no defaults for missing fields: Go always sends them all.
   8. The fake bridge has Wails' types.
      1. Found: its hand-made cards had no `images`; Go always sends them.
   9. The plural forms are counted once per language.

### [x] 37.11 e2e checked, and in CI (FR-92, FR-94, FR-96, FR-97, FR-98)

1. Goal: e2e code is typechecked and linted, and CI runs it.
2. Tasks:
   1. **Owner:** questions 7 and 8.
   2. One typed `e2e/tests/app.ts` from the app's own types.
   3. `e2e/tsconfig.json` and a small lint set, in `mise run frontend`.
   4. A test that does not suit its deal fails, not skips.
   5. Screenshot waits run only with `SCREENSHOTS`; a shorter burst test.
   6. The CI job.
3. Done when:
   1. CI is green with e2e; `NOTICE` is current.
4. Done (2026-12-28).
   1. `window.fourSouls` has the app's types (`testHooks.ts`, `e2e/tests/app.ts`).
      1. The hand-written shapes are gone; lint refuses a new one.
   2. `mise run frontend` typechecks and lints `e2e/`.
      1. `@types/node` is in `e2e/` only.
   3. The types found two replayed updates that no server sends.
      1. A list of cards where a discard's top card belongs (19.73's test).
      2. Plain strings as the options of a slot prompt (19.9's test).
      3. Both tests passed before and after; no app bug was behind them.
   4. Three tests fail instead of skipping; each deal suits them today.
   5. `shot(page, name, ms)` waits only with `SCREENSHOTS`.
   6. The burst test plays 5 updates, not 20.
   7. CI runs `mise run e2e-small` on every push.
      1. The list is `e2e/small.ts`: 15 specs, 105 tests, Chromium.
      2. Here: 2 min 46 s with 2 workers.
   8. A release tag runs the full suite, one job per browser.
      1. No draft release without a pass.
   9. Waits for a push: neither new job ever ran on GitHub.
      1. Linux fonts and WebKit on Linux may fail a layout check.
      2. The time of the jobs is unknown.
      3. The release job is first tried by a trial tag (`vX.Y.Z-test`).

### [x] 37.12 The contract file (FR-79)

1. Goal: a value Go adds or moves fails a frontend test.
2. Tasks:
   1. A Go test writes `contract.json`: enum names, values and `text` codes.
   2. A Vitest test finds each value in the client, or in a "not used, because" list.
   3. It reads the engine source from the module cache and from a linked clone.
3. Done when:
   1. Removing a name from the client fails; so does a new Go constant.
4. Done (2026-12-28).
   1. `contract_test.go` writes `frontend/src/contract.json` from the Go source.
   2. `contract.test.ts` finds each value, or its reason in `unused`.
   3. No client behavior changed.
   4. Waiting for 37.9, listed there as gaps:
      1. `became` (FR-75) and `outside the game` (FR-76).
      2. `StepRoom` and `ChooseRecharge` (FR-77).
      3. A fix drops the entry; a new purpose title goes into `titles` there.
   5. Two new gaps, not fixed; they need a sub-step:
      1. Sack Head or XII. The Hanged Man looks at the room deck.
         1. The others read "keeps the top loot card on top".
         2. So the deck is wrong, and the place too when it went to the bottom.
         3. Where: `history.ts` `topChoiceText`.
      2. An order of replacements that ends in treasure, loot or a soul.
         1. Its outcome shows no line; only ¢, levels and Poker Chip have words.
         2. By code; not seen in a game.
         3. Where: `actions.ts` `outcomeLines`.
   6. FR-74 is not a value of this kind: card types are card data (37.9).
   7. Details: `docs/wiki/Frontend-tests.md` (Every value from Go is known).

### [x] 37.13 Store modules (FR-62, FR-70, FR-91, FR-95)

1. Goal: each machine in the store is its own tested module.
2. Tasks:
   1. **Owner:** question 9.
   2. Tests for the 14 surviving bugs first, then the moves.
   3. One module per commit: `messageOf`, `ui`, `seatPresence`, `replayPlayer`.
   4. Then `showUpdate`, `guideWatch`, and `seatMemory` last.
   5. Keep one Zustand store and one `AppState` (ADR 008).
   6. The site's lint rule also bans `**/store/**`.
   7. Table tests for the real bridge, with mocked `wailsjs`.
3. Done when:
   1. The planted bugs of the review fail a unit test.
4. Done (2026-12-28).
   1. Question 9 answered: the parts are in `src/store/`.
   2. `store.ts` went from 1,844 to 880 lines; its state is `state.ts`, 344 lines.
   3. The 14 bugs were planted again before the moves.
      1. Five failed a test already: S1, S7, S11, S13, S15.
      2. The other nine got one in `store.play.test.ts`.
      3. The bridge's three (B1 to B3) fail `bridge/calls.test.ts`.
      4. All 18 fail a test after the moves too.
   4. New parts: `seatPresence`, `replayPlayer`, `showUpdate`, `guideWatch`, `seatMemory`.
   5. Added to the plan, as the code asked for it:
      1. `state.ts`: `AppState` and the fresh tables, so no part imports the store.
      2. `tablePlayback.ts`: the queue, the effect on screen, how it all stops.
      3. `recentServers.ts`: the Recent list shares nothing with the saved seat.
   6. `attempts`, `hello`, `retry`, `settingsQueue`, `share` moved in too.
   7. `ui.ts` and `messageOf.ts` stay outside the folder: others use them without a store.
   8. Left in `store.ts`: the connection (`open`, hosting, `dropped`, `gameOver`).
      1. It maps each answer to the state and calls most other parts.
      2. A module would only pass them on; `connect.test.ts` tests it whole.
   9. No visible change: 400 random runs of the old and the new store.
      1. Games, replays, connections, guide, settings; answers late or failing.
      2. All 30,474 states and sent messages were the same, in the same order.
   10. Details: `docs/wiki/Client.md` (The store).

### [x] 37.14 Shared motion helpers (FR-41, FR-48, FR-66)

1. Goal: one zone lookup, one "calm" test, all times in `feel.ts`.
2. Tasks:
   1. `zones.ts`: build, parse and find a zone.
   2. `motionPref.ts`: scale, reduced motion, "calm".
   3. `pose.ts`: the shared pose maths.
   4. Move the times unchanged; a CSS loop reads them as variables.
3. Done when:
   1. Every helper has full unit tests; no visible change.

4. Done (2026-12-28).
   1. `zones.ts` builds, reads back and finds every zone name.
   2. `motionPref.ts` holds the scale, reduced motion and "calm".
      1. `viewScale` moved there from the store, `speedScale` from playback.
   3. `pose.ts` holds the maths of `draw.ts`, `choice.ts` and `tuck.ts`.
   4. Every time and curve is in `feel.ts`, unchanged.
      1. CSS reads them as `--feel-…` variables, set once in `main.tsx`.
      2. A test fails on a time or curve written in a CSS `animation:`.
      3. Hover and press transitions keep theirs; they are no animations.
   5. FR-48: `feel.tuck.gap` and the stale comment are gone.
      1. The weights of `give` and `steal` still differ: a change would show (37.15).
   6. Checked: what each motion starts, before and after, in 45 scenes.
      1. At normal, slow and "off" speed, and with reduced motion.
      2. Keyframes, times, curves, timers and computed CSS are the same.
   7. The calm rules that differ are listed in `Animations.md` (Calm today).

### [x] 37.15 One animation per idea (FR-43, FR-44, FR-45)

1. Goal: the double implementations are gone.
2. Tasks:
   1. The merges of the table in section E, one per commit.
   2. `hand-play` claims the card when it lands on the card itself.
   3. `tuck` restores what it hid.
   4. Merged rows and tags follow (CLAUDE.md 5.18).
   5. Decide one weight for `give` and `steal` on a lagging client (FR-48).
      1. Today a gift is "normal", a theft "minor" (ADR 027).
   6. A `hit-shot` from the big played card starts at the middle of card and caption.
      1. `zoneBox` would give the card alone, as `fly` does.
3. Done when:
   1. Frames at fixed times look the same before and after.

4. Done (2026-12-28).
   1. Merged, one commit each:
      1. The rising text: `FloatText`.
      2. `coin-shot` and `gift-coins`: `CentsFlight`, one row `cents-flight`.
      3. `FlyFromMiddle` is a `Fly` that starts large.
      4. `choice-grow`, `start-banner`, `start-wait`: `growIn.ts`; ids kept.
      5. The four breathing halos: one `@keyframes breathe`; rows kept.
      6. Pose maths, zone lookup and "calm" were merged in 37.14.
   2. Not merged: `hit-shot` and `roll-shot`.
      1. Tried in one commit, taken back in a later one.
      2. The roll's shot fades on a curve of its own, apart from its move.
      3. One function needs both sets of keyframes and a second animation.
      4. That reads worse than the two; they share their look in CSS.
   3. The Throw halo's swell keeps a keyframes of its own.
      1. So the other three halos get no transform.
   4. A shared motion's tag lists every id it plays; the inventory test reads it.
   5. Behavior fixes, tests in `e2e/tests/motion.spec.ts`:
      1. FR-44: `hand-play` claims a card it brings to its own place.
      2. If an effect brought the card already, `hand-play` shrinks where it is.
      3. FR-45: a tuck's backs show again with the next look at the deck.
      4. A shot from the big played card starts at the card; it was 70 px off.
   6. Checked: 20 scenes, a frame every 48 ms, before and after.
      1. At normal, slow and "off" speed, and with reduced motion.
      2. In Chromium and WebKit: places, sizes, opacity and texts are the same.
      3. The one difference is the shot from the big played card, as meant.
   7. **Owner:** task 5, one weight for `give` and `steal`, is not changed.
      1. Recommended: "minor" for both.
      2. ADR 027 already lists a stolen coin as minor.
      3. The counters and the history still show the result.
      4. Answer (2026-12-28): "minor" for both; done with 37.22.
   8. Found on the way: in WebKit a held `reveal` ended late; fixed as 19.315.
      1. It ends by the effect's time limit: 4 s, not 1.5 s.
      2. The same before 37.15; Chromium is right.
      3. The next effect waits; under load a `playback.spec.ts` test misses its 5 s.

### [x] 37.16 Calm and "off" everywhere (FR-38, FR-47)

1. Goal: reduced motion and speed "off" work for every row.
2. Tasks:
   1. **Owner:** questions 10 and 11.
   2. One calm rule per effect, through `motionPref.ts`.
   3. `Animations.md` gets a column: what each row does when calm.
   4. The differences to settle are in `Animations.md` (Calm today).
3. Done when:
   1. e2e with reduced motion plays every effect kind.
4. Done (2026-12-28).
   1. FR-38: with reduced motion nothing travels, turns or scales.
      1. One form, `calmFade`: in over 0.2 s, still, out over 0.2 s.
      2. A flown card shows where it lands; a shot glows on its source.
      3. Cents changing hands: the two texts, no coin.
      4. The view too: new cards, stack rows, icons, a flip, the Play group.
   2. Times are the motion's own, but for two.
      1. A flown card shows for 0.8 s, not 0.45 s: no path leads the eye to it.
      2. A shot glows for 0.6 s, not 0.45 s.
   3. FR-47: at "off" the five loops stand still and stay visible.
      1. So do the fan's, the dimmed cards' and the board frame's transitions.
   4. One rule: code asks `motionPref.ts`, CSS asks `:root[data-calm]`.
      1. `markCalm` keeps that mark; no `@media` rule is left.
      2. A test fails on `prefers-reduced-motion` anywhere else.
   5. `Animations.md` has the column "When calm"; a test wants every row filled.
   6. The rules website has no motion of its own.
   7. Tests: `e2e/tests/calm.spec.ts`, places and sizes on every frame.
      1. A new effect kind without a calm case fails the type check (37.11 adds it).
      2. On the old code every row of FR-38 and every loop of FR-47 fails.
   8. Checked: what each motion starts, before and after, in 45 scenes.
      1. At normal, slow and "off" speed: the same, but the stopped loops at "off".
   9. Found on the way, fixed as 19.317.
      1. The Lost Soul's sound should hold the next effect for 0.6 s (18.14).
      2. It held it for 0.6 ms: seconds were passed as milliseconds.

### [x] 37.17 A layer list that cannot lie (FR-49, FR-50, FR-51, FR-57, FR-60)

1. Goal: a trapped or unlisted layer fails a test.
2. Tasks:
   1. Fade a dead seat's contents, not the seat.
   2. `scanLayers(css)`: a pure function on parsed CSS.
   3. A trap audit in the e2e fixture, as for animation clashes; measure its time.
   4. Pairs for the 10 untested layers.
   5. The three false local numbers; the `--diagnose` check.
   6. ADR 015 and `Layers.md` follow.
3. Done when:
   1. The 7 planted mistakes fail.
4. Done (2026-12-28).
   1. All 7 planted mistakes fail: 6 in Vitest, the trapped layer in e2e.
   2. FR-49: a dead or kicked seat fades its parts.
      1. The cards of a hand darken instead: faded, they show through each other.
      2. A dead player's card held over the board stays bright.
      3. Screenshots: a faded hand differs by at most 15 of 255 per color.
   3. FR-50: `scanLayers` reads whole declarations, without comments.
      1. A small parser in the test; no PostCSS, so no new dependency.
      2. Code may not name a z-index at all.
   4. FR-51: `e2e/tests/stacking.ts`, run by the fixture on every open page.
      1. It costs about 4 ms a test, 52 ms at most (468 tests).
      2. It sees the page as the test leaves it; `layers.spec.ts` also asks mid-drag.
      3. The 10 layers have pairs; each fails when its layer drops to the bottom.
      4. `onTop` now also hits layers that let the pointer pass.
   5. FR-57: two new layers, `tip` and `other-hand`; the turn icons are isolated.
      1. Local numbers are -3 to 3, and `sky` is -10, so the two never meet.
   6. FR-60: `--diagnose` names a webview that traps the board's layers.
   7. One more wrong layer found and fixed.
      1. A hand card stopped at the board's edge was in `hand`, not in `drag`.
      2. Its aiming and hover rules won; the tutorial's dim covered it.

### [x] 37.18 An animation list that cannot lie (FR-39, FR-40)

1. Goal: a motion without a row fails a test.
2. Tasks:
   1. The test also sees `useAnimate`, `animate(`, `new Animation` and transitions.
   2. A transition carries `anim: <id>` or `anim: pointer`.
   3. Each row's Code column names the file that holds its tag.
   4. Rows for the motions of FR-40.
   5. A new use of a shared motion (`growIn`, `breathe`) needs its id in the tag (37.15).
3. Done when:
   1. The planted motions of the review fail.
4. Done (2026-12-28).
   1. The review's planted motions all fail, and one of each other kind.
      1. Each was planted in the real code, seen failing, and undone.
      2. The same cases are tests of `inventoryFaults` in `animations.test.ts`.
   2. The test parses the TypeScript and reads whole CSS declarations.
      1. Every use of the `motion` library counts, but for a short quiet list.
      2. A tag is a comment of its own; a tag above no motion fails too.
      3. The inventory test takes about 0.4 s.
   3. The Code column names every file that holds the tag.
      1. So the id of a motion in another file fails.
      2. Nine rows gained `components/calm.ts`, and `sky-drift` gained `sky.ts`.
   4. Four new rows: `hand-fan`, `card-dim`, `aim-ring`, `strip-dim`.
      1. The board's frame is in `board-my-move`.
      2. Another's aimed hand back is in `others-hold`.
   5. Nine transitions answer only the pointer: `anim: pointer`, no row.
   6. A shared motion's tag must list just the ids of its uses.
      1. Found by itself: any function or `@keyframes` tagged with several ids.
      2. So each use of `growIn`, `calmFade` and `breathe` has its own tag.
   7. What it cannot see is in `Animations.md` (What the test sees).
   8. No visible change: the app's build is the same, byte for byte.

### [x] 37.19 Draw less (FR-26, FR-27, FR-28, FR-29, FR-30)

1. Goal: an update draws the table once, and only what changed.
2. Tasks:
   1. A draw counter in the test hooks, with an e2e limit.
   2. An update with no effects shows in the same task.
   3. History rows are memoised.
   4. `share(prev, next)`: a pure module that keeps unchanged parts.
   5. Stable handlers per card, then `memo(Card)`; measure after each part.
   6. The card map is rebuilt only for a new language.
3. Done when:
   1. The table in section D is measured again.
   2. A click after an update that changed only the actions sends the new action.
4. Done (2026-12-28).
   1. Section D measured again, before and after in turns on one Mac.
      1. Median of the sessions, their spread in brackets; script and layout, ms.
      2. 6 sessions each in Chromium, 4 in WebKit, whose clock counts whole ms.
      3. The Mac was quieter than in the review, so compare the ratios.

      | Case | Renders | Chromium | WebKit |
      |---|---|---|---|
      | Update that changes nothing | 988 → 185 | 5.3 (5.2–5.4) → 1.9 (1.9–2.0) | 6 (5–6) → 3 (2–3) |
      | Own action and its answer | 1,480 → 524 | 6.2 (6.1–6.4) → 3.9 (3.4–4.0) | 13 (12–13) → 8 (8) |
      | Aim starts or stops | 494 → 271 | 3.7 (3.6–3.8) → 3.0 (2.9–3.1) | 7 (7) → 6 (6) |
      | Update, History open, 1,199 rows | 3,388 → 186 | 10.2 (10.1–10.6) → 3.3 (2.6–3.6) | 11 (11–12) → 4 (3–4) |
      | Settings save, same language | 613 → 0 | 3.4 (3.2–3.5) → 0.3 (0.3) | 3 (3–4) → 1 (1) |

   2. FR-26: an update with no effects shows in the task that brought it.
      1. A third draw came from ending an aim that was not there; gone too.
   3. FR-28: history rows are memoised.
      1. Alone it saved nothing: the seats were new objects, and each row reads them.
   4. FR-27: `share.ts` keeps unchanged parts; `Card` is memoised.
      1. A card's click holds no action; it asks what the table offers now.
      2. Not done: `PlayerArea`, `Board`; their props change with each update.
   5. FR-30: only a new language makes a new card map.
   6. FR-29: `e2e/tests/draws.spec.ts` holds exact numbers.
      1. It fails on the old code (3 table draws), without the memo, and with a stale click.
   7. No visible change: 1,389 updates of a real game, seen by two players.
      1. The page's elements were the same after each, before and after the change.
   8. Details: `docs/wiki/Client.md` (Drawing).

### [x] 37.20 Load, sky and sounds (FR-31, FR-32, FR-33, FR-35, FR-37)

1. Goal: a smaller bundle, and a menu that is smooth without a GPU.
2. Tasks:
   1. **Owner:** questions 12 and 13.
   2. The build drops translator notes, server keys and the gallery, and checks it.
   3. A Chromium test enters and leaves 10 games and compares the heap.
   4. `skyPace.ts`: slow frames hold the sky still; not under `--diagnose`.
   5. One sound path through the mixer, if the owner agrees.
3. Done when:
   1. Sky and sound are tried on the Linux laptop.
4. Done (2026-12-28); 3.1 still waits for the owner's Linux laptop.
   1. FR-32, FR-37: notes, server keys and gallery are out of the build.
      1. The app's main script: 844 → 652 kB; gzip 218 → 183.
      2. The website's: 830 → 639 kB; gzip 209 → 174.
      3. The build fails when one comes back (`leftovers.ts`).
   2. FR-35: `memory.spec.ts` plays and leaves ten games in one page.
      1. No leak: from game 3 to 10 the heap grows 0.96 MB, mostly code.
      2. It fails on a kept view, listener, node or big array.
   3. FR-31: `skyPace.ts`: four slow seconds in a row stop the sky.
      1. Slow: under 45 frames a second; the first second does not count.
      2. For the session; never under `--diagnose`.
      3. Drawn by software: 29 (26–42) → 60 frames a second.
      4. Its CPU use: 101 % → 4 % of a core.
      5. A screen of 30 frames a second stops it too.
   4. FR-33: every sound plays from decoded memory, in a commit of its own.
      1. 24 plays of 6 sounds asked Go 24 times; now 6.
      2. Start in Chromium: 4.2 → 0.1 ms; the first play 5.7 → 4.8 ms.
      3. Start in WebKit: 81 → under 1 ms; the first play 35 → 9 ms.
      4. All 34 files decoded: 8.3 MB; only played ones are kept.
   5. To try on the Linux laptop:
      1. The menu with `FOURSOULS_GPU_POLICY=never`: the sky stops after 5 s.
      2. The menu in a normal start: the sky keeps moving.
      3. `--diagnose`: numbers as before.
      4. Sounds: no delay, crackle or silence; the first one too.
      5. To go back on sounds: revert the commit "every sound plays from memory".

### [x] 37.21 One look in CSS (FR-52, FR-54, FR-55, FR-56, FR-58, FR-59)

1. Goal: buttons, panels and colors are each defined once.
2. Tasks:
   1. **Owner:** question 14.
   2. `tokens.css`; a color used 3 times or more must be a token (test).
   3. One ink panel, one backdrop, one cut-out button, one card button.
   4. The dead-class check becomes a Vitest test.
   5. Last: split `Actions.css` and `Table.css` by component; moves only.
3. Done when:
   1. Screenshots match, apart from question 14.
4. Done (2026-12-28).
   1. `tokens.css` holds the colors, the paper and gold faces and the letters.
      1. A color written three times, or a copy of a token, fails `tokens.test.ts`.
      2. Colors written out in the app's CSS: 557 uses before, 349 after.
      3. The two pick glows are one: `#b3e9ff`.
   2. `looks.css` draws what many places share.
      1. Boards: the ink panel, the plain plate, the backdrop.
      2. Buttons: `cut-button`, `flat-button`, `card-button`.
      3. A button names its look by its class; the selector lists are gone.
   3. Question 14: draft cards are `card-button`s and lie straight.
   4. `classes.test.ts` fails on a class no code sets.
      1. `.lan-head` and `.records-line` are gone.
      2. The vote's Cancel was already fixed by 37.4.
   5. `Actions.css` and `Table.css` are split into 14 files, by component.
      1. The built bundle has the same 900 rules.
      2. A script listed each pair of equal weight that changed order.
      3. One pair could matter; its losing rule was removed first.
   6. The app's CSS: 6,583 lines before, 6,446 after.
   7. Kept different on purpose:
      1. End turn, the turn icons, Throw and the replay's speeds have own shapes.
      2. The bubble has no ink edge in its shadow; the ability dialog is 94 % solid.
   8. Kept as it was, but it looks like drift:
      1. Cancel, View board and Give ¢ do not sink when pressed.
      2. The dialog's Give does not rise under the pointer either.
      3. Disabled still has several looks: Pass, Give ¢ and End turn have their own.
      4. On the table, the browser draws the focus ring, not the gold one.
      5. A gone present's mark is small: its larger size never won.
   9. Changed, but in no still picture:
      1. Pass shows the hand pointer.
      2. The cut-out buttons share one hover timing, 80 and 160 ms.
   10. Checked: old and new CSS on the same page, in the e2e tests' states.
      1. Chromium and WebKit, English and Russian, and 150 % at 1920×1080.
      2. 2,620 states: the computed styles of every element, also hovered,
         pressed, focused and disabled.
      3. A pair of screenshots of each; the draft is the one visible change.
      4. The replay bar's edges are smoothed differently in Chromium.
      5. That is at most 67 of 255, on 25 to 1,300 edge pixels.
      6. Elsewhere at most 10 of 255; WebKit's gradients differ by up to 4.
      7. About 120 states were moving: there only the styles compare.

### [x] 37.22 History and playback modules (FR-42, FR-63, FR-68)

1. Goal: event words, effects and pacing are separate modules.
2. Tasks:
   1. **Owner:** question 15.
   2. `effectKinds`: an effect, or why none, for every engine event; tested.
   3. The missing animations the owner picks.
   4. `history/`: entry, lines, strip, undo, look.
   5. `effects.ts`, `pace.ts` and the queue in `playback.ts`.
   6. A destroyed bonus soul leaves the game: the 37.9 fade (`card-leave`).
   7. `give` weighs "minor", as `steal` does (37.15, owner); ADR 027 follows.
3. Done when:
   1. Recorded games give the same history lines before and after.
4. Done (2026-12-28).
   1. `history.ts` (1,128 lines) is `history/`: entry, lines, strip, undo, look.
   2. `playback.ts` (921 lines) is `effects.ts`, `pace.ts` and the queue.
   3. Two commits only move: no line changed but the imports.
   4. Compared over 2,261 recorded games, 93,420 updates, seen by three viewers.
      1. The rows, the strip, the moves and the Undo button are the same.
      2. After the moves the effects and their weights are the same too.
      3. 40,000 random updates with every event kind: the same.
      4. After the three animations only they and the gift's weight differ.
   5. `effectKinds`: 33 of the 87 kinds play an effect; 54 say why none.
   6. The new animations use motions the table had.
      1. `destroyed` fades in place (`card-leave`); a bonus soul too.
      2. `lost_cents` pops up "−3¢" in red (`popup`).
      3. `cursed` flies from its slot, the deck or its old holder (`fly`).
   7. `give` weighs "minor".
   8. Later (question 15): `gave_card` and `moved_to_deck`.
   9. `entriesFor` and `effectsFor` are still one long `switch` each (37.23).
   10. Found, not fixed: an attackable item that died (Punching Bag) fades.
      1. Its `discarded` comes later and flies from the treasure deck, as before.
      2. By code; not seen in a game.

### [x] 37.23 Card, table and host screen (FR-65, FR-67, FR-71)

1. Goal: components draw; hooks and pure functions decide.
2. Tasks:
   1. **Owner:** question 16.
   2. `useZoom.ts`, `CardBadges.tsx`, `cardLines`.
   3. `tableState(game, flags)` and `useAims`.
   4. `formOf` and `setupOf` for the host form, with a round-trip test.
3. Done when:
   1. The hover, aim, arrow and choice specs pass in both browsers.
4. Done (2026-12-28).
   1. FR-65: `Card.tsx` had 892 lines, now 313; its complexity went from 81 to 24.
      1. `useZoom.ts`, `useCardFlip.ts`, `CardBadges.tsx` and `CardFace.tsx` are its parts.
      2. `zoomOf` in `zoom.ts` builds the zoom data, once.
      3. `cardLines.ts`: what the zoom says beside the card.
   2. FR-67: `Table`'s complexity went from 73 to 32.
      1. `tableState.ts`: may the player act, what holds the game, what covers the table.
      2. `useAims.ts` and `useOffers.ts`: the game's own aims, and each card's offer.
      3. Its markup stays whole: a split would only pass the flags on.
   3. FR-71: `HostScreen`'s complexity went from 34 to 12.
      1. `formOf`, `setupOf` and `hostPlan` in `hostSetup.ts`.
      2. `HostOptions.tsx`: the detailed options.
   4. Question 16: ESLint's `complexity` at 25, for the website and the tests too.
      1. 20 functions have an exception with its reason on the line before.
      2. `HandCard` has its one in `eslint.config.js`, until 37.24.
      3. A planted function over the limit failed the lint; so did an exception with no need.
   5. The two big moves are commits of their own.
   6. No visible change: the old and the new build, side by side.
      1. 660 table states from the e2e games, one in five under five other flags too.
      2. 32,443 cards hovered and right-clicked, then clicked; 2,408 clicks did something.
      3. The elements, the zooms and what the clicks send were the same.
      4. A smaller set the same in WebKit, and with text cards.
      5. 400 random host setups with 8 changes each: the same page, save and game.
      6. Screenshots: 4 of 53 differ, on at most 17 edge pixels.
      7. That is noise: repeated, those states are equal, and old against old differs too.

### [x] 37.24 The hand card's hold (FR-64)

1. Goal: a pure `handHold.ts`: state and event in, state and commands out.
2. Tasks:
   1. **Owner:** question 17.
   2. Tests of every transition first, from ADR 027.
   3. The component only maps events and runs commands.
3. Done when:
   1. Mouse, touch and target cards work in both browsers.
4. Done (2026-12-28).
   1. `handHold.ts`: six modes, 15 events, 17 commands; pure.
      1. `components/useHandHold.ts` makes the events and runs the commands.
      2. `HandCard.tsx`: 623 lines, now 206; it draws.
   2. A test case per transition, each with its source in UC-13, ADR 027 or 37.3.
      1. Random runs: 3,000 seeds each for a play card, a target card and a hand of three.
      2. 72 planted faults: each fails a test.
   3. The first commit changes no behavior.
      1. Compared: 12,000 random actions of mouse, touch and keys, both browsers.
      2. The same classes, places, store and motions after each action.
      3. The one real difference: a card clears `store.held` only when it is its own.
   4. The second commit fixes what the code did against ADR 027 and UC-13.
      1. A right click during a drag: WebKit played the card, Chromium left it stuck.
      2. Two cards could be held at once, one by a click and one dragged.
      3. A card could be dragged while another one aimed.
      4. A target card flicked onto the board on its way home jumped to the fan.
   5. e2e: a hand card dragged by touch, to the board and to a target.
      1. Chromium gets real touches; Playwright's WebKit can only tap.
      2. There the test sends the pointer events a finger makes (`finger.ts`).

### [x] 37.25 Website structure (FR-69, FR-106, FR-107)

1. Goal: `draft.ts` is five small files.
2. Tasks:
   1. `site/draft/`: model, edit, link, payload, steps; tests move along.
   2. Shared card lookup, `CopyLink` and `Expectation`.
   3. Items keyed by place.
3. Done when:
   1. No behavior change, apart from FR-107.
4. Done (2026-12-28).
   1. `site/draft/`: model, edit, link, payload, steps; one test file each.
      1. `testDrafts.ts` holds the drafts those tests share.
      2. No barrel file: each view imports the file it needs.
   2. `cardLookup` serves every step and the check view.
   3. `CopyLink.tsx` and `Expectation.tsx` serve the check view and Review.
   4. FR-107: Remove on Characters takes one copy, by its place.
      1. It uses `removeCard`, as Players' cards does; `removeItem` is gone.
      2. The list of differences had the same key mistake; fixed too.
      3. Both tests failed on the site built from the old code.
   5. Same pages before and after: DOM equal, screenshots within noise.

### [x] 37.26 Card kind and owed attack from Go (FR-74, FR-78)

1. Goal: the engine answers, the client draws.
2. Tasks:
   1. **Owner:** question 18.
   2. Go sends each card's `kind` from one table shared with `cardgen`.
   3. The view sends the owed attack; engine repo first (CLAUDE.md 5.27).
   4. Old records keep the old path.
   5. An outcome names who gains: Equality with Counterfeit Penny (found in 37.9).
      1. `outcomeLines` says "You gain 4¢" for another player's gain.
      2. Check every action of an outcome that has a player.
   6. The outcome of an optional replacement: Krampus with Lucky Toe (found in 37.9).
      1. Both options say "Nothing happens"; the preview takes the forgo.
   7. The Harbingers comes from outside the game, not from the monster deck (found in 37.9).
3. Done when:
   1. A guarded boss with an owed attack shows the right marks.
4. Done (2026-12-28).
   1. The engine part: its branch `step-37-owed-attack`, Version 0.5.21.
      1. An event's text is part of the step checksum, so the Version rises.
      2. Saves from 0.5.20 are then refused, as after every new Version.
   2. `view.owed` comes from the checks that refuse the end of the turn.
      1. A duty that can't be met is sent empty, so the client marks nothing.
      2. The turn's fields stay; `owedByTurn` reads them for old records and servers.
   3. One table of printed types: `pkg/card_db/kind.go`.
      1. `cardgen`, the app, the website and a record's cards read it.
      2. A type nobody knows is drawn grey and flies to no pile, not as loot.
   4. The protocol version stays 7: fields and one text are added.
   5. An outcome names every player; an optional effect shows both answers.
      1. The view works them out; no saved state changes.
      2. Also: "Then Bo picks the next card", when Bo orders his own cards.
   6. A card from outside the game comes from no deck.
      1. The Harbingers fades in and out in the middle, then pops in its slot.
      2. Friendly Ball's monster grows out of the ball.
      3. The Clicker's new starting item pops in with the character.
      4. The Harbingers put into discard fades (R-CARD-40).
   7. Found, not fixed:
      1. Two of Clubs doubles a loot as it happens; an outcome shows it undoubled.
      2. The Harbingers milled off the monster deck still flies to the discard.
         1. Its event must name the deck: a bot's memory reads it.
   8. After the push: `engine-unlink`, `engine-bump`, `TestContract`, every gate unlinked.
   9. Pushed with the owner's yes (2026-12-28): engine `v0.5.21` (`40ec0d6`), pinned.
   10. Merged with 37.30: `pileOf` takes the card, its kind from Go.
      1. A card no pile takes fades; one from a hand has no place to fade in.

### [x] 37.27 Cleanups (FR-72, FR-73, FR-84, FR-87, FR-109)

1. Goal: the small copies, dead exports and stale docs are gone.
2. Done when:
   1. A test asks for a `Client.md` row for each module.
3. Done (2026-12-28).
   1. FR-72: `deckKinds`, `cardName` (`cards.ts`) and `playerOf` (`table.ts`) are the only ones.
      1. They replace 1, 12 and 13 copies; `seatOption` replaces 3 on the website.
      2. The two delay functions of a choice share one.
      3. Left: the website's `deckNames`; a payload has no room deck.
      4. Left: `hpOf` finds a player by the seat or by the character.
      5. Left: two names in `effects.ts`; its context gives a card, not the map.
   2. FR-73: 8 dead exports and an unused parameter are gone.
      1. 28 values lost their `export`: only their own file uses them.
      2. `exports.test.ts` finds new ones; its list of exceptions has 8 entries.
   3. FR-84: the bridge takes the sounds' names from Go.
      1. `tsc` asks the fake bridge for a new sound's files.
      2. `sounds.test.ts` fails on a sound no code plays.
   4. FR-87: `modules.test.ts` asks for a row for each module.
      1. The app's are in `Client.md`, the website's in `Website-wasm.md`.
      2. A row of a file that is gone fails too.
   5. FR-109: `dateText` and `decimalText` in `i18n.ts` write in the app's language.
      1. The saved games, the records, the update's megabytes (`12,5`).
      2. The saved games now show dates as the records do.
      3. Lint fails on `toLocaleString()` and its kind without a language.
   6. Dead texts: none; `i18n.test.ts` checks that already.

### [x] 37.28 Dead connections (FR-07)

1. Goal: the app notices a silent connection.
2. Tasks:
   1. **Owner:** question 19.
   2. Reproduce it first with a dropped network path.
   3. No answer to an action, or a wake from sleep: `resync`, then reconnect.
3. Done when:
   1. The reproduction reconnects by itself.
4. Done (2026-12-28).
   1. Reproduced: a TCP proxy that stops passing bytes and closes nothing.
      1. Before: the app never noticed (watched for 2 minutes, both browsers).
      2. The server gave the seat up after 71 to 75 s; only the others saw a pause.
   2. The rule is ADR 006, Decision 4.8; the player's side is UC-07, 1g and 1h.
   3. `store/connectionWatch.ts` holds the waits; `giveUp` in `net.ts` ends the socket.
   4. An idle player needs a question every 30 s of silence; nothing else tells.
   5. The lobby asks with `list`, an old message; no protocol change.
   6. Not tried: a real sleep or a real network change in the Wails window (37.29).

### [x] 37.29 Final check

1. Goal: the step is ready for the owner's review.
2. Tasks:
   1. Every gate, `mise run e2e-games`, and an internal build.
   2. Repeat the review's planted bugs, layers and motions.
   3. A look at the real app on macOS and Linux.
3. Done when:
   1. The owner reviews.
4. Checked (2026-12-29), on the engine `v0.5.21`.
   1. Every gate passes; full e2e: 977 passed, 27 skipped, 0 failed.
   2. `mise run e2e-games`: 12 of 12 games.
      1. A run before failed one speed check; the check was wrong (19.319).
   3. Builds: without card images, and the internal one with them.
   4. The review's 46 planted bugs: 42 fail a unit test, before 23.
      1. Left: F1, F2, F3 and H2.
      2. F2 and F3 are lengths of a motion; H2 is a tie; F1 needs time to run back.
   5. All 7 planted layers fail: 6 in Vitest, the trapped one in e2e.
   6. All 5 planted motions fail; so do the new screen, effect kind and Go-only setting.
   7. macOS: `--diagnose` on the internal build says 60 fps, no late frame.
   8. Open, for the owner: a look at the app on macOS and on Linux.
5. Owner notes (2026-12-29): the step passes the review.

### [x] 37.30 The owner's choices after the pause

1. Goal: the four choices of 2026-12-28; one of them later.
2. Tasks:
   1. A destroyed card flies to its discard pile, not a fade in place (changes 37.22).
      1. The pile where the card really goes (R-MECH-23), from its kind.
      2. A card no pile takes, like a bonus soul, keeps the 37.9 fade.
      3. An attackable item that dies (Punching Bag): one motion, not two.
   2. Every button sinks when pressed and rises on hover, in one way.
      1. Cancel, View board, both Give buttons.
   3. Every disabled button looks the same: Pass, Give ¢ and End turn too.
   4. The gold focus ring on the table, as in the menus.
   5. The log file is its own step later: roadmap step 38.
3. Done when:
   1. A test fails for a button without the shared press and disabled looks.
   2. e2e: the destroyed card lands on its discard, in both browsers.
4. It runs before 37.27 and 37.29; the number is only the next free one.
5. Done (2026-12-28).
   1. A destroyed card flies to the pile of its own deck (`pileOf`).
      1. Items to the treasure discard; trinkets and the Lost Soul to the loot one.
      2. Curses and monsters' souls to the monster discard; a room's soul to the room one.
      3. A bonus soul, The Harbingers and a challenge's boss fade: no pile takes them.
      4. The Harbingers flew to the monster discard before, when discarded.
   2. Punching Bag flies once, with its `discarded`, after its rewards.
      1. Gus, a room that dies, now flies from its slot, as a monster does.
      2. The Revenant is eternal: it never dies.
   3. A card that flew off shows no more in its place: discarded ones too.
   4. `looks.css` draws the move, the disabled look and the ring for `button` itself.
      1. Cancel, View board and Give ¢ stayed up when pressed; Give did not move.
      2. The flat answers, − and + and the history's button had no move at all.
      3. Pass, Give ¢, End turn, − and +, the flat answers and Undo had disabled looks of their own.
   5. Kept, as it means something: "Looks" in `Client.md` lists it.
   6. The ring has ink under it, so it shows on the pale Christmas mat.
      1. The vote's picked answer hid its ring; it no longer does.
   7. Tests: `buttons.test.ts` and `e2e/tests/buttons.spec.ts`.
   8. Found as it was merged: an icon button did not always sink in WebKit.
      1. The button moves, another part of the icon comes under the pointer.
      2. WebKit takes that for a move and drops the pressed state.
      3. Icons in buttons take no pointer now: 0 of 40 runs, before 1 of 4.

## Parked

1. FR-34, thumbnails for the table: until Linux shows jank as cards arrive.
2. FR-36, one language at a time: until a third language comes.
