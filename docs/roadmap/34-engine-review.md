# Step 34. Engine review

Goal: the rules engine is safe against bad input, tested where it is weak, and cheap on a 1 CPU, 1 GB server.

Ideas: PR-01 (keep it simple); decisions: ADR 047 (engine repo), ADR 048 (input safety).

Order: 34.1 first; then 34.2 to 34.4; then the rest in the order listed.

## Owner request (2026-12-23)

1. Review `pkg/rules_engine` with 5 to 10 agents, each from one angle.
   1. Stability and reliability.
   2. KISS: split out parts that do one task well, with their own tests.
   3. More tests and fuzz targets where undefined behavior may hide.
   4. Performance on a small server: 1 CPU, 1 GB RAM in Docker.
2. Write every finding into this step.
3. Research first; fixes come later, sub-step by sub-step.
4. Fix sub-steps may run in parallel agents in this one session only (owner, 2026-12-23).
   1. Each agent works in its own engine worktree and branch.
   2. The main agent merges them, one at a time.
   3. Later sessions go back to one agent at a time (CLAUDE.md 5.21).

## How the review ran (34.1)

1. Eight read-only agents, one angle each:
   1. Stability, KISS, coverage, fuzzing, CPU, memory, hostile input, determinism.
2. No repo file changed; prototypes lived in a scratch copy of the module.
3. Timings come from an Apple M4 shared by all eight agents.
   1. Noise was up to 3x between windows; compare back to back only.
   2. A small VPS core is likely 2 to 4 times slower.
4. Each finding below names where it is and what showed it.
5. "Confirmed": reproduced by a test or proven from the code.
6. "Suspected": reasoned, not reproduced.

## Summary

1. Two high-severity safety holes; both are cheap to fix.
   1. A client can grow server memory without bound (EV-01).
   2. One engine panic kills every room on the server (EV-02).
2. Hostile intents are otherwise refused well.
   1. About 250,000 crafted intents in three probes: no panic.
   2. A refused intent never changed the state.
3. `Version` has not been bumped since 2026-12-21; 29 engine commits since (EV-10).
4. No crasher in about 6 fuzz runs of 45 to 60 s.
5. Coverage: 94.4% of statements; 91.2% without random play.
6. CPU: about 200 to 245 µs of engine work per server action.
   1. About half of it is building the view (EV-40).
   2. A prototype fix made the view 6 to 8 times faster.
7. Memory: about 1 MB per game; about 3.8 MB per room with rollback on.
   1. About 180 rooms fit in 700 MB; CPU runs out first.
   2. Bots make the most garbage: a hard move allocates about 94 MB.
8. Determinism holds: same checksums on arm64, amd64 and js/wasm.

## Findings

Severity: H high, M medium, L low.
IDs `EV-NN` are stable; new findings are appended at the end of their table.

### A. Crash safety and hostile input

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| EV-01 | H | Accepted intents keep fields their kind ignores; they are stored forever | `prompt.go:161-299` `check`; `save.go:81`; `record.go:52`; server `rollback.go:78` | Pass with 30,000 junk `Objects`, 1,791 times: heap 1 MB → 470 MB. Throw with 12,000 objects and `Amount=1<<62` accepted. Records and chain hashes are not canonical |
| EV-02 | H | No `recover` on the human move path; one engine panic ends the server process and every room | server `room.go:392` → `records.go:27`; `hub.go:776`; recovers only in `bots.go:221,374,394` | 10 engine `panic(` sites, e.g. `state.go:441`, `turn.go:223`, `ask.go:141`; `r.keep()` does not run |
| EV-03 | M | `maxRunSteps` (100,000) burns about 0.5 to 1 s of CPU before it panics | `turn.go:217-223` | Suspected; each loop runs `checkMaxHP`, bonus souls, win check |
| EV-04 | M | Giving ¢ has no limit per priority hold; a griefer can stall the table | `gift.go:14-43`; server `flow.go:42,153` | By code. R-BARTER-08: the giver keeps priority. With the response timer off, only the game time limit ends it |
| EV-05 | L | `Step` can fail after `Apply` changed the state | `record.go:31-54` | By code; unreachable today (JSON cannot fail on this state) |
| EV-06 | L | `Blocked`, `BlockedCard`, `BlockedTurn` swap `g.Waiting` while they read | `blocked.go:53-55` | By code; not safe beside a concurrent reader |
| EV-07 | L | `NewGame` accepts duplicate `Setup.Characters` | `setup.go` | Probe: `[x, x]` started and played 300 steps |

### B. Load and invariants

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| EV-08 | H | `Load` and `Resume` accept broken saves; the game then panics on first use | `save.go:186-219`; `record.go:180`; server `saves.go:270`, `restart.go:216` | `turn.active=9`, `waiting.player=-1`, `players=[]`, `objects=[]`: Load ok, then index panic. 2,400 one-number mutations of real saves: all loaded, 842 break invariants |
| EV-09 | M | `CheckInvariants` misses checks, can itself panic, and no test proves a check fires | `invariants.go:7-107` | Missing: seat ranges (`Turn.Active`, `Waiting.Player`, `Priority.Holder`, every `Controller`), `Players[i].ID == i`, stack ids, option count, resolvable asks, counters ≥ 0, object 0 not in play. Panics on `objects[].id=-1`. Its 27 error lines are uncovered (68.2%) |

### C. Versions, determinism and records

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| EV-10 | H | `Version` is not bumped with rules changes; the server's version gates do nothing | `version.go:5` (0.5.15); server `saves.go:180`, `restart.go:237` | Last bump 7502d6d (2026-12-21); 29 non-test engine commits since (19.289, 19.297, 32.2 to 32.13, …). `version_test.go` checks only the format |
| EV-11 | H | No golden test pins the RNG or game checksums | `state_test.go:8`; only fixture `testdata/regular_save.json` | A change to PCG, `Intn`, `encoding/json` or the rules passes every test |
| EV-12 | M | `CanReplay` says yes to records it cannot replay; no app code calls it | `record.go:91-117`; `version.go:18-64` | Last gate 0.5.5; gates out of order. ADR 014 items 7.2 and 7.5 still describe it (ADR 031 dropped the use) |
| EV-13 | M | Forced dice (`Setup.Rolls`) are lost on Save/Load | `state.go:417-419` (`forcedRolls` unexported); `combat.go:1170`; `internal/tutorial/tutorial.go:54` | Probe: "the loaded game differs" at step 0. Latent: the tutorial server keeps no saves today |
| EV-14 | M | Loading a nested-ask save replays steps without checking the result | `save.go:186-216`; `record.go:180-195` | By code; EV-13 is one real divergence it misses |
| EV-15 | L | `ReplayFrom` checks the full state only every 100 steps | `record.go:24,44`; server `rollback.go:431` | By design; a silent field change after the last anchor passes |
| EV-16 | L | The unsaved `maxHP` cache could be stale at a save | `state.go:412`; `combat.go:288-340`; `turn.go:225` | Suspected; 40 games found 0 stale cases |
| EV-17 | L | Marks and keys are process-wide registries filled at init | `counters.go:15-37`; `cards/r/social_goals.go:50` | By code; a lazy `Mark()` would make rules depend on process history |
| EV-18 | L | Engine tests never run on js/wasm in CI; only the build does | `pkg/rules_engine/mise.toml:81-83` | Same results on arm64, amd64, wasm today (probe) |

### D. Hidden information checks

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| EV-19 | H | The leak check never runs with the real card sets | `fuzz_test.go:116` `checkNoLeaks`, only in `playFuzz` (test cards) | Not in `playSets`, `FuzzChallengeSets` or sims; peek cards (Crystal Ball, The Moon, …) unchecked |
| EV-20 | H | The leak scanner reads only part of `GameView` | `view_test.go:12` `viewIDs` | Skips rooms, bosses, minions, bonus souls, `Revealed`, `Subject`, `Ordering`, option objects, stack targets, events, prompt text args |
| EV-21 | L | Who-sees-what rules exist twice | `view.go:468,480` vs `imagine.go:109,116` | By code; they agree today |
| EV-22 | L | Filtered private events keep `Prev`, `Source`, `Text`; deck object ids map to cards | `view.go:741` `FilterEvents`; `setup.go:110-127` | Probe: 150 games, 9,161 private events, no leak today |

### E. Fuzzing and test gaps

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| EV-23 | M | Fuzzers send only allowed intents; no hostile-intent target | `fuzz_test.go:51-63`; `cards/cards_test.go:116-130` | Three prototypes (`FuzzHostile`) found no bug; nothing guards a regression |
| EV-24 | M | No fuzz target for `Load` with valid-looking mutations | `save.go:186` | See EV-08 |
| EV-25 | M | No fuzz target for situation payloads; the website runs user JSON | `situation.go:249`; `internal/website/website.go:198` | Prototype ran 50 s, no panic, coverage still growing |
| EV-26 | M | 2 vs 2 teams are never fuzzed or simulated | `teams.go`; no `Teams:` in fuzz or sims | grep |
| EV-27 | M | Giving ¢ is never fuzzed with the real sets | `fuzz_test.go:23` only; `playSets` lacks the `Amount` fix-up | grep |
| EV-28 | M | Fuzz games are short and rarely end | seeds 10, 240, 200 bytes (`fuzz_test.go:166-168`); no root corpus | Real sets, 2,000-byte input: 9 of 60 games end; 200 bytes: 0 of 60 |
| EV-29 | M | `FuzzSets` runs about 12 inputs/s; a 10 min run may stay in its baseline | `scripts/fuzz.sh`; local cache 5,244 entries (31 MB) | 45 s run: baseline of 134 of 5,248 entries. Each input: full game, replay, two `ReplayFrom`, three saves |
| EV-30 | L | Undo, `Resume` and Clone are checked at one point per input, not along the game | `fuzz_test.go:86`; `cards/clone_test.go:66,98`; `cards/load_check_test.go` | Save/Load checked only at nested asks |
| EV-31 | L | One byte picks both the answering player and the intent | `fuzz_test.go:49-55`; `cards/cards_test.go:122-128` | Some orders of simultaneous answers are never made |
| EV-32 | M | 41 roll-table cards have fewer situation files than roll results | e.g. `cards/r/betrayal.go:59` (result 5 never runs) | `the_d100` 6/1, `slot_machine` 5/1, `blank_rune` 6/2, `experimental_treatment` 6/3, chests 3/1 |
| EV-33 | M | Magic Marker growing a roll range is never tested | `marker.go:407-409` | Coverage count 0; none of 25 `magic_marker/` files is about range ends |
| EV-34 | M | No set-wide check that `CardNumbers` lists what each card prints | `ability.go:558,929,1039` at 0% | Only g2 has a table (`cards/g2/marker_test.go:60`); about 25 cards in b2, r, fsp2 unchecked |
| EV-35 | M | Situation runs never check invariants; `BuildTable` accepts negative ¢ and damage | `situation.go:249`; `situation_setup.go:42,152` | 62 of 513 probe builds broke invariants |
| EV-36 | L | Save and replay error paths are untested | `save.go:113,124-151,190-215`; `record.go:102,138,162,186,190` | Coverage 0 |
| EV-37 | L | Challenge setup errors and "a present when every player is dead" are untested | `challenge.go:304-333`; `krampus.go:88-95,253-257`; `trick_or_treat.go:69-73` | Coverage 0; the last is reachable (R-ABIL-35) |
| EV-38 | L | About 40 `if a[0] < 0 { return }` guards in cards never run | e.g. `cheese_grater.go:27`, `red_key.go:36`, `cardkit/kit.go:344` | Unclear when an answer can be negative |
| EV-39 | L | Go tests have no source check; situation files do | `enginetest/situations.go:129` | 281 of 526 `Test*` name no source; e.g. `cards/b2/samson_test.go`, `prompt_numbers_test.go:97`. One skipped test hides Q-27 (`cards/r/golden_trinket_bum_test.go:9`) |

### F. CPU

Engine work per server action today: about 200 to 245 µs, 80 KB, 413 allocations.
That is `Step`, two view builds, and per seat `Allowed`, `BlockedTurn`, `ViewFor`, `Aims`, `FilterEvents`.

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| EV-40 | H | The view scans every card in play once per stat, per player | `view.go:962` `playerSources` → `statics.go:91,180`; `view.go:1022` | `ViewBase` 48% of server CPU. Prototype (collect statics once, like `combat.go:351`): 130-210 µs → 16-34 µs |
| EV-41 | H | The server builds `ViewBase` twice per action | server `records.go:35` (`View(Judge)`), `room.go:415` | About 20% per action after EV-40 |
| EV-42 | M | `atkGame` copies the whole 1,880-byte `Game` to the heap | `view.go:996`, called at `view.go:336,964` | 18.8% of allocated bytes per action after EV-40 |
| EV-43 | M | The step hash and checksum JSON-encode by reflection | `record.go:58-66` `chainWith`; `state.go:470` | `Step` costs 2x `Apply`; `Checksum` 0.55-1.25 ms, about 480 KB. Records play forever: a new format needs a version switch |
| EV-44 | M | Trigger collection rescans all of play, with new slices, on every event | `prompt.go:360` → `triggers.go:209,259`; `combat.go:292` | 9% of `Step` CPU; `inPlay` 14% of bytes. `eachInPlay` exists but is not used there |
| EV-45 | M | `find` and `def` copy a 400-byte `CardDef` and do a string map lookup each call | `cards.go:262-266`; `combat.go:62` | 45 `find` and 58 `def(` sites; 12 to 18% of CPU |
| EV-46 | M | `Load` and `NewGame` rebuild the immutable card index | `cards.go:215`; `setup.go:76`; `save.go:199` | About 385 KB live per game (40% of heap); about 830 KB garbage per `Load` |
| EV-47 | M | A rollback replays the whole game from its base | `record.go:148`; server `rollback.go:431` | About 31 µs a step: 2,383 steps in 75 ms on the M4; stalls every room on 1 CPU |
| EV-48 | L | Rule checks format refusal text that `Allowed` throws away | `prompt.go:118-125`; `allowed.go:19` | `BlockedTurn` about 11 µs and 91 allocs per seat per action |
| EV-49 | L | `checkMaxHP` runs on every loop step and rebuilds the play list | `prompt.go:148,150`; `turn.go:225`; `combat.go:334` | 15% of `Step` CPU |
| EV-50 | L | Small `map[Stat]bool` lookups inside the 37-stat loop | `view.go:965` | Suspected |

### G. Memory

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| EV-51 | M | `Object` is 344 bytes; most objects use only id, card and zone | `state.go:89-160`; `clone.go:124` | 93% of objects are deck or discard cards. `Objects` is 71% of `Clone` bytes; a hard bot allocates about 800 MB/s |
| EV-52 | M | A clone's `Objects` has no spare capacity; the first new object copies it all again | `clone.go:125`; `state.go:432-435` | `Clone` 366 KB; clone plus one new object 487 KB |
| EV-53 | M | `saved.since` grows all game; every `Clone` copies it | `save.go:64-87`; `clone.go:76`; server `world.go:33` | About 67 B a step; a nested-ask `Save` at step 2,805 took 169 ms. The wiki's "the replay is short" does not hold on the server |
| EV-54 | L | Checksum and Save JSON buffers are lost at each GC | `state.go:470`; `record.go:45` | 34.6% of all bytes in a 20-game profile |
| EV-55 | L | No test tracks heap per game or per room | — | `bots_memory_test.go` checks bot memory equality, not heap |

### H. KISS and module boundaries

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| EV-56 | M | "You dealt combat damage to a monster" has four definitions | `cards/r/common.go:366`; `cards/fsp2/common.go:196`; `cards/g2/common.go:185`; `cards/cardkit/kit.go:489` | r asks who dealt it, the others whose turn it is; breaks "fix game-wide" (CLAUDE.md 5.24) |
| EV-57 | M | Helpers copied across sets | `thisGains` ×3, `healThis`, `damageActive`, `damageNeighbour` ×2; `g2.freeSlots` = `cardkit.FreeSlots` | AST hash: 7 identical groups. `centsEqualToRoll` means two things in r and g2 |
| EV-58 | M | `enginetest.PlaceFromDeck` moves objects by hand | `enginetest/place.go:20-61`; used by `cmd/bot_values/main.go:386` | It skips `old.Next` (`state.go:449-457`) and the change log. Name clash with `Game.PlaceFromDeck` (`monsters.go:303`) |
| EV-59 | L | Messages could be their own package | `msg.go`, `keys.go` (about 557 lines) | The one clean split; type aliases keep the 882 `engine.` uses. The rules core, views, situations and saves stay in root (they use private state) |
| EV-60 | L | Dead code | `DestroyChosen` (`ability.go:1106`); `CanReplay` (`record.go:91`); `Keys`; `SilentChanges`; `MonstersHavePerCounters`; `Game.roll`; `optionViews`; `ActChooseStartingItem` and `askStartingItem` (`setup.go:348`); `answerRecharge` branch (`turn.go:465`) | `deadcode` over every binary and the wasm site. `Effect-blocks.md:78` lists `DestroyChosen` |
| EV-61 | L | Exact twins | `AddToDeck` = `PutOnDeck` (`zones.go:16,596`); `boolInt` = `btoi` | Same bodies |
| EV-62 | L | "Act as another player" is a hand copy of `Ctx` 23 times | `them := *c; them.Controller = p`; `ability.go:897` | The copy shares `Targets`, `Noted`, `Order` |
| EV-63 | L | Card code appends to `Game.Boosts` directly, 20 times | `cards/**` | About 35 direct `Game` field writes from cards |
| EV-64 | L | cardkit has almost no direct tests | `cards/cardkit/kit.go` (950 lines, 68 funcs) | 10.7% from its own tests; 96% only through random games |
| EV-65 | L | `enginetest` is linked into a tool, but its comment says tests only | `enginetest/dump.go:7`; `cmd/bot_values/main.go:54` | Fixed by EV-58 |
| EV-66 | L | Single-card state lives on `Game` | `state.go:342-357` (`Compost`, `ExtraTurn`, `FreeLoot`) | 52 `Game` JSON fields; a doc rule could send new ones to counters or marks |

### I. Server and deployment (game repo)

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| EV-67 | M | No `GOMEMLIMIT`, `GOGC`, memory or CPU limit in any deploy setup | `deploy/docker/Dockerfile`, `docker-compose.yml`, systemd unit, wiki | Go ignores the cgroup limit; the Load-test wiki saw 24,795 GCs in 8 min with 3 hard tables |
| EV-68 | M | Rollback keeps every step record, events included, all game | `internal/server/rollback.go:78` | About 550 to 700 B a step; Soft mode keeps steps it can never roll back to |
| EV-69 | M | The gzip record writer costs about 730 KB per room | `pkg/record/record.go:160,529` | As much as a whole game; `BestSpeed` 474 KB |
| EV-70 | L | No server-wide cap on rooms | `internal/server/hub.go` | Suspected; only seat limits |
| EV-71 | L | No rate limit on client messages; a resync costs about 256 µs | `internal/server/ws.go:75-87`; `room.go:309` | Suspected; about 4,000 messages a second fill 1 CPU |

## Checked and fine

1. Hostile intents: player spoofing, bad kinds, ids, choices, amounts, permutations are refused.
2. A refused intent leaves `Save()` bytes unchanged.
3. Clone and Imagine never write into the original (9,264 checks).
4. Query methods (`Allowed`, `Aims`, `View`, `Imagine`) never change the game.
5. No floats, goroutines, `time` or `math/rand`; all 19 map loops are order-free.
6. PCG32 with Lemire's method; its state is saved, hashed and cloned.
7. Views hide hands and decks; teammates' hands stay hidden (R-WIN-09); co-op hands are shown (R-COOP-07).
8. `FilterEvents` hides private cards (150 games probed).
9. `CheckInvariants` and `CheckEvents` never run in production.
10. No O(n²) scans over `Objects` on the step path.
11. `go vet` is clean; the engine uses only the standard library and has no cycles.
12. Most code lives where it belongs; only the message split (EV-59) pays off.

## Rules for this step

1. Engine changes follow ADR 047 and CLAUDE.md 5.27: engine repo first, then the submodule bump.
2. Every rules behavior change bumps `Version` (engine CLAUDE.md 4.3).
3. Expected values come from the rules, never the code (CLAUDE.md 5.25).
4. Fix game-wide (CLAUDE.md 5.24): search every set.
5. Performance sub-steps measure before and after with the same benchmark, back to back.
6. A fix that changes saved state or record bytes needs a decision first.
   1. Records play forever: fields are only added.
7. One sub-step per agent, one at a time (CLAUDE.md 5.21).
8. Branch: `step-34-engine-review` in the game repo.
9. Engine work: branch `step-34-engine-review` in `pkg/rules_engine`.
   1. One commit per sub-step; `mise run check` there passes first.
   2. Rebase onto engine `main`, then `git merge --ff-only` into local `main`.
   3. No push without the owner's go-ahead.
   4. No AI tool named in engine commits (engine CLAUDE.md 4.9).
10. The game repo bumps the submodule only after the engine push (CLAUDE.md 5.27.4).
    1. Game-repo code that needs no new engine API is committed as usual.
11. ADR 048 is the design for 34.2 to 34.5.

## Owner answers (2026-12-23)

1. Gift limit (EV-04): at most 3 ¢ offers per player in one turn step.
2. Dead code goes, `CanReplay` too (EV-12).
   1. All matches are in the new format; old formats are not supported (ADR 049).
3. Combat damage (EV-56): "you" is the player who dealt it (House, from R-ATK-21).
   1. "To a monster" means only a monster, never an attacked player.
   2. Logged as 19.308; fixed in 34.16.
4. Object size and checksum format (34.15): do both (ADR 050).
5. Messages move to their own Go package in the engine repo (34.17); 34.16 is done too.
6. "The attacking player" on a helper's roll is the helper, the roller (House, R-ATK-21).
   1. Lust, Parabite, Knight, Mushroom and every card with the same words; logged as 19.309.
   2. Withdrawn (owner, 2026-12-23): S-OFF says a helper is not the attacking player (Q-87).
   3. The active player stays; 19.309 closed as "not a bug".
7. The gift limit counts declined offers, not all offers (replaces answer 1).
   1. A player whose offers were declined 3 times in a turn can't offer ¢ again.
   2. The count resets after each end step; the amount has no limit.
8. The owner pushes the engine himself.
9. Format 1 match records go (owner, 2026-12-23).
   1. Format 1 kept only intents; watching it needed the engine.
   2. Format 2 keeps a view in every step (ADR 031); it keeps playing.
   3. `pkg/record` stops reading format 1; the "made before replays" path goes.

## Open questions

All answered above (2026-12-23); kept for the record.

1. **Owner:** "the attacking player" on monster cards when a helper rolls (R-ATK-21).
   1. Lust, Parabite, Knight, Mushroom still mean the active player.
   2. Should a helper's hit count as the helper's, as for "you deal" (19.308)?
2. **Owner:** "turn step" for the gift limit: the engine's steps (two in the start phase), or the three phases?


1. **Owner:** gift limit (EV-04): one offer per giver and receiver per priority hold, or a cap per turn?
2. **Owner:** `CanReplay` (EV-12): delete it and fix ADR 014, or make it refuse any other version?
3. **Owner:** combat damage trigger (EV-56): "you" means who dealt it, or the active player? Needs a rule source.
4. **Owner:** checksum format (EV-43): replace JSON hashing now (new ADR), or park it?
5. **Owner:** `Object` slimming (EV-51): worth a save-format change, or only Clone headroom (EV-52)?
6. **Owner:** message package split (EV-59): do it, or leave the root package as it is?
7. **Owner:** order of work after 34.4: safety and tests first, or performance first?

## Sub-steps

### [x] 34.1 Review

1. Goal: eight review angles; findings in this file.
2. Tasks:
   1. Run the reviewers read-only; collect their evidence.
   2. Add step 34 to `docs/roadmap.md` and `docs/roadmap/README.md`.
3. Done when:
   1. This file is committed on `step-34-engine-review`.

### [x] 34.2 Canonical intents (EV-01)

1. Goal: an intent carries only the fields its kind uses (ADR 048, Decision 1).
2. Tasks:
   1. List the used fields per kind from `check` and `apply`.
   2. `Apply` clears the rest first; the caller's value is not changed.
   3. The save log, chain and `StepRecord` get the clean intent.
   4. Document it in `Apply`'s comment and `docs/wiki/Rules-engine.md`.
3. Done when:
   1. A test per kind: junk `Objects`, `Choice`, `Amount` are cleared in `StepRecord`.
   2. A test: the cleared intent behaves as the bare one (same checksum).

### [x] 34.3 Panic safety (EV-02, EV-03, EV-05)

1. Goal: an engine bug ends one room at most, never the server.
2. Tasks:
   1. `Apply` recovers; returns `*InternalError` (ADR 048, Decision 2).
   2. It restores the state before the step from the save log.
   3. No save log: the game is broken; later `Apply` calls return `ErrBroken`.
   4. Measure the sims' largest run loop; set `maxRunSteps` (Decision 3).
   5. `Step` computes the chain before it commits anything (EV-05).
   6. Server: a room recovers and logs, like `logBotPanic` (Decision 4).
3. Done when:
   1. A test card that panics: `Apply` errors, `Save()` bytes are unchanged, play goes on.
   2. A test with tracking off: the game is broken and says so.
   3. A server test: a panicking apply leaves the room and the hub running.
4. Done (2026-12-23)
   1. Engine: `panic.go`, `*InternalError`, `ErrBroken`; restore from the save log.
   2. The save log also keeps the unsaved side state (`maxHP`, forced rolls and picks).
   3. Sims: the longest run loop was 32 steps; `maxRunSteps` is 10,000.
   4. Server: `internal/server/panics.go`; a broken game ends with the `game_broken` notice (UC-56).
   5. Follow-up: a panic on the hub's own goroutine (`NewGame`, `Resume`) still ends the process.
   6. Follow-up done (2026-12-23): `Hub.safely`; a kept game whose restore panics is lost (UC-56).

### [x] 34.4 Load validation and invariants (EV-08, EV-09, EV-07)

1. Goal: a broken save is refused at `Load`, never a panic later.
2. Tasks:
   1. `CheckInvariants` gets the missing checks and never panics itself (ADR 048, Decision 5).
   2. `Load` and `Resume` run it after any replay; 2 to 4 players.
   3. A table test breaks each invariant once and expects its error.
   4. `NewGame` refuses duplicate characters.
3. Done when:
   1. Every probe case from EV-08 returns an error.
4. Done (2026-12-23)
   1. `ErrInvalidState`; `CheckInvariants` walks every id, seat and card by type.
   2. EV-07: a character goes to at most as many seats as it has copies (R-SETUP-07).
   3. Dropped: "object 0 not in play"; situation tables put a character there.
   4. Found and fixed 19.307 (an imagined world's loot ability).
   5. Left: a stack trigger's `event_player` of -1 still panics in card code; 34.3 recovers it.

### [x] 34.5 Version discipline (EV-10, EV-11, EV-18, EV-12)

1. Goal: a rules change cannot ship without a `Version` bump.
2. Tasks:
   1. RNG known-answer test: first `Intn` values for a fixed seed (ADR 048, Decision 6).
   2. Golden file: chain and full checksum after N steps per seed and set mix, with `Version`.
   3. The test fails when checksums change and `Version` does not.
   4. Run the golden test on js/wasm in engine CI.
   5. Bump `Version` for the changes since 0.5.15, 34.2 to 34.4 included.
   6. `CanReplay` waits for the owner (EV-12); not in this sub-step.
3. Done when:
   1. A rules change without a bump fails `mise run check`.
4. Done (2026-12-23)
   1. `Version` 0.5.16; `TestRNGKnownAnswer`; `TestGolden` with eight games in `cards/testdata/golden.json`.
   2. `mise run check` runs `wasm-test`; node 26 is an engine tool now.
   3. Task 6 (`CanReplay`) waits for the owner (EV-12).

### [x] 34.6 Save and replay gaps (EV-13, EV-14, EV-15, EV-16)

1. Goal: a load or replay that diverges is caught.
2. Tasks:
   1. Save the remaining forced rolls (`omitempty`), or refuse `Save` while any remain.
   2. A nested-ask save stores the full checksum; `Load` checks it.
   3. `ReplayFrom` checks the full checksum of its last step.
   4. Refresh the `maxHP` cache when `run()` stops on a prompt.
3. Done when:
   1. The forced-roll probe passes.
   2. Tests for each check failing on a changed state.
4. Done (2026-12-23)
   1. Forced dice and picks are saved beside the state (`forced_rolls`, `forced_picks`).
   2. A nested-ask save keeps `sum`; `Load` refuses a replay that differs (`ErrIncompatible`).
   3. `StepRecord.Full`: a replay checks the whole state after that step.
   4. `run()` refreshes the max HP cache on a prompt; `CheckInvariants` checks it.
   5. Follow-up (game repo): rollback sets `Full` per step (`nextLive`); one checksum a step.

### [x] 34.7 Leak checks (EV-19, EV-20, EV-21, EV-22)

1. Goal: hidden cards are checked with the real sets, in the whole view.
2. Tasks:
   1. Move `checkNoLeaks` to `enginetest`; call it in `playSets` and the sims.
   2. Walk every card and object id in the view, events and prompt args.
   3. One shared who-sees helper for `ViewFor` and `Imagine`.
3. Done when:
   1. The check runs with all sets and fails on a planted leak.
4. Done (2026-12-23)
   1. `enginetest.LeakWatch`: every view and filtered event, every viewer, after each step.
   2. Runs in `playFuzz`, `playSets` and the sims; sims take about 2.5 times longer (EV-40).
   3. No leak found; `FilterEvents` unchanged.
   4. Open: Imagine's `seenBy` misses cards named in prompt options (Joker, Red Key, The Rainmaker).
   5. Open: spectators get a reveal only in the prompt text, never in an event.

### [x] 34.8 New fuzz targets (EV-23 to EV-31)

1. Goal: fuzzing reaches hostile input, loads, situations, teams and gifts.
2. Tasks:
   1. `FuzzHostile`: crafted intents mixed into play (prototype in the review).
   2. `FuzzLoadState`: valid saves with JSON mutations.
   3. `FuzzSituation`: seeded from `testdata/situations`.
   4. `FuzzSets` sets teams and giving ¢ from seed bits.
   5. Long seeds (2 to 4 KB) and a bias against Pass, so games end.
   6. Replay and undo on a share of inputs only; document cache pruning.
   7. Clone and Resume checked along the game, not at one point.
   8. A separate byte for the answering player.
3. Done when:
   1. `mise run fuzz` runs the new targets; `Fuzzing.md` lists them.
4. Done (2026-12-23)
   1. `FuzzHostile`, `FuzzLoadState`, `FuzzSituation`, `FuzzSituationSets`.
   2. `FuzzSets` plays 2 vs 2 and giving ¢ from flag bits; team wins are checked.
   3. A flag sets `WinSouls = 2`: 48 of 60 inputs end a game, against 10 before.
   4. Clone and Resume checked every K steps; replay and undo on a quarter of inputs.
   5. Fixed a leak-check false positive: an unset id beside a shown one.
   6. No engine bug found.

### [x] 34.9 Card test gaps (EV-32 to EV-39)

1. Goal: every roll result, marker range and printed number has a test.
2. Tasks:
   1. One situation file per roll result of the 41 cards.
   2. Marker range grow and shrink files.
   3. Per-set `CardNumbers` table from the card text.
   4. `BuildTable` refuses negative ¢ and damage; situations check invariants each step.
   5. Tests for save, replay and challenge error paths.
   6. Pin when an answer can be negative; then drop or share the guards.
   7. Log Q-27 (skipped test) in the roadmap.
3. Done when:
   1. The listed branches are covered by asserting tests.
4. Done (2026-12-23)
   1. 96 situation files for 52 cards: every printed roll result runs once.
   2. Marker range ends; `TestCardNumbersArePrinted` for b2, g2, fsp2, r.
   3. `BuildTable` refuses negative ¢ and damage; situations check invariants each step.
   4. A negative answer means a question with no options; the guards stay.
   5. No card bug found.
   6. Open: `StartChallenge` leaves a half-started challenge when its setup fails.
   7. Open: `CheckInvariants` cannot see damage above max HP (`PlayerHP` clamps).
   8. Open: Q-27 test (`golden_trinket_bum_test.go`) is a bare skip.

### [x] 34.10 Benchmarks

1. Goal: measure before any performance change.
2. Tasks:
   1. Add `BenchmarkServerEngine`: the engine part of one server action.
   2. Add `Step`, `Apply`, view, checksum, `Load`, `ReplayFrom`, `BlockedTurn` benchmarks.
   3. A growth test: cost at step 0, 1,000, 4,000.
   4. A heap-per-game test with a bound (EV-55).
   5. Record a baseline in `docs/wiki/`.
3. Done when:
   1. `mise run bench` (or similar) prints them.
4. Done (2026-12-23)
   1. `mise run bench`; baseline in the engine wiki `Benchmarks.md`.
   2. `BenchmarkServerEngine`: about 105 µs and 302 allocations a step (loaded M4).
   3. `TestHeapPerGame`: under 2 MB a game; 1,025 KB after 2,000 steps.

### [x] 34.11 View cost (EV-40, EV-41, EV-42, EV-50)

1. Goal: one view build per action, statics collected once.
2. Tasks:
   1. Collect in-play statics once per `ViewBase`.
   2. Pass "assume the next attack roll" as a flag, not a `Game` copy.
   3. Server: one `ViewBase` per action for the record and the broadcast.
   4. Stat maps become arrays.
3. Done when:
   1. `BenchmarkServerEngine` is at least 3 times faster; view tests pass.
4. Done (2026-12-23)
   1. Engine: statics are listed once per `ViewBase`; one next-roll copy per view.
   2. `ViewBase` about 3 times faster (207 to 72 µs, loaded M4); views byte-identical over 284k steps.
   3. Server: one `ViewBase` per game state (`Room.viewBase`), shared by record, bots, broadcast, presence.
   4. A whole server action is only 1.3 to 1.8 times faster; the rest is 34.12 to 34.15.
   5. Follow-up: measure on a quiet machine or the target VPS.

### [x] 34.12 Card index and lookups (EV-45, EV-46)

1. Goal: card data shared by every game; lookups without copies.
2. Tasks:
   1. Cache the card index per set list, read-only.
   2. Internal lookups return `*CardDef`.
3. Done when:
   1. A fresh game's heap drops by about 40%.
4. Done (2026-12-23)
   1. One card index per set list, cached under a mutex (32 at most).
   2. Internal lookups return `*CardDef`; the exported `Def` still returns a value.
   3. Fresh game heap 731 to 322 KB; `BenchmarkServerEngine` 51 to 31 µs a step.
   4. `TestHeapPerGame` bound lowered to 1 MB.

### [x] 34.13 Step allocations (EV-44, EV-48, EV-49)

1. Goal: fewer allocations per step.
2. Tasks:
   1. Triggers and `checkMaxHP` use `eachInPlay` or a reused buffer.
   2. Index triggered abilities by event kind.
   3. Refusal text is formatted only when read.
   4. Skip `checkMaxHP` when nothing changed max HP.
3. Done when:
   1. `BenchmarkApply` allocations drop; sims pass.
4. Done (2026-12-23)
   1. Triggers indexed by event kind; no new slices per event.
   2. Refusal text formatted only when read; `Apply` fills `Reason`.
   3. `checkMaxHP` on stack buffers; a repeat check after an unchanged one is skipped.
   4. `BenchmarkApply`: 58.7 to 7.3 allocations a step.

### [x] 34.14 Save log and clones (EV-52, EV-53, EV-47)

1. Goal: clone and save cost stay flat over a long game.
2. Tasks:
   1. Move the save origin forward at a clean point every N steps.
   2. Bots and previews clone without the save log.
   3. Clone `Objects` with spare capacity.
   4. Rollback keeps checkpoints, so a replay is short.
3. Done when:
   1. `Clone` at step 4,000 costs about what it costs at step 0.
4. Done (2026-12-23)
   1. The save origin moves forward every 256 clean steps; the log stays short.
   2. `Game.Snapshot()`: a copy without the save log, for previews and bots.
   3. A clone's objects get room for 32 more.
   4. Clone at step 4,000: 81 to 44 µs, 677 to 432 KB; objects still grow (34.15).
   5. Follow-up (game repo): `internal/world/world.go` uses `Snapshot()`.
   6. Follow-up (game repo): rollback keeps a checkpoint every 256 steps (EV-47).

### [x] 34.15 Object size and checksum format (EV-51, EV-43, EV-54)

1. Goal: compact objects and binary checksums (ADR 050).
2. Tasks:
   1. Measure which `Object` fields real games set; split hot and rare.
   2. Rare fields behind one pointer; `Clone` deep-copies it when set.
   3. A hand-written binary hasher for `Checksum` and the chain.
   4. A reflection test fails when a `Game` field is not hashed.
   5. Bump `Version` and `StateMeaning`; regenerate `TestGolden`.
   6. Measure `mise run bench` and hard-bot allocation before and after.
3. Done when:
   1. `BenchmarkStep` near `BenchmarkApply`; `Clone` bytes down by half or more.
4. Done (2026-12-23)
   1. Checksums: hand-written FNV encoder, varints; `Checksum` 520 to 65 µs, no allocation.
   2. `Step` costs 1.13 times `Apply`, down from 1.95.
   3. `Object` 344 to 96 bytes; rare fields in `ObjectExtra`, nil when unused.
   4. Clone bytes down 66 to 69%; a hard-bot move 85 to 49 MB; fresh game heap 115 KB.
   5. `ViewBase` about 5 to 7% slower (one pointer hop); accepted.
   6. `Version` 0.5.19, `StateMeaning` 6.

### [x] 34.16 Shared card blocks (EV-56, EV-57, EV-62, EV-63, EV-64)

1. Goal: one definition for each shared effect.
2. Tasks:
   1. One combat-damage trigger in cardkit, by the dealer (19.308, owner answer 3).
   2. Move the copied helpers into cardkit; rename one `centsEqualToRoll`.
   3. `Ctx.As(p)` and `Game.AddBoost` replace the hand copies.
   4. Split `kit.go` by topic; an asserting test per block.
3. Done when:
   1. No copied helper is left in the sets (AST check).
4. Done (2026-12-23)
   1. 19.308: `WhenYouDealCombatDamage` and `WhenYouDealCombatDamageToAMonster`, by the dealer.
   2. Copied helpers moved into cardkit; no copies left across sets (AST check).
   3. `Ctx.As`, `Game.AddBoost`; `kit.go` split into topic files.

### [x] 34.17 Cleanups (EV-58, EV-60, EV-61, EV-65, EV-66, EV-59)

1. Goal: less code, same behavior.
2. Tasks:
   1. An engine primitive replaces `enginetest.PlaceFromDeck`'s hand move.
   2. Delete the dead code; keep `ActionKind` numbers in saved state.
   3. Keep one of each twin.
   4. A doc rule: new single-card state goes into counters or marks.
   5. Messages move to their own package, `rules_engine/msg` (owner answer 5).
   6. `CanReplay`, its version gates and old-format code go (ADR 049).
3. Done when:
   1. `deadcode` lists nothing from the review.
4. Done (2026-12-23)
   1. `rules_engine/msg` package; root keeps type aliases.
   2. `CanReplay` and version gates removed (ADR 049).
   3. Dead code removed; `Game.PlaceQuietly` for quiet placements.
   4. Left: `PutOnDeck` and `enginetest.PlaceFromDeck` forwards; `cmd/bot_values` switches later.

### [x] 34.18 Server and deployment (EV-67 to EV-71, EV-04)

1. Goal: the server fits a 1 CPU, 1 GB container.
2. Tasks:
   1. `GOMEMLIMIT` and `GOGC` in the Dockerfile and systemd unit; limits in compose; wiki pages.
   2. Rollback re-bases at a barrier or after N steps.
   3. A cheaper record writer.
   4. A room cap and a per-connection message rate limit.
   5. The gift limit: at most 3 ¢ offers per player in one turn step (owner answer 1).
3. Done when:
   1. The load test runs in a 1 CPU, 1 GB container; GC count is recorded.
4. Task 1 done (2026-12-23): `GOMEMLIMIT`, `GOGC`, limits; ADR 018 item 7.
   1. Not yet: the load test in a 1 CPU, 1 GB container.
5. Tasks 2 and 3 done (2026-12-23)
   1. Rollback: a checkpoint every 256 steps; Soft keeps about 256 unreachable steps at most.
   2. `StepRecord.Full` before each possible target; a replay checks its last one.
   3. Soft rollback heap at 4k steps 734 to 96 KB; a late rollback 16 to 1.8 ms (ADR 020).
   4. Record writer: about 83 KB a room instead of 893 KB; same file size (ADR 007).
6. Follow-ups of 34.6 and 34.14 done (2026-12-23)
   1. Rollback sets `Full` (34.6); checkpoints (34.14, EV-47).
   2. Bots and tools copy with `Snapshot()`; `cmd/bot_values` uses `PlaceQuietly`.
   3. Engine left: delete `enginetest.PlaceFromDeck`; move card tests off `PutOnDeck`.
7. Task 4 done (2026-12-23): ADR 018 items 8 and 9; UC-57.
   1. `-max_games`, 100 by default; over it `server_full`.
   2. Each connection: 50 messages at once, then 20 a second; resyncs coalesce.
8. Load test done (2026-12-23): 1 CPU, 1 GB container, `GOMEMLIMIT=768MiB GOGC=200`.
   1. 20 standard tables: p99 11 ms, peak 62 MB, GC 0% of the CPU; no OOM.
   2. 3 hard tables: p99 2.9 ms, peak 35 MB, GC 3%; the core is full, as before.
   3. `GOGC=200` halves GC runs against 100; `GOMEMLIMIT` never came into play.
   4. Open: Go sets `GOMAXPROCS` to 2 under a 1 CPU limit; hard tables got throttled.
   5. Results: wiki `Load-test.md`.



