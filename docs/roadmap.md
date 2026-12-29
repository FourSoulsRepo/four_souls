# Roadmap

Global steps; each has a detailed file in [roadmap/](roadmap/).
Idea IDs refer to [ideas.md](ideas.md).
Each step ends in something that runs and is tested.

---

## Overview

| Step | Name | Result | Depends on | Status |
|------|------|--------|------------|--------|
| 1 | Foundation | Repo layout, CI, versions, legal splash | — | Done |
| 2 | Card data | Base Game data and images, scraped automatically | 1 | Done |
| 3 | Rules research | Rules downloaded from all sources; our rules text with stable IDs | 2 | Done |
| 4 | Engine core | General rules, stack, effect blocks, test tools | 3 | Done |
| 5 | Base Game cards | Every Base Game card implemented and tested | 2, 4 | Done |
| 6 | Server | Dedicated and hosted server, lobby, records | 4 | Done |
| 7 | Client | Playable table in the desktop app; internal play-test build | 4, 6 | Done |
| 8 | First release | **MVP:** 2–4 players, Base Game, over LAN | 7 | Done |
| 15 | Visual refresh | Table layout reworked after fouronlinesouls.net (paused) | 8 | Paused |
| 17 | Rollback | Other players can undo a mistaken event | 8 | Done |
| 16 | Localization | Menus, messages, and cards in several languages | 8 | Done |
| 14 | More sets | Gold Box, Four Souls+, Requiem, promos | 8 | In progress |
| 12 | Rules website | Engine in WebAssembly on GitHub Pages, in English and Russian | 8, 16 | In progress |
| 20 | Game feel | Hearthstone-like timing, impacts and pacing (ADR 027) | 8 | Done |
| 18 | Play-test | New-user check, play-test, docs check | 14 | In progress |
| 21 | Bindings by domain | Wails bindings split into packages under `bindings/` | 8 | Done |
| 22 | Test reliability | Bugs caught by tests before play tests (ADR 032) | 19 | Done |
| 23 | Bots | Standard and hard bots fill free seats in network games (ADR 033) | 8, 14 | In progress |
| 24 | Situation tests | Most card tests are situation files, not Go code (ADR 034) | 4 | In progress |
| 25 | Diagnostics | `--diagnose` measures the webview; later the game repairs itself (ADR 035) | 8 | In progress |
| 27 | Two vs two | Teams of two; a player's win is the team's (ADR 040) | 8, 23 | Done |
| 28 | Giving ¢ | A player gives ¢ to another; the receiver accepts | 8, 27 | Done |
| 29 | Russian card texts | Base Game V2 cards in Russian, read off the Russian images | 16, 18 | Done |
| 30 | Controls tutorial | A set-up 2-player game shows a table player the app's controls | 8, 23 | Done |
| 32 | Magic Marker numbers | Magic Marker changes every printed number; unbanned (ADR 046) | 14 | Done |
| 33 | Engine repo | The rules engine in its own repo, with its tests and CI (ADR 047) | 8 | Done |
| 34 | Engine review | Engine safe against bad input, better tested, cheap on 1 CPU and 1 GB | 33 | Done |
| 35 | Go review | Game repo Go code safe on a public server, simpler, tested, cheap on 1 CPU and 1 GB | 34 | Done |
| 36 | Engine module | The engine comes from `go.mod`, not a submodule (ADR 055) | 33, 35 | In progress |
| 37 | Frontend review | Frontend stable, fast and simple; animation and layer lists that cannot lie | 35 | Done |
| 38 | Log file | The app keeps a small log, so a crash can be looked up later | 37 | Not started |
| 39 | Website folder | The rules website in its own folder, apart from the app (ADR 026) | 12, 37 | In progress |
| 40 | Stable e2e tests | UI tests that pass under heavy load, and take less time | 22, 37 | In progress |
| 9 | Spectators | Viewers watch live | 8 | Not started |
| 10 | Replays | Records screen and replay player | 8 | Done |
| 11 | Learning | Rules viewer, sandbox, tutorial, bot | 8, 12 | Not started |
| 13 | Web client | Browser client served by the game server | 9 | Not started |
| 19 | Bugs | Every bug report, logged and fixed under the roadmap rules | — | Ongoing |
| — | Future | Not scheduled yet | — | — |

Step 3 reuses the browser scraping tool from step 2.
Steps 5, 6 and 7 can run in parallel.
Step 7 ends with an internal build on a partial card set.
Step 8 needs all Base Game cards from step 5.
After the MVP the order is 15, 17, 16, 14, 12, 18, 9, 10, 11, 13.
Status: a step is Done only after the owner approves it.
Step 12 moved before 18 (owner, 2026-11-06); it takes LR-08 and LR-09 from step 11.
Step 15 is paused (owner, 2026-10-26); work goes on with 17, then 16.
Step numbers stay as IDs; the table lists steps in work order.
Step 20 added (owner, 2026-11-06); it starts now, on the step 12 branch.
Step 20 done (owner, 2026-11-09); its open bugs go to play tests.
Step 21 added (owner, 2026-11-15); it runs on the step 18 branch.
Step 21 done (owner, 2026-11-16); it merges with step 18.
Step 10 starts now, before 9 (owner, 2026-11-16); it runs on the step 18 branch.
Step 10 done (owner, 2026-11-16); it merges with step 18.
Step 23 added (owner, 2026-11-16) as step 21; it takes the bot from step 11.
It became step 23 at the merge with main, whose steps 21 and 22 came first (2026-11-17).
Situation tests were step 23; they became step 24 at the merge with bots (owner, 2026-11-18).
Step 25 added (owner, 2026-11-18): Linux is slow; `--diagnose` first, self-repair after.
Step 18 items 18.28–18.32 run on the step 25 branch (owner, 2026-11-19).
Items 18.30–18.38 run on the step 23 branch (owner, 2026-11-24).
Step 27 added (owner, 2026-12-04): 2 vs 2 (GS-05, Q-03).
Step 28 added (owner, 2026-12-14): giving ¢ (GS-14, Q-05).
Step 28 done (owner, 2026-12-14): merged into `main`.
Step 27 done (owner, 2026-12-15): merged into `main`.
Step 29 added (owner, 2026-12-15): Russian card texts (LO-10).
Item 3.9 added (owner, 2026-12-15): Discord rules corrections, on the step 29 branch.
Items 3.10, 3.11 added (owner, 2026-12-15): compare S-DCR with our rules, then tests.
Item 3.12 added (owner, 2026-12-15): trigger targets on the stack (ADR 042, Proposed).
Step 29 branch merged into `main` (owner, 2026-12-16): items 3.9–3.11 and step 19 fixes; step 29 itself not started.
Step 30 added (owner, 2026-12-19): controls tutorial for table players (LR-12).
Step 29 done (owner, 2026-12-22): on the step 30 branch; it merges with step 30.
Step 30 done (owner, 2026-12-22).
Step 32 added (owner, 2026-12-22): Magic Marker changes every printed number (CD-13).
Step 32 done (owner, 2026-12-23): on the step 32 branch, after steps 29 to 31.
Step 33 added (owner, 2026-12-23): the rules engine moves to `FourSoulsRepo/rules_engine` (A-01).
Step 34 added (owner, 2026-12-23): engine review; findings first, fixes later.
Step 34 done (owner, 2026-12-23): merged into `main`.
Step 35 added (owner, 2026-12-23): Go review of the game repo; findings first, fixes later.
Step 35 done (owner, 2026-12-24): merged into `main`; 35.21 (server repo) stays parked.
Step 36 added (owner, 2026-12-26): the engine as a Go module (ADR 055).
Step 37 added (owner, 2026-12-27): frontend review; findings first, fixes later.
Step 37 paused and resumed (owner, 2026-12-28); the state is in its file.
Step 38 added (owner, 2026-12-28): a log file; the crash screen (UC-63) can then name it.
Step 37 done (owner, 2026-12-29): the review passed; merged into `main` with step 36.
Step 39 added (owner, 2026-12-29): the rules website moves to `frontend/site/`.

---

## 1. Foundation

1. Repo layout
   1. `pkg/rules_engine`, `pkg/card_db`, `pkg/record`: own Go modules.
   2. `internal/protocol`.
   3. Entry points: `main.go`, `cmd/server`, `cmd/website`.
2. CI on GitHub Actions
   1. Go tests, frontend build.
   2. Engine built for `js/wasm` from day one.
   3. App built for Windows, Linux, macOS (x64 + ARM).
3. Build tags: embedded and external files.
4. App and engine versions in the main menu corner.
5. Fan-game notice on start; same notice on the server console.
6. Ideas: PR-01, PR-02, A-01, A-02, A-04, A-09, A-10, A-13, A-14, B-01, B-02, L-01, L-02.

## 2. Card data

1. Scraper in the separate `FourSoulsRepo/tools` repo
   1. Official site via a real browser (Cloudflare check).
   2. Official TTS table for names and images.
2. `pkg/card_db`: text, stats, artists, versions.
3. Private image repo: WebP, one commit, one folder per set.
4. Fallback: blank cards with text when images are missing.
5. Card stub generator and card status report.
6. Scope: Base Game only.
7. Ideas: CD-01, CD-04, CD-06, CD-07, CD-08, A-11, TS-02, TS-03.

## 3. Rules research

1. Download rules from all sources with scripts.
   1. Solve Cloudflare checks with the browser tool from step 2.
2. Collect Base Game rules from all sources.
3. Write our rules text with stable rule IDs.
4. Check Ed's rulings against current rules.
5. List open questions: mulligan, first player, others.
6. Ideas: R-01 – R-07.
7. Later: the Discord rules corrections channel, its screenshots read by OCR (3.9).
8. Later: S-DCR rulings compared (3.10), made into tests (3.11).
9. Later: trigger targets chosen on the stack (3.12, ADR 042).

## 4. Engine core

1. Game state, turn phases, priority, the stack.
2. Pending actions that card effects can rewrite.
3. Reusable effect blocks.
4. Deterministic RNG; seed stays on the server.
5. One view filter for player, viewer, judge.
6. Allowed actions per player.
7. Situation payload format and test runner.
8. Fuzz test harness: all-cards and focused modes.
9. Ideas: A-05 – A-08, N-04, LR-04, LR-07, TS-05.

## 5. Base Game cards

1. Implement every Base Game card, test-first.
2. Interaction tests for card combinations.
3. Card status report shows 100% for Base Game.
4. Ideas: R-05, TS-01, TS-04.

## 6. Server

1. Protocol between client and server.
2. Dedicated server and hosting from the app.
3. Lobby: create, join, sets, collection check.
4. Character picking modes and bans; two-level match setup.
5. Auto-skip, "Skip all", response timer.
6. Reconnect, pause, vote to kick.
7. Match records: autosave, retention, checksums.
8. Ideas: N-01 – N-09, N-11, CD-02, CD-03, GS-01 – GS-06, GS-09, GS-10, A-12, RP-01, RP-03, RP-05, RP-07 – RP-09, RP-12.
9. Save a game and continue later with the same players.

## 7. Client

1. Main menu: host, join, settings.
2. Table for 2–4 players, Hearthstone-style flat cards.
3. Drag and drop, animations, card zoom.
4. Stack panel, history panel, turn indicator, counters.
5. Response UI: allowed actions, skip, timer.
6. Settings: fullscreen, theme, game mat, animation speed.
7. Touch-friendly; tested on Linux.
8. Internal play-test build on the cards done so far.
8. Ideas: M-01, V-01 – V-08, ST-01 – ST-03, ST-05, ST-06, B-06, N-11.

## 8. First release (MVP)

1. Full Base Game for 2–4 players over LAN.
2. Release pipeline: archives for all platforms.
3. `README.txt` and wiki page for OS warnings.
4. Stable app identity; no code signing.
5. Ideas: B-03 – B-05, L-03.
6. Card rulings from Yuggy and Discord become tests, before the play-test.
7. No page scroll and no drag selection, before the play-test (V-10).
8. Stack shows whom it waits for, before the play-test (V-11).
9. Wiki in three groups: players, server admins, developers (DO-01).
10. Stolen card shown to the thief and the victim (V-14).
11. Audit card lists for leaks of hidden cards (A-16).
12. LAN games found without typing an IP (N-13).
13. Game passwords (N-14).
14. New-user check, play-test and docs check: moved to step 18.
15. Dice looks: a real dice texture; core for choosing one (V-19).
16. Seamless server restart and idle game limits (N-20).

## 9. Spectators

1. Viewers join a live match.
2. Live view; viewer count for players.
3. Viewers never slow the game.
4. Outdated clients still watch with blank cards.
5. Judges and viewer delay: moved to Future.
6. Ideas: SP-01, SP-03, SP-05, CD-09.

## 10. Replays

1. Records screen: list, watch, export, delete.
2. Replay player: speed, pause, step, jump to turn.
3. Show or hide hands.
4. Engine check: dropped for now (owner, 2026-11-16).
5. Ideas: RP-02, RP-04, RP-10, RP-11, M-01.
6. Replays never show live aiming or hover (N-15).
7. Records keep a view per step; replays need no engine (ADR 031).
8. Only records made from now on can be watched; no migrations.

## 11. Learning

1. Rules text viewer in the app.
2. Sandbox on the game table; export payload and link.
3. Tutorial lessons.
4. Seeded and free practice games; the bot moved to step 23.
5. FAQ from frequent rules questions: moved to 12.6.
6. Ideas: LR-01 – LR-06.
7. Any event on the stack in payloads: moved to 12.5.
8. Sandbox tools modelled on the fouronlinesouls.net cheat menu.
9. BoardGameGeek rules forum: a source for the FAQ and tests (R-02, 12.6).

## 12. Rules website

1. Engine compiled to WebAssembly.
2. Simple sandbox: payload or link in, answer with reason out.
3. Rules text with links by rule ID.
4. Hosted on GitHub Pages.
5. Ideas: A-03, LR-08, LR-09, LR-10.
6. Step-by-step stack resolution (LR-10).
7. FAQ from frequent questions: moved from 11.
8. Any event on the stack: moved from 11.
9. Russian rules text and a language switch on the site.
10. Russian app interface, shared with the site (owner, 2026-11-06).

## 13. Web client

1. React client built for the browser.
2. Served by the game server; play and watch.
3. Images only if the image folder is present.
4. Ideas: A-15.

## 14. More sets

1. Gold Box, Four Souls+, Requiem, Warp Zone, promos.
2. Detailed setup: Bonus Souls, Rooms, deck ratios.
3. Optional removal of multiplayer-only cards.
4. Ideas: CD-02, GS-07, GS-08, CD-11.
5. Deck ratios never reveal the dealt decks (A-16).
6. Reprints add copies; every copy keeps its own art (CD-12, ADR 010).
7. The host picks the card sets; the Base Game is always in (14.6).
8. Switch character and eternal item art between reprints (V-32, 14.7).
9. House rule option: no damage loops at 0 HP (GS-12, 14.8).
10. Host bans cards before hosting (GS-13, 14.9).
11. Tests ban stat-changing monsters for fixed deals (14.10).
12. Draft pick screen for normal games, no bans (GS-01, 14.11).
13. Ban list in the host screen (GS-13, 14.12).
14. Requiem: rooms on the table (14.13).
15. Requiem: attack a player or an attackable item in the app (14.14).
16. Requiem: two-sided cards (14.15).
17. Landscape cards as sharp as portrait ones (14.16).
18. Challenges: a game mode; co-op How the Krampus Stole Christmas (GS-11, 14.17 – 14.26).
19. Later: solo challenges (14.27), Krampus competitive variant (14.28).
20. Challenge: Trick or Treat, co-op (14.29 – 14.34).

## 15. Visual refresh

1. Study fouronlinesouls.net: start a game with a bot.
2. Borrow layout and readability ideas; copy no assets.
3. Rework the table; keep e2e tests and screenshots green.
4. Ideas: V-09.
5. Check Hearthstone again; the table must not feel like poker (V-13).
6. Attack animation: the attacker hits the monster (V-12).
7. Responsive, simple, informative UI (V-15, V-18).
8. Drag cards onto the table or a target, Hearthstone-style (V-16).
9. Real-looking dice, thrown by a button (V-17).
10. Everyone sees the roller's own dice look (V-19).
11. The game always shows clearly when it waits for the player (V-20).
12. Everyone sees what the active player is doing now (V-21).
13. Compare with Hearthstone screenshots from the internet (V-22).
14. Table areas keep their size when a zone empties (V-23).
15. Game mat images as the background; colors without images (V-24).
16. Mats and dice in WebP, like the cards (V-25).
17. Card backs on decks and opponent hands (V-26).
18. Study counters, stack window, and cheat menu of the reference (V-27).
19. Play a card by one click or by drag; a setting picks (V-28).
20. No number badges on cards (V-29).
21. Turn action icons with hotkeys (15.12).
22. Stack panel and history strip with icons (15.13).
23. Counters and live stats on the cards (15.14).
24. First study how Hearthstone aims at targets (15.15).
25. Big sub-steps split into one-session ones (15.16 – 15.31).
26. Aiming like Hearthstone: arrow, start, cancel (15.32 – 15.34).
27. Others see live aiming; never recorded (N-15, 15.35, 15.36).
28. Hit and death marks: starbursts, red HP, skull (15.37).
29. Souls as Hearthstone-style crystals, left of the character (V-30, V-31, 15.39).
30. Isaac fonts, foursouls.ru banner and background (V-33 – V-35, 15.40 – 15.42).
31. Everyone sees the first-player roll (GS-06, 15.43).
32. "Buy" and "Attack" declarations on the stack (V-36, 15.44).
33. After the game, all hands are revealed (V-37, 15.45).
34. Failed effects show in the history (V-38, 15.46).
35. Damage a player takes names its card (play test, 15.47).
36. Stack and history rows fade and slide (V-39, 15.51).
37. Played cards fly hand → stack → discard (V-40, 15.52).
38. Icons for the sources of HP and ATK boosts (V-41, 15.54).
39. Curses left of the player (V-42, 15.55).
40. Soul cards shown by hovering a soul crystal (V-43, 15.56).
41. Purchases shown in the history (V-44, 15.57).
42. "Choose one-" cards ask in a dialog like The Bone (V-45, 15.58).
43. Dice throw split into engine, server, button, animation, last roll (15.59 – 15.63).
44. Stack and history tell every play: who did what (V-51, 15.88 – 15.91).
45. Real stats: breakdown, temporary icons, fight odds (V-41, 15.92 – 15.94).

## 16. Localization

1. Translation layer for the frontend; ADR picks the library.
2. Server sends message keys and values, not text.
3. Card names and text from card_db translations.
4. Language setting; first extra language: Russian.
5. Ideas: LO-01 – LO-08, B-07.
6. Interface in English only; Russian gets card names first.
7. Checks and screenshots for translators; card images per language.
8. Setup scripts for developers and translators.

## 17. Rollback

1. Owner decides limits: hidden info, dice, who must agree.
2. Engine undoes the last event from a saved state.
3. Soft: only other players can roll back; never the author.
4. History and records show the rollback.
5. Ideas: N-12.
6. Dice keep their value after a rollback (N-12).
7. Three modes: Disabled, Soft, Godmode (N-12).
8. A majority of the other players decides (N-12).
9. Soft: a played card can be undone until a deck card shows (17.6).
10. One Undo button undoes one move at a time (17.7).

## 18. Play-test

1. A new user starts the app from the README alone.
2. Full games with 2, 3, 4 players on all sets so far.
3. Docs match the app: use cases, README, ADRs.
4. Moved from step 8 (8.4–8.6): more cards make a better test.
5. Ideas: B-04, B-05.
6. Review the multi-instance solution (UC-16).
7. Every sound at one loudness (AU-04, ADR 022).
8. Player death sound (AU-06).
9. Treasure gain sound (AU-07).
10. Russian card images for the Base Game V2 (LO-07, 18.20).
11. Update button in the main menu (B-08, 18.21–18.24).
12. Host screen: a line before Detailed, options in groups (GS-10, 18.25).
13. Dice value choices show dice, not buttons (V-57, 18.27).
14. Every effect on a player shows on the table (V-58, ADR 037, 18.28–18.32).
15. Only hidden effects show; must attack on the button (ADR 037, 18.33–18.37).
16. A server's address in a browser shows a help page (N-24, 18.39).
17. No arm64 app for Linux and Windows; for-poor archives listed last (18.40).

## 19. Bugs

1. Every bug report from play gets an item in `roadmap/19-bugs.md`.
2. Each fix follows the roadmap rules: tests, docs, screenshots, review.
3. Open the whole time; never closed as a step.

## 20. Game feel

1. Study a Hearthstone-based client; numbers only (ADR 027).
2. Fast strike, hits by size, damage that stays.
3. Hand and table hover, drag tilt, loot draw with a look.
4. Turn start order, others' plays paced, End turn states.
5. Counting counters, catch-up by importance, others' hands live.
6. One sound per moment; response timer only near its end.
7. Ideas: V-54, V-13, V-22.
8. Artists and translators credited like the reference (CD-14).
9. Deck choices show deck backs, not buttons (V-56).

## 21. Bindings by domain

1. One package per domain under `bindings/`, as in ytmemchat_wails.
2. `App` is not bound; it keeps only the Wails context.
3. No change the player sees; the bridge API stays.
4. Ideas: A-17.

## 22. Test reliability

1. Fuzz checks that every state change is named in an event.
2. The client reads every view field the server sends.
3. e2e plays with animations off; animation tests opt in.
4. Each e2e test has a fixed deal (ADR 032).
5. e2e waits name the exact store state they need.
6. Long games stay under a size and speed limit.
7. Ideas: TS-07 – TS-12.

## 23. Bots

1. Bots of two levels, standard and hard, on free seats of a network game.
2. Honest: a bot plays an imagined game built from its own view.
3. Moves are judged by trying them on copies; no per-card advice.
4. The host adds bots in the lobby; solo play runs on the app's server.
5. Bots in challenges, saves, restarts and records.
6. An arena measures strength: hard over standard over random.
7. Ideas: N-21, LR-06; decision: ADR 033.

## 24. Situation tests

1. The situation format grows to cover most card tests.
2. Forced dice, deck tops, counters, several steps, richer checks.
3. Each set runs its own situation files in `go test`.
4. A file names its source (CLAUDE.md 5.25).
5. Simple tests move to files; complicated ones stay in Go.
6. Files grouped by card, interaction or rule area.
7. Ideas: TS-13, LR-04, R-03.

## 25. Diagnostics

1. `--diagnose`: a system report and webview frame rates.
2. Each known WebKitGTK switch runs in its own window and is compared.
3. The report goes to the terminal and a file the player can send.
4. Later: the game measures itself and offers the best switch.
5. Ideas: B-09.

## 26. Situation constructor

1. A wizard on the website builds a situation step by step.
2. Breadcrumbs; a step back keeps later answers.
3. English card thumbnails in the `.wasm`, on the public site.
4. Ends with a question about one move, or the stack step by step.
5. Base set first.
6. 12.4 moves here.
7. Ideas: LR-11, LR-10; decision: ADR 038.

## 27. Two vs two

1. 4 players in two teams; turn order A A B B or A B A B.
2. A player with 4 souls wins with their teammate.
3. The host sets the teams in the lobby, or random seats.
4. Ideas: GS-05; rules Q-03; decision: ADR 040.

## 28. Giving ¢

1. A player with priority offers ¢ to another player.
2. The receiver accepts or declines.
3. Social Goals! goal 3 becomes possible.
4. A detailed-setup option, on by default; off in challenges.
5. Ideas: GS-14; rules Q-05, R-BARTER-01 to R-BARTER-04.

## 29. Russian card texts

1. Base Game V2 texts read off the Russian card images (18.20).
2. One card group per sub-step; characters first.
3. The client shows the text in the chosen language; English is the fallback.
4. Ideas: LO-10, LO-04, LO-06; decision: ADR 021 item 13.

## 30. Controls tutorial

1. For players who know the rules but only played the table game.
2. A set-up 2-player game with a fixed deal and dice.
3. Step by step from the start of the game to the end of the turn.
4. Shows where souls, ¢, HP and the rest are on the table.
5. Shows what the app does by hand and which control does the rest.
6. Offered on the first start; always listed under "Learn to play".
7. Ideas: LR-12; not the rules lessons of 11.6.
8. Isaac against Judas; ends with Butter Bean! on Judas's turn; no record; app only.

## 31. Compare with the TS-Four-Souls engine

1. Their rules and tests against ours (owner, 2026-12-22).
2. Read only; their code is AGPL-3.0 and is never copied.
3. Results: bugs in step 19, rule questions, a list of tests to port.
4. Ideas: TS-14.

## 32. Magic Marker numbers

1. Every number in effect text may change, as on fouronlinesouls.net (owner, 2026-12-22).
2. A check against card_db finds numbers the engine misses.
3. Then Magic Marker leaves the ban (19.96).
4. Ideas: CD-13; decision: ADR 046.

## 33. Engine repo

1. `pkg/rules_engine` moves to the public `FourSoulsRepo/rules_engine` (owner, 2026-12-23).
2. The game repo keeps it as a submodule at the same path.
3. Engine-only tests, fuzz and sims tasks move with it.
4. Its own `mise.toml` and GitHub Actions; history linear, rebase only.
5. Ideas: A-01; decision: ADR 047.

## 34. Engine review

1. Eight agents review the engine, each from one angle (owner, 2026-12-23).
2. Angles: stability, KISS, tests, fuzzing, CPU, memory, hostile input, determinism.
3. Target server: 1 CPU, 1 GB RAM in Docker.
4. Findings first (`EV-NN` in the step file); fixes later, one sub-step at a time.

## 35. Go review

1. Nine agents review the game repo's Go code, each from one angle (owner, 2026-12-23).
2. Out of scope: `frontend/` and `pkg/rules_engine`.
3. Angles: concurrency, lifecycle, hostile input, CPU, memory, KISS, server extraction, tests, desktop app.
4. Target server: 1 CPU, 1 GB RAM in Docker.
5. Findings first (`GR-NN` in the step file); fixes later, one sub-step at a time.

## 36. Engine module

1. The engine comes from `go.mod`, pinned to a commit of its `main` (owner, 2026-12-26).
2. The submodule at `pkg/rules_engine` goes.
3. mise tasks link a local engine clone and move the pin.
4. Ideas: A-01; decision: ADR 055.

## 37. Frontend review

1. Ten agents review the frontend, each from one angle (owner, 2026-12-27).
2. Angles: stability, render cost, load and memory, KISS, React and TypeScript.
3. And: animations, layers and CSS, duplication, tests, website with accessibility.
4. Findings first (`FR-NN` in the step file); fixes later, one sub-step at a time.

## 38. Log file

1. The app has no log file; its errors go to the terminal only (37.6).
2. A player on Windows, or one who started it by a click, sees nothing.
3. Small, on the Go side: the frontend's errors go there too (`report.ts`).
4. To plan before the work: where it lives on each system, its size limit.
5. And: no names, addresses or tokens in it; nothing is ever sent.
6. The crash screen then names the file (UC-63).

## 40. Stable e2e tests

1. Ten agents review the UI tests (owner, 2026-12-29).
2. Main goal: they pass even at a very high CPU load.
3. They must still check the behavior of the app.
4. Findings first (`ET-NN` in the step file); fixes later, one sub-step at a time.
5. Rules for new tests: wiki `E2E-test-rules`.

## Future

Not scheduled; revisit after the MVP.

1. Relay server for viewers (SP-04).
2. Online server: accounts, lobby, matchmaking, rating (O-01).
3. Tournaments (TR-01 – TR-06, RP-06).
4. In-game chat (CH-01).
5. Co-op and solitaire modes (GS-11).
6. Phase stops (N-10).
7. Localization: moved to step 16.
8. Audio (AU-01, AU-02).
9. Card gallery (CD-05).
10. Keyboard shortcuts (ST-04).
11. Fan-made sets (CD-10).
12. Mobile apps (B-06).
13. Tournament tools, moved from steps 7 and 9.
   1. Ban and pick screen (GS-01 – GS-04 UI); server part is done.
   2. Judges: role, all-hands view, plain-text log (SP-02, V-04).
   3. Delayed view for viewers (SP-01).
   4. The plain draft pick screen moved to 14.11.
14. Magic Marker: every card lists the numbers it may change (CD-13).
   1. Planned in step 32 (owner, 2026-12-22).
   2. Done in step 32; the card is back in games (32.7).
15. Shuffle animation on the table (V-55); needs 22.3's event.
