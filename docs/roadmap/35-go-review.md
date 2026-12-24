# Step 35. Go review

Goal: the game repo's Go code is safe on a public server, simple, better tested, and cheap on 1 CPU and 1 GB.

Ideas: PR-01 (keep it simple), A-01 (separate modules); decisions: ADR 003, ADR 018, ADR 030, ADR 047.

Order: 35.1 first; the order of the rest is an open question.

## Owner request (2026-12-23)

1. Review the game repo's Go code with 5 to 10 agents, each from one angle.
   1. Stability and reliability.
   2. KISS: split out parts that do one task well, with their own tests.
   3. More tests where undefined behavior may hide.
   4. Performance on a small busy server: 1 CPU, 1 GB RAM in Docker.
   5. Can the server move into its own Go module, or its own repo, for a separate dedicated server?
2. Out of scope: `frontend/` (for now) and `pkg/rules_engine` (step 34).
3. Write every finding into this step.
4. Research first; fixes come later, sub-step by sub-step.
5. Fix sub-steps may run in parallel agents in this one session only (owner, 2026-12-23).
   1. Each agent works in its own game-repo worktree and branch.
   2. The main agent merges them into `step-35-go-review`, one at a time.
   3. Later sessions go back to one agent at a time (CLAUDE.md 5.21).
6. Most serious first (owner, 2026-12-23): 35.2 to 35.5 in parallel.

## How the review ran (35.1)

1. Nine read-only agents, one angle each:
   1. Concurrency, lifecycle and files, hostile input, CPU, memory.
   2. KISS, server extraction, tests and fuzzing, desktop app and tools.
2. No repo file changed.
   1. Probes ran with `go test -overlay` or on copies of packages in a scratch folder.
   2. The extraction prototype was a copy of the whole tree.
3. Timings come from an Apple M4 shared by all nine agents.
   1. Compare back to back only; a small VPS core is likely 2 to 4 times slower.
4. The main agent re-checked the key H findings in the code.
5. "Confirmed": reproduced by a probe or proven from the code.
6. "Suspected": reasoned, not reproduced.

## Summary

1. Seven high-severity problems; most are cheap to fix.
   1. A player can recover the game seed and see every hidden card (GR-01).
   2. Strangers can take over other people's saved games by nickname (GR-02).
   3. One message stalls the lobby; idle sockets have no limit (GR-03, GR-04).
   4. A player who drops at the wrong moment stays "connected" for good (GR-15).
   5. Game ids repeat after a restart; a new save overwrites an old one (GR-23).
   6. One stalled HTTP request can make a shutdown lose every game (GR-24).
2. `go test -race` over every package: 0 races; `-count=3` on the server: no flake.
3. Fuzzing: no fuzz target exists in the game repo (GR-73).
   1. Prototypes ran about 4 million inputs on protocol and records: no crash.
   2. About 730 random hub and room sequences: no panic, no goroutine leak.
4. Coverage: server 88.7%, protocol 96.6%, record 84.4%; root package 21.6%.
5. CPU: one intent costs about 105 µs without a record, 182 µs with one.
   1. The record writer costs more than the room and the broadcast together (GR-37).
   2. Load test, 20 standard tables at `GOMAXPROCS=1`: p99 6.8 ms, 6 to 7% of a core.
   3. Bots take 41% of the server's CPU in that run.
6. Memory: a room is 0.2 to 0.8 MB; about 1,000 rooms would fit in 768 MiB.
   1. What runs out first: CPU and GC, then uncapped sockets and the saves folder.
   2. A hard-bot table makes about 1 GB/s of garbage.
7. A 1 CPU Docker limit gives `GOMAXPROCS=2`; the quota then stalls the process (GR-36).
8. KISS: functions are short and duplication is low; `Room` is a god object (GR-63).
9. Server extraction: an in-repo module `pkg/server` builds and passes its tests.
   1. Prototype: 128 files moved; 26 app files changed, imports only.
   2. The server binary links no Wails; its only third-party module is `gorilla/websocket`.
   3. A separate repo is blocked by module paths and frontend contract tests (GR-79, GR-80).

## Findings

Severity: H high, M medium, L low.
IDs `GR-NN` are stable; new findings are appended at the end of their table.
Paths are repo-relative; `server/` means `internal/server/`.

### A. Hostile input and abuse

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| GR-01 | H | The game seed is the server clock; a player can recover it and see every hidden card and future roll | `server/hub.go:951` `seed()` = `time.Now().UnixNano()`; engine RNG, `setup.go:248`, `seat.go:18` | Probe: own hand plus visible shop and monster tops; ±1 ms window found the seed in 20.8 s on one core. A downloaded record's `Setup.Seed` and `Started` calibrate the clock. Confirmed |
| GR-02 | H | On a dedicated server anyone can take the seats of a saved game by nickname, and the save is deleted | `server/saves.go:125` lists seat names to all; `:157` `load`; `:244` `claim` falls back to the name; `:233`; `:289` | Probe: a stranger saw `g7 [Ann Bob]`, joined as both, the game started, "save file gone: true". A save of a password table loads with no password. Confirmed |
| GR-03 | H | One `create` with about 10,000 set codes stalls the hub | `server/hub.go:969` `withBaseGame` O(n²), before the set check at `:457` | 9,976 codes fit in 64 KB: 65 ms each. Burst 50, then 20/s: about 1.2 s of hub work a second from one socket. Confirmed |
| GR-04 | H | No connection cap, no hello deadline, no read deadline or pong handler | `server/ws.go:75,101-131`; `hub.go:356` keeps hello `Sets` | 2,000 silent sockets: 38.6 KB and 2 goroutines each, kept forever by server pings. A 48 KB hello keeps 225.6 KB; about 2,500 pass 768 MiB. A half-open peer stays "connected" about 15 min. Confirmed |
| GR-05 | M | Ping frames skip the token bucket; each ping costs a pong write | `server/ws.go:103,119` | Probe: 488,000 pings in 1 s, 62 MB of pongs back. Confirmed |
| GR-06 | M | Game passwords can be brute-forced | `server/hub.go:565` `join` | By code: no backoff or lockout; only 20 msg/s per socket, and sockets are unlimited. Compare is constant-time |
| GR-07 | M | About 100 idle sockets, each holding a table, keep the server full | `server/hub.go:414` `full`; `limits.go:86` `checkTables` | By code: a table with a connected client never closes; `max_games` is 100 |
| GR-08 | M | One player with three hard bots can take the whole CPU of a 1 CPU box | `server/bots.go:78` `thinkLimit` | Suspected: one slot thinks non-stop when the human passes at once |
| GR-09 | L | HTTP keep-alive sockets never time out; no `MaxHeaderBytes` | `server/server.go:252,256` | Probe: idle socket still open after 5 s with a 2 s header timeout. Confirmed |
| GR-10 | L | The WebSocket accepts any Origin; a web page can drive the desktop host's server as "local" | `server/ws.go:71`; `hub.go:429` | Suspected; with GR-02 such a page can claim saves |
| GR-11 | L | One short disconnect can get a player kicked for good | `server/flow.go:232` `vote` | By code: no minimum time away; in 2 players the other wins the vote alone. May be by design |
| GR-12 | L | LAN discovery answers any source, with no rate limit | `internal/lan/lan.go:67`; `server/server.go:356` | By code: 37 B probe → about 190 B to 8 KB; a reflector on a public IP. Suspected |
| GR-13 | L | Names may hold invisible and bidi format characters (Cf) | `internal/protocol/protocol.go:746` `cleanText` | U+200B, U+202E pass; "Ann" and "Ann\u200b" look the same. `UniqueName` can pass `MaxName`. Confirmed |
| GR-14 | L | The record reader has no cap on steps or total bytes (gzip bomb) | `pkg/record/record.go:383` | By code: only 16 MB per line. Matters for shared records opened in the app |
| GR-89 | L | A cheap message (`wait_turn`) at the 20/s limit pushes 20 updates a second to every client of the room | `server/flow.go` `waitTurn`; `ws.go` bucket | Found in 35.12; predates it. A stalled client fills its send queue and is cut |
| GR-90 | L | A stranger can tell a saved game id exists by the load error | `server/saves.go` `load`: `not_in_save`, `save_version`, `no_save` | Found in 35.2; ids are guessable `g<n>` |
| GR-91 | L | With port 4774 opened in compose, Docker's port proxy may make a direct player look private, so its `X-Forwarded-For` is trusted | `server/iplimits.go` `clientIP`; `deploy/docker/docker-compose.yml` | Found in 35.8; noted in compose and wiki, not fixed |
| GR-92 | L | Saves have no global cap; a new token is free, so the 10-per-token cap does not bound the folder within 30 days | `server/save_index.go` `capSaves` | Found in 35.7 |
| GR-101 | L | The opener of a Soft rollback vote can open and cancel it again and again; each restarts the response timer, so one player holds the game | `pkg/server/rollback.go` vote open and cancel | Found in 35.22a; the same hold `wait_turn` had |
| GR-102 | L | The seat that must answer can drop and rejoin in a loop; each rejoin starts a full new response timer, so it holds the game | `pkg/server/room.go` `drop`, `attach`; `flow.go` `after` | Found in 35.22d; the 30 s kick wait counts only one unbroken absence |

### B. Concurrency

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| GR-15 | H | A client that drops while its game starts, or while its reconnect hello waits, is never dropped by the room | `server/hub.go:88-93` `Leave`; `:873` `disconnect`; `:780-784` `start`; `:379-380` `hello` | Probe: the seat shows connected=true after 3 s; no pause, no kick vote, the empty limit never fires. Control case: false. Confirmed |
| GR-16 | M | Hub and room can deadlock: each blocks sending to the other's full 64-slot queue | hub→room `server/hub.go:380`; room→hub `room.go:595`, `limits.go:79`, `flow.go:46` | Staged probe: "hub queue 64/64, room queue 64/64". The whole lobby stops; `Shutdown` hangs. Cycle confirmed; frequency reasoned |
| GR-17 | L | A room that dies through the last-guard `recover` stays in `h.games` as a zombie | `server/hub.go:826-837`; `room.go:226-244` | Suspected: returning players re-attach and their messages are dropped; it counts in `max_games` |
| GR-18 | L | Bot thinkers are cancelled but never waited for | `server/bots.go:298-305,337` | Suspected; matters for the in-app host that starts and stops servers |
| GR-19 | M | `/record` and LAN probes ask the hub with no timeout and no request context | `server/records.go:114-117` `downloadRecord`; `server.go:356-360` `lanGames` | By code; `askHub` (`seat.go:71`) does it right. A stalled hub pins these goroutines |
| GR-20 | L | A second Ctrl-C or SIGTERM cannot force the server to quit during shutdown | `cmd/server/main.go:33-34` | By code: `NotifyContext`'s `stop` runs only on return |
| GR-21 | L | `lan.answer` retries a read error at once, with no backoff | `internal/lan/lan.go:82-87` | Suspected: Windows gives per-packet `WSAECONNRESET` on UDP |
| GR-22 | L | A stale `Client.resyncAt` keeps an ended room alive | `server/hub.go:69`; `room.go:325` | Probe: a resync that races the room's end; room not collected. Confirmed |

### C. Lifecycle and files on disk

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| GR-23 | H | Game ids restart at `g1` after a restart; a new game's save overwrites an older one | `server/hub.go:492` `h.seq++`; `restart.go:180`; `saves.go:94,195` | Probe: "save g1 seats before Ann,Bob; after P0,P1". A loaded save keeps its old id and can share it with a live game: restart files, `/record?game=` and lost notices clash. Confirmed |
| GR-24 | H | One stalled HTTP request holds `Shutdown` for its whole budget before any game is kept | `server/server.go:274-287`; `cmd/server/main.go:74` | Probe: `POST /healthz` with an unsent body: Shutdown took the full ctx. With Docker's 10 s stop, SIGKILL comes before `keep()`: every game lost. Anyone can do it. Confirmed |
| GR-25 | M | `Shutdown` and `Host.Stop` ignore their ctx while they wait for the hub and rooms | `server/server.go:280,287`; `bindings/host/host.go:72-84`; `main.go:109-113` | By code: "within 10 seconds" does not hold. App quit runs `Stop` then `StopTutorial`: up to 20 s |
| GR-26 | M | Saves and restart files are written in place; a bad restart file is skipped forever, with no notice | `server/saves.go:94`; `restart.go:107,133-136,201,246` | By code: no temp file, fsync or rename (settings does it). A truncated file drops the game; its players never get the "lost" notice. Error branches uncovered. Confirmed |
| GR-27 | M | No periodic checkpoint: a crash, OOM kill or power loss loses every running game | `server/room.go:263`; `restart.go:223,389`; `saves.go:289` | By code: restart files only on SIGTERM; a loaded save is deleted at resume |
| GR-28 | M | An `Append` after an unclosed gzip member makes the rest of a record unreadable | `pkg/record/record.go:521`; `server/restart.go:286-295,331` | Probe: kill, Append 3 steps, Close, read: `flate: corrupt input`; `replay.Read` refuses it all. Restart file written before `rec.Stop()`. Confirmed |
| GR-29 | L | A record write error leaks the writer's goroutine and file | `server/records.go:43`; `rollback.go:627`; `pkg/record/record.go:193` | By code: `r.rec = nil` without `Stop()`; on a full disk one leak per room |
| GR-30 | L | A record cut mid-line is refused whole | `pkg/record/record.go:402-403` | Probe: 480 B cut at 240: `unexpected end of JSON input`. Confirmed |
| GR-31 | L | Limits restored after a restart compare wall clocks; pruning can delete a live or saved game's record | `server/restart.go:251-252`; `record.Prune`; `saves.go:283` | By code: `retention=1` with `game_hours=0`; a load after 30 days runs without a record |
| GR-32 | L | Unknown keys in the server config file are ignored | `server/server.go:138` | By code: a typo like `max_game` keeps the default |
| GR-33 | L | Compose sets no log rotation; a failed `Serve` leaves the process up but deaf | `deploy/docker/docker-compose.yml`; `server/server.go:257` | By code |
| GR-93 | L | A restart file does not keep `godFrom`; after an undo and a restart up to about 256 dropped steps are reachable once | `server/rollback.go`; `restart.go` | Found in 35.12; ADR 020 item 14.11. A fix changes the restart file (step rule 6) |
| GR-94 | L | A stalled disk stalls the room: `Writer.Step` waits when its 256-line queue is full | `pkg/record/record.go` `Step` | Found in 35.10; a non-blocking Step would drop record lines |

### D. CPU and lobby cost

One intent, with auto passes and 4 seat updates (`GOMAXPROCS=1`):

| Case | Time | Bytes | Allocs |
|---|---|---|---|
| No record | 105 µs | 97 KB | 492 |
| Record on | 182 µs | 244 KB | 842 |
| Record + God rollback | 229 µs | 251 KB | 862 |
| Record + 4 spectators | 204 µs | 293 KB | 938 |

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| GR-34 | M | Every lobby change re-reads and parses every save on the hub goroutine; saves are never pruned | `server/hub.go:317,391,901,909,927`; `saves.go:60,125-153`; `server.go:362` | 20 saves × 33 KB: 1.85 ms, 1.67 MB a call; 200 × 58 KB: 28 ms, 26.6 MB. Anyone can create saves without limit. Confirmed |
| GR-35 | M | Lobby lists and presence are encoded once per client, with no coalescing | `server/hub.go:900-907`; `presence.go:34-43` | 100 tables: 38.6 µs and 60 KB per encode. 100 sockets sending `list` at 20/s: hub latency 21 µs → 517 ms. One churner: 42 MB/s out to 300 lobby clients. Confirmed |
| GR-36 | M | Under a 1 CPU Docker limit Go runs `GOMAXPROCS=2`; the docs say the CPU needs nothing | `deploy/docker/Dockerfile:67`; `docker-compose.yml:33`; wiki `Dedicated-server-on-a-VPS.md:104` | Go 1.27 `runtime/cgroup_linux.go:113` `max(limit, 2)`. 34.18 saw 90 s throttled of 480 s and 30 ms stalls. Confirmed |
| GR-37 | M | The match record costs more CPU than the room and broadcast together | `server/records.go:26-47`; `pkg/record/record.go:237-252` | +77 µs (+73%) and +147 KB an intent; about 3.3 view bases an intent, since each auto pass needs a judge view. Confirmed |
| GR-38 | M | The record writer re-formats the three raw JSON fields the room just made | `pkg/record/record.go:101,320` | `reformatValue` 1.12 s of the writer's 1.85 s, about 12.5 µs an intent. Confirmed |
| GR-39 | M | Each record flush re-compresses a 32 KB priming window, every second, per room | `pkg/record/stream.go:68-101,131-150`; `record.go:181` | 103 µs a flush; 8 KB window 62 µs (+10% size); flush every 5 s about 40 µs/s. Confirmed |
| GR-40 | M | A hard bot makes about 0.85 GB/s of garbage while it thinks | `internal/bot/hard.go` playouts; `Snapshot` forks | `BenchmarkPlayout` 327 µs, 273 KB; `BenchmarkHardMove` 45.6 ms, 51.7 MB. GOGC 800 cut GC CPU 2.7% → 0.6%, 32 MB peak. Confirmed |
| GR-41 | L | A standard bot move allocates 1.1 MB; 56% is `cloneObjects` | `internal/bot/standard.go:236-271` | 0.92 to 1.36 ms, 2,200 allocs. Confirmed |
| GR-42 | L | Every spectator's identical update is built and encoded again | `server/room.go` `broadcast` | 4 spectators: +22 µs, +49 KB an intent. Confirmed |
| GR-43 | L | Update encoding is still about 70% `encoding/json` fallback | `internal/protocol/encode_card.go:66` | Stack 33%, card counters, stats, abilities 25%. 9.0 µs, 7.4 KB an update. Confirmed |
| GR-44 | L | `BenchmarkEncodeRealUpdate` never reports `bytes/update` | `server/bench_test.go:74-76` | `ResetTimer` after `ReportMetric` drops it. Confirmed |
| GR-45 | L | Socket writes copy every frame into a batch buffer | `server/ws.go:226-268` | `flush` 17.6% of live CPU, mostly the syscall. Suspected that the copy matters |
| GR-46 | L | Each `server.Start` reloads the card data; an `os.Root` is never closed | `server/server.go:332-333`; `internal/assets/cards.go:41` | About 5 ms, 8.2 MB allocated, 3.1 MB live. Also runs for the tutorial server. Confirmed |
| GR-99 | M | With one P (`GOMAXPROCS=1`, e.g. a 1-vCPU VPS) network replies wait about 10 ms while a hard bot thinks | `internal/bot/hard.go` `runtime.Gosched` per playout | 35.9 container runs: median reply 0.6 ms with 2 Ps, 5 to 10 ms with 1. Go 1.27 `findRunnable` takes the global queue before netpoll. Suspected cause |

### E. Memory

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| GR-47 | L | A room resumed after a restart keeps the whole restart file all its life | `server/room.go:110`; `restart.go:302` | By code: about 1.5× the history; only the id is used later |
| GR-48 | L | A finished game keeps its history, checkpoints and bot memory until it closes | `server/flow.go:43`; `limits.go:21`; `rollback.go:437` | About 590 KB at 3,500 God steps, for up to 24 h; counts in `max_games`. Confirmed |
| GR-49 | L | God rollback history has no bound within the 24 h limit | `server/rollback.go:179` | 170 B a step: 100k steps about 17 MB. Suspected as a real case |
| GR-50 | L | The Dockerfile's memory and GC comments are stale | `deploy/docker/Dockerfile` | Says 3.8 MB a room and 94 MB a hard move; measured 0.2 to 0.8 MB and about 1.2 GB per 1.5 s move |
| GR-51 | L | Spare buffers: time-only record flush, an unused 4 KB WebSocket write buffer, a 256-slot send queue | `pkg/record/stream.go:47`; `server/ws.go:68` | Idle socket about 28 KB heap; record `Step` blocks the room when its queue is full (`record.go:249`). Confirmed |

### F. Desktop app and updater

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| GR-52 | M | Two settings saves at once share one temp file: saves fail or the file breaks | `internal/settings/settings.go:359-365`; `bindings/prefs/prefs.go:38`; `frontend/src/store.ts:676,688,716` | Probes: 600 of 800 saves failed; another run left invalid JSON in 83 of 300 rounds, then `Load` gave defaults. Wails runs each call in its own goroutine. Confirmed |
| GR-53 | M | One field of the wrong type resets every setting, and the next save writes that | `internal/settings/settings.go:277` | `{"nickname":"Oleg","volume":"50"}` → nickname "". Confirmed |
| GR-54 | M | A stalled update download hangs until quit; `Check` and `Apply` wait on its lock | `internal/update/download.go:21,110-130`; `update.go:144`; `bindings/updater` | By code: only a 30 s header timeout; no Cancel binding. Suspected |
| GR-55 | M | The update unpacks in the OS temp folder, so the helper's `mv` may be a copy | `internal/update/download.go:177-181`; `apply.go:118-119` | Suspected: tmpfs on Linux; a half copy on macOS then moves the old `.app` inside it |
| GR-56 | L | Updates are checked only by `SHA256SUMS` from the same release; nothing is signed | `internal/update/download.go:35-53` | By code; ADR 029 does not name this risk |
| GR-57 | L | The unpacker can make a link that leaves the folder on a case-insensitive file system | `internal/update/extract.go:233-280` | Probe on macOS: `d/s → ..` plus `x → D/s/..` resolves above `dest`. Needs a bad release. Confirmed |
| GR-58 | L | The update helper has no rollback and leaves its work folder | `internal/update/apply.go:103-125,134-169` | By code: `rm -rf "$OLD"` right after start; `FourSouls-update-*` stays in temp |
| GR-59 | L | Some binding errors reach the player as raw English | `bindings/host/host.go:63-65`; records, prefs; `setup.DeckRatios` | Probe: "listen tcp :4774: bind: address already in use"; "setup: card a_dime defined twice". Confirmed |
| GR-60 | L | A panic in a bound method leaves the frontend promise waiting forever | all `bindings/*`; Wails `dispatcher.go:36` | Read in Wails v2.17.2: it recovers but sends no callback |
| GR-61 | L | `Records.Delete` takes any `.fsrec` path; no `Close`; `List` unpacks every file each call | `bindings/records/list.go:115,184,221-232` | 300 records: 120 to 137 ms a list; one open record +5 MB. Hosted records are kept forever |
| GR-62 | L | An older app drops settings it does not know when it saves | `internal/settings/settings.go` `Save` | By code: a downgrade loses newer settings |
| GR-95 | L | Some errors still reach the player in English | `bindings/records` `SaveRecord` network errors, `Step` `ErrNotOpen`/`ErrNoStep`; other host start errors; `error.deck_ratios` fallback | Found in 35.15 |
| GR-96 | L | The Update screen has no Cancel button; only the binding exists | `bindings/updater` `Cancel`; `frontend` Update screen | Found in 35.14; ADR 029 risk 6 |
| GR-97 | L | The PowerShell update helper is tested only as text | `internal/update/apply.go` | Found in 35.14; no PowerShell on the Mac |

### G. KISS and module boundaries

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| GR-63 | M | `Room` is a god object: about 70 fields, about 12 jobs | `server/room.go:60-180` | Clients, setup, timers, records, saves, restart, presence, limits, rollback (10 fields), soft vote, bots (13), panics |
| GR-64 | M | The bot arena's fallback move differs from the server's | `internal/arena/arena.go:529` vs `server/flow.go:277` | Arena takes `allowed[0]`; the server passes, ends the turn or attacks (19.255). Team seats and bot memory are written twice too |
| GR-65 | L | The room's `request` is a tagged union of 8 kinds | `server/room.go:43,295` | `Room.handle` complexity 23; the hub already uses `run func(*Hub)` |
| GR-66 | L | Server settings are copied three times; a flag missing from `parseAll` is silently ignored | `server/server.go:211-221`; `hub.go:812`; `cmd/server/main.go:94` | Each option lives in 5 places; `botLevels` parsed twice, errors dropped; no test |
| GR-67 | L | Small duplicates | `server/*` `c.fail(…)` ×25; `panics.go:37,104`, `bots.go:406`; `protocol/encode_*.go`; `bindings/host/host.go:73,118`; `cmd/relnotes/main.go:22` vs `update/version.go:31` | Three panic loggers, four list encoders (file names swapped), two Stop bodies, two version parsers |
| GR-68 | L | `./...` builds an npm package's Go file | `frontend/node_modules/flatted/golang/pkg/flatted`; `mise.toml:42,115,146` | `go list ./...`: build, test, lint and deadcode include it |
| GR-69 | L | A little dead or test-only code | `bot/score.go:122`; `diag/audio.go:27`; `cmd/server/main.go:87`; `server/help.go:113` | `deadcode` with and without `-test` |
| GR-70 | L | Test seams are package variables, which block `t.Parallel` | `server/ws.go` `pingEvery`, `msgRate`, `msgBurst`; `restart.go:192`; `setup.go:173` | By code |
| GR-71 | L | `server.Config` mixes dedicated-server settings with app-only knobs | `server/server.go` (`json:"-"` fields) | `Discovery`, `HostOnly`, `Tutorials`, `KeepGames`, `HelpPage`, `TestSeeds` |
| GR-72 | L | `cardgen -report` ignores `-out` | `cmd/cardgen/main.go:25,59` | Always writes `pkg/rules_engine/docs/card-status.md` |
| GR-98 | L | The `-X` version stamp is checked for the server only, not the app or the website | `mise.toml` `app`, `site` | Found in 35.19 |

Package candidates inside `internal/server` (small API, own tests):

| Name | From | API | Benefit |
|---|---|---|---|
| `wsconn` | `ws.go` (269 lines) | `Serve(ws, Options, connect)`, `Conn` | Frames, batching and the token bucket tested alone |
| `history` | `rollback.go:20-335` | `SetBase`, `Keep`, `NoteFull`, `Rebase`, `Plan`, `Export`, `Import` | Unit tests for checkpoints; `Room` loses 8 fields |
| `store` | `saves.go`, `restart.go` | `WriteSave`, `ReadSave`, `ListSaves`, `WriteRestart`, `ReadRestarts`, `MarkLost` | Format and corruption tests without a hub |
| `atomicfile` | settings, saves, restart | `Write(path, data)` | One temp, fsync, rename helper (GR-26, GR-52) |
| `config` | `server.go:26-175`, `cmd/server` flags | `Default`, `Load`, `Check`, `Bind(fs)` | Removes GR-66 and GR-32 |
| `helppage` | `help.go`, `help/` | `Handler(name, port)` | No hub coupling |
| `botSeats` | `bots.go` | sub-struct first, not a package | Too tied to `Room` for a package yet |

### H. Tests and fuzzing

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| GR-73 | M | No fuzz target in the game repo | protocol, `pkg/record`, saves, restart files, settings, LAN, update, `website.Stack`, `bot.ParseValues` | `grep 'func Fuzz'`. Prototypes: `FuzzDecode` 3.46 M execs, `FuzzEncodeMatchesJSON` 312 k, `FuzzRead` 325 k: no crash |
| GR-74 | L | Room-flow paths the suite never runs | `ws.go` `pong` 0%; `flow.go` `waitTurn`, `explain` 0%; `seat.go` `askHub` 503s; `rollback.go:424-454,490-495`; `server.go` `LoadConfig` 0%, `Config.Check` 42.9% | `go tool cover -func` |
| GR-75 | L | No random-sequence test of hub and room | — | Prototype: about 730 sequences of join, leave, reconnect, votes, rollback, saves: no panic, no leak, no race. Gaps: Soft vote, resumed load, restart |
| GR-76 | L | Desktop code behind Wails is untested | root 21.6%; `linuxOptions` 0% (pure); `installDest` macOS branch; `SaveRecord` 20% | `-coverprofile` |
| GR-77 | L | Tests are slow and serial; host tests skip on a busy port | `server`: 196 tests, one `t.Parallel`; `cmd/server_load` 106 s; `bindings/host/host_test.go:24` | `-v` timings; `runs.tsv` 92 to 217 s |
| GR-78 | L | `ReadBrief` and `Read` disagree on a hand-edited duplicate key | `pkg/record/record.go:367-380` | Fuzz: `{"kind":"step","n":0,"n":1}`. Informational |
| GR-100 | L | `aim.spec.ts` "the other player sees the arrow and the red mark" failed once on WebKit: the hover mark did not clear in 5 s | `e2e/tests/aim.spec.ts:484`; `server/presence.go` | 2026-12-24, during fuzz runs (12.4 s against about 8 s); 8 of 8 passed on rerun. Watch for a repeat |

### I. Server extraction

| ID | Sev | Finding | Where | Evidence |
|----|-----|---------|-------|----------|
| GR-79 | H | A separate server repo cannot fetch its sibling modules | `go.mod:43-47`; `.gitmodules` | `FourSoulsRepo/card_db` is the private images repo; `FourSoulsRepo/record` has no repo; both resolve only by `replace`. Blocks a repo split only |
| GR-80 | H | The protocol's contract tests assume one tree with the frontend | `frontend/src/protocol.test.ts:5`; `protocol/view_fields_test.go:20`; `legal/fixture_test.go:11` | Prototype: both Go tests fail with "no such file". Blocks a repo split only |
| GR-81 | M | ADR 003 says `internal/protocol` is never split out | `docs/architecture/003-repo-layout-and-tooling.md` §3.1 | A move needs a new ADR |
| GR-82 | M | depguard rules keyed on paths would silently stop after a move | `.golangci.yml:85-106` | `bot-honest`, `no-enginetest` match `**/internal/server/**`; no test that a glob matches a file |
| GR-83 | M | Version stamping breaks silently if `version` moves; the server has no `-version` flag | `release/server.sh:18`; `mise.toml:233,335` | `-X` on a missing symbol does nothing; CI checks no stamped version |
| GR-84 | M | The server reads the app's globals instead of its config | `server/hub.go:357`, `records.go:66`, `restart.go:98`, `saves.go:76`, `server.go:372`, `help.go:92,94` | `version.Get()` ×6, `legal.Notice` |
| GR-85 | M | Card loading falls back to a cwd-relative path | `internal/assets/cards.go:27,49-62`; `main.go:79`; `server/server.go:333`; `records_test.go:223` | `cardsSourceDir = "pkg/card_db"` |
| GR-86 | L | Many places hardcode server paths | `e2e/playwright.config.ts:69`; `e2e/tests/restart.spec.ts:35`; `mise.toml:166,187,196`; `cmd/bot_values/main.go:112`; `release/server.sh:30` | grep |
| GR-87 | L | The server archive ships the app's `NOTICE` | `release/server.sh:36` | Lists Wails and npm; the server links only std, gorilla, engine, card_db, record |
| GR-88 | L | The handshake does not catch card data that differs inside a set | `protocol/protocol.go:30,715`; `server/hub.go:346,464` | Suspected: harmless while app and server ship together |

Import graph of the server today:

1. `internal/server` imports `internal/{assets, bot, lan, legal, protocol, tutorial, version, world}`, `pkg/record`, `pkg/card_db`, the engine.
2. `cmd/server` adds `internal/tracing`.
3. Importers: `bindings/host` (in-app hosting), `cmd/server`, `cmd/server_load`.
4. Shared with the app: `protocol`, `lan`, `legal`, `version`, `tracing`, the card loader.
5. Server-only: `bot`, `world`, `tutorial`, and the bot tools `arena`, `bot_arena`, `bot_values`.

Three stages, cheapest first:

1. **Server release artifact, no split** (about 1 session).
   1. Static binaries exist already (`release/server.sh`).
   2. Add: a multi-arch GHCR image from CI, `-version` with a CI check, a server `NOTICE`.
2. **In-repo module `pkg/server`** (about 1 to 2 sessions).
   1. Prototype shape: `pkg/server` plus `protocol`, `lan`, `legal`, `version`, `tracing`, `cardfs`.
   2. `bot`, `world`, `tutorial`, `arena` become its `internal/`.
   3. First: GR-84, GR-85, GR-81 (ADR); then GR-82, GR-83, GR-86.
   4. A separate `pkg/protocol` pays off only for third-party clients.
3. **Separate repo as a submodule, like the engine** (about 3 to 5 sessions, then two-repo work).
   1. Needs stage 2, GR-79 and GR-80.
   2. The app still links the whole server for in-app hosting.
   3. Protocol changes then span engine, server and client, in order.
   4. Protocol versioning: a `{min, max}` range, feature flags in `welcome`, a card-data hash per set.

## Checked and fine

1. `go test -race` over all in-scope packages: 0 races; `-count=3` on the server: no flake.
2. `wsConn.Send` never blocks: a full queue cuts the client, so one slow client cannot stall a room.
3. Timers send through `r.send`, which selects on `done`; a late timer is harmless.
4. 500 sockets opened and closed: goroutines and `h.clients` back to the start.
5. Bot thinkers get worlds by `Snapshot`; hard bots are bounded by `-bot_think` and yield per playout.
6. Tokens are 128-bit `crypto/rand`, never sent to others; reconnect needs the token.
7. Intents are forced to the sender's seat; `explain` covers only the sender's own cards.
8. 64 KB read limit; data frames pay the bucket; resyncs coalesce (EV-71).
9. `/status`, `/seat`, `/healthz` leak nothing; the help page uses `html/template`.
10. Room and hub panics are recovered (`safely`); `restore()` loses a panicking file as `.lost`.
11. Update unpacking: size caps, `filepath.IsLocal`, links made last; asset serving blocks traversal.
12. The view base is built once per state and shared (EV-41); no permessage-deflate on the wire.
13. Soft rollback history stays flat (34.18); checkpoints are deflated and pooled.
14. A finished room ended by its host is garbage-collected.
15. App copies lock one of 16 slots; the OS drops a crashed copy's lock.
16. `pkg/` never imports `internal/`; no import cycles; bindings are thin (ADR 030).
17. Only one function is over 100 lines (`internal/arena/arena.go:294`); `dupl` finds 2 groups.
18. The hand-written WebSocket frames and JSON encoder are measured and tested; keep them.

## Rules for this step

1. Branch: `step-35-go-review` in the game repo.
2. Fixes touch the game repo only, unless a sub-step says otherwise.
   1. An engine API (e.g. GR-40) follows CLAUDE.md 5.27: engine repo first.
3. Expected values come from the rules or the owner's answer, never the code (CLAUDE.md 5.25).
4. Fix every place with the same mechanism (CLAUDE.md 5.24, 5.26).
5. Performance sub-steps measure before and after with the same benchmark, back to back.
6. A change to save, restart or record bytes needs a decision first.
   1. Records play forever: fields are only added.
7. Each fix turns its probe into a regression test.
8. One sub-step per agent, one at a time (CLAUDE.md 5.21).
9. New server behavior a player or admin sees gets a use case (e.g. limits, save listing).

## Owner answers (2026-12-23)

1. Saves on a dedicated server: token only (question 3).
   1. A seat of a saved game is claimed only by its token.
   2. A client lists only the saves it holds a seat in.
   3. The app's own hosted server keeps the nickname fallback (N-11).
2. Downloaded records keep `Setup.Seed` (question 2).
   1. Records are served only after a game is over; replay checks need the seed.
3. Crash checkpoint: yes, about once a minute (question 5).
   1. Each running room writes its restart file with an atomic write.
   2. It is deleted only on a clean end.
4. Per-IP limits use the client IP from Caddy's `X-Forwarded-For` (question 6).
   1. One on/off setting, `behind_proxy`, off by default; the compose file turns it on.
   2. The header is read only from private peer addresses (the Docker network).
   3. The last entry counts: the one Caddy added.
   4. A public peer is never trusted, even with port 4774 open.
   5. 35.3 does the global cap and the hello deadline; per-IP limits are in 35.8.
5. Saves: deleted after 30 days (own flag); at most 10 saves per player token, oldest first (question 4).
6. A kick vote opens only after the seat has been away 30 s (question 7).
7. Hard bots: think time is shared fairly between rooms (question 8).
8. Records: flush every 5 s or 64 KB; the step line is written by hand, same bytes (questions 9, 10).
   1. Auto-pass steps keep their view (ADR 031 unchanged).
9. Container: pick `GOMAXPROCS` and `GOGC` from a back-to-back 1 CPU, 1 GB container test (question 11).
10. Engine API for bot playouts: engine branch, `mise run check`, `--ff-only` into local engine `main`; no bump until the owner pushes.
11. God rollback goes back at most 2,000 steps; older steps drop at a checkpoint.
12. Update signing: not now; kept as an idea in `docs/ideas.md` (question 12).
13. Closing the app while it hosts other players asks first (question 13).
14. `Records.Delete` works only inside the records folder (question 14).
15. The arena's fallback move matches the server's (question 15).
16. Server: stage 1 (release artifact) and stage 2 (module `pkg/server`, new ADR); stage 3 stays parked (question 16).
17. App and server keep one version number (question 17).
18. The random hub and room sequence test runs only in `mise run sims` (question 18).
19. Fuzz: commit hand-picked seeds and crashers under `testdata/fuzz/`; no generated cache (question 19).
20. The app's own hosted server has no limits at all (question 20, owner 2026-12-24).
   1. No save expiry or cap (as since 35.7).
   2. No per-IP caps, password backoff, unready-table close, or connection and game caps.
   3. Kept: the 30 s kick wait and the idle and game-length limits from before step 35 (not resource limits).
21. Engine `e69aea3` (`SnapshotInto`) is pushed; CI green (owner, 2026-12-24).
22. Saves (GR-92): keep the 30-day expiry; add an optional server-wide cap (owner, 2026-12-24).
   1. A setting `max_saves` (flag, `FOUR_SOULS_MAX_SAVES`, config key); 0, the default, means no cap.
   2. Over it, the oldest save not in use goes, as the per-token cap does.
   3. Off on the app's hosted server (answer 20).
23. Restart files keep no `godFrom` (GR-93, question 21): left as is (owner, 2026-12-24).
   1. After a restart the engine may have changed; the rollback window is worked out again.
24. Soft votes (GR-101): opening or cancelling a vote never restarts the response timer (owner, 2026-12-24).
   1. The vote keeps its own timeout.
25. Rejoin loop (GR-102): the seat that must answer keeps its deadline through a pause (owner, 2026-12-24).
   1. A rejoin does not reset it; a passed deadline answers at once.
   2. If another seat dropped, the waiting seat's time freezes during the pause.

## Open questions

1. **Owner:** order of work: safety first (35.2 to 35.7), or performance first?
2. **Owner:** downloadable records keep `Setup.Seed` (GR-01)? With a random seed it still reveals the deal.
3. **Owner:** on a dedicated server, claim saves by token only, and list only the caller's saves (GR-02, N-11)?
4. **Owner:** save retention, and do saves count against a cap (GR-34)?
5. **Owner:** a crash checkpoint every N steps or minutes (GR-27)? It costs disk writes.
6. **Owner:** per-IP limits behind Caddy: trust `X-Forwarded-For` from the proxy only (GR-04, GR-06, GR-07)?
7. **Owner:** a kick vote needs a minimum time away, or is an instant kick in 2 players intended (GR-11)?
8. **Owner:** public servers default to `-bots standard`, or a per-room think share (GR-08)?
9. **Owner:** auto-pass steps in records without a view, played back with the last view (GR-37, ADR 031)?
10. **Owner:** record flush every 5 s instead of 1 s (GR-39)? A crash then loses up to 5 s.
11. **Owner:** `GOMAXPROCS=1` and a higher `GOGC` in the container, after a back-to-back run (GR-36, GR-40)?
12. **Owner:** sign update archives (minisign or cosign), or accept the risk in ADR 029 (GR-56)?
13. **Owner:** closing the app during a hosted game asks first (GR-25)?
14. **Owner:** `Records.Delete` only inside the records folder (GR-61)?
15. **Owner:** arena fallback to match the server (GR-64)? Bot numbers in `values.json` may shift.
16. **Owner:** server goal: a release artifact (stage 1), a module (stage 2), or its own repo (stage 3)?
17. **Owner:** separate server version numbers, and how many protocol versions back a server supports?
18. **Owner:** the random-sequence test in `mise run test`, or only in a slow task (GR-75)?
19. **Owner:** commit fuzz corpora under `testdata/fuzz/`?
20. **Owner:** should the app's own hosted server also delete saves after 30 days (35.7)? Today only a dedicated server does.
21. **Owner:** keep `godFrom` in restart files (GR-93)? It adds a field to the restart file.

## Sub-steps

### [x] 35.1 Review

1. Goal: nine review angles; findings in this file.
2. Tasks:
   1. Run the reviewers read-only; collect their evidence.
   2. Merge duplicate findings; check the H findings in the code.
3. Done when:
   1. Every finding has an ID, a place and its evidence.
4. Done (2026-12-23).

### [x] 35.2 Seed and saved games (GR-01, GR-02, GR-23)

1. Goal: no player can learn the deal or take someone else's save.
2. Tasks:
   1. Game seeds from `crypto/rand`; `Config.Seed` and `test_seeds` stay for tests.
   2. Game ids unique across restarts; a save never overwrites another game.
   3. Dedicated server: claim by token only; list only the caller's saves (owner answer 1).
   4. The app's hosted server keeps the nickname fallback.
3. Done when:
   1. The probes for seed search, takeover and id clash are regression tests.
4. Done (2026-12-23).
   1. Seeds from `crypto/rand`; setup, seats and bots derive from the seed.
   2. Ids go on after the highest `g<n>` on disk; a clashing load is `started`.
   3. Token-only claims and per-client lists; `nameClaims` is `HostOnly`.
   4. A save keeps no table password; token-only claims cover it.

### [x] 35.3 Connection hygiene (GR-03, GR-04, GR-05, GR-09, GR-10, GR-13)

1. Goal: a socket costs little and cannot hold the server.
2. Tasks:
   1. Cap `Sets` length before any loop in `create` and `hello`.
   2. Hello deadline; read deadline renewed by pongs; pings pay the bucket.
   3. A global connection cap; per-IP caps wait for question 6 (owner answer 4).
   4. HTTP `IdleTimeout` and `MaxHeaderBytes`; an Origin allow-list.
   5. Refuse Cf characters in names.
3. Done when:
   1. Tests cover a silent socket, a fat hello, a ping flood and an idle HTTP socket.
4. Done (2026-12-23).
   1. `-max_conns` 1,000; hello deadline 10 s; read deadline 75 s, renewed by pongs.
   2. Origin allow-list; `null` is allowed, as WebKitGTK is not checked.
   3. Tests: `internal/server/conn_limits_test.go`.

### [x] 35.4 Hub and room handoff (GR-15, GR-16, GR-17, GR-19, GR-22)

1. Goal: hub and rooms never wait on each other; no ghost seats.
2. Tasks:
   1. `disconnect` forwards a leave to the client's room.
   2. No blocking send from one owner goroutine to the other.
   3. Clean up after the last-guard recover; clear `resyncAt` at a room's end.
   4. `/record` and LAN probes ask the hub with a timeout.
3. Done when:
   1. The leave-during-start and full-queues probes are regression tests.
4. Done (2026-12-23).
   1. Mailboxes each way; the hub passes a leave on (ADR 053).
   2. A room that died is cleaned up (ADR 048, Decision 4.6).
   3. `ask` with a timeout for `/record`, LAN and the other HTTP askers.

### [x] 35.5 Shutdown and crash safety (GR-24, GR-25, GR-27, GR-18, GR-20)

1. Goal: a stop or a crash keeps the games.
2. Tasks:
   1. Keep games first; a short sub-deadline for `http.Shutdown`.
   2. `Shutdown` and `Host.Stop` wait within their ctx; stop both hosted servers in parallel.
   3. Wait for bot thinkers; a second signal quits at once.
   4. An `atomicfile` package (temp, fsync, rename, dir fsync) with its own tests (from 35.6).
   5. Saves and restart files use it (from 35.6).
   6. Crash checkpoint: each running room writes its restart file about once a minute (owner answer 3).
3. Done when:
   1. A stalled HTTP request does not delay keeping the games.
   2. A killed server brings back its games from the last checkpoint.
4. Done (2026-12-23).
   1. `Shutdown` keeps the games at once; HTTP gets 2 s, then is cut.
   2. `Shutdown` and `Host.Stop` end with their ctx; quit stops both servers side by side.
   3. A room's end waits for its thinkers; a second signal quits.
   4. `internal/atomicfile`; saves and restart files use it.
   5. Crash checkpoint once a minute; `record.Mark` and `record.Cut` keep the record whole (GR-28 on this path).
   6. One checkpoint at 1,335 steps: 0.33 ms CPU, about 8 ms with fsyncs (M4).
   7. ADR 019 items 11 and 12; ADR 007 item 3.5; UC-28; wiki.

### [x] 35.6 Safe files and records (GR-26, GR-28, GR-29, GR-30, GR-31, GR-14)

1. Goal: no cut file loses a game or a record.
2. Tasks:
   1. Moved to 35.5: the `atomicfile` package.
   2. Moved to 35.5: saves and restart files use it; settings in 35.13.
   3. Bad restart files become `.lost` and their players get the notice.
   4. Stop the record before the restart write; `Stop` a failed writer.
   5. Keep the steps of a record cut mid-line; cap total steps and bytes on read.
   6. Pruning skips records of live and saved games.
3. Done when:
   1. Tests cover cut saves, cut restart files, an unwritable folder and Append after a kill.
4. Done (2026-12-23).
   1. Unreadable, unknown-kind and refused restart files become `.lost` once; tokens get the notice.
   2. A save that is not JSON becomes `.bad`; listed nowhere.
   3. Saves and restart files name a record only once its part is closed; `keep` stops it first.
   4. A write error stops the writer (`dropRecord`); a failed save write appends a `resume` part.
   5. Reader: a cut mid-line keeps the steps before; caps 2,000,000 lines and 1 GiB.
   6. Pruning keeps records of listed games, saves and restart files.
   7. A clock jump in the downtime may still end a game early: no simple fix (ADR 019, item 13.7).
   8. ADR 007 items 3.6, 3.7, 4.5, 6; ADR 019 item 13; UC-09, UC-28; wiki Server.

### [x] 35.7 Lobby cost (GR-34, GR-35)

1. Goal: lobby work does not grow with the saves folder or the client count.
2. Tasks:
   1. An in-memory save index, changed on save, load and delete.
   2. Save retention or a cap (question 4).
   3. Encode the games list and presence once; coalesce lobby broadcasts.
   4. `/status` from a snapshot.
3. Done when:
   1. A benchmark of `list()` with 200 saves, before and after.
4. Done (2026-12-23).
   1. Save index in the hub (`save_index.go`); a list reads no file.
   2. `-save_days` 30 (0 keeps); 10 saves per token, oldest first; dedicated server only.
   3. A shared save counts for each token and goes for all; a save in use stays.
   4. Lobby lists at most every 250 ms, last state after the gap; one encode per distinct list.
   5. Presence encoded once per relay; `/status` from the hub's snapshot.
   6. `list()`, 200 saves (M4, `GOMAXPROCS=1`): 16.9–20.6 ms, 13.5 MB → 25 µs, 77 KB.
   7. One lobby list, 100 tables to 300 clients: 11.2–15.0 ms, 17.9 MB → 49 µs, 103 KB.
   8. The app's host: 8.7–9.2 ms, 5.0 MB → 40 µs, 60 KB.
   9. ADR 018 items 19 to 21; UC-09; wiki Server, Dedicated-server-on-a-VPS.

### [x] 35.8 Abuse limits (GR-06, GR-07, GR-08, GR-11, GR-12, GR-21)

1. Goal: one player cannot lock others out or take the CPU.
2. Tasks:
   1. Password failure backoff per table and per IP.
   2. Per-IP table cap; close an unready table after N minutes.
   3. Hard-bot think time shared fairly between rooms (owner answer 7).
   4. Kick vote only after 30 s away (owner answer 6).
   5. LAN answers only private sources, at a rate limit; backoff on read errors.
   6. `behind_proxy` and per-IP connection caps (owner answer 4).
3. Done when:
   1. Each limit has a test; new limits get a use case and ADR 018 items.
4. Done (2026-12-23).
   1. `-behind_proxy` (compose on): last `X-Forwarded-For` entry from a private peer only.
   2. `-ip_conns` 32, `-ip_tables` 3, `-table_minutes` 30 (the app's host 0).
   3. Passwords: 5 free, then 5 s, from 20 a minute; per address and per table.
   4. Kick vote after 30 s away; hard thinkers take turns by room (`thinkShare`).
   5. LAN: LAN sources only, 10 answers a second, read-error backoff.
   6. ADR 018 items 11 to 17, ADR 009 item 9, ADR 033 17.2.4; UC-04, UC-07, UC-57; wiki.

### [x] 35.9 Container CPU and GC (GR-36, GR-40, GR-50)

1. Goal: the container runs at its CPU limit without quota stalls.
2. Tasks:
   1. `GOMAXPROCS` and `GOGC` in the Dockerfile and compose (question 11).
   2. Rerun the 34.18 container load test, back to back.
   3. Fix the Dockerfile comments and the VPS wiki line.
3. Done when:
   1. `Load-test.md` lists both runs; ADR 018 matches.
4. Done (2026-12-24).
   1. 14 runs back to back: 20 standard + 3 hard tables at once, 1 CPU, 1 GB, 5 min each.
   2. `GOMAXPROCS=1`: throttling gone (59 → 0 s), pauses 32 → 0.1 ms.
   3. But median response 0.6 → 5–10 ms; p99 no better.
   4. Cause: a thinking hard bot fills the one P; Go polls the network every 10 ms.
   5. So `GOMAXPROCS` stays Go's own (2); compose has an empty override.
   6. `GOGC` 200 / 400 / 800: GC 8 / 4 / 2% CPU; peak RSS 61 / 92–105 / 154–319 MB.
   7. Picked `GOGC=400` in the Dockerfile, compose, `.env.example`, systemd.
   8. Stale Dockerfile and wiki lines fixed (94 MB garbage, 4 MB rooms, "CPU needs nothing").
   9. ADR 018 items 7.1 and 22; wiki Load-test, Dedicated-server-on-a-VPS, Server-in-Docker.
   10. The server does not set `GOMAXPROCS` itself: the test showed it would hurt.
   11. Left: the 10 ms network wait also hits a 1-vCPU VPS (GR-99 candidate).

### [x] 35.10 Record writer CPU (GR-37, GR-38, GR-39, GR-51)

1. Goal: a record costs less than the room it records.
2. Tasks:
   1. Write the step line by hand; same bytes as today, tested.
   2. Flush on time or size; a smaller priming window (question 10).
   3. Auto-pass views only if the owner agrees (question 9).
   4. A benchmark of `Writer.Step` plus flush on real lines.
3. Done when:
   1. The per-intent probe shows the cost before and after.
4. Done (2026-12-23).
   1. Step line by hand (`appendStep`, `canonical`): the encoder's bytes or the encoder itself.
   2. Tested on every step of a real game, escaping cases and `FuzzStepLine` (9.3M runs).
   3. Flush every 5 s or at 64 KB waiting; primer 16 KB (files +0.7% busy, +4.5% slow).
   4. Auto-pass steps keep their view (owner answer 8.1).
   5. `BenchmarkWriterStep` at 5 steps a second: 22.7 → 10.9 µs a step (M4, `-cpu 1`).
   6. The 35.1 probe runs at full speed, so old flushed once a game: about even, 46 KB less garbage an intent.
   7. `Step` still waits on a full queue: 2.4 ms at the 99.9th percentile in a burst.
   8. ADR 007 items 3.1, 3.4, 3.8, 3.9; wiki Server. Load test not rerun.

### [x] 35.11 Broadcast and bot cost (GR-41, GR-42, GR-43, GR-44, GR-45, GR-40)

1. Goal: less work and garbage per action.
2. Tasks:
   1. Encode the spectator update once.
   2. Hand-write `StackItem`, `Counters`, `Stats`, `Abilities`; keep the golden tests.
   3. Fix the dropped benchmark metric.
   4. A reusable playout game: an engine API, two repos (CLAUDE.md 5.27).
3. Done when:
   1. Benchmarks before and after, back to back.
4. Done (2026-12-24).
   1. Spectators share one encoded update and one setup (`updateMsg`, `setupMsg`); seats never share.
   2. Hand-written: messages, stack items, counters, stats, stat sources, aims, blocks, id lists.
   3. Found and fixed 19.311: `random_attack` and `waiting.players` were never sent.
   4. Tests: `TestFullUpdateSetsEveryField` (reflection), `FuzzAppendUpdate` (1.9M runs), `TestSpectatorsShareOneUpdate`.
   5. `BenchmarkEncodeRealUpdate` reports `bytes/update` (3,244); 5.9 → 2.8 µs, 7.4 → 6.0 KB, 29 → 10 allocs.
   6. Intent probe (M4, `-cpu 1`): 73 → 59 µs; with 4 spectators 97.5 → 63 µs, 123 → 85 KB.
   7. Engine `Game.SnapshotInto(dst)`: engine commit `e69aea3` on local engine `main`, not pushed, no bump.
   8. Engine copy: 12.5 µs, 91 KB → 6.7 µs, 9.3 KB (`BenchmarkSnapshotInto`).
   9. Bot probe (scratch overlay, new engine): playout 273 → 188 KB; hard move 51.9 → 40.7 MB; standard 1.10 → 0.64 MB.
   10. After the owner pushes the engine: bump the submodule, then the plan in wiki Bots (Hard, "Planned").
   11. GR-45 left: a 3.2 KB frame copy is 29 ns, a bare write 280 ns.
   12. ADR 006 item 5.17; wiki Server (Broadcast cost), Bots; engine wiki Rules-engine, Fuzzing, Benchmarks.

### [x] 35.12 Room memory (GR-46, GR-47, GR-48, GR-49, GR-51)

1. Goal: a room holds only what it can still use.
2. Tasks:
   1. Load card data once per process; close the `os.Root`.
   2. Drop `kept` after resume; free history and bot memory when a game is over.
   3. Cap God rollback depth, if the owner agrees.
   4. No gorilla write buffer; a smaller send queue.
3. Done when:
   1. The heap probes show the drop.
4. Done (2026-12-23).
   1. Card text read once per process, from the data alone: no `os.Root`; none without records.
   2. A resumed or loaded room drops its restart file or save.
   3. A finished game drops its rollback history, checkpoints and bot memory.
   4. Godmode reaches the last 2,000 live steps; older ones drop at a checkpoint.
   5. No gorilla write buffer per socket; send queue 160 (142 messages in 10 s measured).
   6. Heap (M4): God 3,100 steps 699 → 547 KB; finished 667 → 182 KB; idle socket 34.1 → 26.8 KB.
   7. ADR 020 item 14, ADR 019 item 14; UC-30; wiki Server; Dockerfile room size.

### [x] 35.13 Settings (GR-52, GR-53, GR-62)

1. Goal: settings survive parallel saves, bad fields and downgrades.
2. Tasks:
   1. A lock in `Prefs`; `atomicfile` from 35.5.
   2. Keep fields that decoded; copy a broken file to `.bad`.
   3. Keep unknown keys on save.
3. Done when:
   1. Tests for parallel saves, a wrong-typed field and an unknown key.
4. Done (2026-12-23):
   1. One lock in `internal/settings` for every `Save`; the file goes through `atomicfile`.
   2. A wrong-typed field reads as its default; the rest is kept.
   3. A file that is not a JSON object is copied to `settings.json.bad` on the next save.
   4. Unknown top-level keys are kept on save; the retired `theme` is still dropped.
   5. Tests: `TestParallelSaves`, `TestWrongTypeKeepsTheRest`, `TestBrokenFileKeptAsBad`, `TestUnknownKeyKept`, `TestParallelSaveSettings`.

### [x] 35.14 Updater (GR-54, GR-55, GR-56, GR-57, GR-58)

1. Goal: an update cannot hang, half-install or escape its folder.
2. Tasks:
   1. Idle-read timeout and a Cancel binding; `Check` does not wait for `Download`.
   2. Work folder next to the install; keep `-old` until the next start; clean old folders.
   3. Case-insensitive link check.
   4. Signatures, or the risk written in ADR 029 (question 12).
3. Done when:
   1. Tests for a stalled body, a failed second `mv` and the case-insensitive link.
4. Done (2026-12-23).
   1. No bytes for 30 s: `ErrStalled`; binding `Cancel`: `ErrCanceled`; `Check` answers during a download.
   2. Work folder `.FourSouls-update-*` next to the install; temp only when not writable.
   3. Helper keeps `-old`, restores on a failed second move, removes its work folder.
   4. The app removes `-old` and day-old work folders at start.
   5. Links: case-folded walk, then each link resolved on disk.
   6. No signing (owner answer 12): ADR 029 risk 5, idea B-10.
   7. No Cancel button yet; the binding only.
   8. ADR 029 item 13; UC-43; wiki Client (Update).

### [x] 35.15 App errors and records (GR-59, GR-60, GR-61)

1. Goal: the player sees translated errors and no hung call.
2. Tasks:
   1. `error.host_port_busy`, a disk-error key, deduped sets in `DeckRatios`.
   2. A recover helper for bindings that call the engine or server.
   3. `Records.Delete` inside the folder (question 14); a `Close` binding; a cached list.
   4. Closing the app while it hosts other players asks first (owner answer 13, GR-25).
3. Done when:
   1. `mise run i18n` passes with the new keys.
   2. `mise run frontend && mise run e2e` pass (a frontend change).
4. Done (2026-12-23):
   1. `msgerr.Disk` (`error.disk`) for records, prefs and host file errors; `error.host_port_busy` with the port.
   2. `DeckRatios` counts a set code once; no engine English.
   3. `msgerr.Recover` (`error.app_internal`, log with stack) in every `Host` and `Setup` method, `Records` List, Open, Step, Delete, Export, SaveRecord, and `Assets.Cards`.
   4. `Records.Delete` only right in the records folder, through `os.Root` (`error.record_outside`).
   5. `Records.Close(handle)` from `leaveReplay`; `List` keeps entries by name, size and time.
   6. Close-confirm: `OnBeforeClose` asks `Host.OthersPlaying`; event `app:close-ask`; `CloseAskOverlay` (layer `close-ask`).
   7. `updater.CleanLeftovers` moved to `OnDomReady` (coordinator, after 35.14): a version that fails before its window keeps `-old`.
   8. UC-62; UC-03, UC-43, UC-44, UC-45; ADR 029 item 14, ADR 030 items 5 and 6; wiki Client, Layers.
   9. A late `Close` leaves a newer opening open (handle from `Open`); e2e layers case for `close-ask`.

### [x] 35.16 Server packages (GR-63, GR-65, GR-66, GR-32, GR-70, GR-71)

1. Goal: `internal/server` splits into parts that each do one job, with their own tests.
2. Tasks:
   1. `history`, `store`, `config`, `wsconn`, `helppage` (table in section G).
   2. A `botSeats` sub-struct in `Room`.
   3. `run` closures instead of the 8-kind `request`.
   4. One `roomConfig`; strict config keys; a test that every flag has a case.
   5. Test seams on `Hub` or `Config`, not package variables.
3. Done when:
   1. `Room` loses its rollback and bot fields; each new package has direct tests.
4. 35.16a done (2026-12-24): `history`, `store`, `wsconn`, `helppage` under `internal/server/`.
   1. No behavior, wire or file byte change; ADR 003 item 3.5.
   2. `history`: `Room.hist` replaces 7 rollback fields; `Room` 78 → 72 fields.
   3. `rollback.go` 729 → 342 lines: the Soft vote and the room glue stay.
   4. `store`: save and restart formats, `.bad`, `.lost`, `LastGameN`; the save index stays.
   5. `wsconn`: `Serve(ws, Options, connect)`, `Conn`, `Peer`; `ws.go` 409 → 169 lines.
   6. `helppage`: `Handler(name, port)`; `help/` moved with it.
   7. Moved tests: checkpoints and Soft barriers to `history`; frames, bucket, loopback to `wsconn`.
   8. New direct tests in each package, incl. pong, hello and read deadlines (GR-74).
   9. Left for 35.16b: config, `roomConfig`, `request`, `botSeats`.
   10. Left for 35.16b: the package vars of `ws.go` now reach `wsconn` only in `serveWS`.
   11. `TestHostOnlyCreates` set `hostOnly` after `Run`: a race with `indexSaves` (35.7); now before.
5. 35.16b done (2026-12-24): `config`, `roomConfig`, `run` closures, `botSeats`, hub seams.
   1. `internal/server/config`: `Config`, `Default`, `Load`, `Check`, `Parse`, `Bind(fs)`, `SetFromEnv`.
   2. One table binds each flag to its field; names, ENV, keys and defaults unchanged.
   3. `server.Config` is an alias; `DefaultConfig`, `LoadConfig`, `Bots*` re-exported.
   4. GR-32: the file refuses an unknown key (`json: unknown field "…"`); ADR 018 item 23.
   5. GR-71: `Config.App` holds TestSeeds, Tutorials, Discovery, HostOnly, KeepGames, HelpPage.
   6. `seed` stays file-only, as before: no flag added.
   7. GR-66: `Start` parses once (`Config.Parse`); `Hub.configure`; `Hub.rc` copied into `Room.rc`.
   8. GR-65: `request` and `hubRequest` are a client message or a `run` closure.
   9. `Room.handle` complexity 23 → 16; `Hub.handle` 16 → 14; `parseAll` 32 → 4.
   10. GR-63: `Room.bots` (`botSeats`); `Room` 72 → 51 fields, `Hub` 52 → 40.
   11. GR-70: `Hub.conn`, `Hub.trialGame`, `Hub.resumeGame`; `start(ctx, cfg, tune)` for tests.
   12. 212 of 244 server tests run in parallel: 59.6 s → 28.3 s (`-parallel 1` vs default).
   13. Serial: tests that capture the log, set ENV, time, count goroutines or swap `upgrader`.
   14. `httpIdle` and `httpHeaders` stay package vars: two serial tests set them.
   15. Tests: `config` (keys ↔ flags ↔ ENV, unknown keys, Check, Parse).
   16. Changed: `TestParseTestSeeds`, `TestParseTestTutorials` now expect the key refused.
6. Done (2026-12-24): `history`, `store`, `wsconn`, `helppage`, `config` packages; `Room` 78 → 51 fields.

### [x] 35.17 Cleanups (GR-64, GR-67, GR-68, GR-69, GR-72, GR-33)

1. Goal: one copy of each helper; no dead code.
2. Tasks:
   1. One `Forced` and one team-seat helper for arena and server (question 15).
   2. `c.failErr`, one panic logger, one list encoder, one `stop`, one version parser.
   3. Explicit package lists instead of `./...` in `mise.toml`.
   4. Remove dead code; `cardgen -report` follows `-out`.
   5. Compose log rotation; exit when `Serve` fails.
3. Done when:
   1. `deadcode` shows no new hits.
4. Done (2026-12-24):
   1. GR-64: `bot.Forced` and `bot.Fallbacks`; the server and the arena use them.
   2. The arena's fallback is the server's: pass, end turn, owed attack, then each allowed intent.
   3. `protocol.TeamOrder` and `TeamsOf` seat both; `Memory.ObserveGame` feeds both memories.
   4. No refused intent in a short arena run: the fallback did not run, so bot numbers stay.
   5. GR-67: `Client.failErr` and `errMsg` replace 23 copies; one `panicLog` for room, hub and bots.
   6. One generic `appendList` replaces four list encoders; same bytes (golden tests).
   7. `encode_view.go` now holds `appendView` and `ViewJSON`; `encode_update.go` the update.
   8. `Host.stop(slot)` for Stop and StopTutorial.
   9. `version.Parse` and `Semver.Compare` for `internal/update` and `cmd/relnotes`.
   10. update still takes a v and any suffix; relnotes still refuses v, `+build` and an empty `-`.
   11. GR-68: `packages` and `root_packages` in `mise.toml` name the root folders.
   12. build, test, vet, lint and update-deps no longer take `frontend/node_modules`.
   13. GR-69: gone: `bot.Score` (now a test helper), `Audio.Plays`, `cmd/server` `parse` (test helper), `choice.at`, `server.LoadConfig`.
   14. deadcode now: `assets.FS`, `externalDir` (test-only, not in GR-69; left), and the wasm-only website.
   15. GR-72: `cardgen -report-file`; default `pkg/rules_engine/docs/card-status.md`.
   16. GR-33: compose logs: `json-file`, 3 × 10 MB, both services.
   17. A `Serve` end but Shutdown is logged and sent to `Server.Failed`.
   18. `cmd/server` then keeps the games and exits non-zero; ADR 018 item 24.
   19. Tests: `TestForced`, `TestParse`, `TestCompare`, `TestReportFile`, `TestServeFailureReported`, `TestShutdownSendsNoFailure`, `TestWaitServeFailure`; relnotes refusals.

### [x] 35.18 Fuzz and sequence tests (GR-73, GR-74, GR-75, GR-76, GR-77, GR-78)

1. Goal: the parsers and the room flow are fuzzed and randomly driven.
2. Tasks:
   1. Fuzz targets: protocol decode, encoder vs `encoding/json`, `record.Read`, `unpack`, settings, LAN packets.
   2. The random hub and room sequence test, with Soft votes, resumed loads, restarts and a seat invariant.
   3. Tests for `Config.Check`, `LoadConfig`, `askHub` 503s, pong; `linuxOptions`, `installDest`.
   4. Parallel server tests where safe; `cmd/server_load` tests in parallel; host tests on port 0.
   5. Wire fuzzing into `mise run fuzz` or a game-repo task.
   6. `pkg/record` `TestWriterHeap` fails under load: 136,793 B against 131,072 B, twice with parallel agents (2026-12-23); passes alone.
3. Done when:
   1. Each target ran 60 s with no crasher; timings in `runs.tsv`.
4. Done (2026-12-24):
   1. 15 new fuzz targets; with `FuzzAppendUpdate` and `FuzzStepLine`, 17 in `mise run fuzz-game` (`FUZZTIME`, 60 s).
   2. Protocol decode, names; record read, written records, cut copies; saves, restart files; settings; LAN; update; website; bot values.
   3. 60 s each (M4, 17m44s): 21 k (`FuzzUnpack`) to 9.0 M (`FuzzAnswer`) runs; no crasher.
   4. A seed found 19.312: `DropFormat` left a joiner `CleanName` refuses; fixed.
   5. `TestSequences` (`FOUR_SOULS_SEQUENCES=1`): only in `mise run sims`, with `-race`; `SEQ_ITERS` 300.
   6. It adds Soft votes, save and load, hub restarts, seat takeovers and a seat check.
   7. It found 19.313 (a client at a table and in a game) and 19.314 (a stopped hub's queue).
   8. 400 sequences with `-race`, 5m29s: 116 restarts, 294 loaded tables, 157 Soft vote updates; no failure.
   9. GR-74, GR-76: `askHub` 503s, `explain`, `wait_turn`, `linuxOptions`, `installDest`.
   10. GR-77: `cmd/server_load` 112 → 49 s (parallel); host tests on a free port, none skips.
   11. `TestWriterHeap`: pooled compressors grew under load; two collections empty the pool, least of 3 samples.
   12. GR-78: `TestBriefTrustsTheEncoder`; wiki Server.
   13. Production: `Hub.handle`, `ask`, `Room.send`, `DropFormat`; ADR 053 items 7.3, 8.
   14. Wiki Fuzz-and-sequence-tests (new), Developer-setup, Repo-layout, Test-timings, Server.

### [x] 35.19 Server release artifact (GR-83, GR-87)

1. Goal: operators get the dedicated server without the app (stage 1).
2. Tasks:
   1. A `-version` flag; CI checks the stamped version.
   2. A multi-arch image on GHCR from the release workflow.
   3. A server `NOTICE` with only what the server links.
3. Done when:
   1. A tagged release publishes the image; the wiki shows how to run it.
4. Done (2026-12-23):
   1. `-version` prints `app X, rules engine Y`, exits 0; `FOUR_SOULS_VERSION` is ignored.
   2. `release/server.sh` runs the universal binary: a broken `-X` stamp fails CI and release.
   3. `server-image.yml`: on a published release, the release's Linux archives into GHCR.
   4. One `deploy/docker/Dockerfile`: CI replaces its download stage (`--build-context`).
   5. amd64 and arm64 pushed by digest, one tag; `:latest` only for a full release.
   6. Not at the tag: a draft never gets an image (ADR 018 item 18).
   7. `release/SERVER-NOTICE` ships as the server's `NOTICE`, also in the image.
   8. Tests: `TestVersionFlag`, `TestVersionEnvIgnored`, `TestServerNoticeListsEveryModule`.
   9. Workflow checked with actionlint and a local registry push; not run on GitHub.
   10. Owner: make the GHCR package public after its first push.
   11. UC-02 1g, 1h; wiki Server-in-Docker, Compose, Releases, VPS options.

### [x] 35.20 Server module (GR-81, GR-82, GR-84, GR-85, GR-86, GR-88)

1. Goal: the server is its own Go module in this repo (stage 2), if the owner wants it (question 16).
2. Tasks:
   1. An ADR first; ADR 003 §3.1 superseded in part.
   2. `Config.App` and `Config.Engine` instead of globals; the card loader into `pkg/card_db`.
   3. Move to `pkg/server` as the prototype did; depguard, mise, e2e and docs paths.
   4. A test that every depguard glob matches a file.
3. Done when:
   1. `go build`, `vet` and tests pass in both modules, with and without the images.
4. ADR 054 written (2026-12-24, main conversation, CLAUDE.md 5.21.2); Proposed until the move lands.
5. Done (2026-12-24): module `github.com/FourSoulsRepo/server` in `pkg/server`; ADR 054 Accepted.
   1. `git mv`, so history follows; `go.work` and the app's `go.mod` (require, replace) join it.
   2. Root: `internal/server` → `pkg/server` (package `server`).
   3. Public: `protocol`, `lan`, `legal`, `version`, `tracing`, `atomicfile` from `internal/`.
   4. `atomicfile` is public: the app's settings use it; ADR 054 item 2.3 added.
   5. `pkg/server/internal/`: `config`, `history`, `store`, `wsconn`, `helppage` (from `internal/server/`).
   6. `pkg/server/internal/`: `bot`, `world`, `tutorial`, `arena` (from `internal/`).
   7. `pkg/server/cmd/`: `server`, `bot_arena`, `bot_values`, `server_load` (from `cmd/`).
   8. Its go.mod needs only `gorilla/websocket` beyond engine, card_db and record.
   9. GR-84: the server reads only `version` and `legal`, now its own packages.
   10. Stamp: `-X github.com/FourSoulsRepo/server/version.App`, app and server alike.
   11. GR-85: `carddb.Locate(devDir)` and `carddb.EnvCardsDir` replace the loader in `internal/assets`.
   12. The app passes `pkg/card_db` as `devDir`; `bindings/host` gives the server `Config.App.Cards`.
   13. A dedicated server calls `Locate("")`: embedded, `FOUR_SOULS_CARDS` or `cards/`; else records carry no card text, logged.
   14. The e2e servers (`playwright.config.ts`, `restart.spec.ts`) set `FOUR_SOULS_CARDS`.
   15. Tests reading `frontend/`, `release/` or the engine's testdata skip when the file is missing (ADR 054 item 7).
   16. GR-82: depguard globs keyed on `pkg/server/...`; `TestDepguardGlobs` and `TestGlobRegexp` (root).
   17. `bot-honest` denies `github.com/FourSoulsRepo/server$` (root only) and `server/internal/world`.
   18. GR-86 paths: `mise.toml` (`modules`, `packages`, sims, fuzz-game, bots, bot-values, `-X` in app and site).
   19. GR-86 paths: `release/server.sh` (build path, `-X`), `release/SERVER-NOTICE` (module row, test path).
   20. GR-86 paths: `e2e/playwright.config.ts`, `e2e/tests/restart.spec.ts`, `e2e/tests/games.spec.ts` (comment).
   21. GR-86 paths: `frontend/src/protocol.test.ts` (golden file); comments in `protocol.ts`, `fakeBridge.ts`, `tutorials.ts`, `site/engine.ts`.
   22. GR-86 paths: `cmd/bot_values -out` default `pkg/server/internal/bot/values.json`.
   23. Its `note` now names `pkg/server/cmd/bot_values`; `values.json` keeps the old note until the next measurement.
   24. Docs: ADR 003 item 3.1 superseded in part; ADR 004, 018, 047 and others: path drift in place.
   25. Docs: wiki Repo-layout (new tree, module notes), Build-modes, Server, Linters, Bots, Fuzz, Load-test, Test-timings and more; use cases' Module lines.
   26. `.github/` and `deploy/` needed no change: they run mise tasks and `release/server.sh`.
   27. `GOWORK=off go build` and `go test -short` pass in `pkg/server` alone.
   28. `go mod tidy` there fails without the private images, as the app's does (CLAUDE.md 4.20).
   29. GR-88 (card data hash in the handshake) waits for stage 3 (35.21).
   30. Owner: `CLAUDE.md` items 3.6, 3.7, 3.8, 3.18 and 4.27 still name the old layout.

### [ ] 35.21 Server repo (GR-79, GR-80)

1. Goal: parked; the server in its own repo as a submodule (stage 3).
2. Tasks:
   1. Fetchable module paths for card_db data and record.
   2. The frontend contract tests read the protocol from the submodule path.
   3. Server CI; protocol version range and card-data hash (GR-88).
3. Done when:
   1. Only after the owner chooses stage 3.

### [x] 35.22 Follow-ups (GR-89 to GR-102)

1. Goal: the small open points the fix agents found.
2. Tasks:
   1. GR-89: cheap messages that cause broadcasts pay more, or coalesce per room.
   2. GR-90: one load error for "not yours" and "no such save" on a dedicated server.
   3. GR-91: document or detect the direct-port case; maybe refuse `X-Forwarded-For` when 4774 is published.
   4. GR-92: an optional global save cap (owner answer 22).
   5. GR-93: closed; restart files keep no `godFrom` (owner answer 23).
   6. GR-95 to GR-97: translated errors; a Cancel button; a PowerShell run in CI on Windows.
   7. GR-98: the app and website builds check their version stamp.
   8. GR-99: a hard bot lets the scheduler reach netpoll (e.g. a 1 µs park instead of `Gosched`); measure with `GOMAXPROCS=1`.
   9. GR-100: if the presence test fails again, find why a cleared hover can lag over 5 s under load.
   10. Owner answer 20: the app's hosted server turns off every step 35 limit (`bindings/host`).
   11. Owner answer 21: bump the engine to `e69aea3`; bots use `SnapshotInto` (plan in 35.11 Done).
   12. Owner answer 22: an optional `max_saves` setting (GR-92).
   13. Owner answer 23: GR-93 closed, not a fix.
   14. Owner answer 24: a Soft vote's open and cancel leave the response timer alone (GR-101).
   15. Owner answer 25: the answering seat's deadline runs through its own drop (GR-102).
3. Done when:
   1. Each item is fixed or parked with a reason.
4. 35.22b done (2026-12-24): tasks 6 and 7 (GR-95 to GR-98).
   1. GR-95: `msgerr.Logged(m, err)` gives a network or OS error a line; the cause goes to the log.
   2. `SaveRecord`: `error.record_link`, `record_download`, `record_too_large`.
   3. `Records.Step`: `error.record_not_open`, `error.record_no_step`.
   4. Host start: `error.host_port_denied` (EACCES, WSAEACCES), `host_address` (EADDRNOTAVAIL), else `host_start`.
   5. `error.deck_ratios` is a fixed line now; the engine's English goes to the log.
   6. Also found: the LAN search (`error.lan_search`) and `Assets.Cards` (`error.card_files`).
   7. Left raw: `Host.Stop`, `Join.CheckSeat`, `Join.ServerStatus`; the client never shows them.
   8. GR-96: **Cancel** on the Update screen while a download runs; no releases link after it.
   9. Bridge `cancelUpdate`, fake `Updater.Cancel`, `canceledByPlayer` (Vitest), e2e case in `update.spec.ts`.
   10. GR-97: `internal/update/apply_windows_test.go` runs the PowerShell helper on a fake install.
   11. A swap, and a restore while a handle holds the payload; CI job `update-helper-windows`.
   12. Checked with actionlint; not run here (no Windows): the first CI run is its first run.
   13. GR-98: `scripts/check-stamp.sh` links `cmd/stampcheck` with the build's `-X`; `app` and `site` run it first.
   14. It checks the symbol path (what broke in 35.20), not the built file: Go's build info holds the flag text.
   15. Tests: `TestLogged`, `TestStartErrors`, `TestSaveRecordDownloadErrors`, `TestRatioError`, `TestCardsError`, `TestCheckStamp`, `TestStampTasks`.
   16. Docs: ADR 029 item 14, ADR 030 item 6; UC-03, UC-08, UC-17, UC-43, UC-45; wiki Client, Releases, Repo-layout.
5. 35.22a done (2026-12-24): tasks 1, 2, 3, 4, 8, 9 and 12 (GR-89 to GR-92, GR-99, GR-100).
   1. GR-89: `wait_turn` updates only its sender unless it passes now; no timer restart.
   2. Also found: a waiting player's `wait_turn` restarted the response timer, so it could hold a game.
   3. Votes, rollback ballots, picks (room) and ready, bot, swap (table): at most one broadcast per 0.25 s (`pacer`).
   4. The newest state goes at the gap end; a real step goes at once and cancels a waiting one.
   5. Checked: intent, resync (EV-71), explain, presence (sampled), ban (one a turn), save, end, lobby (35.7).
   6. Left: a Soft rollback opener may open and cancel votes; each restarts the response timer.
   7. GR-90: on a dedicated server a save with no seat of the caller's answers `no_save`, "no such save".
   8. It comes before the engine, sets and bots checks; a missing file no longer names the folder.
   9. A stranger's join of a loaded table answers `no_game`, as a missing table; the app's host is unchanged.
   10. GR-91: the default gateways (`/proc/net/route`) are never trusted with `X-Forwarded-For`; no new setting.
   11. Docker's port proxy brings published-port players from the gateway; Caddy never comes from it.
   12. Such players share the gateway's address for per-IP caps; the gateway is logged at start.
   13. GR-92: `max_saves` (flag, `FOUR_SOULS_MAX_SAVES`, key), 0 by default; oldest unused save goes; off on the app's host.
   14. GR-99, measured first (1 CPU container, one hard bot, a ping every 2 ms, 3 runs back to back).
   15. `GOMAXPROCS=1`, `Gosched`: reply p50 10.8 ms, p99 22.2 ms, 3,100 playouts/s.
   16. A 1 µs park every playout: p50 0.37 ms, but half the playouts; every 1 ms: p50 1.5 ms, 10% fewer.
   17. Kept: every 2 ms, only with one P: p50 3.1 ms, p99 18.7 ms, about 2% fewer playouts.
   18. Two Ps: the code is unchanged (`Gosched`); the probe showed p50 9 µs either way.
   19. GR-100: real cause in the client, `PresenceSender`.
   20. A renewal that waited for the gap kept its "renew" flag; a cleared hover then joined that wait.
   21. A renewal skips an empty presence, so the clear never went; the mark stayed until it went stale (5 s).
   22. Fix: `PresencePacer` in `presence.ts`; the wait is a renewal only if every call that met it was.
   23. Server side checked: `sampler` keeps the newest one, with no such flag.
   24. Tests: `TestWaitTurnFloodStaysWithSender`, `TestVoteFloodIsPaced`, `TestReadyFloodIsPaced`, `TestPickFloodIsPaced`.
   25. Tests: `TestLoadChecks`, `TestSaveTakeoverRefused`, `TestClientIP`, `TestParseGateways`, `TestSaveCapTotal`, `TestParseMaxSaves`.
   26. Tests: `PresencePacer` (Vitest); the cleared-hover case fails on the old logic.
   27. Docs: ADR 018 items 11.9, 19.9, 25, 26; ADR 033 item 9.9.3; UC-09; wiki VPS, Compose, Bots; compose, `.env.example`.
6. 35.22d done (2026-12-24): task 14 (GR-101, owner answer 24).
   1. Opening a Soft vote no longer stops the response timer; ending one with no rollback re-arms the old deadline.
   2. The game still waits during the vote; a deadline that passed answers when the vote ends.
   3. Only a step starts a fresh timer: a passed vote (`rollBackTo`) or a pass the vote held back.
   4. Code: `Room.resumeTimer`, `Room.keepDeadline` (set by `tellEnd`), `after` restarts only after a step.
   5. Checked, every client action that restarts the timer:
   6. `intent`, a bot's move, `wait_turn` that passes now, a kick: each is a step.
   7. A passed Soft vote and a Godmode rollback: a step (Godmode trusts the table, ADR 020 item 6).
   8. Ballots, cancel, the vote's timeout, a failed rollback: no step, so the deadline stays.
   9. `explain`, `presence`, `resync`, `save`, `end`, `ban`, `pick`: never touch it.
   10. Also found, left for the owner: a waiting player's drop and rejoin restarts the timer.
   11. The drop pauses the game (timer stopped); `resume` then gives a full new one.
   12. So drop and rejoin in a loop holds the game; the 30 s kick wait counts one absence only.
   13. Not fixed: the same rule would spend another player's time while someone else is away.
   14. Tests: `TestSoftVoteLoopKeepsDeadline`; `TestSoftVoteTimeout` and `openVote` check the kept deadline.
   15. The loop test fails on the old code (deadline 0 in the vote, moved by a cancel).
   16. Docs: ADR 020 item 5.20; UC-31 4g; wiki Server (Rollback).
7. 35.22e done (2026-12-24): task 15 (GR-102, owner answer 25).
   1. One room deadline; each answering seat has its own clock on top (`pauseclock.go`).
   2. Its clock stops while paused and it is connected; it runs while it is away.
   3. `syncClocks` on every drop, rejoin and kick; the stopped time goes to `clockExtra`.
   4. A drop stops the timer but keeps the deadline (`stopTimer`).
   5. `resume` and a kick keep the deadline (`keepDeadline`); with no step `resumeTimer` arms the earliest seat deadline.
   6. A deadline that passed while away answers at once; a step starts a fresh timer.
   7. Several answering seats (20.22): `timeUp` answers only those whose own deadline passed.
   8. `update` shows a seat that must answer its own deadline, others the next one; none while paused.
   9. A kicked seat that must answer is answered at once, as before (a step).
   10. Tests: `TestRejoinLoopKeepsDeadline`, `TestOtherDropFreezesClock`, `TestClocksPerSeat`.
   11. The first two fail on the old `resume` (full new timer at each rejoin).
   12. Docs: ADR 006 item 8.43; UC-07 2i; wiki Server (Flow item 5).
8. 35.22c done (2026-12-24): tasks 10 and 11 (owner answers 20 and 21).
   1. Task 10: `Config.App.NoLimits`; `bindings/host` sets it for the hosted and the tutorial server.
   2. `config.LimitsOff` zeroes `max_games`, `max_conns`, `ip_conns`, `ip_tables`, `table_minutes`, `save_days`, `max_saves`; `behind_proxy` off.
   3. The hub skips the password backoff and the 10 saves per token (`Hub.noLimits`).
   4. Kept: kick wait, idle limits, bots, message pacing, hello wait, HTTP limits, LAN answer rules.
   5. Tests: `TestAppHostNoLimits` (every `Config` field listed as off or kept), `TestAppHostPasswords`, `TestAppServersHaveNoLimits`.
   6. Docs: ADR 018 item 27; UC-57 1f; wiki Client, Server.
   7. Task 11: engine `e69aea3` (an ancestor of engine `origin/main`); the bot copies into one scratch game.
   8. `fork(w, scratch)` sets `*scratch = w.SnapshotInto(*scratch)`; hard `search.scratch`, standard `try`, `PlayGain`.
   9. `ItemPlayout` keeps one new copy (nil scratch); `TestBotRules` counts `SnapshotInto(dst)` as a copy (`isCopy`).
   10. M4, `-cpu 1`, 6 runs back to back: playout 273 → 191 KB, 290 → 283 µs.
   11. Hard move 48.3 → 37.1 MB, 35.8 → 34.8 ms; standard move 1.12 → 0.64 MB, 850 → 790 µs.
   12. `TestValuesFile` passes; `values.json` not regenerated (the copy is the same game).
   13. Docs: ADR 033 Decision 9.8.3.7; wiki Bots.
9. Done (2026-12-24): every task fixed or closed by an owner answer.
   1. Final gate on the merged branch: lint, test, frontend, sims, e2e (790 passed), all exit 0.
