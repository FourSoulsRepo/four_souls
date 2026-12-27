# Dedicated server on a VPS

Any player can rent a small server on the internet (a VPS) and run the game's dedicated server there. Friends then join its address from anywhere; nobody needs a virtual LAN or port forwarding (see [Playing over the internet](https://github.com/FourSoulsRepo/four_souls/blob/main/docs/wiki/Playing-over-the-internet.md)).

This page has what every setup shares. Then pick one way to run the server:

| Setup | Good for | Players type |
|---|---|---|
| [Server as a systemd service](Server-as-a-systemd-service) | the smallest setup: one binary, no Docker | `1.2.3.4` or `games.example.com:4774` |
| [Server in Docker](Server-in-Docker) | a VPS that already runs Docker; one file to download | `1.2.3.4` or `games.example.com:4774` |
| [Server with Docker Compose and Caddy](Server-with-Docker-Compose-and-Caddy) | a domain with HTTPS: encrypted, players type only the domain | `games.example.com` |

## What you need

* A Linux VPS. The server is small: 1 CPU and 512 MB–1 GB of memory are plenty for a few games. Any provider works (Hetzner, DigitalOcean, Vultr, OVH, Linode, a local one); the cheapest plan is usually enough. Pick a location close to your friends.
* SSH access to it (the provider shows the address and the login).
* For HTTPS only: a domain (or a subdomain) whose DNS `A` record points at the VPS address.
* Everyone's app must speak the same protocol version as the server; using the same release is safest. Every setup below gets the server of the latest release.

## Downloads

Each release has server archives apart from the game, with no version in their names, for example `four-souls-server-linux-amd64.tar.gz` (or `-linux-arm64` for an ARM VPS). So this link always gets the newest server:

```
https://github.com/FourSoulsRepo/four_souls/releases/latest/download/four-souls-server-linux-amd64.tar.gz
```

The archive holds `four_souls_server`, a static binary that runs on any Linux distribution. The ready setup files live in the repository under `pkg/server/deploy/`.

## Open the port

The plain setups use **TCP port 4774** (or the one you chose); the HTTPS setup uses **80 and 443** instead. With `ufw`:

```sh
ufw allow OpenSSH
ufw allow 4774/tcp            # plain setups
ufw allow 80/tcp; ufw allow 443/tcp   # HTTPS setup
ufw enable
```

Many providers also have a firewall in their web panel; allow the ports there too. Docker publishes ports past `ufw`, so with Docker check the provider's firewall too.

## Play

Friends open the game, choose **Play → Online**, and type the server's address: the IP, or the domain (add `:4774` only for a port other than 4774 with a plain setup). A bare domain first tries a secure connection, then the plain port 4774 (ADR 017). One of them clicks **Create a game** under the server's games, sets it up and clicks **Create**; the others join it from the same list. Nobody needs to host in their app.

The Online screen marks each Recent server: a green dot and its open games when it answers, red when it is down.

![The Online screen with two Recent servers, one up and one down](images/screen-online-status.png)

Once connected, the Games list shows the server's games and open tables:

![The Games list of a server](images/screen-games.png)

## Help page in a browser

A player who opens the server's address in a browser gets a short page instead of an error: where to download the game, and the address to type under **Play → Online**. It shows the server's name and version, in English or Russian by the browser's language. The page is on the game port's `/`, so `http://1.2.3.4:4774/` shows it.

* With Caddy, `https://games.example.com/` shows it, and `http://` is sent on to HTTPS. Nothing to set.
* Without Caddy, a browser asks port 80. Set `-web_port 80` (`FOUR_SOULS_WEB_PORT=80`) and open port 80 in the firewall. That port serves only the page, never games. Port 80 needs a capability with systemd and a port mapping with Docker; see their pages.
* The page names the game port it runs on. If Docker maps another outside port (`-p 5000:4774`), the address on the page lacks `:5000`.
* Only the dedicated server has the page; a game hosted from the app does not.

## Options

Every option is a flag, an ENV variable, or a value in a JSON config file. ENV overrides the file; flags override both. An empty ENV variable counts as unset.

| Flag | ENV | Default | Meaning |
|---|---|---|---|
| `-port` | `FOUR_SOULS_PORT` | 4774 | TCP port for players |
| `-web_port` | `FOUR_SOULS_WEB_PORT` | 0 (off) | also serve the [help page](#help-page-in-a-browser), and nothing else, over plain HTTP on this port, e.g. 80; leave it off behind Caddy |
| `-addr` | `FOUR_SOULS_ADDR` | all addresses | listen only on this address |
| `-records` | `FOUR_SOULS_RECORDS` | `records` | where match records are saved (A-12) |
| `-retention` | `FOUR_SOULS_RETENTION` | 30 | days to keep records; 0 keeps them forever (RP-07) |
| `-saves` | `FOUR_SOULS_SAVES` | `saves` | where saved games wait to be continued (N-11) |
| `-presence` | `FOUR_SOULS_PRESENCE` | true | show others where a player aims and points; `false` saves CPU and bandwidth |
| `-name` | `FOUR_SOULS_NAME` | none | the server's name; players see it instead of the address, and records keep it (up to 40 characters) |
| `-empty_minutes` | `FOUR_SOULS_EMPTY_MINUTES` | 30 | end a game nobody is connected to for this many minutes; 0 never (N-20) |
| `-game_hours` | `FOUR_SOULS_GAME_HOURS` | 24 | end a game this many hours after it started, even while played; 0 never (N-20) |
| `-bots` | `FOUR_SOULS_BOTS` | `all` | bot levels a host may seat: `off`, `standard` (no hard bots: they think longer and cost CPU) or `all`; the app hides the others |
| `-bot_think` | `FOUR_SOULS_BOT_THINK` | `1.5s` | a hard bot's time to think a move, `100ms` to `10s`; less saves CPU and plays weaker. At most half the CPU cores think for hard bots at once (at least one); a hard bot that waits longer than this plays that move as a standard bot |
| `-max_games` | `FOUR_SOULS_MAX_GAMES` | 100 | most tables and games at once; a new game over it is refused ("This server already runs as many games as it can"); 0 no cap. 100 fits 1 GB of memory (see [below](#memory-and-cpu)) |
| `-max_conns` | `FOUR_SOULS_MAX_CONNS` | 1000 | most open connections at once; a new one over it hears "This server already has as many players connected as it can" and is closed; 0 no cap. 1000 lobby connections take about 40 MB |
| `-behind_proxy` | `FOUR_SOULS_BEHIND_PROXY` | false | a reverse proxy on this computer or the Docker network (Caddy) passes the players on: per-IP limits read each player's address from the last `X-Forwarded-For` entry. Only a private, loopback or link-local peer is trusted with it, never a default gateway of the computer (in Docker, a published port's players come from it); the compose setup turns it on |
| `-ip_conns` | `FOUR_SOULS_IP_CONNS` | 32 | most open connections from one address (IPv6: one /64); 0 no cap. A player on the server's own computer has no per-IP limit |
| `-ip_tables` | `FOUR_SOULS_IP_TABLES` | 3 | most open lobby tables from one address; 0 no cap |
| `-table_minutes` | `FOUR_SOULS_TABLE_MINUTES` | 30 | close a lobby table whose game has not started this many minutes after it opened; its players read why; 0 never |
| `-kick_seconds` | `FOUR_SOULS_KICK_SECONDS` | 30 | seconds a player must be away before the others may vote to go on without them; 0 at once |
| `-save_days` | `FOUR_SOULS_SAVE_DAYS` | 30 | delete a saved game this many days after it was saved; 0 keeps saves. A player also keeps at most 10 saves: an 11th deletes their oldest |
| `-max_saves` | `FOUR_SOULS_MAX_SAVES` | 0 | most saved games on the server, all players together; a new one over it deletes the oldest that no table or game uses; 0 no cap |
| `-config` | `FOUR_SOULS_CONFIG` | none | a JSON file with the same settings |
| `-test_seeds` | `FOUR_SOULS_TEST_SEEDS` | false | for the e2e tests only: a new game may choose its seed, so a test gets the same deal every run (ADR 032); never on a server people play on |
| `-test_tutorials` | `FOUR_SOULS_TEST_TUTORIALS` | false | for the e2e tests only: a new game may be a tutorial game, as the app's own tutorial server allows (ADR 043); never on a server people play on |
| `-version` | none | | print `app <version>, rules engine <version>` and exit; starts no server |

```json
{"port": 4774, "records": "/var/lib/four-souls/records", "retention": 30, "saves": "/var/lib/four-souls/saves", "presence": true, "name": "Basement", "empty_minutes": 30, "game_hours": 24, "bots": "all", "bot_think": "1.5s", "max_games": 100, "max_conns": 1000, "behind_proxy": false, "ip_conns": 32, "ip_tables": 3, "table_minutes": 30, "kick_seconds": 30, "save_days": 30, "max_saves": 0}
```

The file may hold only these keys, and `seed` for tests and bug reports. A key the server does not know, such as a typo like `max_game`, stops it at start with `json: unknown field "max_game"`, so a mistyped setting never silently keeps its default.

`-test_seeds` and `-test_tutorials` have no config file key: a copied config can never turn them on, and a file that names them is refused. Without it, a game that asks for a seed is refused ("This server does not let a game choose its own deal."): a player could rig their own deal.

`GET /healthz` answers `ok` while the server runs; the Docker setups use it as their healthcheck.

## Memory and CPU

Every setup is sized for the smallest VPS: 1 CPU and 1 GB of memory. A room takes 0.13 to 0.55 MB live, its rollback history included (35.12); with bots, CPU runs out long before memory (see [Load test](Load-test)).

The server is written in Go, and Go does not see a container's or a service's memory limit by itself. Two variables tell it:

* `GOMEMLIMIT`: the memory Go tries to stay under. Set it to about 75% of the memory the server may use; the rest covers short peaks and files the system caches.
* `GOGC`: how often Go collects garbage. The setups use `400`, a quarter as often as Go's default `100`: a hard bot makes about 0.85 GB of garbage a second while it thinks. In the 35.9 container test GC took 8% of the CPU at `200`, 4% at `400` and 2% at `800`, with peaks of about 60, 100 and 150 to 320 MB; responses were the same. Past a few hundred, `GOMEMLIMIT` decides anyway.

The CPU needs no variable. The server's first lines show the cores it uses (`cpus …, GOMAXPROCS …`):

* A VPS with one vCPU: Go sees one core and shows `GOMAXPROCS 1`.
* A container with `--cpus 1` on a bigger host: Go shows `GOMAXPROCS 2`, as it never picks fewer than 2 for a CPU limit. The quota then pauses the process now and then (up to about 30 ms), yet the 35.9 test measured better responses than with `GOMAXPROCS=1` (median 0.6 ms against 5 to 10 ms), so the setups leave it to Go. See [Load test](Load-test).

| Setup | Memory the server may use | `GOMEMLIMIT` | `GOGC` | Change it in |
|---|---|---|---|---|
| [systemd](Server-as-a-systemd-service#memory) | 768 MB (`MemoryMax`); the system keeps the rest | `576MiB` | `400` | `/etc/four-souls.env`; `MemoryMax` with `systemctl edit four-souls` |
| [Docker](Server-in-Docker#memory) | 1 GB (`--memory 1g --cpus 1`) | `768MiB` | `400` | `-e GOMEMLIMIT=…` and `--memory` on `docker run` |
| [Compose](Server-with-Docker-Compose-and-Caddy#memory) | 1 GB, 1 CPU | `768MiB` | `400` | `SERVER_MEMORY`, `SERVER_CPUS`, `GOMEMLIMIT`, `GOGC` in `.env` |

`-max_games` caps the tables and games at once: 100 by default, about 450 MB of rooms, which fits the smallest setup's `GOMEMLIMIT` with room for a hard bot's garbage. A new game over the cap is refused; the games already there play on. On a bigger box raise it with the memory, about 20 games for each 100 MB more.

For a bigger box, raise the limit and `GOMEMLIMIT` together; e.g. 2 GB and `1536MiB`. Keep `GOMEMLIMIT` under the limit: above it, the system kills the server before Go tries to free memory, and a kill ends the running games (see [Updating](#updating)).

## Updating

When the game gets a new release, players update their apps and you update the server; each setup page says how.

An update or a restart keeps the games (N-20, ADR 019). On stop the server tells the players it restarts and writes every table and game to `restart/` in the saves folder; the next start loads them, and the players' apps reconnect by themselves. Players see a short "Reconnecting…" note; a game goes on where it stopped once everyone is back.

* **Keep the saves folder** between the old and the new server: the same folder, or the same Docker volume. Without it the games are gone.
* **Same rules engine:** the games go on as if nothing happened.
* **Newer rules engine:** a game goes on if the new server reads it back exactly; its players are told that cards may now behave differently. A game it cannot read ends; its players get an apology, its record ends unfinished, and its file stays as `restart/<game>.fsrestart.lost` (the log says why).
* **Newer protocol:** players must update their apps before they can come back; the release notes say so.
* **A crash, `kill -9`, an out-of-memory kill or a power loss:** each running game writes its restart file about once a minute while it changes, so the next start brings the games back from their last checkpoint; up to a minute of play is lost, and its record drops those steps. Lobby tables, and bans and picks since the last checkpoint, are lost. The file stays in `restart/` while its game runs; a save, the game's end or an idle limit deletes it.
* **The stop takes long:** the server keeps the games first and gives open HTTP requests 2 seconds, so a stop takes about 2 to 3 seconds. Give it more than that before a kill: systemd's `TimeoutStopSec=15`, compose's `stop_grace_period: 15s` and `docker run --stop-timeout 15` do (Docker's own default is 10 seconds). A second Ctrl-C or SIGTERM quits at once; the games keep their last checkpoint.

Games nobody plays do not live forever: one with no player connected for `empty_minutes` ends, and every game ends `game_hours` after it started. A server restart's downtime counts toward the first.

## Safety

* The game has no accounts. Anyone who knows the address can connect; share it only with your friends.
* A client that sends more than 20 messages a second (50 at once) is read more slowly; the app never sends that many. The log names its address once. `-max_games` keeps one person from opening games until the memory runs out.
* `-max_conns` caps the open connections. A socket that says nothing for 10 s after it opens is closed, and so is one that answers no ping for 75 s (a player whose network went away). Pings from a client are paced like its messages.
* A web page of another site cannot use the server's WebSocket: a browser sends its address as the Origin, and the server refuses it. The app, tools without a browser, and pages on the same computer or the server's own host may connect.
* An idle HTTP keep-alive socket closes after 60 s; request headers are capped at 16 KB. Record downloads have no time limit.
* Per-IP limits: `-ip_conns` connections and `-ip_tables` open tables from one address. Behind a proxy on the same computer or Docker network, set `-behind_proxy`, or every player has the proxy's address. Caddy's `reverse_proxy` drops an `X-Forwarded-For` a player sent and sets the player's own address; the server reads the last entry, and only from a private peer, so a player who reaches port 4774 straight from the internet cannot pick their address. Nor can one who comes from a default gateway of the server's computer: in a container, Docker's port proxy brings a player of a published port from the network's gateway. Such players share the gateway's address for the per-IP caps; the server logs the gateway at start.
* Wrong game passwords back off: after 5 wrong ones from an address, each try waits 5 s; after 20, a minute. A player who knows the password still joins at once.
* A lobby table whose game has not started closes after `-table_minutes`, so idle tables do not hold `-max_games`.
* A kick vote opens only after the player has been away 30 s (`-kick_seconds`), so a short drop never costs the seat.
* Saved games do not pile up: a save is deleted `-save_days` after it was saved, and a player keeps at most 10 saves (by their app's token); an 11th deletes their oldest. A save shared by several players counts for each of them, and goes for all of them when one is over 10. A save whose table is open stays. `-max_saves` caps all saves together, off by default; over it the oldest save goes. The log names each deleted save.
* The lobby list goes out at most four times a second, however fast tables change; `/status` answers without waiting for the lobby.
* Hard bots of different games take turns at the think slots, so one game with three hard bots cannot keep another's bot waiting.
* The plain setups do not encrypt traffic (ADR 006). The HTTPS setup does: Caddy serves `wss://` (ADR 017).
* Keep the VPS updated (`apt update && apt upgrade` on Debian or Ubuntu), log in with SSH keys, and do not run the server as root. Every setup here runs it as its own user.
* Without a domain, for encryption put the VPS into the same Tailscale or ZeroTier network as the players, and do not open port 4774 to the internet at all.
