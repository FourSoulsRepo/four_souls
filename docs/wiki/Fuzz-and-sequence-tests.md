# Fuzz and sequence tests

The game's own fuzz targets and the random hub and room sequences (step 35.18, GR-73, GR-75). The engine's fuzzing and random games are in its repo: [Fuzzing](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Fuzzing.md).

## Fuzz targets

`mise run fuzz-game` runs each target in turn for `FUZZTIME` (default `60s`), through `scripts/timed.sh`. One target by hand: `go test -run '^$' -fuzz '^FuzzDecode$' ./pkg/server/protocol`.

| Target | Package | What it checks |
|---|---|---|
| `FuzzDecode` | `pkg/server/protocol` | any client bytes decode and unpack into every client message without a panic; a hello's name and dice keep the checks' promises |
| `FuzzCleanName` | `pkg/server/protocol` | `CleanName` is idempotent; `DropFormat` leaves no format character `CleanName` refuses (19.312) |
| `FuzzAppendUpdate` | `pkg/server/protocol` | the hand-written update encoder writes what `encoding/json` writes (35.11) |
| `FuzzRead` | `pkg/record` | any record file, packed or not, reads or fails; `Live` keeps step order and drops only what a rollback reached |
| `FuzzWrittenRecord` | `pkg/record` | steps, rollbacks, flushes and resume parts through the `Writer` read back the same in `Read` and `ReadBrief`; `Live` matches a model; a copy cut at any byte reads a prefix of the steps |
| `FuzzStepLine` | `pkg/record` | the hand-written step line is the encoder's (35.10) |
| `FuzzReadSave`, `FuzzReadRestarts` | `pkg/server/internal/store` | any save or restart file reads, stays or becomes `.bad`, or is listed bad once |
| `FuzzLoad` | `internal/settings` | any settings file loads into values `Save` takes; `TestLoadedSettingsSave` saves the seeds and reads them back (a `Save` syncs the disk, too slow per run) |
| `FuzzProbe`, `FuzzAnswer` | `pkg/server/lan` | a host answers only probes; a joining app keeps only answers with a port, and a games list |
| `FuzzParseVersion`, `FuzzChecksumFor` | `internal/update` | versions print back the same, `Newer` is never true both ways; a hash found is 64 hex digits of a line naming that file |
| `FuzzUnpack` | `internal/update` | a tar.gz or zip built from fuzz entries (folders, files, links) writes nothing outside its folder, and leaves no link that leads outside, also when it refuses the archive halfway |
| `FuzzStack`, `FuzzCheck` | `internal/website` | any page data gets a JSON answer from `Stack`, `Check`, `HP` and `MonsterHP`, never a panic |
| `FuzzParseValues` | `pkg/server/internal/bot` | a card value table parses only with known kinds |

Seeds are written in the test code. `go test` (and so `mise run test`) runs every seed. The corpus a run makes stays in Go's cache. A crasher lands in the package's `testdata/fuzz/<Target>/`: it is a bug; commit it with the fix, so `go test` runs it from then on (owner answer 19 of step 35). Log it in `docs/roadmap/19-bugs.md` first.

`ReadBrief` takes a step's number from where the encoder writes it, without decoding the line; only lines the `Writer` makes are promised to read the same in both readers. A hand-edited line with a second `"n"` reads differently (GR-78, `TestBriefTrustsTheEncoder`).

## Random hub and room sequences

`TestSequences` (`pkg/server/sequence_test.go`) runs only in `mise run sims` (owner answer 18 of step 35), under the race detector: `FOUR_SOULS_SEQUENCES=1` turns it on. Four in-memory clients send random moves: create, join, ready, leave, intents, kick votes, God and Soft rollbacks and their votes, saves and loads, bots, swaps, bans and picks, resyncs, raw bytes, a drop and a reconnect with their own token or another's, and hub restarts on the same folders (restart files, records). Most sequences start a game that fills up, often in Soft mode; some save and load it at once.

After each restart, every 50 moves and at the end it checks the seats: each seat's client is connected, sits only there and knows its seat; each client that thinks it sits somewhere is there; no client is at a table and in a game at once; the last update or setup a client got names its seat. Hub and rooms talk through mailboxes, so it waits up to 5 s for them to agree. It also fails on a recovered panic, an `internal` error to a client, a hub that no longer welcomes a newcomer, and goroutines left after the run.

| Variable | Default | What it does |
|---|---|---|
| `SEQ_ITERS` | `300` in `sims` (`200` by hand) | sequences to run |
| `SEQ_SEED` | the clock | the first sequence's seed; each next one adds 1 |
| `SEQ_TRACE` | empty | any value: log every message both ways |

A failure prints `SEQ_SEED=<seed> SEQ_ITERS=1`; run it again with `SEQ_TRACE=1` to see its messages. The run logs what it reached: updates, saves, loaded tables, rollbacks, Soft vote updates, restarts, games resumed after a restart, seat takeovers. It found 19.313 and 19.314.
