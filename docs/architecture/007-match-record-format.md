# 7. Match record format

* **Status:** Accepted
* **Date:** 2026-10-10
* **Authors:** @HardDie

---

## Context

1. Every match is recorded, finished or not (RP-01, RP-07, RP-08).
2. Records replay exactly from a seed and the applied intents (A-08).
3. A record holds all hands; players get it only after the end (RP-04, RP-05).
4. Outdated clients still show the cards of a record (RP-10).
5. Records stay small and readable for debugging (RP-09).
6. `pkg/record` is its own module; it should not need the engine (A-12).

## Considered options

1. **gzip-compressed JSON lines**
   1. Won. Stdlib only; one line per step; `zcat` shows it.
2. **zstd**
   1. Lost. Smaller, but a new dependency for files of a few hundred KB.
3. **The engine's Save of the whole state per step**
   1. Lost. Far larger; the seed and intents already rebuild the state.
4. **Intents and events as engine types in pkg/record**
   1. Lost. The module would follow the engine version; old files might not load.
5. **Intents and events as raw JSON**
   1. Won. The record module reads every version; the replayer decodes them.

## Decision

Use options 1 and 5.

1. File
   1. Extension `.fsrec`; gzip stream of JSON lines.
   2. Name: start time, game ID, nicknames: `2026-10-10-120000-g3_Ann_Bob.fsrec`.
   3. Nicknames keep letters and digits; other runs become `-` (`record.FileName`).
   4. A seat with nothing left is `p1`, `p2`, ….
   5. The app cleans the server's suggested name again (`record.SafeFileName`).
2. Lines
   1. First a header: format, app, engine and protocol versions, game ID, start time.
   2. The header also holds the setup: seed, players, set codes, bonus souls, characters.
   3. Then seats (nicknames) and the text of every card of the sets (RP-10).
   4. One `step` line per applied intent: intent, every event (hands too), checksum (RP-12).
   5. Rejected intents are never recorded (RP-03).
   6. Last an `end` line: finished or not, winners.
   7. A saved game loaded again adds a gzip part with a `resume` line (N-11).
   8. The setup also says `deck_ratios` when the ratios built the decks (GS-07).
   9. Presence messages are never recorded (ADR 016).
   10. The header names the server (`server`); left out on an app's own host (N-18).
   11. A game kept over a server restart adds a `resume` part too (ADR 019).
   12. A `rollback` line: `n`, target `to`, `seat`, `undid` (ADR 020).
   13. It takes a step number; the next step goes on after it.
   14. The header keeps the rollback mode (`rollback`).
   15. Events hold messages, a key and values, never words (ADR 021).
   16. The setup also says `room_deck` when the game played with rooms (R-SETUP-16).
   17. The setup says `challenge` and `difficulty` in a challenge (ADR 028).
   18. Its card set is not among `sets`; the challenge brings it.
   19. A lost challenge ends finished with no `winners`.
   20. Format 2: each `step` also holds the judge view after it (ADR 031).
       1. Format 1 is no longer read; such a file is unreadable (34, owner 2026-12-23).
   21. A bot's seat says `bot` (its level) and `bot_n` (its number); a human's leaves both out (ADR 033).
       1. The format stays 2: a reader that does not know them skips them; an older record has none.
   22. The setup says `give_cents` when players could give ¢ (ADR 041).
       1. It is the game's own: off in a challenge.
       2. An older record has none: off, and no offers.
3. Writing
   1. Lines are flushed every 5 s, at 64 KB waiting, and at every stop (18.17; item 3.9).
      1. A crash leaves a readable record without `end`, up to 5 s short.
   2. A server that stops writes `end` with finished false (RP-08).
   3. A game kept over a restart gets no `end`; it goes on (ADR 019).
   4. The writer keeps no compressor between flushes (34.18, EV-69).
      1. A `gzip.Writer` held about 0.9 MB per open record.
      2. A record keeps its waiting lines and the last 16 KB it flushed (item 3.9).
      3. A flush borrows a pooled compressor, primed with those 16 KB.
      4. The bytes stay one plain gzip part; readers are unchanged.
      5. The size stays as before; a flush costs about 60 µs more.
   5. A crash checkpoint marks the record (ADR 019, item 11; GR-27, GR-28).
      1. `Writer.Mark`: flush, fsync, then the size and the open part's CRC and length.
      2. `Cut(path, mark)`: truncate there, then an empty final block and the gzip trailer.
      3. The cut part is a whole gzip part; the next `resume` part reads after it.
      4. Without it, a part with no end, then a new part, reads as corrupt.
      5. No new line or field: readers are unchanged.
   6. A write error stops the writer at once (35.6, GR-29).
      1. `Room.dropRecord`: `Stop`, then the game goes on unrecorded.
      2. Its goroutine ends and its file closes.
   7. A save or a restart file names a record only once its part is closed (35.6, GR-28).
      1. A save: the record gets its `end` first, then the save is written.
      2. A failed save write appends a `resume` part: the record goes on.
      3. A restart file: `Stop` first, then the file.
      4. A failed close or a failed writer: the file names no record.
   8. A step line is written by hand (35.10, GR-38).
      1. `appendStep`: the same bytes `json.Encoder` wrote, with its defaults.
      2. That encoder compacts each raw field and escapes `<`, `>`, `&`, U+2028, U+2029.
      3. A field already in that form is copied (`canonical` checks it).
      4. Any other field goes to the encoder: same bytes or same error as before.
      5. No new line or field: readers are unchanged.
      6. Tests: every step of a real game (`testdata/real.fsrec`); `FuzzStepLine`.
   9. Flush policy (35.10, owner answer 8; GR-39, GR-51).
      1. Every 5 s while lines wait, or at once when 64 KB wait.
      2. A burst holds at most 64 KB of lines and the 16 KB primer.
      3. `Flush`, `Mark`, `Stop` and `Close` still write every queued line.
      4. A flush primes with 16 KB, not the 32 KB window.
      5. On real lines: at most 5% larger files, 18% to 30% cheaper flushes.
      6. 8 KB was 18% larger when each step flushes alone: refused.
      7. `Step` still waits when 256 lines wait; a stalled disk stalls the room.
      8. Auto-pass steps keep their view (ADR 031).
4. Server
   1. Records go to the configured folder; a hosted game uses the user's config folder.
   2. Retention: 30 days on a dedicated server, forever when hosted; 0 keeps them (RP-07).
   3. Old records are deleted at start and every hour.
   4. `GET /record?game=…&token=…` gives a finished game's record to its players only (RP-05).
   5. Pruning keeps every record a game still uses, whatever its age (35.6, GR-31).
      1. The hub's listed games, the saves, the restart files.
      2. `record.Prune` takes the file names to keep.
      3. A lobby that does not answer: no pruning until the next hour.
5. Replay
   1. Rebuild the engine setup from the header and the set codes.
   2. Apply the steps' intents; every checksum must match (`engine.Replay`).
   3. Records of engines before 0.3.0 cannot replay (`engine.CanReplay`, ADR 014).
   4. A record with rollbacks replays its live steps (`Record.Live`).
   5. Undone steps stay in the file; replay leaves them out.
   6. Records of engines before 0.4.0 cannot replay: messages changed the state (16.4).
   7. A challenge record: the challenge's own set goes after the header's sets.
   8. The app's replay player uses the steps' views, never the engine (ADR 031).
   9. Engine replay stays for tests.
6. Reading (35.6)
   1. A file cut inside a line reads up to the line before (GR-30).
      1. Every written line ends with a newline; a last piece without one is dropped.
      2. Read and ReadBrief agree on it.
   2. Caps against a gzip bomb (GR-14): 2,000,000 step and rollback lines, 1 GiB unpacked.
      1. Over a cap: `ErrTooLarge`, an `ErrFormat`; the app shows it as unreadable.
      2. Derived from a day: `game_hours` is 24 by default.
      3. The fastest real games, e2e games, make about 4 steps a second, 400 B each.
      4. A day of that is about 350,000 steps and 140 MB; the caps allow five times that.
      5. Records play forever: the caps are only ever raised.

## Consequences

### Positive

1. Any record replays exactly, or shows the first step that differs.
2. Records are readable with standard tools.
3. Format 2 records play without the engine (ADR 031).

### Negative and risks

1. Card text in every header repeats data; a few dozen KB compressed.
2. A record cut off mid-line loses that last line.

### Neutral

1. Replays and the record list in the app come with step 10.
