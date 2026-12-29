# Step 40. Stable and faster e2e tests

Goal: a full `mise run e2e` passes on a machine under heavy load, takes less time, and still checks the app.

Ideas: TS-08, TS-10, TS-11; decisions: ADR 008, 032, 044.

Rules for new tests: [E2E test rules](../wiki/E2E-test-rules.md).

## State at the pause (owner, 2026-12-29)

1. State: 40.1 to 40.7 done, on `step-40-e2e-stability`.
   1. Merged into `main` on 2026-12-30 for the release of 0.10.1 (owner).
   2. Last full run: 1,013 passed, 27 skipped, 0 failed, 12.5 min.
2. Next: 40.18, then 40.8, with the clock of 40.7 (ADR 056); then 40.9 to 40.17.
   1. Best in two parts: `playback`, `motion`, `calm`, `stack`; then the pointer specs.
3. Before the release of 0.10.1 six tests of 40.8 were done early (see 40.8).
   1. Known to fail under `mise run e2e-stress` still: "another player's arrow glides out…", once.
4. The owner's answers (2026-12-29):
   1. The Games screen of 40.3 is right: Saved games first, from the top of the window.
   2. Back stays at the bottom of that screen: 40.18, first when work resumes.
   3. The engine fix of 40.10 (19.171) may be pushed when it is ready.
5. The suite is not faster yet; that is 40.11 to 40.14.

## Owner request (2026-12-29)

1. Review the e2e tests with up to 10 agents.
2. They are slow and often fail in full runs.
3. Main goal: stable tests, even at a very high CPU load.
4. They must keep their purpose: checking the behavior of the app.
5. Result: this step, the findings, and rules for future tests.

## How the review ran (40.1)

1. Ten agents: three over the whole suite, one on the helpers, six on groups of specs.
2. They only read: code, logs, kept evidence. No tracked file changed.
3. The main agent checked the most serious findings in the code.
4. "Confirmed": proven from the code, a log or a past failure.
5. "Suspected": it fits, but is not proven.
6. Raw reports: `.cache/40-review/` (local, not tracked).

## Trial under load (2026-12-29)

1. 14 suspect specs, both browsers, 5 workers: 276 tests in each run, commit `f99ec47c`.
   1. `playback`, `aim`, `arrow`, `hover`, `reasons`, `shell`, `stack`, `stats`.
   2. `pause`, `replay`, `crash`, `dead-connection`, `restart`, `save`, `start`.

| Busy processes | Load reached | Failed | Time against a calm run: median, p90 |
|---|---|---|---|
| 10 (one per CPU) | 20 | 0 | 1.08, 1.39 |
| 30 (three per CPU) | 43 | 0 | 1.06, 1.45 |

2. Busy processes hardly slow the browsers on this Mac.
   1. Suspected: macOS favors them over processes that never rest.
3. Slow full runs took 1.3 to 2.5 times as long; something else slowed those.
   1. Suspected: memory and swap, or other browsers and builds. Not measured.
4. So no finding below was reproduced by load yet.
   1. The races stand on code and past failures, not on this trial.
   2. It does not show that these specs are stable: once each, hardly slowed.

## Summary

1. How often it fails
   1. 76 full runs were logged from 2026-12-21 to 12-29; 18 failed.
   2. Many of those failures were real: a change under test broke both browsers.
   3. Without those, and after the fix of 19.279: 9 of 66 runs (14 %).
2. Load is not the only cause.
   1. Failed runs started at a slightly higher load; the data is too thin to prove a link.
   2. Both "lost Continue" failures came at a load of about 2 on 10 CPUs.
   3. So longer limits alone do not fix the suite. Most of it is races in the tests.
3. The main races
   1. A click lost in a list that other tests move (ET-01).
   2. A short effect looked for from the test side (ET-03).
   3. A made-up update fed before the real ones have arrived (ET-04).
   4. Times measured with a clock (ET-05).
4. Some tests check nothing, or not what their title says (ET-10 to ET-13).
5. One "flaky" test was right: the engine has a bug (ET-20, 19.171).
6. Time
   1. A calm full run: about 3,430 s of test time, 12 min of wall time.
   2. The same tests take as long as a week ago in a calm run.
   3. New tests added about 900 s; a loaded machine adds 30 to 50 %.
   4. Setup is about 30 % of it: starting games and editing saves.

## Findings

Severity: H high, M medium, L low.
IDs `ET-NN` are stable; new findings are appended.
Paths are under `e2e/tests/` unless they start with a repo folder.
Line numbers are those of commit `f99ec47c`.

### A. Races

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| ET-01 | H | Continue is clicked at a point on the screen. The saves sit under the shared Games list, whose rows come and go, so the click can miss. 19.14 fixed this for Join in `startGame` only | `saves.ts:155,157` (every test that edits a save); `save.spec.ts:44,50`; `start.spec.ts:185,186`; Join: `lobby.spec.ts:41,150,457` | Mechanism confirmed. Likely cause of 19.280 and 19.310: the kept page still shows Continue and has no seat. The missed click itself was not logged |
| ET-02 | M | A save is found by the players' names, not by its game id; two specs with the same names see each other's saves | `saves.ts:155,157`; same names in `aim`, `arrow` and `hidden-effects`; `--repeat-each` breaks `aim`, `arrow`, `copy`, `rollback`, `stats`, `two-sided`, `under` | Confirmed; one failure in a full run (19.244) |
| ET-03 | H | An effect that lasts 0.4 to 2 s is looked for from the test side. Playwright looks again only every 0.5 to 1 s, so it can miss it with no load at all | `playback.spec.ts` (about 15 places, list in the raw report); `motion.spec.ts:89`; `choice.spec.ts:220,321,450,476,478`; `actions.spec.ts:774,831`; `give.spec.ts:64`; `reasons.spec.ts:51,68`; `languages.spec.ts:161`; `aim.spec.ts:78`; `replay.spec.ts:119`; `controls.spec.ts` `rollHides` | Confirmed. Fixed one test at a time in 19.43, 19.77, 19.170, 19.277, 19.318 |
| ET-04 | H | A made-up update is fed while a real one may still arrive and replace it. Only `activePage` waits for all pages to be at one step (19.279); `startGame` does not | about 108 tests by a script count: `playback` 38, `table` 10, `actions` 8, `layers` 8, `windowCases.ts:20`, `strip`, `crash`, others | Mechanism confirmed by 19.278 and 19.279; not each test |
| ET-05 | H | Time is measured with a clock from the test side, or has an upper limit | `hover.spec.ts:88,126-137`; `choice.spec.ts:204`; `stack.spec.ts:165-186`; `arrow.spec.ts:245-279`; `motion.spec.ts:220`; `calm.spec.ts:162`; `shell.spec.ts:9-46` | Confirmed: one stall of 0.2 to 2 s fails them |
| ET-06 | H | A test acts in a window that is nearly over, or samples frames and needs one of them mid-motion | `playback.spec.ts:151` "a roll of several dice…", `:42` "a fast burst…" (15 s limit, about 1 s spare); landing places at `playback.spec.ts:1149-1400,2227,2291`; `stack.spec.ts:489`; `calm.spec.ts:213,230`; `strip.spec.ts:270`; `crash.spec.ts:79` | Confirmed from code and `feel.ts` |
| ET-07 | H | A test races the app's own timers | `dead-connection.spec.ts:102` (1 to 2 s spare); `restart.spec.ts:143-251` (retry delays); `pause.spec.ts:90`, `reconnect.spec.ts:66` (a click inside `toPass` can hang after it worked) | Confirmed from code |
| ET-08 | M | A box is read during a motion or a layout change, or two boxes in two reads | `arrow.spec.ts:101-146,186`; `aim.spec.ts:120`; `hand.spec.ts:36`; `under.spec.ts:218,265`; `settings.spec.ts:23`; `layers.spec.ts:31`; `controls.spec.ts` `ringOn`; `scale.spec.ts:82,122`; `game.ts` `expectFits`; `reach.ts:41` | Mostly confirmed from code |
| ET-09 | H | A click on an own card just after a load does nothing; the test then waits two minutes | `rooms.spec.ts:110`; `hidden-effects.spec.ts:173,200`; `effect-icons.spec.ts:143`; `choice.spec.ts:152,298,570`; `rollback.spec.ts:393` | Seen in 19.257 and 19.276. Cause suspected: the failed image is swapped under the pointer (an app bug in builds with no images), or a new step clears the selection |
| ET-37 | H | Tests that host by hand play the first-player roll animated; each tie adds seconds to a 30 s test. 19.120 fixed this in `startGame` only | `lobby.spec.ts:51`; `bots.spec.ts:99`; `teams.spec.ts:97` | Confirmed: the lobby test timed out in a full run on 2026-12-29 (19.326). Fixed the same day in `throwFirstRoll`, for every caller |

### B. Tests that do not check what they say

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| ET-10 | H | All checks are already true before the dropped connection is noticed | `pause.spec.ts:13` "a dropped player reconnects…" | Confirmed |
| ET-11 | H | "Drag a loot card, attack, end the turn" plays no card and makes no attack: both are behind an `if` | `actions.spec.ts:66`; the touch one (`:90`) has the same `if`s | Confirmed in the code; 21 match records show no attack |
| ET-12 | H | "Nothing was sent" compares `sent` with the step. An intent that was refused or already answered passes | `hand.spec.ts:69` (9 checks); `aim.spec.ts:49`; `controls.spec.ts:112`; `tutorial.spec.ts:70,81` | Confirmed (`hold.ts:32`) |
| ET-13 | M | A condition skips the check | `actions.spec.ts:274`; `stack.spec.ts:105`; `challenge-trick.spec.ts:418`; `strip.spec.ts:424`; `first-roll.spec.ts:146`; `site.spec.ts:132` | Confirmed; the fixed deal hides it |
| ET-14 | M | "Nothing happened" is read at once or after a sleep, with no proof that it could have happened | `aim.spec.ts:296,495`; `strip.spec.ts:308,327`; `hand.spec.ts:356,708`; `cards.spec.ts:61`; `page.spec.ts:46`; `reasons.spec.ts:94`; `effect-icons.spec.ts:307` | Confirmed |
| ET-15 | M | The result is not checked: either player losing HP passes | `attack-targets.spec.ts:120,179` | Confirmed |
| ET-16 | M | States the server never sends: monsters with no `stats`, `step: 900`, `setState({ game })` past the app's own path | `table.spec.ts:309`; `info.spec.ts:285-492`; 60 `setState(` lines | Counts confirmed; the harm differs by test |

### C. Helpers and the runner

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| ET-17 | H | `settle` gives up after 600 rounds, at least 60 s when idle. A 30 s test ends first, so the message that names the stuck state never shows | `turn.ts:308`; also `game.ts` `throwFirstRoll`; loops in `languages`, `first-roll`, `controls` | Confirmed |
| ET-18 | H | `enabled()` says "without waiting", but waits for ever if the element goes between its two reads; there is no `actionTimeout` | `turn.ts:148-203` | Confirmed |
| ET-19 | M | Helpers press again when a click did nothing. This hides a button that needs two clicks, as 19.316 was | `turn.ts:507,532`; `choice.spec.ts:55`; `settle` | Confirmed |
| ET-20 | H | **Engine bug.** Object ids start at 0, but 0 is read as "no card". A question about A Dime!! (id 0) shows no card | rules_engine `view.go:561`; check `view.go:443,726`, `imagine.go:130`, `ability.go:116` | Confirmed in v0.5.21. It is 19.171, seen three times and taken for a flake |
| ET-21 | H | Time limits are performance checks: 30 s a test, 5 s a check. 98 limits are set by hand; 32 of them are 5 s, which cancels CI's 10 s | `e2e/playwright.config.ts:35`; 32 lines | Confirmed. Passing tests reach 24 s of 30 |
| ET-22 | H | Nothing shows how a test behaves under load before it is committed | `mise.toml` | Confirmed: there is no such task |
| ET-23 | M | Little evidence after a failure: no error, seed or load in the log, no trace; the next run deletes the last one's files | `e2e/timing-reporter.ts`; `playwright.config.ts:90` | Confirmed; the evidence of 19.103, 19.202 and 19.310 is gone |
| ET-24 | M | All tests of a browser share one server. Left games stay 30 min; every lobby page draws the whole list again, up to 4 times a second | `playwright.config.ts:90`; `pkg/server` `hub.go` | Mechanism confirmed; the cost is not measured. May be part of 19.325 |
| ET-25 | M | The page's server has 60 s to start, the build included; the Go servers have 300 s | `playwright.config.ts:64-83` | Confirmed; no such failure seen |
| ET-26 | M | `restart.spec.ts` uses one fixed port and folder, so it cannot run beside itself | `restart.spec.ts:28-51` | Confirmed from code |

### D. Speed

Seconds are test time in both browsers of a calm run, and are estimates.
Wall time falls by about a fifth of that. The rows overlap; do not add them up.

| ID | Finding | Where | Saves about |
|----|---------|-------|-------------|
| ET-27 | Every game is hosted and joined by clicks, one guest after another | `game.ts` `startGame`, 309 calls a browser | 150 to 250 s |
| ET-28 | An edited save goes through save, list, Continue and Ready to change one card | `saves.ts:140`, 88 calls a browser | 200 s |
| ET-29 | Tests that only look at one drawn state start a real game of 2 to 4 pages | 58 tests: `table`, `layers`, `info`, `scale`, `windows`, `settings`, `reasons` | 170 s; about 50 s after ET-27 |
| ET-30 | Tests of server rules run in both browsers | 19 specs, e.g. `rollback`, `bots`, `teams`, `challenge-*` | 350 s |
| ET-31 | Waits for bots to play, then feeds a made-up end | `teams.spec.ts:170` | 60 to 70 s |
| ET-32 | Effects play in real time, or a test sleeps for them | `calm.spec.ts`; `playback.spec.ts:42`; `sounds.spec.ts` | 100 s |
| ET-33 | A whole animated fight plays after the check is done | `actions.spec.ts:737,799` | 40 to 50 s |
| ET-34 | Waits out real 5 and 10 s timers | `dead-connection.spec.ts` | 50 to 90 s |
| ET-35 | A page is made slow to test the check of long games; it timed out three times (19.202) | `growth.spec.ts:63` | 12 to 25 s |
| ET-36 | The whole tutorial plays animated, twice | `controls.spec.ts:163` | 35 to 60 s |

## Must stay

1. One real game each for 2, 3 and 4 players, from every seat.
2. Real mouse input in the hand, aim and arrow tests.
3. WebKit for layout, layers, input, motion, sound and reconnecting.
   1. 19.315 and 19.322 showed there only.
4. The clash and layer checks after every test.
5. "Every effect ends when its motion does", on real time (19.315).
6. Hidden cards: both players' pages are checked.
7. A real server stop with real pages; the exact number of connections after a kick.
8. `retries: 0`, and a fixed deal per test.

## Rules for this step

1. Branch: `step-40-e2e-stability`; gates as CLAUDE.md 5.7 to 5.10.
2. One sub-step per agent, one at a time (CLAUDE.md 5.21).
3. A changed test must still fail when the app is wrong.
   1. Plant the fault, see the test fail, take the fault out.
   2. The sub-step's result names the fault.
4. A changed test passes `mise run e2e-stress` in both browsers (from 40.2 on).
5. Never raise a limit to fix a failed check; name the state that was missed.
6. A test is deleted only when another one checks the same; name it.
7. Fix every place with the same mechanism (CLAUDE.md 5.26).
8. App and engine bugs found here are logged in `19-bugs.md`.
9. Speed is measured before and after, on a calm machine, over the same tests.
10. A sub-step marked **Owner** waits for the answer to its question.

## Open questions

1. **Owner:** is the order below right?
   1. Recommended: yes; stability first (40.2 to 40.10), then speed.
   2. Answer (2026-12-29): yes, stability first.
2. **Owner:** may server-rule specs run in Chromium only in the local gate? (40.14)
   1. Recommended: yes; a release still runs both browsers in full.
   2. Cost: a WebKit fault in those screens is found at the release, not before.
   3. This changes CLAUDE.md 5.10.
   4. Answer (2026-12-29): yes; 40.14 changes 5.10 with it.
3. **Owner:** may the Games list still move under the player's pointer? (40.3)
   1. A real player on a busy server can miss a click the same way.
   2. Recommended: put Saved games above the Games list. The tests are fixed either way.
   3. Answer (2026-12-29): yes, Saved games go above the Games list.
4. **Owner:** may `eslint-plugin-playwright` come in? (40.15)
   1. MIT, a development tool only.
   2. Recommended: first try ESLint's own `no-restricted-syntax`; add the plugin only if that is not enough.
   3. Answer (2026-12-29): yes, as recommended.
5. **Owner:** does the website's spec leave the normal gate? (40.14)
   1. About 125 s of test time; it never failed in the logged runs.
   2. Recommended: yes; it runs when the site, shared code or the engine changes, and on a release.
   3. Answer (2026-12-29): yes.

## Sub-steps

### [x] 40.1 Review

1. Goal: findings, this plan, and the rules for new tests.
2. Done when:
   1. The owner has read the findings and answered the questions (2026-12-29).

### [x] 40.2 See the load, keep the evidence (ET-21, ET-22, ET-23, ET-25)

1. Goal: load can be made on purpose, and a failure explains itself.
2. Tasks:
   1. `mise run e2e-stress`: chosen or changed specs, both browsers, repeated.
      1. Busy processes are not enough: see "Trial under load".
      2. Try, and keep what slows tests at least 2.5 times or finds known races:
         1. stalls planted in the page, seeded, so a failure repeats;
         2. Linux in Docker with few CPUs, where 19.324 and 19.325 showed;
         3. more workers; memory in use.
      3. Check it on a race known to be there: the old test of 19.324 must fail.
      4. The task always stops what it started.
   2. Run the whole suite with it once: the list of what fails is the baseline.
   3. Limits become hang guards, set in the config only.
      1. To start with: test 180 s, check 15 s, action 30 s, the same on CI.
      2. First list the tests whose limit is the check; they go to 40.6 to 40.8.
      3. Remove the limits set by hand that are not above these.
   4. The page's server gets 300 s to start.
   5. Each run keeps its results, records and saves in its own folder; the last 10 stay.
   6. The timing log is written after each test: error, seed, load.
   7. Measure what a trace costs; keep it on if under 5 %.
   8. Update CLAUDE.md 5.19 and the wiki.
3. Done when:
   1. The old test of 19.324 fails under it, and the baseline is written here.
   2. A planted failure can be explained from its folder alone.

4. Result (2026-12-29)
   1. The load: pages that stop now and then, up to 0.3 s, from a seed (`e2e/tests/stall.ts`).
      1. The `calm` test from before 19.324 fails 2 of 4; today's passes 4 of 4.
      2. Docker, more workers and memory were not needed.
   2. Baseline: the whole suite once with it, 5 workers, both browsers.
      1. 904 passed, 7 failed, 103 skipped (76 of them the website, not built).
      2. Tests took 1.6 times a calm run (median); 17 min.

| Test | Failed in | What it says | Finding |
|---|---|---|---|
| `playback` "a roll of several dice…" | both | 3 clatters of 4; or the die was gone | ET-06 |
| `playback` "destroyed cards land…" | both | the last sampled frame is not the landing | ET-06 |
| `playback` "a curse flies…" | WebKit | the same | ET-06 |
| `playback` "another player's loot card rises…" | WebKit | 50 px from its place, under 40 wanted | ET-06 |
| `stack` "a resolved stack row fades…" | Chromium | no look without a late frame in 6 tries | ET-06 |

   3. One run each: a test that passed is not proven stable.
   4. Limits: a test 180 s, a check 15 s, an action 30 s; the same on CI.
      1. Still checks of speed, for 40.8: `hover.spec.ts` (250 ms, twice), `choice.spec.ts` (300 ms), `shell.spec.ts` (3 s), `reasons.spec.ts` (500 ms).
   5. Evidence: `.cache/e2e-runs/<start>/`; the planted load's failures could be read from it.
   6. A trace of each test costs about 40 % more time; it stays on in CI only.
      1. Measured on `hand`, `table`, `lobby`: 66 and 46 s without, 90 and 66 s with.

### [x] 40.3 No lost clicks (ET-01, ET-02, ET-09)

1. Goal: setup never depends on where a row is.
2. Tasks:
   1. One helper continues a save: by game id, page by page.
      1. It waits until that page sits at that game before the next page.
   2. Show the cause of 19.280: open and close tables while a page clicks Continue.
   3. One test still clicks Continue as a player does.
   4. The app shows Saved games above the Games list (question 3).
      1. Before and after screenshots; the use case in the same change.
   5. Find the cause of 19.257 and 19.276; delay the failed image into the press.
      1. If it is the app, fix the app for every card.
3. Done when:
   1. `--repeat-each 5` passes for every spec that edits a save.
   2. 19.280, 19.310, 19.257 and 19.276 have a cause, or a next probe.

4. Result (2026-12-29)
   1. 19.276 and 19.257: a real app bug. A failed image under the pointer took the click with it.
   2. 19.280 and 19.310: the lost click; WebKit lost 1 of 320 in a probe.
   3. Above the Games list was not enough: the centered screen still moved Continue by 50 px.
      1. So the screen starts at the top. Screenshots: `.cache/screenshots/19.280/`.
   4. Planted faults: the old screen, and images that take the pointer; both tests failed.
   5. `mise run e2e-stress`, the 22 specs that edit a save and `cards`, 5 times, both browsers: 1,475 of 1,480 passed.
      1. The 5 are one test, "a resolved stack row fades…", in the baseline; it waits for 40.8.
      2. No lost click, and no page left on the Games list.

### [x] 40.4 Helpers that tell the truth (ET-04, ET-12, ET-17, ET-18, ET-19, ET-37)

1. Goal: a small set of shared helpers; no private copies.
2. Tasks:
   1. `untilIdle(pages)`: all pages ready, nothing playing, at one step.
      1. `startGame` and the save helper end with it.
   2. `act(page, press)`: press once, wait until it was sent and answered.
      1. Nothing sent is a failure. It never presses again.
   3. `sends(page, press)`: what the page sent, counted at the socket.
   4. `record(page, …)`: starts before the act, read after it.
   5. `feed(pages, change)`: `untilIdle`, then a typed update at `step + 1`.
   6. `settle` fails when no page moved for a while, and names the state.
   7. `enabled` reads the page once.
   8. Replace the private copies; the list is in `helpers-purpose.md`.
   9. The tests that host by hand get a fixed deal, where they have none (ET-37).
3. Done when:
   1. Every helper has a test with a planted fault.
   2. No spec calls `receive(` by itself.

4. Result (2026-12-29)
   1. The helpers are in `turn.ts` and `feed.ts`; the wiki lists them (Frontend tests, Helpers).
      1. `untilIdle`, `act`, `sends`, `watchSent`, `feed`, `record`.
      2. `settle`, `throwFirstRoll` and the private loops stand on one wait, `follow`.
      3. It fails when no page moves for 30 s, the config's limit of one action, and names the state.
   2. `settle` acts only when all pages show one step, and presses each answer once.
   3. `helpers.spec.ts` gives each helper a page with a fault. Faults planted in the code besides:

| Planted fault | What failed |
|---|---|
| Pass needs two clicks (app) | 4 of 4 tests: "a press on … Pass … sent nothing", with the state |
| A cancelled aim sends an intent the server refuses (app) | "a bomb aimed at a monster…": the intent is in the list |
| The first click on a target is ignored (app, `playAt`) | a test that plays an aimed card: "the press sent nothing" |
| `feed` does not wait | its test in `helpers.spec.ts`; the first version of that test passed, so it was fixed |
| Helpers accept a press that sent nothing, a refusal, a page behind | 3 of 6 tests of `helpers.spec.ts` |

   4. Replaced: 97 of the 104 `receive(` in specs became `feed`; the private copies of `helpers-purpose.md` are gone.
   5. Left as they were, with the reason:
      1. `receive` of messages that are no update: `arrow`, `layers` (presence), `restart` (notice), `save` (games).
      2. `crash.spec.ts`, the rollback: it has to come while effects play, and `feed` waits for their end.
      3. `windowCases.ts` and `setState({ game })` in specs: 40.5 and 40.13 (ET-16).
      4. The clicks inside `toPass` in `pause` and `reconnect`: 40.9 (ET-07).
      5. Recorders made by hand for effects: 40.6 moves them to `record`.
   6. The tests that host by hand in `bots` and `teams` got a fixed deal (ET-37).
   7. `mise run e2e-stress`, the 42 changed specs, twice, both browsers: 1,266 of 1,284 passed.
      1. 11 of the 18 are the five tests of the 40.2 baseline.
      2. 6 are two more `playback` tests that need a frame near a motion's end (ET-06).
         1. "cards that leave the game fade…" and "an attackable item that dies flies once…".
         2. Eight times each under the load, before this change and after it: 14 and 12 of 64 failed.
      3. 1 is "another player's arrow glides out…", its wait of 0.5 s in real time (ET-05).
      4. All three wait for 40.8.
   8. Full `mise run e2e`: 1,003 passed, 27 skipped, 12.2 min. No app bug found.

### [x] 40.5 Tests that check nothing (ET-10 to ET-16)

1. Goal: every test does and checks what its title says.
2. Tasks:
   1. Fix each place in section B.
   2. A needed card comes from a save, and is asserted.
   3. No `if` around an act or a check.
3. Done when:
   1. Each changed test fails on its planted fault.

4. Result (2026-12-29)
   1. ET-10: the drop is proven by the server's new state, then the checks.
   2. ET-11: both full turns play A Penny! and kill a Fly, from a save.
      1. The +1 of `nextRoll` hits evasion 2 on any die, so no deal can skip the attack.
      2. Asserted: `loot_played`, +1¢, `attack_declared`, the Fly's `died`.
   3. ET-12: nothing in a spec compares the store's `sent` with the step any more.
   4. ET-13: the conditions are gone.
      1. The first-player roll got a seed with a tie.
      2. The website's footer has to say what `TAGS` built.
   5. ET-14: a record of the whole time, read after the app's own timer has passed.
      1. New helpers: `drawn`, `outlast`, `recordEvents`; the wiki lists them.
   6. ET-15: the roll is read; R-ATK-12, R-ATK-13 and R-ATK-20 say who loses HP.
   7. ET-16: no spec writes `game` into the store; `windowCases.ts` too goes through `feed`.
      1. The monsters of the slot tests have their printed stats.
   8. The faults, planted in the app unless marked; each test failed for that reason:

| Test | Planted fault | What it said |
|---|---|---|
| `pause` "a dropped player reconnects…" | no reconnect; `drop()` does nothing (hook) | no new state came |
| `pause` "a restarted app offers Rejoin…" | leaving keeps the seat | a token, wanted none |
| `actions` full turn, mouse and touch | a drop, a tap on the board plays nothing | "the press sent nothing" |
| `actions` "the big End turn button…" | E ends the turn without asking | an intent, wanted none |
| `actions` "idle End turn glows…" | the button never gets its idle look | no `idle` class |
| `stack` "a player may wait…" | an empty prompt title | "", wanted "Respond, or pass" |
| `challenge-trick` "the boss is guarded…" | no title on the order question | the question is not there |
| `hand` "a click picks a hand card up…" | the hand does not close up | no motion of 500 ms |
| `hand` "a played card waits…" | the card goes home after 0.4 s | the record has "waits: false" |
| `hand` "a pressed card that leaves…", `cards` "a long press…" | the press timer is not stopped | the record has a zoom |
| `strip` foot; "off"; "nothing moves…" | always a fade; a slide at "off"; tiles not held | the class; an animation; two looks |
| `first-roll` "every player's…" | the tie is not in the history | 0 lines, wanted 1 |
| `site` "the footer says…" | `TAGS=cardimages` with a plain build | the other line |
| `aim` "a dragged card tilts…" | a tilt with reduced motion | 38°, wanted 0 |
| `aim` "the other player sees the arrow…" | a waiting player shares a hover | one `presence` sent |
| `page` two tests | the page is taller than the window | it scrolls |
| `reasons` "View board" | the backdrop lets the pointer through | cards in reach, wanted none |
| `effect-icons` "a lasting effect…" | an icon for it; no Steamy Sale in the save (test) | 1 icon; no effect |
| `attack-targets` Siren, Punching Bag | the roll's event has another number | the other side lost HP |
| `attack-targets` helper | no name beside the die | "? is throwing…" |
| `must-attack` "Boss Rush!" | Attack is not allowed while it is owed | no Attack in the list |
| `stats` icons, off and on | a fade at "off"; none at "on" | 1 icon too many; 1 too few |
| `stats` "the open attack…" | the odds are one too high | "4+", wanted "3+" |
| `scale` tables and menus | the limit ignores the window, the table, the menu | 150 %, wanted 130 % |
| `scale` full table | a big hand lies on one spot | hand cards out of reach |
| `shell` sky | the sky ignores speed "off" | it still drifts |
| `layers` "cards flying back…" | the dealing never ends | `.dealing` still there |
| `replay` "pause…"; `crash` two tests | pause does nothing; the crash repeats; effects go on after leaving | step 12, wanted 4; 3 lines; 6 marks |
| `table`, `layers`, `under`, `hover`, `info`, `stack`, `choice`, `buttons`, `windows`: tests now fed by `feed` | what each one draws or answers is left out or wrong (one fault a test) | the drawn thing is missing or wrong |

   9. Two old checks could not see their fault; the planting showed it.
      1. `reasons`: the monster's middle lay under the dialog, so the backdrop was never tested. Now every card of the board is.
      2. `windows` "Esc belongs…": the window below was looked at before a late close; it now waits two frames.
   10. Left, with the reason:
      1. Words of the history written into the store: `info` (two tests), `strip`, `layers`. They need events of whole turns: 40.13.
      2. Made-up cards, ids and prompts in `windowCases.ts`, `table`, `layers`, `choice`: plausible, but written by hand: 40.13.
      3. `looking`, `placed`, `aiming`, `playing` and the like: the client's own state, never sent by a server.
      4. `reconnect` still sleeps 3 s for "no more connections": 40.9.
      5. The other sleeps wait for motion or timers: 40.8.
   11. `mise run e2e-stress`, the changed specs, 3 times, both browsers: 1,738 of 1,740 passed.
      1. "a resolved stack row fades…" is in the 40.2 baseline; it waits for 40.8.
      2. Back on the Games list was lost once, in the save helper: 19.327, fixed.
         1. After the fix: `actions`, `save`, `start`, `lobby`, `aim`, 3 times: 342 of 342.
   12. Full `mise run e2e`: 1007 passed, 27 skipped, 12.7 min. No app or engine bug found.

### [x] 40.6 Short effects are recorded (ET-03)

1. Goal: no short effect is looked for from the test side.
2. Tasks:
   1. Use `record` in every place of ET-03.
   2. Remove the hand-made recorders it replaces.
3. Done when:
   1. The changed specs pass `mise run e2e-stress`.

4. Result (2026-12-29)
   1. Two readers on top of `record` (`feed.ts`), as many places needed them:
      1. `recordEach`: each element once, as it joins the page; what came, how often, from where.
      2. `recordEffects`: every effect the playback plays, in order.
      3. `shotWhen` (`shot.ts`): only a picture still waits for the effect itself.
   2. Converted; the record is read once playback is at rest:

| Spec | What is recorded now |
|---|---|
| `playback` | dice, draws, skulls, shots, bursts, popups, coins, flights, the big card, the changed die |
| `motion` | the shot, the backs a tuck hides, the played card's copy and its arrival |
| `choice` | the deal, the growth, the flight back, the tucks |
| `actions` | every thrown die on both pages: its value, its look |
| `give`, `fight`, `first-roll`, `replay` | the coins and texts, the big card, the banners, the popup and Pause |
| `reasons`, `languages`, `aim`, `rollback`, `controls` | the note at a refused click |
| `controls` | the bubble hidden while a die rolls, with no flash before the step ends |
| `hover`, `arrow` | the zoom's growth; the zoom that closes and opens again |
| `crash` | the act runs in the task that shows the shot or the burst |

   3. Removed: `trackCards`, `trackFlight`, `flown`, `trackDraws` (its widths stay), `watchDeal`'s and `watchTucks`' own observers, `recordRolls`, `rollHides`, `staysHidden`, and eight lists of effects or events made in a test.
   4. The two throw tests pause the throw as it starts, no longer after a look for it.
   5. `replay` "pause…" uses the long record, so a late Pause still finds it playing.
   6. Planted faults, all in the app; each failed in Chromium and in WebKit:

| Planted fault | Tests that failed for it |
|---|---|
| No cents popup | lost cents; number stays; both 20.9; both resolved loot; `replay` forward |
| One coin only; twice the coins | `give`; stolen cents |
| The die says one more; has the viewer's look | burst, both throws, `actions` attack; `actions` dice look |
| Skull 100 px off; played twice | dying, dead and soul monster; also 18.8, 19.72, 20.12, 20.14 |
| Shot 60 px off; played twice | card damage; 15.77; `motion` shot |
| The reveal does not leave its deck | refilled slot; back to its deck |
| A card an effect brought pops in again | 19.6; the curse; `motion` FR-44, both |
| The card stays where its flight took it from | the curse; resolved loot; destroyed cards; attackable item |
| The placed card does not stay | deck attack places |
| A shown card is shown again | 19.4; 19.9 |
| The changed die starts at its new value | changed roll |
| Half the wait for the big card; own play shown; a wrong name | 20.9; 20.9 own and `fight`; `fight` |
| No landing wait; no face from the discard; own and other swapped | the own draw; 20.16; 18.7 and every draw |
| A lunge, or no burst, with reduced motion | 20.2 |
| A bonus soul, a starting item do not fly | 18.13; 18.9 |
| No flight back; a deal from the corner; no growth; motion at "off" | `choice`: Moon, Sleight, card choice, the "off" order |
| Top and Bottom swapped; the backs stay in view | Hanged Man; `motion` FR-45 |
| The copy flies to a card an effect took | `motion` FR-44, the last |
| No note | `reasons`, `languages`, `aim`, `rollback`, `controls` |
| The bubble shows during a roll | `controls`, at both rolls |
| An empty tie banner | `first-roll` |
| Marks are never stopped; no burst | `crash`: leaving, rollback; the skipped effect |
| The button always says Play; Pause does nothing | `replay`: autoplay; pause |
| The zoom grows only at "off"; a move does not close it | `hover`, both; `arrow` |

   7. The faults of `recordEach` itself are in `helpers.spec.ts`; two were planted, both seen.
   8. Left for 40.7 and 40.8, as the test needs the middle or the end of a motion:
      1. Where a flight ends: `trackBoxes` (`at(-1)`) in the flights, the loot, the coin, the roll's shot and the reveal.
      2. `watchGone` (37.30), the fades (37.9), "from outside the game" (37.26), the widths of drawn cards.
      3. The two throws: a held throw is taken off by the playback's own guard after 4 s; four clatters keep real time.
      4. `stack` "a resolved stack row fades…", `calm`, `strip`, the glide in `arrow`, the times in `hover` and `shell`.
      5. `layers`: the note under the arrow has to be on screen for its hit test (2.5 s).
   9. `mise run e2e-stress`, the 17 changed specs, 3 times, both browsers: 889 of 906 passed.
      1. No failure is a short effect that was missed.
      2. 3 are the clatters of "a roll of several dice…": 3 of 4 heard. The die is no longer gone.
      3. 14 read the last sampled frame of a motion (ET-06, 40.8).
         1. In the 40.2 baseline or the 40.4 result: "destroyed cards…", "a curse flies…", "another player's loot card…", "cards that leave the game fade…", "an attackable item…".
         2. Two are new to that list, in WebKit: "a dead monster flies…", "a revealed card that stays…".
         3. Both 12 times in each browser under the load: 8 of 48 failed before this change, 6 of 48 after.
   10. Full `mise run e2e`: 1,011 passed, 27 skipped, 12.8 min. No app bug found.

### [x] 40.7 Trial: one clock for all motion (ET-05, ET-06)

1. Goal: know whether a test can drive the app's time.
2. Tasks:
   1. Try the design in `animation-timing.md` on three playback tests.
      1. Playwright's page clock drives timers and frames.
      2. A test hook drives the animations from the same clock.
   2. Both browsers, 20 repeats, with a stall of 300 ms planted.
3. Done when:
   1. It works, and an ADR records it; or it does not, and this file says why.
   2. If not: 40.8 pauses and seeks the animations, as `holdTrail` does.

4. Result (2026-12-29)
   1. It works: one clock can drive all motion of a page. [ADR 056](../architecture/056-one-clock-for-motion-tests.md).
      1. `e2e/tests/clock.ts`: `withClock`, `ownTime`, `pass`, `playOut`; its test is in `helpers.spec.ts`.
      2. In the app: one test hook, `window.fourSouls.motion`, which hands Motion its frames.
      3. Only public parts of Playwright, Motion and the browser are used.
   2. The second way tried, "look ahead": as a motion starts, seek it to its end, read, let it play.
      1. Holding and seeking from the test was not measured: the guard of 4 s ends it.
      2. Its code is gone.
   3. Compared on the three tests; "destroyed cards…" is two, with and without reduced motion:

| | Today | One clock (kept) | Look ahead |
|---|---|---|---|
| Stops of 300 ms, Chromium: several dice | 12 of 20 | 20 of 20 | 14 of 20 |
| … destroyed cards | 10 of 20 | 20 of 20 | 20 of 20 |
| … destroyed cards, reduced motion | 20 of 20 | 20 of 20 | 20 of 20 |
| … a dead monster | 14 of 20 | 20 of 20 | 20 of 20 |
| Stops of 300 ms, WebKit: several dice | 10 of 20 | 20 of 20 | 11 of 20 |
| … destroyed cards | 8 of 20 | 20 of 20 | 20 of 20 |
| … destroyed cards, reduced motion | 20 of 20 | 20 of 20 | 20 of 20 |
| … a dead monster | 18 of 20 | 20 of 20 | 20 of 20 |
| Stops of 1 s, both browsers | not run | 40 of 40 | not run |
| Time of the four, calm, Chromium | 19.6 s | 12.4 s | 24.3 s |
| Time of the four, calm, WebKit | 23.5 s | 16.8 s | 28.6 s |
| Helper | none | 93 lines | 77 lines |
| In the app | nothing | one test hook, 4 lines | nothing |
| Card lands 60 px off | not run | caught | caught |
| A clatter is missing | not run | caught | caught |
| The card also stays in its place | not run | caught | caught |
| The flight is cut short | not run | caught | **missed** |

   4. The times are sums of medians, 5 runs each. They move by a second or two from run to run.
      1. The look ahead was slower than today in each run; the cause was not looked for.
   5. The faults were planted in the app, in both browsers; for the clock also with stops of 300 ms.
   6. The stops do reach a page with the clock: 10 of 60 to 280 ms were counted in 5 s.
   7. The helper's own test found a fault in its first version.
      1. A CSS motion that began between two frames ran on in real time.
      2. Planted besides: each end told twice; the test failed.
   8. What the clock cannot see
      1. How the browser itself ends a motion, late or never (19.315).
      2. Real sound, dropped frames, and Motion's path through Web Animations.
   9. Motion tests get faster, but by a third, not the 4 to 5 times hoped for: the rest is setup.
   10. The converted tests and the helper's, 5 times each with stops of 300 ms, both browsers: 50 of 50.
   11. Full `mise run e2e`: 1,013 passed, 27 skipped, 13.3 min. No app bug found.

5. How 40.8 uses it
   1. The clock, for a test of a whole motion, a landing, or several effects in a row.
      1. `playback`: the flights, the fades, the loot, the coin, the reveal, the thrown die, +3¢, the End turn cue.
      2. `motion`: the tuck and the landings. `calm`: all of it.
      3. `stack` "a resolved stack row fades…".
   2. Try first, as the clock is not proven there: the glide in `arrow`, the zoom in `hover`, `strip`.
      1. A motion that starts by `:hover` alone changes nothing in the page, so it is only seen at the next frame.
      2. Playwright's own mouse and clicks were not tried on a stopped page.
   3. Real time stays:
      1. `motion` "every effect ends when its motion does", without its upper limit in ms.
      2. `sounds` and `sky`.
      3. "a turn starts with its banner; a pass during it…", which waits for the server.
   4. After `ownTime`, `drawn` and `outlast` wait for ever; call `pass` or `playOut`.
   5. Then `holdThrow`, `trackBoxes`' and `watchGone`'s time limits, and some seeks can go.

### [ ] 40.8 Motion and pointer tests on the test's own time (ET-05, ET-06, ET-08)

1. Goal: these tests pass at any speed of the machine.
2. Tasks:
   1. Convert `playback`, `motion`, `calm` as `animation-timing.md` sorts them, with the clock of 40.7.
   2. Convert `hover`, `arrow`, `aim`, `strip`, `under`, `hand` as `pointer-input.md` says.
   3. The response timer, the splash and the notes use the page clock.
   4. Boxes that are compared are read at once, after the motion ended.
   5. 19.153 is solved (40.3): one start time, rounded in two ways.
   6. The effect-end test stays on real time, with no upper limit in ms.
3. Done when:
   1. No sleep is left in a spec without a reason.
   2. The changed specs pass `mise run e2e-stress`.

4. Done early, for the release of 0.10.1 (2026-12-29)
   1. The whole WebKit suite ran on Linux in Docker: 477 passed, 15 skipped, 2 failed.
      1. Both are "cards that leave the game fade…": the first frame seen was at 0.78, wanted over 0.9.
   2. On the test's own time now (ADR 056), all in `playback` but the last:
      1. "cards that leave the game fade…" (2), "a curse flies…", "a revealed card that stays…".
      2. "another player's loot card rises…", "an attackable item that dies…" (2).
      3. `stack` "a resolved stack row fades…": no more looks taken again.
   3. With stops of 300 ms, both browsers: 32 of 32 and 90 of 90. On Linux: 28 of 28 in WebKit, and in Chromium too.
   4. Planted, seen to fail in both browsers: a flight, the big card and the reveal land 60 px off; the fade starts at 0.6; a row goes at once.
   5. The first tag of 0.10.1 failed in GitHub's WebKit job (2026-12-30).
      1. Which test failed there is not known here: its evidence needs a signed-in user.
      2. The same suite in Docker with stops of 300 ms: 503 passed, 2 failed ("another player's arrow glides out…", "a new tile slides in…").
   6. So these are done too:
      1. On the clock: both of those; `calm`, three tests (the longest took 45 s, now 4 s); `hover` "a table card zooms…"; `shell`, the notice (5 tests).
      2. "At once" is the same task, no more "within 250 ms": `zoomsAtOnce`, in `hover` and `choice`.
      3. `motion` "every effect ends…": an end is late against a timer of the same page. `stack`, the response timer: against the clock at that moment.
      4. `choice`, the Moon: the row of dealt cards is waited for.
   7. Planted in the app, Chromium: no glide, no linger, no slide, a zoom sooner or later, a notice of 4.5 s, no skip, an end 0.7 s late, motion with "reduce". Each changed test failed on one; only the response timer had none.
   8. With stops of 600 ms on Linux WebKit, 14 specs: 92 of 93 passed; the 93rd was the Moon's row, before its fix.

### [ ] 40.9 Network tests own their time and server (ET-07, ET-24, ET-26, ET-34)

1. Goal: no test races an app timer or another test's games.
2. Tasks:
   1. Build the test server once; start one for each worker.
      1. Measure memory and time first; else `-empty_minutes 1`.
   2. Test hooks for the retry and answer times; unit tests hold the defaults.
   3. `-kick_seconds 0` in e2e; the Go test keeps the rule.
   4. Delete "a slow but live server is never left".
      1. First check that `connect.test.ts` covers it.
   5. `restart.spec.ts` takes its own port and folder.
3. Done when:
   1. Two copies of each network spec pass side by side.

### [ ] 40.10 Card 0 is a card (ET-20)

1. Goal: a question about the first card shows that card (19.171).
2. Tasks:
   1. Engine change, in the order of CLAUDE.md 5.27.
   2. Check every place that reads id 0 as "none" (CLAUDE.md 5.24).
   3. A test with card 0 for each.
3. Done when:
   1. The Hanged Man test passes with A Dime!! on top.
   2. The engine is pushed; the owner agreed (2026-12-29).

### [ ] 40.11 Cheap speedups (ET-31, ET-32, ET-33, ET-35, ET-36)

1. Goal: less waiting, the same checks.
2. Tasks:
   1. `teams`: a deal where Ann starts, and an assert that she does.
   2. `actions`: animations off once the throw was seen.
   3. `growth`: judge made-up samples; keep one short test of the reader.
   4. `controls`: animations only for the two roll checks.
   5. `sounds`, `playback` burst: fewer rounds, speed "fast".
3. Done when:
   1. Before and after times are written here.

### [ ] 40.12 Fast setup (ET-27, ET-28)

1. Goal: setup does not go through screens the test does not check.
2. Tasks:
   1. `startGame` hosts, joins and gets ready through the store.
      1. The real server still answers every step.
   2. An edited save starts from a prepared one.
   3. The lobby, save, bots and teams specs keep the clicks.
3. Done when:
   1. Both paths end in the same state.
   2. Before and after times are written here.

### [ ] 40.13 Recorded states for drawing tests (ET-16, ET-29)

1. Goal: a test of one drawn state opens one page and no game.
2. Tasks:
   1. Measure what is left to save after 40.12; stop if it is little.
   2. A Go test writes real `table` and `update` messages to a tracked file.
      1. A stale file fails, as `contract.json` does.
   3. Move the 58 tests of ET-29.
3. Done when:
   1. No moved test writes a game state by hand.

### [ ] 40.14 What runs where (ET-30)

1. Goal: each spec runs in the browsers it needs.
2. Tasks:
   1. Server-rule specs: Chromium in the local gate, both on a release (question 2).
      1. The website spec gets its own task (question 5).
      2. CLAUDE.md 5.10 and the wiki say so.
   2. Move layout checks out of the server-rule specs first.
   3. The list of specs is in one file, with a reason for each.
   4. Choose `small.ts` again: `duties` and `must-attack` are fixed.
   5. Try 3 to 6 workers, three runs each, on a calm machine.
3. Done when:
   1. A release still runs everything in both browsers.

### [ ] 40.15 Lint holds the rules

1. Goal: a rule a machine can check is checked by `mise run frontend`.
2. Tasks:
   1. `no-restricted-syntax` first; the plugin where that is not enough (question 4).
      1. With the plugin: `NOTICE` in the same commit.
   2. The rules marked "Lint" in the wiki page.
   3. An exception has its reason in the disable comment.
3. Done when:
   1. A planted break of each rule fails the lint.

### [ ] 40.16 Close the old entries

1. Goal: `19-bugs.md` lists only what is still open.
2. Tasks:
   1. Tick what is fixed: 19.112, 19.159, 19.196, 19.202, 19.203, 19.217, 19.219, 19.231, 19.275, 19.278, 19.279.
   2. Correct 19.257: its card was never played.
   3. Join 19.296 to 19.167: a layout fault at 560×360; run the screenshots again.
   4. Mark the old load entries "not seen since", not "fixed".
   5. The full list with reasons: `failure-history.md`.

### [ ] 40.17 Final check

1. Goal: the owner's goal is met, with numbers.
2. Tasks:
   1. The whole suite three times in a row under `mise run e2e-stress`.
   2. Five normal full runs.
   3. Compare time and failures with "Summary".
3. Done when:
   1. All eight runs pass.

### [ ] 40.18 Back stays put on the Games screen (19.327)

1. Goal: lists that come or grow never move Back (owner, 2026-12-29).
2. Do it first when work resumes, before 40.8.
3. Tasks:
   1. Back stands at the bottom of the window; the lists scroll above it.
   2. Look for other screens where a list that changes moves a button (CLAUDE.md 5.26).
   3. Before and after screenshots; UC-09 and `Client.md`.
4. Done when:
   1. A test fails on today's screen: Back has one place with 0, 3 and 40 games, and as the saves come.
   2. It passes in both browsers, at every scale of `scale.spec.ts`.
