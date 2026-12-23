# 49. The engine keeps no old formats

* **Status:** Accepted
* **Date:** 2026-12-23
* **Authors:** @HardDie

---

## Context

1. The engine carries code for older versions.
   1. `CanReplay` and its version gates (`version.go`, `record.go`).
   2. Its gates are stale: it says yes to records it cannot replay (EV-12).
   3. No app code calls it since ADR 031.
2. Step 34 wants to change saved and hashed data.
   1. A smaller `Object` changes the saved state (34.15).
   2. A binary checksum changes every chain value (34.15).
3. The owner: all matches will be in the new format; old ones are not supported (2026-12-23).

## Considered options

1. **No old formats in the engine**
   1. Won. Less code; 34.15 needs no version switch.
2. **Version switches for every format change**
   1. Lost. Two code paths for each change, for records nobody re-runs.

## Decision

Use option 1.

1. The engine reads and replays only its own format.
   1. The engine has no version gates of its own.
      1. The game server refuses a saved game of another `Version` (`saves.go`).
      2. `Resume` takes a kept game only if `StateMeaning` matches and it writes back the same.
   2. No version gates, no converters, no old code paths.
2. `CanReplay` and its version constants are removed.
3. Saved state and checksums may change with any `Version` bump.
   1. `StateMeaning` still bumps when saved fields change meaning.
   2. `TestGolden` still pins the checksums of each `Version`.
4. Watching a match record is unchanged (ADR 031).
   1. It uses the views stored in the record, never the engine.
   2. Dropping old records from the player would be a new decision.

## Consequences

### Positive

1. No version gates to keep correct.
2. Format changes in 34.15 are plain changes.

### Negative and risks

1. A restart or saved game from an older server does not load after an upgrade.
   1. The server already refuses saves of another engine version.
2. Engine replay of an old record fails; only tests and rollback use it.

### Neutral

1. ADR 014 items 7.2 and 7.5 no longer hold; edited in place.
