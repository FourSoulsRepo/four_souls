# 48. Engine input safety

* **Status:** Accepted
* **Date:** 2026-12-23
* **Authors:** @HardDie

---

## Context

1. The engine review (step 34) found five urgent holes.
2. EV-01: accepted intents keep fields their kind ignores.
   1. They are stored in the save log, records and rollback forever.
   2. One client grew a server heap from 1 MB to 470 MB.
3. EV-02: a panic in `Apply` ends the whole server process.
   1. The server recovers only around bot code.
4. EV-08: `Load` and `Resume` accept broken states.
   1. The game then panics on first use.
5. EV-10, EV-11: `Version` was not bumped with rules changes.
   1. No test pins the RNG or game checksums.
6. The engine is pure and runs in the browser (A-09).
7. Records play forever; saved fields are only added.

## Considered options

1. **Intents: clear the fields a kind does not use**
   1. Won. Every honest intent is accepted as before.
   2. Records and chain hashes become canonical.
2. **Intents: refuse the fields a kind does not use**
   1. Lost. A client that sends a stray zero-like value breaks.
   2. Gains nothing over clearing; the junk is gone either way.
3. **Panic: restore from the save log**
   1. Won. The origin plus the steps since it is the state before the step.
   2. Costs nothing until a panic happens.
4. **Panic: clone before every step**
   1. Lost. About 100 µs and 400 KB per step.
5. **Panic: let the server recover only**
   1. Lost. The game state is half changed after the panic.
6. **Load: run `CheckInvariants`**
   1. Won. One place for every rule about a valid state.
7. **Versions: a golden checksum file**
   1. Won. A rules change shows up as changed checksums.
   2. The file holds the `Version` it was made at.

## Decision

Use options 1, 3, 6 and 7.

1. Canonical intents
   1. `Apply` first clears the fields the intent's kind does not use.
   2. `Player` and `Kind` are always kept.
   3. The used fields per kind come from `check` and `apply`.
   4. Everything after works on the clean intent: check, save log, chain, `StepRecord`.
   5. `Apply` does not change the caller's intent value.
2. Panic recovery in `Apply`
   1. `Apply` recovers any panic of its own call.
   2. It returns `*InternalError`: the panic value, the stack, the intent.
   3. It restores the state before the step from the save log.
   4. With no save log (tracking off, no origin): the game is broken.
   5. A broken game refuses every later `Apply` with `ErrBroken`.
   6. The broken flag is not saved.
   7. Fuzzers and tests still fail: an offered intent must be accepted.
3. Run-loop bound
   1. `maxRunSteps` drops to the largest of 10,000 and ten times the sims' maximum.
   2. Passing it still panics; `Apply` recovers it as above.
4. The server
   1. A room recovers a panic around applying an intent.
   2. It logs the seed, the step count and the stack, like `logBotPanic`.
   3. It answers the client with an internal error; the room goes on.
   4. An `*InternalError` from the engine is logged the same way.
   5. The hub's goroutine recovers the same way (34.3 follow-up).
      1. A panicking request gets the internal error; the hub goes on.
      2. A kept game whose restore panics is lost; the others come back.
   6. A room that dies through the hub's last guard is cleaned up (GR-17, 35.4).
      1. It leaves the game list, so it counts in no cap.
      2. Its players hear `game_broken` and go back to the lobby.
      3. It stops taking requests; a waiting attach closes its connection.
5. Load validation
   1. `CheckInvariants` never panics, on any state.
   2. It checks seat and object id ranges everywhere it reads them.
   3. `Load` and `Resume` run it after any replay; a failure is an error.
   4. A game has 2 to 4 players.
6. Version discipline
   1. A known-answer test pins the first RNG values for a fixed seed.
   2. `testdata/golden.json` in `cards` holds checksums of seeded random games.
      1. All sets; 2, 3 and 4 players; teams and giving ¢ in some.
      2. Each entry: the chain checksum and the full `Checksum()` after N steps.
      3. The file records the `Version` it was made at.
   3. Changed checksums with an unchanged `Version` fail the test.
   4. `GOLDEN=update` rewrites the file only when `Version` changed.
   5. Engine CI also runs the golden test on js/wasm.

## Consequences

### Positive

1. A hostile client cannot grow saves, records or rollback.
2. A rules bug costs one refused move, not every room.
3. A broken save is refused at load, with a reason.
4. A rules change cannot ship without a `Version` bump.

### Negative and risks

1. A restart file with junk intents saved before this change fails `Resume`.
   1. Its replayed intents are now clean, so the write-back bytes differ.
   2. Only a hostile client made such intents.
2. A golden test misses a rules change that its seeded games never reach.
3. Every rules change now also rewrites `golden.json`.
4. After a recovered panic the same move panics again; players must pick another.
5. A restart file saved at a nested ask before 34.6 fails `Resume` once.
   1. Its write-back now carries the replay's checksum (`sum`).

### Neutral

1. `CheckInvariants` now runs in production, at load only.
2. `CanReplay` is left as it is; the owner decides it later (EV-12).
