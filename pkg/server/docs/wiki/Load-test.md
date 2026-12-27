# Load test

`pkg/server/cmd/server_load` plays whole games against a running dedicated server and reports how much load it takes. It is a WebSocket client like the app: it sends intents and reads updates (ADR 006). It never changes the server.

## Run it

```sh
go run ./pkg/server/cmd/server_load -url ws://game.example.com:4774
```

Run it against a server you run yourself. The games it opens are real games on that server; they end on their own, or with the server's idle and length limits.

While it runs, the games appear on the server's Games list, as they would for any player:

![The Games list of a server](images/screen-games.png)

## Stages

Each game seats 4 bots (`-players`) at one table and plays it to the end with random legal moves.

The games run in stages:

* stage 1: 2 games at once (`-start`);
* stage 2: 4 games at once;
* stage 3: 8 games at once, and so on, up to `-max-games` (default 64).

A stage passes when:

* every game ends, and no game fails or times out (`-game-timeout`, default 30 minutes);
* the slowest response is not over `-max-response` (default 1s).

The first stage that fails ends the run. The summary names the highest load that passed.

With `-stop-at 30`, the stage stops its other games once 30% of its games have ended (rounded up, at least one). Those games are counted as stopped, not failed. A stage that stops early measures how the server handles the load before most games end, not whole games.

## Flags

| Flag | Default | What it does |
|------|---------|--------------|
| `-url` | required | `ws://host:port`; the path `/ws` is added |
| `-players` | 4 | players per game, 2 to 4 |
| `-start` | 2 | games at once in the first stage |
| `-max-games` | 64 | most games at once |
| `-sets` | b2 | card sets, comma-separated |
| `-game-timeout` | 30m | a game that has not ended by then fails |
| `-max-response` | 1s | a stage fails when a response takes longer |
| `-seed` | clock | seed for the bots' moves |
| `-stop-at` | 0 | percent of a stage's games that, once ended, stop the others; 0 waits for all |
| `-bots` | none | `standard` or `hard`: the host seats the server's own bots in every other seat, and the tool plays the host's seat alone; the report adds the bots' turns |
| `-ban` | blue_baby | characters the host bans, comma-separated; Blue Baby starts with Forever Alone, whose loop is 19.97; `-ban ""` bans none |

## What it measures

* **response**: from an intent sent to the next update that seat gets. Min, median, p95 and max.
* **ping**: a WebSocket ping and its pong, once a second per bot.
* **handshake**: connect, hello and welcome.
* **updates**: how many updates the bots received, their size and the rate per second.
* **reconnects**: a bot whose connection drops takes its seat back with its token, as the app does. It waits 0, 1, 2, 4 and 8 seconds, then 10 between tries. The report counts the seats taken back and the tries that failed. A reconnect does not fail a stage; a seat that cannot come back fails its game.
* **errors**: error replies from the server by code; `refused` is an intent the engine did not accept.
* **notices**: a notice that ends a game (lost or idle) fails it.
* **agreement**: every seat must see the same last step and winners, or the game fails.

Progress is printed every 2 seconds. With up to 8 games it shows one part per game: its turn and step, then `done` or `FAILED`. With more, it shows counts of running, done and failed games.

## Bots

With `-bots standard` or `-bots hard`, the tool plays only the host's seat; the server's own bots play the others. The server must allow that level (`-bots` on the server, see [Server](Server)). The report gains a **bot turns** line: how long a bot's whole turn took, with the server's pauses between its actions.

To see a small public server, give the server one core and a memory limit:

```sh
GOMAXPROCS=1 GOMEMLIMIT=512MiB go run ./pkg/server/cmd/server -port 4774
go run ./pkg/server/cmd/server_load -url ws://127.0.0.1:4774 -bots hard -start 3 -max-games 3 -game-timeout 40m
```

With one core, only one hard bot thinks at a time. A hard bot that gets no turn to think within its budget (`-bot_think`, 1.5 s) plays that move as a standard bot, so it still answers in about 3 s.

Measured on 2026-11-17 (i7-8750H, no other job on the machine), `GOMAXPROCS=1 GOMEMLIMIT=512MiB`, 1 client and 3 bots a table. Each run lasted 8 minutes (`-game-timeout 8m`); games still running then count as failed, which is expected here:

| | 3 hard tables | 20 standard tables |
|---|---|---|
| Load average during the run | 1.9 – 3.2 | 1.3 – 3.1 |
| Response median / p99 / max | 5.1 / 15 / 31 ms | 1.2 / 58 / 140 ms |
| Room requests over 100 ms (server log) | none | none |
| Longest bot move | 3.1 s | 293 ms |
| Bot turn median / max | 47 s / 1 min 25 s | 21 s / 1 min 2 s |
| Peak memory (RSS) | 34 MB | 95 MB |
| GC | 24 795 runs, 0.6 s of pauses, 6% of the CPU | 1751 runs, 68 ms of pauses, 1% of the CPU |
| Server's share of the core | 99% | 39% |
| Hard moves played as standard (no slot) | 57% | – |

So one core holds 3 hard tables with every response far under 100 ms, but no room for anything else. It holds 20 standard tables with 99% of responses under 60 ms; no single room request took over 100 ms, so the slowest response, 140 ms, was most likely a wait for the core behind other rooms.

Hard bots think for their whole budget on every move, so three hard tables keep one core busy for the whole game. On a 1-CPU host that also serves a website, prefer `-bots standard`, or a shorter `-bot_think`.

Measured on 2026-12-23 in a 1 CPU, 1 GB container (34.18). Apple M4, Docker Desktop's Linux VM (arm64, 2 CPUs), no other job on the machine. The server of that day, built as a release builds it (`-tags embed`), ran in `alpine:3.24.2` with `--cpus 1 --memory 1g --memory-swap 1g` and the Dockerfile's `GOMEMLIMIT=768MiB GOGC=200`. Go set `GOMAXPROCS` to 2 by itself: under a CPU limit below 2 it takes 2, and the container's quota still allows one core. Same tables as above, 8 minutes each, `-seed 1`; GC from `GODEBUG=gctrace=1`, memory and CPU from the container's cgroup:

| | 3 hard tables | 20 standard tables |
|---|---|---|
| Response median / p99 / max | 0.6 / 2.9 / 4.7 ms | 1.9 / 11 / 20 ms |
| Room requests over 100 ms (server log) | none | none |
| Longest bot move | not logged (no room request over 100 ms) | not logged (no room request over 100 ms) |
| Bot turn median / max | 44 s / 1 min 50 s | 21 s / 1 min 21 s |
| Peak memory (RSS / cgroup peak) | 35 / 25 MB | 62 / 57 MB |
| GC | 71 221 runs, 3% of the CPU; pauses median 0.04 ms, max 30 ms | 1291 runs, 0% of the CPU; 0.25 s of pauses, max 7 ms |
| Server's share of the core | 100% (throttled 90 s of 480) | 21% |
| Hard moves played as standard (no slot) | not counted by the server | – |
| OOM kills, errors, notices, reconnects | none | none |

The same with `GOGC=100`: standard 3236 GC runs, 49 MB RSS, response p99 12 ms; hard 141 516 GC runs, 7% of the CPU, bot turn median 51 s.

So the 1 CPU, 1 GB container holds both loads with every response under 25 ms and no OOM. Memory stays under 65 MB, far below `GOMEMLIMIT`, so the limit only guards against many more rooms. `GOGC=200` halves the GC runs against the default and gives the hard bots back about 4% of the core. The hard pauses over 10 ms are the container's CPU quota stopping the process in the middle of a GC, not GC work.

### Container CPU and GC (35.9)

Measured on 2026-12-24 in the same 1 CPU, 1 GB container as 34.18: Apple M4, colima's Linux VM (arm64, 2 CPUs, 2 GB), no other job on the machine. The server of that day (with 35.2 to 35.12), built as a release builds it (`-tags embed`, linux/arm64), ran in `alpine:3.24.2` with `--cpus 1 --memory 1g --memory-swap 1g`, `GOMEMLIMIT=768MiB`, `-ip_conns 0 -ip_tables 0` (all tables come from one address). Each run put both loads on the server at once: 20 standard tables and 3 hard tables, 1 client and 3 bots a table, `-seed 1`, 5 minutes (`-game-timeout 5m`, so most games count as failed, as expected). Fourteen runs, back to back, in the order below. GC from `GODEBUG=gctrace=1` (its CPU time over the container's `usage_usec`; the pause is the two stop-the-world phases); throttling from the container's `cpu.stat`; peak RSS is `VmHWM`. "GOMAXPROCS 2 (Go)" means the variable unset.

{t}

Every run: no error, notice, reconnect or OOM kill, no room request over 100 ms; the server used the whole core (298 to 304 s of CPU in 300 s). Bot turn medians (20 to 23 s standard, 38 to 56 s hard) showed no pattern.

So:

* `GOMAXPROCS=1` ends the throttling (3,000 of 3,030 periods down to about 100) and the long GC pauses (30 ms down to 0.1 ms), but every response waits longer: median 4 to 10 ms against 0.6 ms, and p99 14 to 19 ms against 8 to 18 ms. With one P, a hard bot that thinks keeps the run queue full; Go then checks the network only from its 10 ms monitor, so a message waits up to 10 ms. The median also grew with `GOGC`, most likely because each GC cycle gives the scheduler an earlier chance to check.
* With Go's own 2, the quota pauses the process about 55 s of every 300, but in short bits: the slowest response stayed under 40 ms, the same as with 1.
* `GOGC` did not change responses. GC took 8% of the CPU at 200, 4% at 400, 2% at 800; peak RSS was 61, 92 to 105 and 154 to 319 MB.

The setups use `GOGC=400` and leave `GOMAXPROCS` to Go (ADR 018, item 22): half the GC work of 200 for about 40 MB more, while 800 saves only 2% more and its peak varied the most.

## Things to know

* A bot ends its turn after 500 steps of it, as a player would. A game that still does not end fails, and the error names its turn and step.
* A failed game stays on the server until the server's limits end it.
* A dropped bot leaves its game paused until it is back. Many reconnects under load mean the server cut connections that fell behind, which is a figure to watch next to the response times.
* The bots play random legal moves, so one game can take far longer than a real game of the same length.
* The server reads each connection at most 20 messages a second after the first 50 (EV-71). Without `-bots` the tool's seats answer each update at once, so their games run at that pace, not at the server's top speed. With `-bots` only the host's seat talks to the server.
* The server takes at most `-max_games` tables and games at once (100 by default). For a bigger `-max-games` here, raise it on the server too, or the extra creates are refused with `server_full`.
* To see where the server spends its time under this load, record a profile: [Profiling](https://github.com/FourSoulsRepo/four_souls/blob/main/docs/wiki/Profiling.md).
