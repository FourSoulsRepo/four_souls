# 18. Server deployment from releases

* **Status:** Accepted
* **Date:** 2026-10-21
* **Authors:** @HardDie

---

## Context

1. Operators run the dedicated server on a VPS (N-19).
2. They want a ready setup, not a page of manual steps.
   1. Some use systemd, some Docker, some want HTTPS.
3. Each setup should be one or a few files to download.
   1. No clone of the repository; no Go or Node on the VPS.
4. The server is plain Go; it needs no cgo, Wails or card images.

## Considered options

1. **Dockerfile builds from source**
   1. Lost. Needs the whole repository and Go in the build.
2. **An image on a registry (GHCR)**
   1. Lost. Owner's choice: no published image for now.
3. **Dockerfile downloads the latest release archive**
   1. Won. One file; the server matches a real release.
4. **Ask the GitHub API for the latest tag**
   1. Lost. `releases/latest/download/<name>` needs no API.
   2. It works only with names without a version.

## Decision

Use option 3.

1. Server archives apart from the app (`release/server.sh`).
   1. `four-souls-server-<os>-<arch>`, no version in the name.
   2. Built with `CGO_ENABLED=0`: static Linux binaries.
   3. App archives keep their versions.
2. Settings by ENV: `FOUR_SOULS_` and the flag name in capitals.
   1. Order: defaults, JSON file, ENV, flags.
   2. An empty variable counts as unset.
3. Three setups under `pkg/server/deploy/`, one wiki page each.
   1. `systemd/four-souls.service`.
   2. `docker/Dockerfile`: Alpine, non-root user, `/data` volume.
   3. `docker/docker-compose.yml` with Caddy for HTTPS (ADR 017).
4. The Dockerfile `ADD`s the `latest/download` link.
   1. Docker fetches it on every build.
   2. A new release reruns the later steps; an old one keeps the cache.
   3. `--build-arg VERSION=1.2.3` downloads that tag instead.
5. `GET /healthz` answers 200 while the lobby goroutine answers.
   1. The Dockerfile and compose healthchecks use it.
   2. Caddy starts once the server is healthy.
6. Base images are pinned: `alpine:3.24.2`, `caddy:2.11.7-alpine`.
   1. Bumped by hand in `pkg/server/deploy/docker/`.
7. Every setup is sized for 1 CPU and 1 GB (34.18, EV-67).
   1. `GOMEMLIMIT` about 75% of the memory limit; `GOGC=400` (35.9).
   2. Dockerfile: `GOMEMLIMIT=768MiB`.
   3. Compose: 1 CPU, 1 GB, no swap; `.env` overrides all four.
   4. systemd: `MemoryMax=768M`, `GOMEMLIMIT=576MiB`.
   5. Reasons and how to resize: wiki "Dedicated server on a VPS".
8. The server caps its tables and games at once (34.18, EV-70).
   1. `-max_games`, `FOUR_SOULS_MAX_GAMES`; 100 by default; 0 no cap.
   2. 100 rooms take about 450 MB; that fits a 576 MiB `GOMEMLIMIT`.
   3. Over it a create or load is refused with `server_full`.
9. Each connection is read at most 20 messages a second (EV-71).
   1. A burst of 50 first; then a message over it waits.
   2. Nothing is dropped but a resync while one waits.
   3. The first wait logs one line for the connection.
10. Each connection is cheap and cannot hold the server (35.3).
   1. `-max_conns`, `FOUR_SOULS_MAX_CONNS`; 1,000 by default; 0 no cap.
   2. 1,000 lobby connections take about 40 MB.
   3. Over it a client gets `server_full` (`error.server_conns`), then a close.
   4. A socket silent for 10 s after it opens is closed.
   5. After its first message, 75 s without a message or pong closes it.
   6. Pings pay the message bucket of item 9.
   7. A hello or create lists at most 64 sets; a hello keeps the known ones.
   8. HTTP: idle keep-alive closed after 60 s; headers up to 16 KB.
   9. No HTTP read or write timeout: `/record` downloads are not cut.
   10. The WebSocket refuses a page from another site (403).
   11. Allowed: no Origin, `null`, the Wails app, loopback pages, the server's own host.
   12. Per-IP caps: item 11 (35.8).
11. Per-IP limits count the client's address (35.8; owner answer 4).
   1. `-behind_proxy`, `FOUR_SOULS_BEHIND_PROXY`, `behind_proxy`; off by default.
   2. Compose turns it on: every player comes through Caddy.
   3. On: the last `X-Forwarded-For` entry, only from a private, loopback or link-local peer.
   4. Caddy's `reverse_proxy` ignores a client's own header without `trusted_proxies`.
   5. It sends the client's address; the last entry is Caddy's own.
   6. A public peer is never trusted; then the socket's address counts.
   7. IPv6 counts by its /64.
   8. Loopback and unknown addresses have no per-IP limit; the global caps hold.
   9. A default gateway of the server's computer is never trusted (35.22a, GR-91).
      1. In a container, Docker's port proxy brings a direct player of a published 4774 from the gateway.
      2. The gateways come from `/proc/net/route` at the start, and are logged; none off Linux.
      3. Such players count as one address, the gateway's, for the per-IP caps.
12. One address holds at most 32 connections (35.8).
   1. `-ip_conns`, `FOUR_SOULS_IP_CONNS`; 0 no cap.
   2. Over it: `server_full` with `error.ip_conns`, then a close.
   3. 32 covers a home's players, reconnects and spectators, or a carrier NAT.
13. Lobby tables are bounded (35.8, GR-07).
   1. `-ip_tables`, `FOUR_SOULS_IP_TABLES`: 3 open tables per address; 0 no cap.
   2. Over it a create or load gets `server_full` with `error.ip_tables`.
   3. `-table_minutes`, `FOUR_SOULS_TABLE_MINUTES`: 30 by default; 0 never.
   4. A table whose game has not started closes that long after it opened.
   5. Its players get the notice `game_idle`, reason `lobby`, and the lobby.
   6. A table kept over a restart starts its 30 minutes again.
   7. The app's own host sets 0: friends may take their time.
14. Wrong game passwords back off (35.8, GR-06).
   1. Counted per address and per table.
   2. The first 5 failures are free; then a try waits 5 s after the last.
   3. From 20 failures on: a minute after the last.
   4. A try that comes too soon is not checked: `error.password_wait`.
   5. The table's count stops only addresses that failed at it.
   6. So a player who knows the password joins at once.
   7. A key with no failure for 10 minutes starts over.
15. A kick vote opens only after the seat was away 30 s (35.8, GR-11; owner answer 6).
   1. A kick kicks every away seat, so each must be away 30 s.
   2. Too soon: `error.kick_wait`; the app shows it as any refused vote.
   3. `kick_seconds` sets the wait (`-kick_seconds`, ENV); 30 by default, 0 at once.
   4. The e2e server uses 2 s, so `pause.spec.ts` need not wait 30 s.
16. Hard bots share the think slots fairly between rooms (35.8, GR-08; owner answer 7).
   1. ADR 033, Decision 17.2.4.
17. LAN answers only LAN sources, at a rate (35.8; ADR 009, item 9).
18. Each release is also an image on GHCR (35.19, GR-83, GR-87).
   1. `ghcr.io/foursoulsrepo/four-souls-server:<version>`; `:latest` for a full release.
   2. linux/amd64 and linux/arm64, one multi-arch tag.
   3. `server-image.yml` runs when the owner publishes the release, not at the tag.
   4. It takes the release's Linux archives, checked against `SHA256SUMS.txt`.
   5. `pkg/server/deploy/docker/Dockerfile` builds it; `--build-context download=` replaces the download stage.
   6. No Go build in the image; one Dockerfile for users and CI.
   7. Pushed with `GITHUB_TOKEN`, `packages: write`.
   8. `-version` prints `app X, rules engine Y` and exits 0.
   9. `release/server.sh` and the image workflow fail when it does not show the stamped version.
   10. Server archives and the image ship `release/SERVER-NOTICE`: only what the server links.
   11. A `pkg/server/cmd/server` test checks it names every module of `go list -deps ./pkg/server/cmd/server`.
   12. App and server keep one version number (35, owner answer 17).
19. Saved games are bounded on a dedicated server (35.7, GR-34; owner answer 5).
   1. `-save_days`, `FOUR_SOULS_SAVE_DAYS`: 30 by default; 0 keeps saves.
   2. A save older than that is deleted, at the start and at every table check.
   3. At most 10 saves per player token; a new one over it deletes that token's oldest.
   4. A save counts for each human seat token in it.
   5. A shared save goes for all its players when one is over 10.
   6. Else one player keeps any number of saves by sharing each with a second token.
   7. A save at an open table or in a running game counts but stays.
   8. The app's host keeps every save: only its own player saves there (N-17).
   9. `-max_saves`, `FOUR_SOULS_MAX_SAVES`, `max_saves`: all saves together (35.22a, GR-92; owner answer 22).
      1. 0, the default: no cap.
      2. Over it the oldest save not in use goes, as in 19.3; the new one stays.
      3. Checked at each new save and at the start.
20. Lobby work does not grow with the saves folder (35.7, GR-34).
   1. The hub keeps an index of the saves; a list reads no file.
   2. It reads the folder once, at the start.
   3. A save copied in while the server runs lists after the next start.
21. Lobby lists are encoded once and coalesced (35.7, GR-35).
   1. At most one lobby list every 250 ms; the last state goes after the gap.
   2. Each distinct list is encoded once; its bytes go to every client with that list.
   3. A presence is encoded once for all its receivers.
   4. `/status` answers from the hub's last status, never waiting on the hub.
22. CPU and GC settings come from a container test (35.9, GR-36, GR-40; owner answer 9).
   1. Test: 20 standard and 3 hard tables, 1 CPU, 1 GB, 5 min a run, back to back.
   2. `GOGC=400`: GC 4% of the CPU, peak RSS about 100 MB.
   3. `GOGC=200` took 8%; `800` took 2% but peaked at up to 320 MB.
   4. `GOMAXPROCS` is left to Go: 2 under `--cpus 1`.
   5. The quota then throttles the process; GC pauses reach about 30 ms.
   6. `GOMAXPROCS=1` ends that, but median responses rose from 0.6 to 5–10 ms.
   7. Cause: a thinking hard bot keeps the one P busy; Go polls the network every 10 ms.
   8. Compose has an empty `GOMAXPROCS` an admin may set.
   9. The server does not set `GOMAXPROCS` itself.
   10. Numbers: wiki "Load-test" (35.9).
23. The config file refuses keys it does not know (35.16, GR-32).
   1. The server does not start: `json: unknown field "max_game"`.
   2. A typo never keeps a default.
   3. `Config.App` (app and test knobs) has no key; naming one is refused too.
   4. Each key has a flag and an ENV variable of the same name, but `seed`.
   5. One table binds them (`config.Bind`); a test checks both ways (GR-66).
24. A port that stops serving stops the server (35.17, GR-33).
   1. Any `Serve` end but Shutdown is logged and sent to `Server.Failed`.
   2. `pkg/server/cmd/server` then keeps the games, as on SIGTERM, and exits non-zero.
   3. Docker (`restart: unless-stopped`) or systemd (`Restart=on-failure`) starts it again.
   4. Compose caps each container's log: `json-file`, 3 files of 10 MB.
25. Cheap messages cannot flood a room's other clients (35.22a, GR-89).
   1. `wait_turn` updates only its sender, unless it passes now.
   2. It no longer restarts the response timer.
   3. Votes, rollback ballots and draft picks are broadcast at most every 0.25 s.
   4. So are table messages of a ready, a bot or a swap.
   5. The newest state goes when the gap ends; a real step goes at once.
26. A stranger learns no save id on a dedicated server (35.22a, GR-90).
   1. A save with no seat of theirs answers as a missing one: `no_save`, "no such save".
   2. That check comes before the engine version, sets and bots.
   3. A join of its open table answers as a missing table: `no_game`.
   4. The app's host keeps its own messages (`not_in_save`, `save_version`).
27. The app's own servers have no step 35 limits (35.22c; owner answer 20).
   1. The hosted and the tutorial server set `Config.App.NoLimits`.
   2. `config.LimitsOff` then zeroes `max_games`, `max_conns`, `ip_conns`, `ip_tables`.
   3. Also `table_minutes`, `save_days`, `max_saves`; `behind_proxy` is off.
   4. The hub drops the password backoff and the 10 saves per token.
   5. Kept: `kick_seconds` (30 s), `empty_minutes`, `game_hours`, bots, `bot_think`.
   6. Kept too: the message pacing (item 9), the hello wait and HTTP limits (item 10).
   7. Kept: the LAN answer rules (item 17); they guard the LAN, not the load.
   8. `TestAppHostNoLimits` lists every `Config` field as off or kept.
   9. A new field fails it until it is listed.

## Consequences

### Positive

1. An operator downloads one to four files and runs one command.
2. Updating is the same build again; nothing else to edit.
3. The Linux server runs on any distribution.

### Negative and risks

1. "Latest" skips pre-releases; a server needs a full release.
2. A pinned version works only from the first release with server archives.
3. Every build downloads the archive to compare it (about 7 MB).
4. Docker does not restart an unhealthy container by itself.
5. `:latest` on GHCR moves with each full release; operators should pin a version.

### Neutral

1. `release/server.sh` needs macOS, for the universal macOS binary.
2. Raw file links in the wiki point at `main`.
3. The GHCR package starts private; the owner makes it public once.
4. A deleted draft never gets an image; a published one can be rerun by hand.
