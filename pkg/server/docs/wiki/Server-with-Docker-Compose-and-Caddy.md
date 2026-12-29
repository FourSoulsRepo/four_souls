# Server with Docker Compose and Caddy

The server behind [Caddy](https://caddyserver.com), which gets an HTTPS certificate for your domain by itself and renews it. Traffic is encrypted (`wss://`), and players type only the domain. Read [Dedicated server on a VPS](Dedicated-server-on-a-VPS) first: the ports, options and safety are there.

You need:

* Docker with the Compose plugin (`docker compose version` works).
* A domain, e.g. `games.example.com`, whose DNS `A` record points at the VPS.
* Ports 80 and 443 open; Caddy needs both for the certificate. Port 4774 stays closed.

## 1. Download

The four files live in the repository under `pkg/server/deploy/docker/`; put them into one folder:

```sh
mkdir -p ~/four-souls && cd ~/four-souls
base=https://raw.githubusercontent.com/FourSoulsRepo/four_souls/main/pkg/server/deploy/docker
curl -fsSLO "$base/Dockerfile"
curl -fsSLO "$base/build.sh"
curl -fsSLO "$base/docker-compose.yml"
curl -fsSLO "$base/Caddyfile"
curl -fsSL -o .env "$base/.env.example"
```

### The ready image instead

The release image `ghcr.io/foursoulsrepo/four-souls-server` ([Server in Docker](Server-in-Docker#ready-image)) needs no `Dockerfile` or `build.sh`. In `docker-compose.yml`, under `server`, remove the line `build: .` and set the image:

```yaml
    image: ghcr.io/foursoulsrepo/four-souls-server:0.3.2
```

Then skip `./build.sh` in steps 3 and Updating; to update, change the version there, then `docker compose pull server && docker compose up -d`.

## 2. Configure

Edit `.env`: set `DOMAIN` to your domain, and optionally the server's name and other settings. An empty value keeps the default.

```sh
DOMAIN=games.example.com
FOUR_SOULS_NAME=Basement
FOUR_SOULS_RETENTION=
FOUR_SOULS_PRESENCE=
FOUR_SOULS_EMPTY_MINUTES=
FOUR_SOULS_GAME_HOURS=
FOUR_SOULS_BOTS=
FOUR_SOULS_BOT_THINK=
```

Another `FOUR_SOULS_*` setting from the Options table goes into `.env` and into the `environment` list of `server` in `docker-compose.yml`.

### Memory

The server container gets 1 CPU and 1 GB without swap, and Go aims at 768 MiB (about 75% of it). Why: [Memory and CPU](Dedicated-server-on-a-VPS#memory-and-cpu). For a bigger VPS, set these in `.env` together:

```sh
SERVER_CPUS=2
SERVER_MEMORY=2g
GOMEMLIMIT=1536MiB
```

Caddy has no limit; it needs some 30–50 MB besides the server.

## 3. Start

```sh
chmod +x build.sh
./build.sh                    # builds four-souls-server:latest and four-souls-server:0.3.2
docker compose up -d
docker compose ps             # server shows (healthy); caddy starts after it
docker compose logs -f        # both outputs; Caddy says when it has the certificate
```

Check it from any computer: `https://games.example.com/healthz` answers `ok`. Players type `games.example.com` in **Play → Online**.

![The Online screen, with a server that answers](images/screen-online-status.png)

* The healthcheck asks the server's `/healthz` every 30 seconds; `docker compose ps` shows the state, and Caddy starts only once the server is healthy. Docker does not restart an unhealthy container by itself; `restart: unless-stopped` restarts one that exits.
* Logs are capped at 3 files of 10 MB per container (`logging` in `docker-compose.yml`); `docker compose logs` shows what is left.
* A server whose port stops working logs why and exits with an error; `restart: unless-stopped` starts it again, with its games.
* Records and saved games live in the `data` volume; Caddy's certificates in `caddy_data`. They survive updates.
* To let players also join without HTTPS, uncomment `ports` of `server` in `docker-compose.yml` and open port 4774.
* `docker-compose.yml` sets `FOUR_SOULS_BEHIND_PROXY=true`: per-IP limits count each player's own address, which Caddy passes in `X-Forwarded-For`, not Caddy's. With port 4774 open, Docker's port proxy may show a direct player as the Docker gateway, a private address. The server never trusts the gateway's `X-Forwarded-For`, so such a player cannot choose the address their limits count; all of them share the gateway's address for the per-IP caps.

## Updating

```sh
cd ~/four-souls
./build.sh                     # builds the newest release as latest and as its version
docker compose up -d           # replaces the server with the new image
docker compose logs --no-log-prefix server | grep '^app'   # the new version
docker image prune -f          # removes the old image
```

The running games go on: the `data` volume keeps them over the replacement, and players see a short "Reconnecting…" (see Updating on [Dedicated server on a VPS](Dedicated-server-on-a-VPS)).

As in [Server in Docker](Server-in-Docker), the build always asks for the latest server and downloads only when a new release is out. To update Caddy or the Alpine base, download the three files again (not `.env`, which holds your settings), then run `docker compose pull caddy` and the same commands.

## Stop

```sh
docker compose down            # keeps the volumes; add -v to delete records and certificates too
```
