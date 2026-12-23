# 50. Compact objects and binary checksums

* **Status:** Accepted
* **Date:** 2026-12-23
* **Authors:** @HardDie

---

## Context

1. Engine review findings EV-51, EV-43, EV-54 (step 34).
2. `Object` is 344 bytes with about 40 fields.
   1. 93% of objects are deck or discard cards using id, card and zone.
   2. `Objects` is 71% of the bytes a `Clone` copies.
   3. A hard bot's move allocates about 94 MB, mostly clones.
3. Checksums encode JSON by reflection.
   1. Each `Step` hashes its intent, events and RNG as JSON (`chainWith`).
   2. Every 100th step encodes the whole state, about 100 KB (`Checksum`).
   3. `Step` costs about twice `Apply`.
4. ADR 049: no old formats, so both may change freely.
5. The engine runs in the browser too (A-09); hashes must match on js/wasm.

## Considered options

1. **Rare fields in a side part, deep-copied by `Clone` when set**
   1. Won. Most objects carry no side part; a clone copies little.
   2. No copy-on-write rules; a clone never shares a side part.
2. **Rare fields in a side part, shared copy-on-write**
   1. Lost. Every write must remember to copy first; easy to break.
3. **Pages of objects shared between clones**
   1. Lost. Same write discipline problem, more code.
4. **A hand-written binary hash of the state**
   1. Won. No reflection, no buffer; same bytes on every platform.
5. **Keep JSON hashing, reuse a buffer**
   1. Lost. Saves allocation only; the reflection cost stays.

## Decision

Use options 1 and 4.

1. Compact objects
   1. `Object` keeps the fields most objects use inline.
   2. The rest move into one side struct behind a pointer, nil when unused.
   3. The split is chosen by measuring which fields are set in real games.
   4. Reads go through methods that treat nil as zero.
   5. Writes go through methods that create the side part when needed.
   6. `Clone` and `Imagine` deep-copy every non-nil side part.
   7. The saved JSON may change; `StateMeaning` bumps.
2. Binary checksums
   1. A hand-written encoder writes the state into FNV-64a.
   2. Fixed order of fields; integers as zigzag varints.
      1. Hash values (chain, RNG) as 8 bytes, little-endian.
      2. FNV costs one multiply a byte; fixed 8 bytes were only 10% faster than JSON.
   3. Slices and strings carry their length first.
   4. A test fails when a `Game` field is not hashed (reflection over the type, in tests only).
   5. The chain hash of a step uses the same encoder for intent, events, RNG.
   6. `TestGolden` is regenerated with the `Version` bump; wasm-test checks js/wasm.
3. Measure before and after with `mise run bench` (34.10).

## Consequences

### Positive

1. Clones and imagined worlds copy a fraction of today's bytes.
2. `Step` loses its JSON cost; anchors stop allocating.

### Negative and risks

1. Every field read or write in the engine changes for the moved fields.
2. A field missed by the hasher would make the checksum blind to it.
   1. The reflection test guards it.
3. Old saves and records do not load (ADR 049).

### Neutral

1. Saves stay JSON; only hashing stops using JSON.
2. Result (2026-12-23): `Object` 96 bytes; rare fields in `ObjectExtra`.
   1. An empty side part hashes as none: a presence byte of 0.
   2. Clone bytes down about two thirds; views about 5% slower.
