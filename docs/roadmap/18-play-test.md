# Step 18. Play-test

Goal: real players play real games on every set done so far.
Moved from step 8 (8.4–8.6): the Base Game alone is too few cards.

Ideas: B-04, B-05, B-08.

---

### [ ] 18.1 New-user check

1. Goal: users can start the app (B-04, B-05).
2. Tasks:
   1. Give a new user only the release archive.
   2. Watch them start it on macOS, Windows, Linux.
   3. Fix `README.txt` and the wiki where they get stuck.
3. Done when:
   1. A new user starts the app with only the README.

### [ ] 18.2 Play-test and fixes

1. Goal: real games with real players.
2. Tasks:
   1. Play full games with 2, 3, 4 players.
   2. Use every set done in step 14.
   3. Collect issues; fix blockers.
   4. New rule disputes go to the open list.
3. Done when:
   1. **Owner** approves the release.

### [ ] 18.3 Docs check

1. Goal: docs match the released app.
2. Tasks:
   1. Every released feature has a use case.
   2. README is short and current.
   3. Accepted ADRs match the code.
3. Done when:
   1. Use case index has no "Planned" item for released features.

### [ ] 18.4 Multi-instance review

1. Goal: the "several copies" solution (UC-16) is reviewed and kept or reworked.
2. Tasks:
   1. Review `internal/instance`, `main.go`, `app.go` from commit 62a610f.
   2. It was built outside the roadmap; it has no ADR yet.
   3. Check it on macOS (`open -n`), Windows, and Linux.
   4. Check edge cases: crash, all 16 slots busy, two copies hosting.
   5. Check settings seeding: no copy takes another copy's seat.
   6. **Owner** decides: keep, simplify, or replace.
   7. Write an ADR for the result; update UC-16 if behavior changes.
3. Done when:
   1. ADR accepted; UC-16 matches the code.

### [x] 18.5 Sound loudness tool

1. Goal: a tool measures every sound's loudness (AU-04, ADR 022).
2. Tasks:
   1. Work in the separate repo `FourSoulsRepo/tools` (`../FourSoulsRepo/tools`).
   2. Never add this tool or its dependency to the game repo (owner).
   3. New command: `go run ./loudness`, next to `scraper`.
   4. MP3 decoding: `github.com/hajimehoshi/go-mp3`.
      1. Add it to that repo's `NOTICE` (Apache-2.0).
   5. Measure M200 as ADR 022 says.
      1. K-weighting filter coefficients for the file's sample rate.
      2. Use the BS.1770 formulas, as libebur128 does.
      3. Mix to mono first; the sounds are mono anyway.
      4. Pad with silence, so a short sound fills the window.
      5. Also report the sample peak in dBFS.
   6. `loudness check -game ../four_souls`
      1. Reads every `*.mp3` in `pkg/card_db/images/assets/sounds/`.
      2. Prints one row per file: M200, peak, gain needed.
      3. Exit code 1 when any file is off -20 ±1.5 LU or peaks above -1 dBFS.
      4. A file list after the flags checks only those files.
   7. `loudness level -game ../four_souls <file>…`
      1. Needs `ffmpeg`; add it to that repo's README requirements.
      2. Gain to -20 LUFS M200, then a limiter at -1 dBFS.
      3. Re-measure and adjust, up to 3 passes; the limiter lowers loudness.
      4. Writes mono, 44.1 kHz, 64 kbps MP3 in place.
      5. Prints before and after values.
   8. Tests in the tools repo.
      1. A 997 Hz sine at full scale reads -3.01 LUFS.
      2. A 400 ms window matches ffmpeg `ebur128` momentary within 0.1 LU.
      3. A sound shorter than the window still reads right.
   9. Document both commands in that repo's README.
   10. Commit in the tools repo after its own `go vet` and tests pass.
3. Done when:
   1. `check` prints the four values of ADR 022 (200 ms column) within 0.2 LU.
   2. `check` exits 1 on today's sounds.

### [x] 18.6 Level the sounds

1. Goal: every sound plays at one loudness (AU-04, ADR 022).
2. Tasks:
   1. Needs 18.5.
   2. Run `loudness level` on the four files in `images/assets/sounds/`.
   3. Commit them in the private submodule repo `FourSoulsRepo/card_db`.
   4. Bump the submodule pointer in the game repo.
   5. `frontend/src/sounds.ts`: `volume` from 0.6 to 1.0.
      1. Levelled files are 3–10 dB quieter than before.
      2. One volume for every sound; no per-sound gain.
   6. New `CLAUDE.md` rule, appended under Workflow:
      1. Every sound sits at -20 LUFS M200 (ADR 022).
      2. A new or changed sound passes `loudness check` before its commit.
      3. Fix one with `loudness level` in the tools repo.
   7. Wiki: a "Sound loudness" section in `docs/wiki/Card-data-tools.md`.
      1. What M200 is, the target, both commands.
   8. Wiki: the sound paragraph in `docs/wiki/Client.md` names ADR 022.
   9. ADR 022: status Proposed → Accepted; fix any drift.
   10. Gates: `make lint`, `make frontend e2e`.
3. Done when:
   1. `loudness check` passes on every sound.
   2. **Owner** plays a game and hears no sound jump out.
4. Owner notes (2026-10-27)
   1. Owner marks 18.5 and 18.6 solved.
   2. The images and tools repos are pushed.

### [x] 18.7 Loot draw sound

1. Goal: each looted card makes a sound (AU-05).
2. Tasks:
   1. Source: owner's `Card_Deal_1.wav`; source unknown.
      1. So it lives only in the private images, as `loot-draw.mp3`.
      2. Mono MP3, levelled with `loudness level` (ADR 022).
      3. Amend the submodule commit; bump the pointer.
   2. `App.Sounds()` gains `lootDraw`; `''` without the file.
   3. Each `looted` plays it as its card flies.
      1. One sound per card; each card has its own fly.
      2. Every cause: start of turn, monster reward, card effects.
      3. A card taken from the loot discard plays it too (owner).
      4. With animations off, nothing plays, as other sounds.
   4. `NOTICE`, UC-12, wiki `Client.md` name the sound.
   5. Tests: Vitest for playback and sounds; e2e for the played file.
   6. Gates: `make lint`, `make frontend e2e`.
3. Done when:
   1. `loudness check` passes on every sound.
   2. **Owner** hears one deal per looted card.

### [x] 18.8 Player death sound

1. Goal: a player's death makes a sound (AU-06).
2. Tasks:
   1. Source: owner's `player_died.wav`; source unknown.
      1. So it lives only in the private images, as `player-died.mp3`.
      2. Mono MP3, levelled with `loudness level` (ADR 022).
      3. Amend the submodule commit; bump the pointer.
   2. `App.Sounds()` gains `playerDied`; `''` without the file.
   3. It plays with the skull of a player's `died` event.
      1. The engine sends it only when the death resolves (R-DEATH-17).
      2. A death still on the stack can be prevented; it is silent.
      3. A monster's death is silent.
      4. Each death resolves on its own, so each plays its own sound.
      5. With animations off, nothing plays, as other sounds.
   4. `NOTICE`, UC-12, wiki `Client.md` name the sound.
   5. Tests: Vitest for playback and sounds; e2e for the played file.
   6. Gates: `make lint`, `make frontend e2e`.
3. Done when:
   1. `loudness check` passes on every sound.
   2. **Owner** hears it once per player death, never on a prevented one.

### [x] 18.9 Treasure gain sound

1. Goal: each gained treasure flies in with a sound (AU-07).
2. Tasks:
   1. Source: owner's `power up1.wav`; source unknown.
      1. So it lives only in the private images, as `treasure-gain.mp3`.
      2. Mono MP3, levelled with `loudness level` (ADR 022).
      3. Amend the submodule commit; bump the pointer.
   2. `App.Sounds()` gains `treasureGain`; `''` without the file.
   3. Each gained treasure flies to its player, one at a time.
      1. Shop slot buy: `purchased` flies from the slot.
      2. The engine's `purchased` gains `prev`: the slot's object.
      3. The slot shows empty while it flies, as a dead monster's.
      4. Deck top buy, monster reward, card effects: `gained_treasure`.
      5. They fly from the treasure deck.
      6. Each fly plays the sound as it leaves.
   4. Silent, no fly: a loot trinket, a starting item, a stolen item.
   5. With animations off, nothing plays, as other sounds.
   6. `NOTICE`, UC-12, wiki `Client.md`, `Animations.md` name it.
   7. Tests: Vitest for playback and sounds; e2e for the played file.
   8. Gates: `make lint`, `make frontend e2e`.
3. Done when:
   1. `loudness check` passes on every sound.
   2. **Owner** hears one sound per gained treasure, and sees it fly.

### [x] 18.10 e2e waits name the state they need

1. Goal: a card that asks one more input does not break a test (TS-08).
2. Tasks:
   1. `turn.ts`: `untilAttackRoll(pages, press, attacker)`.
      1. It runs `settle` until the attack roll waits for its throw.
      2. `attackRollWaits` reads the store: top roll is the attack's.
      3. The attack has its target; the Throw button shows.
   2. Every "Attack, then wait for any Throw" uses it: ten places.
   3. Wiki `Frontend-tests.md` names it; CLAUDE.md 5.16.10.
   4. Gates: `make lint`; the changed specs in both browsers.
3. Done when:
   1. The changed specs pass; no test waits for any Throw after Attack.
   2. The 19.85 Bob's Brain test passes through the new wait.
4. Result (2026-10-27)
   1. 126 of 126 in the eight changed specs, chromium and webkit.
5. Owner notes (2026-10-27)
   1. Owner marks 18.10 solved.

### [x] 18.11 Attack and buy pick on the table

1. Goal: attack, buy and slot picks happen on the table, no dialog (V-53).
2. Tasks:
   1. Three choices skip the choice dialog:
      1. What to attack (`Purpose.attackTarget`, R-ATK-02).
      2. What to buy (`Purpose.purchase`, R-SHOP-02).
      3. A deck attack's slot (`Purpose.monsterSlot`, R-ATK-08).
   2. Their options glow on the table, the rest dims, as today.
      1. Monsters, shop items, attackable items and characters.
      2. The monster deck or the treasure deck for a deck option.
      3. A deck attack: the drawn card stays face up on the deck (19.9).
   3. A click on a glowing option picks it; no arrow, no confirm.
   4. No cancel: the attack or purchase is declared already.
   5. An option not on the table keeps the dialog (e.g. an empty slot).
   6. The banner says what the game waits for.
      1. Title: the choice's question, e.g. "Choose what to attack".
      2. Hint: a new line, "Click a glowing card".
      3. Other players see "Waiting for Ann" and the question, as today.
   7. Out of scope (owner, 2026-10-27):
      1. A click on a monster before Attack does nothing, as today.
      2. The rules choose the target after the priority window.
   8. Docs: UC-13 (5, 5a), UC-21, wiki `Client.md`; V-53 marked done.
   9. Tests:
      1. Vitest: which choices skip the dialog; the banner hint.
      2. e2e: helpers pick glowing table options without a dialog.
      3. e2e: specs that used these dialogs pick on the table.
   10. Gates: `make lint`, `make frontend e2e`.
3. Done when:
   1. Attack, buy and slot picks show no dialog.
   2. **Owner** checks the screenshots of the three picks.
4. Result (2026-10-27)
   1. `make lint`, `make frontend`: pass.
   2. `make e2e`: 376 passed, 6 skipped, chromium and webkit.
   3. Screenshots: `attack-pick-table`, `turn-actions-buy`, `deck-attack-pick-slot`.
   4. `fd65095` held only these result lines: a test command stashed the work.
   5. The next commit brings the code; an internal build of `fd65095` has none of it.
5. Owner notes (2026-10-27)
   1. Owner marks 18.11 solved.

### [x] 18.12 Random seats

1. Goal: the host can seat the players in a random order (UC-37).
2. Tasks:
   1. Host screen: "Random seats" in Detailed setup, remembered.
   2. The server shuffles the seats at the start, from the game seed.
   3. The table's setup summary says "random seats".
   4. UC-37, UC-03, `CHANGELOG.md`, wiki `Server.md` name it.
   5. Tests: Go shuffle test; Vitest for the summary text.
   6. Gates: `make lint`, `make frontend e2e`.
3. Done when:
   1. A play-test game with Random seats starts in a random order.
   2. **Owner** approves the option's place in Detailed setup.
4. Result (2026-10-28)
   1. Implemented; committed with the 18.12 change on `step-18-play-test`.
   2. `make lint`, `make frontend`, `go test ./internal/...`: pass.
   3. `make e2e`, run 1: 379 passed, 6 skipped; `info.spec.ts:528` (15.90, zoom shows "Cain") failed; alone it passed twice.
   4. `make e2e`, run 2: 379 passed, 6 skipped; `languages.spec.ts:102` (16.4) failed: Eden's starting item came before the first-roll prompt; alone it passed.
   5. `make e2e`, run 3: 378 passed, 6 skipped; `languages.spec.ts:102` (19.98) failed in chromium; `stack.spec.ts:68` (19.100) failed in webkit.
   6. Not solved: the gate is red on all three full runs; the failures are flaky tests, not in the seat code (19.98, 19.99, 19.100).
   7. Fixed in 19.98, 19.99, 19.100 (other commits on this branch).
   8. `make e2e`, run 4 (2026-10-28): 384 passed, 6 skipped, exit 0.
   9. `make lint`, `make frontend`, `go test ./internal/...`: pass.
   10. `wails build -m -tags embed` (no card images): builds.
   11. Done-when 1 is covered by the Go shuffle test; no manual game was played.
5. Owner notes (2026-10-28)
   1. Owner asks to mark 18.12 solved.

### [x] 18.13 Bonus soul flies

1. Goal: a bonus soul flies from its card on the board to its player.
2. Tasks:
   1. Sound: the same `soulGain` sound as any soul (owner, 2026-10-28).
   2. A `gained_soul` with text `bonus soul` flies from its card on the board.
      1. The card is `obj-<id>` in the view before the update; no engine change.
      2. Reverses the 19.73 rule that a bonus soul does not fly.
      3. A bonus soul not on the board before: no flight, silent.
   3. With animations off, nothing plays, as other sounds.
   4. UC-12 (1ag), wiki `Client.md`, `Animations.md` name it.
   5. Tests: Vitest for playback; e2e for the played file.
   6. Gates: `make lint`, `make frontend e2e`.
3. Done when:
   1. **Owner** sees a bonus soul fly to its player, and hears the soul sound.

### [x] 18.14 Lost Soul sound

1. Goal: the Lost Soul makes the soul sound as it becomes a soul in play.
2. Tasks:
   1. Sound: the same `soulGain` sound as any soul (owner, 2026-10-28).
   2. A `gained_soul` with no `prev` for a `Lost Soul Card` plays it.
      1. Nothing flies: the Lost Soul is already on the player's side.
      2. A `sound` effect plays it and holds a beat.
      3. Other souls with no `prev` stay silent.
   3. With animations off, nothing plays, as other sounds.
   4. UC-12 (1ag), wiki `Client.md`, `Animations.md` name it.
   5. Tests: Vitest for playback; e2e for the played file.
   6. Gates: `make lint`, `make frontend e2e`.
3. Done when:
   1. **Owner** hears the sound when the Lost Soul becomes a soul.
4. Result (2026-10-28)
   1. Implemented; `make lint`, `make frontend`, `go test ./...`: pass.
   2. `make e2e`: 384 passed; two webkit tests failed once (19.16, aim) and passed on rerun.
   3. `go build -tags embed .`: builds.
5. Owner notes (2026-10-28)
   1. Owner asks to mark 18.13 and 18.14 solved.

### [x] 18.15 Counter kinds on the table

1. Goal: a player can tell each counter apart, and each card counts only its own kind.
2. Tasks:
   1. Colours (owner, 2026-10-29): done.
      1. General counter: green.
      2. Golden counter: gold.
      3. A new counter kind: the owner picks its colour.
   2. One badge per kind, not one total: done.
      1. The badge shows the kind's colour and count.
      2. The zoomed card names each kind, bottom right: done (owner, 2026-10-29).
   3. Each card counts only its own kind.
      1. Bum-Bo! levels up from general counters only.
      2. Tech X's "Remove 3 counters" pays from general counters only.
   4. Eve's line is a test case (owner, 2026-10-29): done, `TestEveGoldenTrinketLine`.
      1. Eve has Tech X and Bum-Bo!.
      2. Golden Trinket puts a gold counter on Tech X.
      3. Eve dies and loses Golden Trinket.
      4. Eve gets Golden Trinket back in hand.
      5. Golden Trinket puts a gold counter on Bum-Bo!.
      6. Expected: Tech X and Bum-Bo! each show one gold counter; Bum-Bo! is level 0.
   5. Owner answers (2026-10-29):
      1. Tech X's "Remove 3 counters" does not use gold counters.
      2. A gold counter on Bum-Bo! does nothing to Bum-Bo!.
      3. A gold counter on Bum-Bo! or Tech X does count for Golden Trinket: it gains that card's abilities.
   6. Engine tests: `cards/r/golden_trinket_counters_test.go`, `cards/r/golden_trinket_bum_test.go`.
      1. Counters do not mix (Tech X, Bum-Bo!).
      2. Two gold counters work at once: Golden Trinket gains both cards' abilities.
      3. Bum-Bo! adds no ability; one activation uses one ability the player picks.
      4. Gold on Bum Friend and Tech X: both ↷ abilities are the trinket's, and they share its one tap.
      5. Bum-Bo!'s statics reach Golden Trinket and read the trinket's own level.
      6. Gaining ¢ levels Bum-Bo! itself, even with gold on it; the trinket does not level.
   7. Open question, wait for the owner:
      1. Q-27: does Golden Trinket take Bum-Bo!'s gain-¢ replacement? The engine says no; `TestGainCentsReplacementGained` is skipped.
      2. Q-28: may an item use two gained ↷ abilities in one turn? The engine says no.
      3. Both are in `pkg/rules_engine/docs/rules/open-questions.md`.
   8. Client: one badge per kind, coloured; the zoom lists the kinds (`counters.ts`, `Card.tsx`, `CardZoom.tsx`, `Card.css`).
      1. Tests: `counters.test.ts`; e2e "a gold counter is its own badge, in gold (18.15)".
      2. Wiki `Client.md` names the colours.
   9. Gates: `make lint`, `make frontend e2e`, `go test ./...` in `pkg/rules_engine`.
3. Done when:
   1. **Owner** plays Eve's line and reads each counter's colour and count.
4. Result (2026-10-29)
   1. Implemented; `make lint`, `make frontend`, `go test ./...`: pass.
   2. `make e2e`: 390 passed, 6 skipped.
   3. Q-27 and Q-28 stay open in `open-questions.md`.
5. Owner notes (2026-10-29)
   1. Owner asks to mark 18.15 solved.
   2. Changed (owner, 2026-12-16): Tech X's cost takes any kind of counter (19.270, S-DCR row 74).

### [ ] 18.16 Server speed under load

1. Goal: the server handles more games at once, with no slow responses.
2. Tasks:
   1. Profile the server under the load tool (`docs/wiki/Profiling.md`).
   2. Cut the per-step costs the profile shows, keeping the wire format and the record format.
      1. Protocol: encode each message once.
      2. Record: each line is written and flushed by its own goroutine per game; each step is still flushed.
      3. Rollback: one `rollback_last` per update, not the list of targets.
      4. Discard piles: the top card and the size; the full pile is not sent.
      5. Blocked reasons: the turn actions in each update; a card's reasons only when its owner clicks it (`explain`, `explained`).
      6. Checksum: a hash chain over the steps, with the whole state every 100 steps (ADR 025, engine 0.5.0).
   3. Records made before engine 0.5.0 cannot replay (`CanReplay`).
   4. Find the cause of closed connections at 128 games.
      1. The server closes a client whose 64-message send queue is full, without a log line.
      2. Log each such close, then rerun.
   5. Docs: ADR 025, ADR 005, UC-22, `docs/wiki/Client.md`, `docs/wiki/Rules-engine.md`, `docs/wiki/Server.md`.
   6. Gates: `make lint`, `make frontend e2e`, `go test` for the changed modules.
3. Done when:
   1. 64 games at once pass, and the slowest response stays under 1 s.
   2. 128 games at once pass, with no connection closed by the server.
   3. **Owner** reads the before and after profiles.
4. Result (2026-10-29)
   1. Local, same seed, 64 games: median response 17.7 → 6.1 ms; p95 60 → 22 ms; max 349 → 132 ms.
   2. Over the LAN from another computer, 64 games: median 15 ms; max 41 ms (traced build).
   3. 128 games over the LAN: 40 of 128 games closed by `1006`; not yet explained.
   4. Gates: `make lint`, `make frontend`, `make e2e` (390 passed, 6 skipped), `go test` for the changed modules: pass.
   5. One full `make e2e` run failed `rollback.spec.ts` 17.4 in both browsers (Undo, not Ask to undo); it passed alone and in the next full run. Not yet logged as a bug.
   6. `TestStopAtAgainstServer` failed once (closed connection); it passed 5 of 5 reruns.
   7. Open: 128 games; the profile after the change.

### [ ] 18.17 One-CPU public server

1. Goal: a public server on one CPU runs 100 to 200 games at once.
2. Tasks:
   1. Run the tagged server with `GOMAXPROCS=1` and `-trace_dir`.
   2. Load it with `cmd/server_load`: 64, 128, then 200 games.
   3. Record `cpu.pprof`, `allocs.pprof`, `block.pprof` and `trace.out` at each load.
   4. Find the top hot spots by flat and cumulative CPU time.
   5. Cut the top costs; keep the wire format and the record format.
   6. Find each closed connection's cause (18.16.4).
   7. Check memory: `stats.csv` stays flat while games end.
   8. Write the findings: what was tried, what helped, what did not.
   9. Docs: `docs/wiki/Profiling.md`, `docs/wiki/Load-test.md`, `docs/wiki/Server.md`.
   10. Gates: `make lint`, `go test` for the changed modules.
3. Done when:
   1. 200 games at once pass on `GOMAXPROCS=1`; the slowest response is under 1 s.
   2. No connection is closed by the server at 200 games.
   3. **Owner** reads the before and after profiles.

4. Result (2026-10-30, in progress)
   1. Profile, `GOMAXPROCS=1`, 2 games (run 1): 38% in `madvise`, 25% in JSON encode.
   2. Allocations: about 390 GB in 380 s; 87% under `protocol.Encode`.
   3. `GOGC=400`: no gain; 1.30 ms per step against 1.40 ms.
   4. `encoding/json/v2` `MarshalerTo` on `Args`: slower (15.4 µs against 9.4 µs) and other bytes; reverted.
   5. Typed fast path for `Args` numbers: same bytes, no gain; reverted.
   6. fastjson: intent decode 387 ns to 91 ns; the update encode is not in its reach.
   7. easyjson (generated, `omitempty` only): update encode 36.7 µs to 27.9 µs; `omitzero` fails to generate.
   8. Stopped by 19.109: a game loops forever under the load tool.
   9. Benchmark: `internal/protocol/bench_test.go` `BenchmarkEncodeUpdate`, baseline 9.4 µs, 48 allocs.
5. Result (2026-10-30, round 2)
   1. 200 games at once pass on `GOMAXPROCS=1`: median 84 ms, max 214 ms; `-ban` default in place.
   2. The 128 failures were the send queue: 18 of 128 games cut off at 64 queued messages.
   3. Send queue 64 to 256 (`internal/server/ws.go`): 128 and 200 pass, no cut-off.
   4. Writes are batched: queued messages go in one write; pongs take the same lock.
   5. Each close logs its cause: full queue, failed write, unexpected read end.
   6. Load tool: the last stage is `-max-games` itself; `-ban` bans the loop cards.
   7. Measured, no gain kept:
      1. `GOGC=400`: 1.30 ms per step against 1.40 ms.
      2. `encoding/json/v2` `MarshalerTo` for `Args`: 15.4 µs against 9.4 µs; other bytes; reverted.
      3. Typed `Args` (ints, strings, `CardValue`, `PlayerValue`): same bytes, no CPU gain; kept, tested.
      4. Batched writes: 97 µs to 91.5 µs per step, about 6%.
      5. fastjson: intent decode 387 ns to 91 ns; intents are a small share.
      6. easyjson (generated, `omitempty` only): update encode 36.7 µs to 27.9 µs; `omitzero` does not generate.
   8. On loopback 82% of CPU is in write syscalls; the load client shares the Mac, and tracing adds cost.
   9. Open:
      1. 19.97 and 19.109: endless loops; the load tool bans their cards.
      2. Ping max 6 s at 200 games; not yet explained.
      3. About 290 MB heap after 200 finished games; rooms stay until the empty limit.
6. Plan (2026-10-30, owner answers)
   1. LAN baseline, step 0: the server here, the load from a second laptop.
      1. Server: `192.168.1.137:4810`, `GOMAXPROCS=1`, tagged build.
      2. Load: `-max-games 200 -seed 11`; the default `-ban` applies.
      3. Result: the stage table, the slowest response, and the profile.
   2. Record batching: one flush per second and on every shutdown.
      1. Graceful shutdown writes every queued line before the files close.
      2. A game end still writes its end line at once.
      3. Wiki `Profiling.md` and ADR for the records name the rule: a crash loses up to a second.
      4. Benchmark: CPU per step against step 0 on the same seed.
   3. Encoder, one piece at a time, each with a benchmark and a row here.
      1. Benchmark: a real game's updates, not a synthetic one.
      2. Pieces, in order: `Args` (done, typed), events, view, seats, allowed intents.
      3. Wire bytes stay the same; a golden test per piece.
   4. Not now (owner): coalescing queued updates; reconsider later.
   5. Engine keeps the loop cards (19.97, 19.109); the load tool bans them.
7. Log of steps (2026-10-30)
   1. Step 0, LAN baseline (committed state: send queue 256, batched writes, typed `Args`).
      1. Server: this laptop, `GOMAXPROCS=1`, tagged, 192.168.1.137:4810; load: second laptop, seed 11, bans default.
      2. 200 games pass: response median 81.8 ms, p95 117 ms, max 835 ms; no game failed; no notices.
      3. Ping median 81 ms, p95 130 ms, max 8.6 s (not explained).
      4. Handshake: median 313 ms, p95 1.37 s, max 1.41 s (800 connections).
      5. Profile, `cpu.pprof` over 648 s, 347 s of CPU: 62% writes (syscalls); 18% engine `View` (`eachPart`, `facesOf`); 7% JSON.
   2. Step 1, record batching: flush once a second and at every stop.
      1. Code: `pkg/record/record.go`; tests `pkg/record/flush_test.go` (stop writes every line, flush is readable, tick flushes).
      2. ADR 007 item 3.1 updated in place (flush cadence; the format stays).
      3. Local A/B, same seed 11, 64 games, two runs each: step 0 97 and 102 µs per step; step 1 88 and 93 µs per step (about 9% less).
      4. Record size, 126 files: 69 MB at step 0, 30 MB at step 1 (fewer flush blocks).
      5. Every record closes cleanly after SIGTERM (`gzip -t` passes on all 126 files).
      6. Gates: `make lint` exit 0; `go test` for `pkg/record` and `internal/server` (record subset) pass.
      7. Not yet: LAN run for step 1.
   3. Step 2, encoder: baseline and first piece.
      1. Baseline, real updates (`BenchmarkEncodeRealUpdate`, `internal/server/bench_test.go`): 10.1 µs per update, 16 allocs.
      2. Bytes per update: about 3.2 KB; the view is 88%, events 4%, allowed under 1%.
      3. Profile: reflection in `encoding/json/v2` struct encoding is most of the encode time.
      4. Piece 1, card view: `internal/protocol/encode_card.go`; test `encode_card_test.go`.
         1. Hand-written: 168 ns against 334 ns per card (`BenchmarkAppendCard`, `BenchmarkMarshalCard`).
         2. Equal bytes to `encoding/json` on every optional field and on escaped strings.
         3. Not wired yet: it gains only when its parents (player, slot, view) are written by hand too.
      5. Next: the player view, then the slots, the stack, the turn, the prompt; each with a row here.
   3. Step 1 LAN run (2026-10-30, second laptop, 200 games, seed 11, bans default).
      1. 200 games pass. Response median 75.2 ms (step 0: 81.8), p95 113 ms (117), max 491 ms (835).
      2. Ping median 77 ms (81); ping max 10.4 s (8.6 s): still not explained.
      3. Handshake median 309 ms (313); max 1.53 s (1.41 s).
      4. Not a clean A/B on the network: one 128-game stage hit 935 ms; the loopback A/B above is the CPU figure.
   4. Step 2 encoder, pieces and benchmark (`BenchmarkEncodeRealUpdate`, 3 s, same updates).
      1. Baseline: 10.1 µs, 9.5 KB allocated, 16 allocs.
      2. Piece 1, card view: 168 ns against 334 ns (`BenchmarkAppendCard`).
      3. Piece 2, player and slot: equal bytes; `encode_view.go`, `encode_view_test.go`.
      4. Piece 3, update envelope and view wired into `Encode`: 7.9 µs, 18.5 KB, 66 allocs (buffer not sized yet).
      5. Piece 4, preallocated 4 KiB buffer: 6.8 µs, 7.9 KB, 55 allocs.
      6. Piece 5, turn, deck and discard arrays, prompt: 5.4 µs, 6.8 KB, 41 allocs.
      7. Tests: `TestEncodeUpdateMatchesJSON` (real game updates), `TestEncodeFullUpdateMatchesJSON` (every optional field).
      8. Still by `encoding/json`: events, allowed, seats, stack, the optional view parts, rollback fields.
   5. Step 2, pieces after the card: `Turn`, arrays, prompt, events, intents, seats, empty stack, envelope in one buffer.
      1. Real updates: 10.1 µs → 4.5 µs per update; 16 → 29 allocs; 9.5 KB → 7.1 KB allocated.
      2. Gates: `make lint` exit 0; `internal/protocol`, `internal/server` tests pass; real-update equality test passes.
      3. Loopback A/B, 64 games, seed 11, two runs each: step 1 89.8 and 87.1 µs per step; step 2 83.3 and 93.7 µs per step (no clear change; noise about ±5 µs).
      4. Profile: `protocol.Encode` 1.41 s → 0.60 s of server CPU; syscalls 84% of CPU in both runs.
      5. Engine `View` is 5% to 7%; next candidate, rules engine, owner's call.
      6. Still by `encoding/json`: non-empty stacks, rollbacks, pauses, aims, blocked, the rare view parts.
   6. Next candidates, owner decides:
      1. Write window: hold each client's frames up to 1 ms, one write for a burst of steps (no data dropped; a little latency).
      2. The engine's view: build the shared part once per step instead of once per seat.
   7. Step 3a, write window: rejected (owner asked, 2026-10-30).
      1. A 1 ms timer per write: write syscalls 68 → 45 µs per step; `kevent` time 2 s → 8 s; total CPU no better; adds up to 1 ms.
      2. `runtime.Gosched` before the batch: write syscalls 15–23 µs per step; reads rise to 55 s; total CPU no better.
      3. Both reverted; the code is the step 2 writer (batch of the queued messages).
   8. Step 3b, shared view (owner asked, 2026-10-30).
      1. `ViewBase` (once per step) and `ViewFor` (per viewer) in `pkg/rules_engine/view.go`; `View` = both.
      2. Room: `broadcast` builds the base once; each client's update adds its viewer part.
      3. Viewer-dependent parts: hands, treasure peek, the prompt's choices, ordering.
      4. Tests: `pkg/rules_engine`, `internal/protocol`, `internal/server` pass; `make lint` exit 0.
      5. Loopback A/B, 64 games, seed 11, two runs each: step 2 80.7 and 82.5 µs per step; step 3b 55.9 and 60.5 µs per step (about −29%).
      6. Engine `View` cum: 4.0–4.5 s → 0.9–1.2 s of CPU.
      7. 64-game response median: 21 ms → 15 ms (both runs).
      8. No send-queue cut-off; two broken-pipe lines at game end (client closed), as before.
      9. Not yet: LAN run for step 3b.
   9. Step 3b LAN run (2026-10-30, second laptop, 200 games, seed 11, bans default).
      1. 200 games pass; no failure, no reconnect, no notice.
      2. Response median 45.7 ms (step 0: 81.8; step 1: 75.2); p95 71 ms (117; 113); max 318 ms (835; 491).
      3. Ping median 46 ms (81; 77); ping max 7.0 s (8.6 s; 10.4 s): still not explained.
      4. Handshake median 118 ms (313; 309); p95 1.22 s (1.37 s; 1.43 s).
      5. Stage 64: response median 14.6 ms; stage 128: 27.7 ms.

### [x] 18.18 Interface scale

1. Goal: the interface fills a big screen; the player sets its scale (ST-10).
2. Tasks:
   1. Sizes in the frontend CSS move from `px` to `rem`.
      1. 16 px is 1 rem; the look at 100% stays the same.
      2. Hairlines (1 px and less) stay in `px`.
      3. The board's slot card cap (92 px) becomes a `rem` cap too.
   2. Pixel constants in TS (`feel.ts` and others) follow the same scale.
   3. Setting `scale`: percent, 75 to 200, step 5, default 100.
      1. It sets the root font size; it applies at once, like the volume.
      2. A missing or bad value reads as 100.
   4. Docs: UC-10, `docs/wiki/Client.md`.
   5. Gates: `make lint`, `make frontend e2e`, `go test ./internal/settings`.
3. Done when:
   1. At 100% the screenshots match the ones before the change.
   2. At 150% and 200% the table, menus and dialogs grow and still fit.
   3. **Owner** checks it on a big screen.
4. Result (2026-11-09)
   1. 1030 CSS sizes moved to `rem`; 66 hairlines stay `px`.
   2. `uiScale.ts`: `setUiScale`, `px()` for math, `rem()` for CSS.
   3. At 100% the static screens match the screenshots from before the change.
   4. At 200% on 2560×1440 the table fills the window and fits.
   5. The sky behind the menus keeps its size: a bigger tile would blur.
   6. Gates: `make lint`, `make frontend`, `make e2e` (512 passed, 6 skipped).
   7. `aim.spec.ts:406` failed in both screenshot runs, before and after; it passed in `make e2e`.
   8. **Owner** marks it solved (2026-11-09).

### [x] 18.19 Settings in the game

1. Goal: the player changes settings without leaving the table (ST-11).
2. Tasks:
   1. The game menu gets a **Settings** button.
   2. It opens the settings form over the table, in the menu's window.
   3. The fields: volume, interface scale, game mat, animations.
      1. Also fullscreen and the question before ending the turn.
   4. Left out: nickname, dice, language.
      1. Nickname and dice go out in the hello; the running game keeps them.
      2. Language stays on the main screen, with the cards' languages.
   5. One form for both places: the main Settings screen reuses it.
   6. **Save** applies at once, as on the main screen; **Back** returns to the menu.
   7. Docs: UC-10, `docs/wiki/Client.md`, `docs/wiki/Layers.md` if it changes.
   8. Gates: `make lint`, `make frontend e2e`.
3. Done when:
   1. A mat, volume or scale saved in the game shows on the table at once.
   2. An e2e test covers it.
   3. **Owner** checks it.
4. Result (2026-11-09)
   1. `SettingsForm` in `SettingsScreen.tsx`: one form; `inGame` hides nickname, language, dice.
   2. `GameMenu` has Settings; the form opens in the `overlay` layer.
   3. e2e: `the game menu changes the settings at the table` (`settings.spec.ts`).
   4. Gates: `make lint`, `make frontend`, `make e2e` (514 passed, 6 skipped).
   5. **Owner** marks it solved (2026-11-09).

### [x] 18.20 Russian card images: Base Game V2

1. Goal: Russian players see the Base Game V2 cards in Russian (LO-07).
2. Tasks:
   1. Source: the owner's Russian TTS images, 340 JPG files.
   2. Only set `b2`; other sets stay English.
   3. Same format as English: short side 600 px, WebP quality 85.
   4. Same file names as `en/b2/`; the loader finds them (16.6).
   5. Copies with own art match the English copy by its art.
   6. Images go to `ru/b2/` in the private images repo.
   7. The raw embed lists the new `ru` folder.
   8. Nothing else changes: no code, no new tool.
   9. Gates: images repo tests in both embed modes; `make test`.
3. Done when:
   1. Every `en/b2/` file has a `ru/b2/` twin.
   2. With Russian selected, a Base Game card shows its Russian image.
   3. **Owner** checks it.
4. Result (2026-11-14)
   1. 340 images in `ru/b2/`, 23 MB; each the size of its `en/b2/` twin.
   2. Four TTS names differ: `a_penny_N`, `bum-bo`, `chest-2` kinds, `xl_fLoor`.
   3. Gold Chest copies were swapped in the TTS names; matched by card text.
   4. Chest, Dark Chest and Pills copies checked by card text too.
   5. All 287 `b2` cards find a `ru/` image; other sets fall back to English.
   6. Gates: images repo tests in both modes, `make test`.
   7. **Owner** marks it solved (2026-11-14).

### [x] 18.21 Update ADR

1. Goal: one ADR for the in-app update (B-08).
2. Written in the main conversation, not by a subagent.
3. Decisions to record:
   1. Source: GitHub API `releases/latest` of `FourSoulsRepo/four_souls`.
   2. It skips drafts and prereleases (`v0.1.0-test`).
   3. Port the flow of `ytmemchat_wails/pkg/update`: check, download, apply.
   4. Apply: a helper script swaps the install after the app quits, then starts it.
   5. Package: `internal/update`; no Wails import.
4. Same build only: the archive name must match exactly.
   1. Name: `four-souls-<latest>-<edition><target>.<ext>`.
   2. `<latest>`: the tag without `v`.
   3. `<edition>`: empty for full, `for-poor-` for text cards.
   4. Never a substring match.
   5. `windows-amd64.zip` also matches `for-poor-windows-amd64.zip`.
5. Target from `runtime.GOOS` and `runtime.GOARCH`:
   1. darwin, any arch: `macos-universal.zip`.
   2. windows amd64, arm64: `windows-<arch>.zip`.
   3. linux amd64, arm64: `linux-<arch>.tar.gz`.
   4. Anything else: no update; the screen links the releases page.
6. Edition from build tags, not from a guess at runtime:
   1. `embed && cardimages`: full.
   2. Any other build: for-poor.
   3. One constant in `internal/version`, set by two tagged files.
7. Safety:
   1. Release adds `SHA256SUMS.txt`; a download with a wrong hash is dropped.
   2. Size limit on the download, as in the reference.
   3. Archive paths that leave the folder are refused.
8. No update in these cases; the screen says why:
   1. A `dev` build or a version that is not `X.Y.Z`.
   2. The latest is not newer.
   3. The install folder is not writable.
   4. In each case a button opens the releases page.
9. **Owner** questions:
   1. The reference repo is GPL-3; this repo is MIT.
   2. The owner wrote both: may the code be reused under MIT?
   3. Check on button press only, as in the reference?
   4. Or also once at start, with a mark on the button?
   5. Answer: the ported code is MIT in this repo (owner, 2026-11-14).
   6. Answer: check only on button press (owner, 2026-11-14).
   7. Answer: show download progress (owner, 2026-11-14).
11. Result (2026-11-14)
   1. ADR 029 `In-app update`, Accepted.
   2. Size limit 500 MB: full builds are near 120 MB.
   3. Old `README.txt`, `LICENSE`, `NOTICE` stay; noted as a risk.
10. Done when:
   1. ADR 029 is Accepted, with a row in `docs/architecture/INDEX.md`.
   2. The owner answered the questions.

### [x] 18.22 Release checksums

1. Goal: every release lists the SHA-256 of each archive (B-08).
2. Tasks:
   1. `release.yml`, job `release`: write `SHA256SUMS.txt` over `dist/*`.
   2. It covers app and server archives.
   3. It is uploaded with the other files.
   4. Wiki: release page notes the new file.
3. Done when:
   1. A trial tag (`v0.0.0-test`) makes a draft with `SHA256SUMS.txt`.
   2. `sha256sum -c` passes on the downloaded archives.
4. Result (2026-11-14)
   1. Job `release` hashes `dist/*` after `notes.md` moves out.
   2. Lines are `<hash>  <name>`, names without `dist/`.
   3. `SHA256SUMS.txt` goes up with the archives.
   4. Wiki: `Releases.md` notes the file and how to check it.
   5. Checked locally: the step on fake files, then `sha256sum -c`.
   6. A changed file fails the check.
   7. The trial tag check is left to the **Owner**.

### [x] 18.23 Update package

1. Goal: `internal/update` finds, checks and installs this build's archive (B-08).
2. Tasks:
   1. Port from the reference, per ADR 029.
   2. Asset name built exactly, from version, edition, target.
   3. `internal/version`: `Edition` constant from build tags.
   4. Tests with a fake GitHub server (`httptest`):
      1. Each OS and arch picks its own archive.
      2. Full never picks `for-poor-`; for-poor never picks full.
      3. Missing archive, missing sums, wrong hash: clear errors.
      4. `dev` and older or equal versions: no update.
      5. Zip and tar.gz with a path that leaves the folder: refused.
   5. `NOTICE`: per the owner's answer in 18.21.
   6. Wiki: a short `Update` section in `docs/wiki/Client.md`.
   7. Gates: `make lint test`.
   8. Download progress: a callback with bytes done and total.
      1. Total from `Content-Length`; unknown when missing.
      2. Calls at most a few times a second.
      3. A test checks it reaches the full size.
3. Done when:
   1. The tests pass on all three OS in CI.
4. Result (2026-11-14)
   1. `internal/update`: `Check`, `Download`, `Apply`; no Wails import.
   2. Archive by exact name: `AssetName` from version, edition, target.
   3. `version.Edition`: `full` or `for-poor`, from two tagged files.
   4. `Status.Reason`: `not_version`, `not_newer`, `no_archive`, `not_writable`.
   5. `Status.Releases`: the releases page for a manual update.
   6. Missing sums: `ErrNoSums`; missing or wrong hash: `ErrChecksum`.
   7. Progress: start, at most every 200 ms, and once at the end.
   8. Unpack refuses paths and links that leave the folder.
   9. Helpers wait for the app's PID; paths single-quoted.
   10. A test runs the sh helper on a path with spaces and quotes.
   11. `NOTICE`: no row; the owner allows the code under MIT.
   12. Wiki: `Update` in `Client.md`.
   13. Checked: `make lint test`; `go vet` for windows and linux/arm64.
   14. CI on all three OS: left to the next push.

### [x] 18.24 Update screen

1. Goal: an Update button in the main menu installs the new version (B-08).
2. Tasks:
   1. Binding: `Check`, `Download`, `ApplyAndQuit`, `OpenReleases`.
   2. Only `frontend/src/bridge/` calls them.
   3. Main menu: an **Update** button.
   4. Screen: current and latest version, release notes.
   5. Buttons: Check, Download, Install and restart.
   6. A busy state while it works; errors in plain words.
   7. When no update is possible: the reason and the releases link.
   8. Strings in every locale; `make i18n` passes.
   9. Use case: next free UC in `docs/use-cases/app/`.
   10. e2e: the screen with a fake status; no real network.
   11. Gates: `make lint`, `make frontend e2e`.
   12. Download shows progress (owner, 2026-11-14).
       1. The binding sends a Wails event with bytes done and total.
       2. The screen shows a bar, percent and MB.
       3. Unknown total: MB only, no percent.
       4. e2e: a fake event moves the bar.
3. Done when:
   1. The owner updates a real older release to a newer one.
   2. On macOS, Windows and Linux; full and for-poor each stay the same edition.
   3. **Owner** checks it.
4. Result (2026-11-14)
   1. Binding `Updater` (`updater.go`): `Check`, `Download`, `ApplyAndQuit`, `OpenReleases`.
   2. Its context ends at app shutdown; a download stops then.
   3. Progress: Wails event `update:progress` with `done` and `total`.
   4. Errors: `error.update_*` messages; the raw error goes to the log.
   5. Bridge: `checkUpdate`, `downloadUpdate`, `installUpdate`, `openReleases`, `onUpdateProgress`.
   6. Main menu: **Update** between Settings and Exit.
   7. Screen: version, Check, latest and notes, Download, Install and restart.
   8. Bar with percent and MB; unknown total: MB only.
   9. Notes scroll in their own box; the page does not scroll.
   10. Reason in words; releases button with it and after errors.
   11. Strings in `en.json`; `make i18n` passes.
   12. Use case: UC-43; wiki: `Client.md` (Update).
   13. e2e: `update.spec.ts` with a fake status and fake progress events.
   14. `shell.spec.ts`: the menu-move test watches 2 s from when the menu shows.
   15. The real-release check on three OS is left to the **Owner**.
   16. Main menu: the banner shrinks in a short window, so five buttons fit.
   17. Without it, opening Play moved the title by 20 px (19.49 rule).
   18. Gates: `make lint`, `make test`, `make frontend` exit 0.
   19. `make e2e`: 563 passed, 1 failed: `aim.spec.ts:406`, webkit.
   20. Alone it passed 3 of 3; logged as 19.159.

### [x] 18.25 Host screen groups

1. Goal: the host screen reads in parts, not one long list (GS-10, owner 2026-11-15).
2. Tasks:
   1. A line, like `---` in Markdown, above "Detailed setup".
   2. Detailed options in titled groups:
      1. Characters and seats: picking, characters offered, random seats.
      2. Cards: bonus souls, deck ratios, room deck.
      3. Turns and undo: response timer, rollback and its hint.
   3. Each group: a `fieldset` with a `legend`, styled like "Card sets".
   4. No option changes: same values, defaults, labels and order inside a group.
   5. Strings for the group titles in `en.json`; `make i18n` passes.
   6. Docs: UC-05, UC-03 if wording changes, `docs/wiki/Client.md`.
   7. Gates: `make lint`, `make frontend e2e`.
3. Done when:
   1. Screenshots show the line and the three groups.
   2. Existing host e2e tests pass unchanged.
   3. **Owner** checks it.
4. Result (2026-11-15)
   1. `hr.divider` above "Detailed setup"; three `fieldset.group` boxes.
   2. Titles: `host.group_characters`, `host.group_cards`, `host.group_turns`.
   3. Random seats moved into the first group; nothing else moved between groups.
   4. Docs: UC-05 item 18, `docs/wiki/Client.md`.
   5. Gates: `make lint`, `make frontend`, `make e2e` (564 passed, 18 skipped).
   6. **Owner** marks it solved (2026-11-15).

### [x] 18.26 Fear on the character card

1. Goal: a player sees fear at a glance, as on a real table (owner 2026-11-15).
2. Why now:
   1. Fear shows only by the player's name (14.33).
   2. It has no colour yet (18.15), so it is a small grey dot.
   3. Players look for it on the character card.
3. Rules stay: fear is on the player, not the character (R-TRICK-08, Q-45).
   1. Engine and protocol do not change.
   2. The card badge is a picture of the player's fear.
   3. A new character shows the same fear; a death keeps it.
4. Tasks:
   1. Colour (owner, 2026-11-15): ghost white, about `#e6ecf5`, dark outline.
      1. Add `fear` to the colours in `frontend/src/counters.ts`.
   2. Shape: a small ghost, not the round dot.
      1. By the name and on the card alike.
      2. Tells fear apart without colour.
   3. Card badge: the character card shows the player's fear.
      1. Own and opponents' characters alike.
      2. Looks unlike the card's own counter badges, so they do not mix.
      3. Card counters on the same character still show beside it.
      4. Zoomed character names it: "Fear: N" and what it does.
   4. Keep the counter by the name (owner, 2026-11-15).
   5. A badge that appears or changes follows ADR 012 (`docs/wiki/Animations.md`).
   6. Text: reuse `table.fear`, `table.fear_title`; new strings in `en.json`.
   7. Tests: Vitest for the colour and shape; extend `challenge-trick.spec.ts`.
   8. Docs: `docs/wiki/Client.md`, `docs/wiki/Challenges.md` (UI list), UC-42.
   9. Gates: `make lint`, `make frontend e2e`.
5. Done when:
   1. Screenshots show fear on the card and by the name, own and opponent.
   2. A character with card counters and fear shows both, told apart.
   3. **Owner** checks it.
6. Result (2026-11-15)
   1. Fear is `#e6ecf5` in `counters.ts`; `ghostPath`, `fearOf` there too.
   2. `Ghost.tsx`: a small ghost with eyes, in the zoom's fear line.
   3. On the card: `Card`'s `fear` prop, a ghost badge with eyes and the number.
      1. Bottom middle, its head above health and attack.
      2. Card counters stay on the left of the art, apart from it.
      3. The number counts with `count-flip`, as health does.
   4. Zoom: "Fear: N — …" under the card's counters (`counterLine`).
   5. New string: `badge.fear`, the badge's screen-reader name.
   6. e2e: `challenge-trick.spec.ts` checks the badge, its absence on the other card, the zoom.
   7. Screenshots: `trick-fear-card`, `trick-fear-opponent`, `trick-fear-gained`.
   8. Docs: UC-42 13.4–13.5, `Client.md`, `Challenges.md`, `Animations.md`.
   9. Gates: `make lint`, `make frontend`; `make e2e` 563 passed, 1 failed, 18 skipped.
      1. The failure: `challenge-table.spec.ts:253`, a deal; logged as 19.160.
      2. Rerun of both challenge specs: 8 of 8 passed.
   10. Not covered by a screenshot: card counters and fear on one character.
7. Owner change (2026-11-15): fear only on the character card.
   1. Replaces task 4.4: the name line no longer shows fear.
   2. `playerCounters` leaves fear out; other kinds still show by the name.
   3. The badge's screen-reader name says what fear does (`table.fear_title`).
   4. Removed: `table.fear`, `badge.fear`, the ghost dot by the name.
   5. e2e: no `.player-counter` while fear is on; the badge as before.
   6. Docs: UC-42 13.1–13.2, `Client.md`, `Challenges.md`, `Animations.md`.
   7. Gates: `make lint`, `make frontend`; `challenge-trick.spec.ts` 4 of 4 passed.
   8. **Owner** marks it solved (2026-11-15).

### [x] 18.27 Dice value choices show dice

1. Goal: a card that asks for a dice value shows dice, not buttons (V-57).
   1. Owner, 2026-11-18.
   2. Example: God Head, "change the result of a dice roll to a 1 or 6".
   3. Ours: the choice dialog shows one text button per number.
2. Where it comes from today:
   1. Options are `engine.NumberOption` (`ask.number`).
   2. The same key is used for amounts (Jar of Flies, `ChangeRollBy`).
   3. So the client cannot tell a dice value from an amount.
3. Cards to check (5.24, all sets):
   1. b2: God Head, Crystal Ball, I - The Magician.
   2. fsp2: Red Candle; `cardkit.DieFaces`.
   3. Many dice (R-DICE-11, `ActChooseDie`): Mutant Spider.
   4. Every other `NumberOption`: an amount stays a button.
4. Tasks:
   1. Engine: a dice value option, `DiceOption`, key `ask.dice`.
      1. One shared place; `DieFaces`, God Head and `ActChooseDie` use it.
      2. Amounts keep `ask.number`.
      3. Text "{n}" in `en.json` and every locale; `make i18n`.
   2. Client: `actions.ts` reads the value from the option key.
   3. The dialog draws each such option as a `Die` with that value.
      1. The chooser's own dice look (`diceImage`, V-19).
      2. Its name stays for screen readers and tests: the number.
      3. Without private images: the plain die with a number (6.9).
   4. Other options (e.g. "No") stay buttons.
   5. Old records replay; an old `ask.number` option stays a button.
   6. UC-13 gets the new look; wiki `Client.md`.
5. Done when:
   1. Go test: God Head and `DieFaces` options carry `ask.dice`.
   2. Vitest: a dice option draws a die; an amount stays a button.
   3. e2e: God Head's choice shows dice; a pick changes the roll.
   4. Screenshots before and after.
   5. `wails build -m -tags embed` and `make e2e` pass without images.
6. Built (2026-11-18, main conversation):
   1. Engine: `AskDice` key and `DiceOption` in `msg.go`.
   2. God Head, `cardkit.DieFaces` and `ActChooseDie` use it.
   3. Amounts keep `ask.number`: Jar of Flies, `ChangeRollBy` cards.
   4. Client: `optionDice` in `actions.ts`; `OptionDice` in `ChoiceDialog.tsx`.
   5. A `button.choice-dice` holds a `Die`; hover lifts it like a card.
   6. e2e `giveLooks` moved to `e2e/tests/looks.ts`, shared.
   7. Docs: UC-13 5s; wiki `Client.md`.
   8. Screenshots: `18.27-godhead-before`, `18.27-godhead-dice`.
7. Owner notes (2026-11-18)
   1. Owner marks 18.27 solved.

### [x] 18.28 ADR: effects on a player

1. Goal: one decision for showing every effect on a player (V-58).
   1. Owner, 2026-11-19; moved here from bug 19.232.
   2. Built on the step 25 branch (owner, 2026-11-19).
2. Tasks:
   1. Survey the player stats and where their sources lie.
   2. ADR 037 with the three levels: badges, icons, zoom list.
3. Done when:
   1. ADR 037 is in `INDEX.md`; 18.29–18.32 follow it.
4. Result (2026-11-19, main conversation)
   1. ADR 037, Accepted; idea V-58; `roadmap.md` step 18 item 14.
   2. Survey: about 30 player stats; groups A, B, C (ADR 037 Context 5).
   3. Owner decisions:
      1. Damage taken shows on the character, not on the rule card.
      2. Not in the monster's attack line: it changes every damage, bombs too.
      3. Every other effect shows too, by the ADR's three levels.
5. Owner decisions for 18.30–18.32 (2026-11-24)
   1. Shields on a player show as effects (ADR 037 item 1.8).
   2. This-turn effects keep their icons, own cards too (item 3.8).
   3. The zoom list repeats no sum line (item 4.4).
   4. 18.30–18.32 run one after another; the owner reviews once, after 18.32.
   5. Each sub-step still commits; the main agent checks it before the next.

### [x] 18.29 Damage taken on the character card

1. Goal: a player sees how much more damage they take (ADR 037 item 2).
   1. Moved from 19.232; its Report and Cause are there.
2. Where it comes from today:
   1. `IncreaseDamageTaken` (Ghostly Trickery) adds a `StatDamageTaken` boost.
   2. Daddy Haunt (b2) has it as a static (`YouHave`).
   3. `combat.go` adds the total to each damage instance.
   4. `playerSources` and `statKeys` leave it out: the client never gets it.
3. Tasks:
   1. Engine: key `damage_taken` in `statKeys`.
   2. `playerSources` adds `Parts(StatDamageTaken, p, 0)`.
   3. `protocol.ts`: the stat name; `stats.ts`: its effect line.
   4. `Card.tsx`: a `damage_taken` badge beside HP and ATK.
      1. Red; shows "+N", the sum of the sources.
      2. Only while the sum is above 0.
      3. Title: "Each time you take damage, you take N more".
      4. The words fit any damage, bombs too (owner).
      5. A changed number counts as HP does (`count-flip`, ADR 012).
   5. Zoom line: "Damage taken +3 = +2 Trick/Treat (this turn) + 1 Daddy Haunt".
   6. One source's lines add up: "+2 Trick/Treat", not two "+1" lines.
   7. 5.24: every card that changes damage a player takes, all sets.
      1. List them in the result; ones not on `StatDamageTaken` wait for 18.30.
   8. Words in `en.json` and every locale; `make i18n` (ADR 021).
   9. Without images the text card shows the badge too.
4. Done when:
   1. Go view test: Ghostly Trickery twice plus Daddy Haunt sends +3.
      1. Expected value from the card texts; name them in the test.
   2. Vitest `stats`: the sum and the zoom line.
   3. e2e `challenge-trick.spec.ts`: two 1–2 rolls show "+2" (saved game).
   4. Screenshots before and after, own and opponent's character.
   5. UC-42, wiki `Client.md`, `Animations.md` if a new animation.
   6. Gates: `make lint`, `make frontend e2e`.
5. Result (2026-11-19)
   1. Engine: `damage_taken` in `statKeys`; `playerSources` sends its parts.
   2. Client: `damageTaken` and `merged` in `stats.ts`.
   3. `TakenBadge` in `Card.tsx`: red "+N" above the heart (`card-taken`).
   4. It counts as HP does: `Count` got a `prefix`; no new animation.
   5. Zoom line after the roll lines; this turn first, as the owner wrote it.
   6. `merged` also joins one source's icon lines (part of 18.31 task 3).
      1. Same mechanism (5.26): else the Trick icon showed two "+1" lines.
   7. Words: `badge.damage_taken`, `stats.effect.damage_taken`, `stats.sum_damage_taken`.
   8. Tests: Go `TestGhostlyTrickeryView`; Vitest `stats`; e2e in `challenge-trick.spec.ts`.
   9. Docs: UC-42 14.6–14.10; wiki `Client.md`; `Animations.md` `count-flip` row.
   10. ADR 037: no drift.
   11. Screenshots: `.cache/screenshots/18.29/before/` and `after/`.
       1. After also without images: `*-noimages.png`.
   12. 5.24: cards that change damage a player takes, all sets.
       1. Shown now (`StatDamageTaken`): Daddy Haunt (b2), Trick (`trick_treat_normhardultra`).
       2. Trick (`trick_treat_comp`): not built yet (TODO stub).
          1. When built it must use `IncreaseDamageTaken`.
       3. Only on a roll (`CombatMod`): Fire Mind (r), x2 on attack rolls of 1.
       4. No damage on a roll (`CombatMod`): Dead Weight, Ball of Bandages, Halo of Flies (r).
          1. Also Infamy, Placenta (g2).
       5. Lower or prevent (`DamageMod`): Dry Baby, The Dead Cat (b2).
          1. Also Callus, Gnawed Leaf (r).
       6. Roll to prevent: Guppy's Hairball (b2).
       7. Next damage (`Shields`): Soul Heart, Dagaz, Host Hat, The Poop (b2).
          1. Also Guppy's Paw, V. The Hierophant, Yum Heart, Mom's Bra (b2).
          2. Also Black Heart, The Jar (r); Holy Chest (fsp2).
       8. None of 3–7 is a `StatDamageTaken` amount; they wait for 18.30.
       9. Monsters' own damage changes (Horf, Leaper, Mom!) are not player effects.
   13. Gates: `make lint`, `make frontend` (762 Vitest), `make test` pass.
       1. `make e2e` run 1: 637 passed, 1 failed: `aim.spec.ts:406`, webkit (19.159).
       2. Run 2: 638 passed, 22 skipped.
6. Owner notes (2026-11-19)
   1. Owner marks 18.29 solved.
   2. The merged icon lines (18.31 task 3) stay in.

### [x] 18.30 Engine: every player effect in the view

1. Goal: `PlayerView.Sources` holds every effect on a player (ADR 037 item 1).
2. Tasks:
   1. A `statKeys` key for each player stat, except `StatUsed`.
   2. `playerSources` reads them all, not a fixed list.
      1. A flag stat (lock, no souls) sends amount 1.
      2. A conditional static goes only to players it applies to now.
      3. E.g. Might for the Meek: only the fewest-souls players.
   3. Shop price: one part per source, not one per shop item.
   4. Every boost names its source (`Boost.Source`).
      1. Find boosts made without one, e.g. Lust for Blood's item boost.
   5. 5.24: effects on a player not kept as stats.
      1. Search all sets for "till end of turn" and "you can't" effects.
      2. List each; one that is a player effect becomes a stat part.
      3. Ask the owner before changing any rule code beyond that.
      4. No owner stop in this run: list such cases in the result only.
   6. Effects on one object (Algiz's eternal) stay out (ADR 037 item 1.7).
   7. View size: sources only while an effect is on.
   8. Shields on a player: stat `shield` or `shield_cap` (ADR 037 item 1.8).
      1. One source per shield, from `Game.Shields`; lasts `turn`.
      2. Lingering, markers, extra turn, compost: listed only (task 5).
3. Done when:
   1. One Go view test per group A, B, C, with real cards.
      1. B: a "fewest souls" room on one player, not the other.
      2. C: Get Out of Jail after its card is discarded.
   2. Fuzz stays green; old records still replay.
   3. ADR 037 matches the code; wiki package notes updated.
4. Result (2026-11-24)
   1. `playerSources` loops over every stat but `notPlayerStats`.
   2. New keys: `shop_price`, `loot_plays`, `attacks`, `purchases`, `loot_step`.
      1. Also `lock_others`, `loot_double`, `death_ward`, `recharge_limit`, `hand_cap`.
      2. Also `lock_turn`, `no_char_recharge`, `reveal_hand`, `choose_attack`.
      3. Also `no_forced_loss`, `paid_discount`, `no_souls`, `penalty_item_to`.
      4. Also `player_attack_dc`, `one_ability`, `one_loot`, `attack_tax`.
      5. Shields: `shield` (no amount: the whole next damage), `shield_cap`.
   3. Flag stats send amount 1 (`flagStats`).
   4. `player_attack_dc`: only the newest effect, as `PlayerAttackDC` (R-MECH-06).
   5. Shop price: one part per source (subject 0).
   6. `GivePenaltyItem` takes the source: Lust for Blood, Battle Royale.
   7. Out: `StatUsed`, `StatEternal`, monster stats.
   8. Out, game-wide, no player: rewards doubled, 2–3 becomes 1, two dice.
      1. A Lucky Penny!, Blessing of the Sack, Eternal D6, Cursed Lil Haunt.
      2. Owner question: where they show (ADR 037 item 1.9).
   9. Client: `protocol.ts` names the keys.
      1. `tempSources` skips a stat without words; 18.31 adds them.
   10. Tests: `cards/player_effects_view_test.go`, groups A, B, C, shields.
       1. `TestEveryPlayerStatHasAKey`; Champion Belt test gets `attacks`.
       2. Vitest: unknown keys make no icon line.
   11. Docs: ADR 037 items 1.8.4, 1.9–1.11; wiki `Rules-engine.md`, `Client.md`.
   12. Task 5, player effects not kept as stats (listed only):
       1. Lingering: Black Heart (r), Lemon Mishap, Plan C (g2), Red Candle (fsp2), The Mirror (r).
       2. Markers: Magic Marker (r), on a card's number, not a player.
       3. Extra turn: XIX. The Sun (b2), `Game.ExtraTurn`.
       4. Compost (b2): `Game.Compost`, the next loot of any player.
       5. Next loot copied: Blank Card (b2), `Player.CopyNextLoot`.
       6. Skip turns: Famine (b2), Haunted!, Overflow! (r); `Player.SkipTurns`.
       7. Free shop item: Credit Card (g2), `Turn.FreeShopItem`.
       8. Must attack: Monster Manual, Ambush!, Envy, Conquest (b2), Lust for Blood (r).
          1. Also Portal (b2), Gaper, I Am Error (g2); `Turn.MustAttack`, `ForceAttacks`.
       9. Extra attacks or loot plays this turn: counted in `attacks` and `loot_plays` left.
          1. E.g. Holy Chest (fsp2), Box (b2); no source shown.
       10. "Can't" texts on objects only (eternal, monsters); none on a player.
   13. Gates: `make lint`, `make test`, `make frontend` (764 Vitest) pass.
       1. `make e2e`: 638 passed, 22 skipped, first run.
       2. `make fuzz-sets FUZZTIME=60s` passes.
5. Owner notes (2026-11-24)
   1. Owner marks 18.30 solved.

### [x] 18.31 Client: effect icons for every effect

1. Goal: the character's icons show every effect from elsewhere (ADR 037 item 3).
2. Tasks:
   1. `tempSources` becomes the icon list for groups B and C.
      1. Group A (card in the player's own area): no icon.
      2. Lasting B sources get icons too (owner change of V-41.4).
      3. A this-turn effect keeps its icon, own cards too (ADR 037 item 3.8).
      4. Shields get icons: "Prevents the next N damage (this turn)".
   2. Each stat key gets an effect text: `stats.effect.<key>`.
      1. E.g. "Can't gain souls", "Max hand size 2", "+5¢ to attack".
   3. One source's lines of one stat add up.
   4. An icon whose lines are one number stat shows the sum.
   5. Above 4 icons: the first 4 and a "+K" chip.
      1. The chip opens the character's zoom (18.32).
      2. On hover, as an icon's zoom opens (ADR 037 item 3.9).
   6. Icons appear and leave as now (SB-12, SB-13; ADR 012).
   7. Words in `en.json` and every locale; `make i18n`.
   8. 5.26: every place that draws sources (stack, history, odds line).
3. Done when:
   1. Vitest: grouping, sums, the "+K" chip.
   2. e2e: a room's icon on the right player; a gone card's icon stays.
   3. Screenshots: few icons, many icons, without images.
   4. UC-12, wiki `Client.md`, `Animations.md`.
   5. Gates: `make lint`, `make frontend e2e`.
4. Result (2026-11-24)
   1. `tempSources` is now `effectIcons(sources, own)` in `stats.ts`.
   2. Own area: the character and the player's `in_play` objects.
      1. `statsOf` in `PlayerArea.tsx` passes them as `own`.
      2. Items, souls and curses; their lasting effects get no icon.
      3. A monster passes none: icons for this turn only, as before.
   3. Every stat key has words in `stats.effect.*`; 26 new lines.
      1. Also `stats.on_your_turn`, `badge.more_effects`.
      2. Loot plays, attacks, purchases, Trinity Shield: "on your turn".
      3. Pity for the Poor: "May buy a shop item for 0¢".
      4. Skeleton Key, Bum-Bo!: "May attack any number of times".
   4. Shields: one line each, never summed (`merged` keeps them apart).
   5. Icon number: the sum when all lines are one number stat.
      1. Number stats: HP, ATK, DC, rolls, attacked DC, damage taken.
      2. Also shop price, loot plays, attacks, purchases, loot step.
      3. Also attack tax, and a $ discount shown as "−N".
      4. None: flags, hand cap, attack DC, shields, 98+ attacks, free shop.
   6. Layout: 3 icons down the edge, then a column to their left.
      1. Four icons hit the ATK badge in one column.
   7. Above 4: `shownIcons` keeps 4; `MoreIcons` draws "+K".
      1. The chip has no zoom of its own: the card's zoom shows.
   8. `StatSource.amount` is optional now: a whole shield sends none.
   9. No new animation; `source-icon` row updated.
   10. 5.26, every place that draws sources:
       1. `Card.tsx`: character and monster icons, zoom sums.
       2. `stack.ts`: roll rows (`rollChanges`), odds line (`oddsLine`).
       3. `history.ts`: roll changes (`rollChanges`).
       4. All read amounts through `amountOf`; none gets shields.
   11. Tests: Vitest `stats` (grouping, sums, numbers, chip, every key).
       1. e2e `effect-icons.spec.ts`: room, gone card, "+K" chip.
       2. Room: Tax for the Mighty on the player with a soul only.
       3. Gone card: Soul Heart's shield after the card is discarded.
   12. Docs: UC-12 3k; wiki `Client.md`, `Animations.md`.
       1. ADR 037 items 3.10–3.14 (drift).
   13. Screenshots: `.cache/screenshots/18.31/before/` and `after/`.
       1. Few: `effects-room`, `effects-gone-card`; many: `effects-many`.
       2. Without images: `*-noimages.png`; `crop-*` close-ups.
   14. For 18.32: the chip zooms the character; the list goes there.
       1. `effect()` in `stats.ts` gives each line's words.
   15. Gates: `make lint`, `make test`, `make frontend` (774 Vitest) pass.
       1. `make e2e` run 1: 643 passed, 1 failed: `playback.spec.ts:1975`, chromium.
          1. The 19.237 flake; passed alone, same seed.
       2. Run 2: 643 passed, 1 failed: the new gone-card test, webkit.
          1. It waited for an empty stack, true before the play; fixed (5.16.10).
       3. Run 3: 644 passed, 22 skipped.
       4. Evidence: `.cache/e2e-evidence/18.31-run1/`, `18.31-run2/`.
5. Owner notes (2026-11-24)
   1. Owner marks 18.31 solved.

### [x] 18.32 Client: "Effects on you" in the zoom

1. Goal: the zoomed character lists every effect on its player (ADR 037 item 4).
2. Tasks:
   1. A list under the stat lines: groups A, B and C.
   2. "This turn" first, then "while in play".
   3. Each line: what it does, then the source card's name.
   4. A hidden source: "a hidden card".
   5. Own and opponents' characters alike.
   6. Words in `en.json` and every locale; `make i18n`.
   7. No repeats: HP, ATK, rolls and damage taken stay in their sum lines.
   8. Shields are in the list.
3. Done when:
   1. Vitest: the order and the lines.
   2. e2e: the "+K" chip opens this list.
   3. Screenshots; UC-12; wiki `Client.md`.
   4. Gates: `make lint`, `make frontend e2e`.
4. Result (2026-11-24)
   1. `effectList` and `shownEffects` in `stats.ts`; `Effects` in `CardZoom.tsx`.
   2. Layout: beside the card, above the keyword notes (`card-zoom-notes`).
      1. Not under the sums: the zoom already filled a 720 px window.
      2. ADR 037 items 4.5–4.7 (drift).
   3. Title: "Effects on you"; another player's (or a watched one): "Effects on Kai".
      1. `statsOf` in `PlayerArea.tsx` passes it as `effectsOn`.
   4. Order: "This turn", then "While in play"; each in the server's order.
   5. Line: "−5¢ to shop prices — Steamy Sale!" (`stats.effect_from`).
      1. A hidden source: "a hidden card".
   6. Left out: HP, ATK, DC, rolls, attack rolls, attacked DC, damage taken.
   7. Shields in it, one line each; one source's parts add up (`merged`).
   8. Limit: 8 lines, this turn first, then "K more effects".
      1. Eight two-row lines stand no taller than the card at 720 px.
   9. Words: `stats.effect_from`, `zoom.effects_you`, `zoom.effects_on`.
      1. Also `zoom.effects_turn`, `zoom.effects_lasting`, `zoom.effects_more`.
   10. No new animation; it comes and goes with the zoom.
   11. 5.26: every zoom of a character.
       1. Own area, opponents, a watched player: all through `statsOf`.
       2. Hover, right click and long press: all three set `Zoom.effects`.
       3. Monsters and other cards pass no `effectsOn`: no list.
   12. Tests: Vitest `effectList`, `shownEffects` (order, groups, repeats, shields, hidden).
       1. e2e `effect-icons.spec.ts`: the chip's zoom lists this turn's effects.
       2. New: Steamy Sale! in the own area, no icon, listed for both players.
   13. Docs: UC-12 3l; wiki `Client.md`.
   14. Screenshots: `.cache/screenshots/18.32/before/` and `after/`.
       1. Few: `effects-own-zoom`, `effects-opponent-zoom`; many: `effects-chip-zoom`.
       2. Full list cut at 8: `effects-chip-zoom-full` (temporary test change).
       3. Without images: `*-noimages.png`.
   15. Gates: `make lint`, `make test`, `make frontend` (781 Vitest) pass.
       1. `make e2e`: 646 passed, 22 skipped, first run.
5. Owner notes (2026-11-24)
   1. Owner marks 18.32 solved.

### [x] 18.33 ADR 037: show only what the table hides

1. Goal: ADR 037 follows the owner's review of 18.29–18.32.
2. Owner review (2026-11-24)
   1. A card on the table already shows its effect; don't repeat it.
      1. E.g. Curse of Tiny Hands: no "max hand size 2" on the character.
      2. A room's ATK change shows in the badge and the zoom sum line.
   2. Show only hidden effects, e.g. a played Soul Heart.
   3. All shields in one icon.
   4. "Must attack": the attack button red, its tooltip names the target.
   5. Red Candle: a die on its card.
   6. Other game-wide effects: on the character card.
   7. The "+K" chip gets its own shape.
   8. Credit Card: price 0 already shows; nothing more.
3. Result (2026-11-24, main conversation)
   1. ADR 037: Context 8; Decision 1.9.4, 3, 3.1–3.2, 3.10, 3.15–3.18, 4.1, 7–9.
   2. Consequences Positive 2 fixed.
   3. 18.34–18.37 plan the work; one owner review after 18.37.

### [x] 18.34 Client: icons only for hidden effects

1. Goal: no icon or list line for an effect whose card lies on the table (ADR 037 items 3, 4.1).
2. Tasks:
   1. `effectIcons`: a lasting (`in_play`) source never gets an icon.
      1. Own area, rooms, monsters, others' items alike (item 3.1).
      2. The `own` set from 18.31 goes away if nothing else needs it.
   2. This-turn and next-roll effects and shields keep icons.
   3. The zoom's "Effects on you" holds the same effects (item 4.1).
      1. Its "While in play" part goes away if nothing is left in it.
   4. The badges and their zoom sum lines stay as they are.
   5. One icon for all of a player's shields (item 3.15).
      1. Its number: how many shields.
      2. Hover: each shield, in the order they block (oldest first).
      3. Whole-damage and cap shields read as such.
   6. The "+K" chip: a pill "⋯ K", no card art (item 3.16).
   7. 5.26: monsters' icons, the zoom, e2e helpers that count icons.
3. Done when:
   1. Vitest: a lasting room or own-area effect gives no icon and no line.
   2. Vitest: three shields give one icon "3", three lines in order.
   3. e2e `effect-icons.spec.ts` follows the new rule.
      1. The room test now checks no icon; the badge sum names the room.
      2. Steamy Sale: no icon, no line.
   4. Screenshots before and after; also without images.
   5. UC-12, wiki `Client.md`; gates `make lint`, `make test`, `make frontend`, `make e2e`.
4. Result (2026-11-24)
   1. `effectIcons(sources, name)`: an `in_play` source never gets an icon.
      1. The `own` list is gone from `statsOf` and `Card`'s `stats`.
   2. Shields: one icon, key `shields`; number: how many, even 1.
      1. Name `stats.shields` ("3 shields"); lines name each card.
      2. Lines in the server's order, the blocking order (`shieldViews`).
      3. Art and zoom: the first shield with a known card.
   3. `effectList`: `turn` only; `lasting` and "While in play" removed.
      1. With nothing hidden, the zoom shows no list.
   4. Chip: `chipText` "⋯ K", a dark pill (`card-sources-more`).
   5. Removed: `stats.on_your_turn`, `zoom.effects_lasting`, `yourTurn`.
   6. Zoom sum lines keyed by index: two equal shield lines (`CardZoom.tsx`).
   7. Badges and sum lines unchanged.
   8. 5.26: every place that draws effect icons or the list:
      1. `Card.tsx`: characters and monsters share `effectIcons`.
      2. `CardZoom.tsx`: `Effects` and the sum lines.
      3. `PlayerArea.tsx`: `statsOf` for own, opponents, watched.
      4. `stack.ts`, `history.ts`: roll changes only; unchanged.
      5. e2e: `effect-icons.spec.ts`, `stats.spec.ts`; no other counts icons.
   9. Tests: Vitest `stats` (lasting, three shields, chip, list).
      1. e2e room: Might for the Meek; no icon, ATK sum names it.
      2. e2e new: three shields, one icon "3", zoom lines in order.
      3. e2e Steamy Sale!: no icon, no list.
   10. Docs: UC-12 3h, 3k, 3l, new 3m; wiki `Client.md`, `Animations.md`.
       1. ADR 037 items 3.19, 4.8 (drift).
   11. Screenshots: `.cache/screenshots/18.34/before/` and `after/`.
       1. New: `effects-shields`, `effects-shields-zoom`; `*-noimages.png`.
       2. Close-ups: `crop-effects-many`, `crop-effects-shields`.
   12. Gates: `make lint`, `make test`, `make frontend` (783 Vitest) pass.
       1. `make e2e` run 1: 642 passed, 6 failed, chromium, one 5 min stall.
          1. hand, hover, info specs; saves and joins timed out.
          2. Evidence: `.cache/e2e-evidence/18.34-run1/`.
       2. Run 2: 646 passed, 2 failed: `playback.spec.ts:1975`, both browsers.
          1. The 19.237 flake, seed 114790418; passed alone after.
          2. Evidence: `.cache/e2e-evidence/18.34-run2/`.
       3. Run 3: 648 passed, 22 skipped.
5. Owner notes (2026-11-24)
   1. Owner marks 18.34 solved.

### [x] 18.35 Client: "must attack" on the attack button

1. Goal: a player who owes an attack sees it on their attack button (ADR 037 item 7).
2. Where it is today:
   1. `TurnActions.tsx`: attack and buy icon buttons by the own name.
   2. `mustTargets(view)` in `prompt.ts`: the monsters to attack; red border.
   3. Cards: Monster Manual, Ambush!, Envy, Conquest (b2); Lust for Blood (r).
      1. Also Portal (b2), Gaper and I Am Error (g2) (18.30 task 5 list).
3. Tasks:
   1. The attack button turns red while an attack is owed.
   2. Its tooltip names the target: a monster's name, a player, or "the monster deck".
   3. Check the view says enough for each card; if not, the engine adds it.
   4. The monster's red border stays.
   5. Words in `en.json`; `make i18n`.
4. Done when:
   1. Vitest for the tooltip text per target kind.
   2. e2e: a forced attack (saved game) shows the red button and its tooltip.
   3. Screenshots; UC for attacks if its text changes; wiki `Client.md`.
   4. Gates as 18.34.
5. Result (2026-11-24)
   1. `TurnActions`: prop `must`; the attack icon gets class `must`, red.
      1. Red lit or dim, pressed too; the monster's dashed frame stays.
      2. Tooltip: "Attack (A) · You must attack: Fatty".
   2. One source: `mustAttackTip` in `prompt.ts` is `mustAttackLine` on own turn.
      1. `forcedAttack` gains `random`; `mustTargets` unchanged.
      2. None while the attack is open, nor on others' turns.
   3. Engine: view field `random_attack` (Pilfering Krampus, Q-31).
      1. From `randomAttackDue` of the active player; `omitempty`.
      2. Go test in `pilfering_krampus_norm_test.go`.
      3. New key `banner.random_minion`: "a random minion".
   4. Cards checked (5.24, 5.26); card_db and engine searched:
      1. A monster: Monster Manual (b2); Krampus (fsp2); The Harbingers, Friendly Ball (r).
      2. A player: Lust for Blood! (r), via its character.
      3. The monster deck: Ambush! (b2); Gaper, I Am Error! (g2); Blind Rage (r).
      4. Any target, the count: Portal, Envy, Conquest (b2); Boss Rush! (fsp2).
         1. Also Curse of Blood Lust (fsp2); Blood Lust, Gutted Fatty, Challenge Room (r).
      5. A random minion: Pilfering Krampus (Normal); the view lacked it, now sent.
      6. Boss Rush! "on one of them" is not enforced by the engine; left as is.
      7. Pilfering Krampus (comp) is a TODO card; nothing to show.
   5. Tests: Vitest `mustAttackTip` per target kind (prompt.test.ts).
      1. e2e `must-attack.spec.ts`: Monster Manual on Fatty; Ambush! from the deck.
   6. Docs: UC-46 3d, 3e; wiki `Client.md`, `Rules-engine.md`; ADR 037 items 7.4, 7.5.
   7. Screenshots: `.cache/screenshots/18.35/before/` and `after/`.
      1. `must-attack-monster`, `-deck`; new `-manual`, `-ambush`, `-none`; `*-noimages.png`.
      2. Close-ups: `crop-must-attack-monster*`.
   8. Gates: `make lint`, `make test`, `make frontend` (784 Vitest) pass.
      1. `make e2e` run 1: 652 passed, 22 skipped.
6. Owner notes (2026-11-24)
   1. Owner marks 18.35 solved.

### [x] 18.36 Engine: hidden effects that are not stats

1. Goal: the view sends the hidden effects of ADR 037 items 3.17, 3.18 and 8.
2. Tasks:
   1. On a player, as `Sources` entries with a source card:
      1. `skip_turn`: Famine, Haunted!, Overflow! (`Player.SkipTurns`); amount: turns.
      2. `extra_turn`: XIX. The Sun (`Game.ExtraTurn`).
      3. `copy_next_loot`: Blank Card (`Player.CopyNextLoot`).
      4. `lingering`: Black Heart's "when that player dies" (`Game.Lingering`).
   2. Game-wide, on the user's character (item 3.18):
      1. `double_rewards`: A Lucky Penny! (a boost), not Blessing of the Sack (a room).
      2. `roll_to_one`: Eternal D6 once used.
      3. `compost`: Compost (`Game.Compost`).
      4. `lingering`: Lemon Mishap, Plan C.
      5. The user: the controller of the card or ability that made it.
   3. Cursed Lil Haunt and Blessing of the Sack lie on the table: nothing sent.
   4. Red Candle: its chosen number in the view of that item (item 8).
   5. Where state has no source, add one (as 18.30 did for Lust for Blood).
   6. Saves stay readable: new fields `omitempty` (ADR 019).
3. Done when:
   1. One Go view test per effect with real cards; texts named (5.25).
   2. Fuzz green; old records replay.
   3. ADR 037 matches the code; wiki `Rules-engine.md`.
   4. Gates as 18.34.
4. Result (2026-11-24)
   1. `hiddenViews` in `view.go`, after the shields in `playerSources`.
   2. On a player:
      1. `skip_turn`: Famine, Haunted!, Overflow!; amount: turns; `next_turn`.
      2. `extra_turn`: XIX. The Sun; on the active player; `turn`.
      3. `copy_next_loot`: Blank Card; `turn`.
      4. `lingering`: Black Heart (the chosen player), The Mirror (its payer); `turn`.
   3. Game-wide, `everyone: true`, on the player who made it:
      1. `double_rewards`: A Lucky Penny!; `roll_to_one`: Eternal D6; `turn`.
      2. `compost`: Compost; `next_loot` (till a player loots).
      3. `lingering`: Lemon Mishap, Plan C; `turn`.
      4. `many_dice`: Mutant Spider (5.24); amount 4; `next_roll`.
      5. The user: the source's controller (`madeBy`); a gone card keeps it.
   4. New `lasts`: `next_turn`, `next_loot` (ADR 037 item 1.13).
   5. Sources the engine lacked, all `omitempty`:
      1. `Player.SkipSources` (`Game.SkipNextTurn`), `Player.CopySource`.
      2. `Game.ExtraTurnSource`, `Game.CompostSource`, `ManyDice.Source`.
      3. An older state's skip shows with no card.
   6. `Ability.ShownOn` says whom a lingering ability shows on.
      1. `ShownOnController`, `ShownForEveryone`; Black Heart its own.
      2. `TestEveryLingeringIsShown`: Red Candle, Poker Chip are not.
   7. Red Candle: already sent as its card's `dice` (15.67); nothing new.
   8. Client: `protocol.ts` keys, `lasts` values, `everyone`.
      1. `viewFields.test.ts`: `everyone` unread till 18.37.
      2. No words yet: the client draws no icon for the new keys.
      3. `stats.test.ts`: the "words for every stat" check skips them till 18.37.
   9. Cards checked (5.24), card_db texts of every set:
      1. Covered: the cards in items 2 and 3.
      2. On the table, nothing sent: Blessing of the Sack, Cursed Lil Haunt.
      3. Already stats: Two of Clubs, Holy Card, Holy Mantle.
         1. Also Parabite, Polycephalus, Round Worm (next attack roll).
      4. On their card: Lemegeton (a counter), Red Candle (`dice`).
      5. On a monster: Dinga's doubled rewards; it gives them at once.
      6. Room end-of-turn texts on the table: Dice Rooms, Greed Looms, Red Vise.
         1. Also Spider Webs, Bum-Bo Is Loose!, Holy Portal, Challenge Room.
      7. Poker Chip: its lingering goes on the stack at once.
      8. Open: Sibling Rivalry's chosen player (`Turn.NextHelpers`) is not sent.
         1. A "next attack" effect, not one of this step's kinds.
   10. Helpers checked: `Linger`, `PushLingering`, `SkipNextTurn`, `sunEffect`.
       1. Also `RerollWithDice` and the two-dice push: bound to a roll at once.
   11. Tests: `cards/hidden_effects_view_test.go`, one per effect, texts named.
   12. Docs: ADR 037 items 1.12, 1.13, 8.2; wiki `Rules-engine.md`.
   13. Gates: `make lint`, `make test`, `make frontend` (784 Vitest) pass.
       1. `make e2e` run 1: 652 passed, 22 skipped.
   14. Records: no effect on playing or watching (ADR 031 plays views).
       1. Only `engine.Replay` (tests) checks old checksums; none differ today.
       2. A record kept from before could differ at a 100th-step state check.
5. Owner notes (2026-11-24)
   1. Owner marks 18.36 solved.

### [x] 18.37 Client: icons for the new hidden effects; Red Candle's die

1. Goal: 18.36's effects show as icons; Red Candle shows its die (ADR 037 items 3.17, 3.18, 8).
2. Tasks:
   1. A `stats.effect.<key>` text for each new key.
      1. A game-wide one says it is for every player.
      2. E.g. "Rewards are doubled for every player this turn".
   2. They follow 18.34's rules: icons, the zoom list, the chip.
   3. Red Candle: a `Die` with the chosen number on its card, till end of turn.
      1. As kept dice show on a card (`DieBadges`); the chooser's dice look.
      2. Without images: the plain die.
   4. Words in `en.json`; `make i18n`.
3. Done when:
   1. Vitest for the texts.
   2. e2e: Blank Card used shows its icon; Red Candle shows its die (saved games).
   3. Screenshots; also without images; UC-12; wiki `Client.md`.
   4. Gates as 18.34.
4. Result (2026-11-24)
   1. `effect` in `stats.ts`: a line per new key (`stats.effect.<key>`).
      1. `skip_turn`: "Skips the next turn" / "Skips the next 2 turns".
      2. `extra_turn`: "Takes an extra turn after this one"; no "this turn".
      3. `copy_next_loot`: "The next loot card you play is copied".
      4. `lingering`: "Its card's effect lasts"; the zoomed card says what.
      5. `double_rewards`: "Rewards are doubled".
      6. `roll_to_one`: "A roll of 2 or 3 becomes 1".
      7. `compost`: "The next loot comes from the loot discard".
      8. `many_dice`: "The next roll is 4 dice; you choose the result".
   2. `everyone`: `stats.for_everyone`, "For every player: …" (ADR 3.18.2).
      1. Read in `effect`; gone from the unread list (`viewFields.test.ts`).
   3. Numbers: none on the new icons (ADR 3.12, item 10.3).
   4. `next_turn`, `next_loot` get icons; only `in_play` stays hidden.
   5. Zoom: a second group "Until used" (`zoom.effects_later`).
      1. `next_turn`, `next_loot`, `next_roll`; "This turn" keeps `turn`.
      2. `shownEffects` cuts at 8 lines over both, this turn's first.
   6. Red Candle: its die showed already (15.67); no client change.
      1. Seen on its card, during the turn, images on and off.
      2. No icon on any character (ADR 037 item 8.1).
      3. Test only: the fake bridge and `cardName` read Four Souls+ too.
   7. 5.26: every place that draws effects:
      1. `Card.tsx`: icons (characters, monsters) and the zoom's list.
      2. `CardZoom.tsx`: `Effects`, now two groups.
      3. `PlayerArea.tsx`: `statsOf` passes sources; unchanged.
      4. `stack.ts`, `history.ts`: roll changes only; unchanged.
   8. Tests: Vitest `stats` (each key's line, icon, no number, groups).
      1. The "words for every stat" check has no skip list now.
      2. e2e `hidden-effects.spec.ts`: Famine's skip ("Until used").
      3. A Lucky Penny! on its user's character only; Blank Card.
      4. Red Candle's chosen 4 as a die on its card.
   9. Docs: UC-12 3n; wiki `Client.md`, `Frontend-tests.md`; ADR 037 item 10.
   10. Screenshots: `.cache/screenshots/18.37/before/` and `after/`.
       1. `effects-skip`, `-everyone`, `-blank-card`, `-red-candle`.
       2. After also `-skip-zoom`, `-everyone-zoom`; `*-noimages.png`.
   11. Gates: `make lint`, `make test`, `make frontend` (789 Vitest) pass.
       1. `make e2e` run 1: 659 passed, 1 failed: `playback.spec.ts:1975`.
          1. The 19.237 flake, seed 114790418.
          2. Evidence: `.cache/e2e-evidence/18.37-run1/`.
       2. Run 2: 660 passed, 22 skipped.
5. Owner notes (2026-11-24)
   1. Owner marks 18.37 solved.

### [x] 18.38 Sibling Rivalry: the chosen player shows it

1. Goal: the player Sibling Rivalry chose shows it till the attack ends.
2. Owner (2026-11-24): yes, as a hidden effect (ADR 037 item 3.17).
   1. Card: "the chosen player must make an attack roll after each attack roll".
   2. "If that monster dies this attack, the chosen player also gains the rewards."
   3. Once the card is tapped, nothing on the table says who was chosen.
3. Tasks:
   1. Engine: key `next_attack_helper` on the chosen player's sources.
      1. Source: Sibling Rivalry; lasts `turn`.
      2. From `Turn.NextHelpers`; gone once that attack ends.
      3. Source card kept where the engine lacks it; `omitempty`.
   2. Client: an icon with the card's art on the chosen player.
      1. Text, e.g. "Rolls with Ann's next attack; shares its rewards".
      2. No number (ADR 037 item 3.12).
   3. The 5.24 search: only Sibling Rivalry calls `HelpNextAttack` today.
      1. Check every set's texts for "the chosen player … attack roll".
   4. Words in `en.json`; `make i18n`.
4. Done when:
   1. Go test: the key is on the chosen player only, gone after the attack.
   2. Vitest for the text; e2e: the icon shows on the chosen player.
   3. Screenshots, also without images; UC-12; ADR 037 appended.
   4. Gates as 18.34.
5. Result (2026-11-24)
   1. Engine: key `next_attack_helper` in `hiddenViews`; lasts `turn`.
      1. While `Turn.NextHelpers` holds the player.
      2. Through that attack from `Attack.Share`; gone when it ends.
      3. New `Player.HelpSource` (`omitempty`), set by `HelpNextAttack`.
      4. `HelpNextAttack` takes the source; cleared at end of turn.
   2. Client: line `stats.effect.next_attack_helper`.
      1. "Rolls with Ann's next attack; shares its rewards".
      2. Ann: the active player (`seatNameOf`), passed as `active`.
      3. Fallback `stats.active_player`: "the active player".
      4. In `saysWhen`: no "this turn"; no number.
   3. Cards checked (5.24), card_db texts of every set:
      1. Only Sibling Rivalry (r) helps the next attack and shares rewards.
      2. Gus, Sisters Vis, Ultra Greed (r): helpers of an attack on them.
         1. Their card lies on the table; nothing sent.
      3. Jacob and Esau (r): starts with Sibling Rivalry; covered.
   4. Tests: Go `TestViewHiddenSiblingRivalry` (before, during, after).
      1. Vitest `stats.test.ts` "Sibling Rivalry (18.38)".
      2. e2e `hidden-effects.spec.ts`: icon on the chosen player only; zoom.
   5. Docs: UC-12 3o; ADR 037 item 11; wiki `Client.md`, `Rules-engine.md`.
   6. Screenshots: `.cache/screenshots/18.38/before/` and `after/`.
      1. `effects-sibling-rivalry`; after also `-zoom`; `*-noimages.png`.
   7. Gates: `make lint`, `make test`, `make frontend` (792 Vitest) pass.
      1. `make e2e` run 1: 662 passed, 22 skipped.
6. Owner notes (2026-11-25)
   1. Owner marks 18.38 solved.

### [x] 18.39 Server help page in a browser

1. Goal: a browser on the server's address shows a help page (N-24).
   1. Where to download the game.
   2. How to connect: start the app, Online, type this address.
2. Now (2026-12-04):
   1. The server's mux has `/ws`, `/record`, `/healthz`, `/seat`, `/status`.
   2. `/` answers 404; a browser on the address shows an error.
   3. Caddy proxies every path to `server:4774` (`deploy/docker/Caddyfile`).
   4. Caddy already sends port 80 on to 443.
3. Tasks:
   1. Server: `/` serves one static HTML page.
      1. Embedded with `go:embed`; no outside files, scripts or fonts.
      2. Only the exact path `/`; other unknown paths stay 404.
      3. Shows the server name (`-name`) and the server version.
      4. Shows the address to type: the request's host, without the port.
      5. Download link: the GitHub releases page of the public repo.
      6. Short steps: download, unpack, start, Online, type the address.
   2. Server: optional plain-HTTP listener for the page.
      1. New flag `-web_port` and ENV `FOUR_SOULS_WEB_PORT`.
      2. It serves only the page; no `/ws` there.
      3. Off behind Caddy: Caddy owns ports 80 and 443.
   3. Caddy: no change needed for HTTPS.
      1. `https://<domain>/` reaches the page through `reverse_proxy`.
      2. Check that `http://<domain>/` lands on the HTTPS page.
   4. systemd: port 80 needs a capability.
      1. `AmbientCapabilities=CAP_NET_BIND_SERVICE`, commented out by default.
   5. Docs: wiki server pages, `Dedicated-server-on-a-VPS` options table.
   6. Use case for the page; update `NOTICE` if a dependency is added.
4. Owner decisions (2026-12-04):
   1. `-web_port` is off (0) by default.
   2. Page language follows the browser's `Accept-Language`.
      1. Languages of `frontend/src/locales`: en, ru; English otherwise.
      2. Texts live in the server, embedded; not in the client's JSON.
   3. Only the dedicated server (`cmd/server`) shows the page.
      1. The app's own host (`bindings/host`) keeps `/` as 404.
      2. A `server.Config` field turns the page on; only `cmd/server` sets it.
   4. Static page: no live numbers from `/status`.
5. Done when:
   1. Go test: `/` returns the page with name, version and host.
   2. Go test: `/ws` and `/healthz` behave as before; `/x` is 404.
   3. Go test: the web port serves the page and nothing else.
   4. Checked by hand: compose with Caddy, `http://` and `https://`.
   5. A screenshot of the page in the review message.
   6. Gates: `make lint`, `make test`.
   7. Go test: `Accept-Language: ru` gives Russian; `de` gives English.
   8. Go test: a server without the Config field answers 404 on `/`.
6. Result (2026-12-04)
   1. Server: `help.go`; page and words in `internal/server/help/`.
      1. `Config.HelpPage` (no JSON name); only `cmd/server` sets it.
      2. `/` exact; GET and HEAD; other paths 404.
      3. Address: bare host behind `X-Forwarded-Proto: https`.
      4. Else host, plus the game port when not 4774 (ADR 017).
      5. Link: `releases/latest` of `FourSoulsRepo/four_souls`.
      6. Footer: version and the fan-game notice (`legal.Notice`).
      7. CSP `default-src 'none'`; inline style only.
   2. `-web_port`, `FOUR_SOULS_WEB_PORT`, `web_port`: 0 by default.
      1. Its listener serves only the page; `Server.WebAddr`.
      2. Refused: below 0, above 65535, equal to the game port.
   3. Language: `helpLang` reads `Accept-Language` with weights.
      1. `ru` and `en` files; English otherwise.
      2. Russian names the field «Server address».
      3. The app's `ru.json` lacks that line; it shows English there.
   4. Deploy: Caddyfile comment; systemd capability line, commented.
   5. Docs: UC-52; wiki `Server`, `Dedicated-server-on-a-VPS`.
      1. Also `Server-in-Docker`, `Server-as-a-systemd-service`.
      2. Translators: `Translate-the-interface` section 6.
   6. Tests: `help_test.go` (page, language, texts, off, web port, address).
      1. `TestParseWebPort`; `TestRun` asks `/`.
   7. Screenshots: `.cache/screenshots/18.39/after/`.
      1. `help-page-en`, `help-page-ru`, `help-page-game-port`.
   8. Not checked: compose with Caddy (no Docker here).
      1. Owner checks `http://` and `https://` on the real server.

### [x] 18.40 Release archives: no arm64 app, for-poor names last

1. Goal: fewer app archives; for-poor ones listed after the full ones (owner, 2026-12-04).
2. Tasks:
   1. Drop the app's `linux-arm64` and `windows-arm64` builds.
      1. In `release.yml` and the CI `app` matrix.
      2. Server archives keep arm64: ARM servers need them.
   2. Rename: `four-souls-for-poor-<ver>-<target>`.
      1. Was `four-souls-<ver>-for-poor-<target>`; sorted first.
      2. `-for-poor-` after `four-souls-` sorts after every `four-souls-<digit>`.
   3. `internal/update`: same name and targets (ADR 029 is a contract).
3. Done when:
   1. `AssetName` tests name the new archives; arm64 Linux and Windows have none.
   2. ADR 029, wiki `Releases`, `Client`, changelog updated.
   3. Gates: `make lint`, `make test`.
4. Result (2026-12-04)
   1. As planned; `TestAssetName`, `TestCheckPicksOwnArchive` updated.
   2. ADR 029 edited in place: items 2.1, 2.4, 3.1, 3.4, 3.5, 4.
   3. Old builds, with no new name to find, get `no_archive`:
      1. for-poor 0.6.6 and older; arm64 Linux and Windows.
      2. They update by hand once, from the releases link.
   4. Not run: a release build; the next tag checks the workflow.
