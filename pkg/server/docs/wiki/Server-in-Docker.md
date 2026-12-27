# Server in Docker

Every release publishes a small image (Alpine, about 35 MB) with its server: `ghcr.io/foursoulsrepo/four-souls-server`, for `amd64` and `arm64`. Run it as it is ([Ready image](#ready-image)), or build the same image yourself from one file ([1. Build](#1-build)); neither needs source code. Read [Dedicated server on a VPS](Dedicated-server-on-a-VPS) first: the port, options and safety are there.

## Ready image

```sh
docker run -d --name four-souls --restart unless-stopped --stop-timeout 15 \
  --memory 1g --memory-swap 1g --cpus 1 \
  -p 4774:4774 -v four-souls-data:/data \
  -e FOUR_SOULS_NAME=Basement \
  ghcr.io/foursoulsrepo/four-souls-server:0.3.2
docker run --rm ghcr.io/foursoulsrepo/four-souls-server:0.3.2 -version   # app 0.3.2, rules engine ...
```

* Tags: the app version (`0.3.2`) of every release, and `latest` for the newest full release; a pre-release gets only its version tag.
* The image holds the very Linux binary of the release's `four-souls-server-linux-<cpu>.tar.gz`; Docker picks the CPU by itself.
* Its licenses: `docker run --rm --entrypoint cat ghcr.io/foursoulsrepo/four-souls-server:0.3.2 /usr/share/doc/four-souls-server/NOTICE`.
* Everything in [2. Run](#2-run), [Memory](#memory) and [Updating](#updating) holds for it too; use its name instead of `four-souls-server:0.3.2`, and `docker pull` it instead of `./build.sh`.
* Prefer a version tag over `latest`: the container then changes only when you say so.

Building it yourself instead (steps 1 and below) gives the same server; the image's settings come from the same Dockerfile.

You need Docker with BuildKit (any Docker from version 23 on). Install it with your distribution's packages or [Docker's guide](https://docs.docker.com/engine/install/).

## 1. Build

Put the Dockerfile and `build.sh` from the repository (`pkg/server/deploy/docker/`) into an empty folder and build:

```sh
mkdir -p ~/four-souls && cd ~/four-souls
base=https://raw.githubusercontent.com/FourSoulsRepo/four_souls/main/pkg/server/deploy/docker
curl -fsSLO "$base/Dockerfile"
curl -fsSLO "$base/build.sh"
chmod +x build.sh
./build.sh
```

`build.sh` finds the newest release, e.g. 0.3.2, and builds one image with two tags: `four-souls-server:0.3.2` (the app version) and `four-souls-server:latest`. The version is also in the `org.opencontainers.image.version` label. The build downloads `four-souls-server-linux-<cpu>.tar.gz` of that release for the machine's CPU (`amd64` or `arm64`).

## 2. Run

```sh
docker run -d --name four-souls --restart unless-stopped --stop-timeout 15 \
  --memory 1g --memory-swap 1g --cpus 1 \
  -p 4774:4774 -v four-souls-data:/data \
  -e FOUR_SOULS_NAME=Basement \
  four-souls-server:0.3.2
docker ps                         # STATUS shows (healthy) after a few seconds
docker logs -f four-souls         # its output
```

* Records and saved games live in the `four-souls-data` volume (`/data` inside the container); they survive updates.
* Settings are the `FOUR_SOULS_*` variables of the Options table, each with its own `-e`. Leave `FOUR_SOULS_RECORDS`, `FOUR_SOULS_SAVES` and `FOUR_SOULS_PORT` as they are; change the outside port with `-p 5000:4774` instead.
* The server runs as the user `four-souls`, not root.
* For the help page on port 80 ([Dedicated server on a VPS](Dedicated-server-on-a-VPS#help-page-in-a-browser)), add `-p 80:8080 -e FOUR_SOULS_WEB_PORT=8080`: the container's user cannot always bind port 80 itself.
* The healthcheck asks `/healthz` every 30 seconds; `docker ps` and `docker inspect` show the result. Docker does not restart an unhealthy container by itself; `--restart unless-stopped` restarts it when it exits.
* `docker stop four-souls` keeps every game in the volume; the next container goes on with them (N-20).
* `--stop-timeout 15` gives the stop more than Docker's default 10 seconds before a kill (the server allows itself up to 10); the server needs about 2 to 3. A killed or crashed container still keeps each game's last checkpoint, up to a minute old (ADR 019, item 11).

Players check it the same way: **Play → Online**, then the server's address.

![The Online screen, with a server that answers](images/screen-online-status.png)

## Memory

The image is sized for a container of 1 CPU and 1 GB: `--memory 1g --memory-swap 1g --cpus 1` above, and the image sets `GOMEMLIMIT=768MiB` (about 75% of 1 GB) and `GOGC=400`; `GOMAXPROCS` is left to Go. Why: [Memory and CPU](Dedicated-server-on-a-VPS#memory-and-cpu).

For a bigger container, change the limit and `GOMEMLIMIT` together, e.g. `--memory 2g --memory-swap 2g -e GOMEMLIMIT=1536MiB`. Without `--memory`, keep the image's `GOMEMLIMIT` under the memory the machine can spare.

## Updating

Run `./build.sh` again. It builds the newest release; the download happens again only when that release is new (otherwise the build finishes at once from its cache). Then replace the container with the new version tag; the volume keeps the data:

```sh
cd ~/four-souls
./build.sh
docker stop four-souls && docker rm four-souls
docker run -d --name four-souls --restart unless-stopped --stop-timeout 15 \
  --memory 1g --memory-swap 1g --cpus 1 \
  -p 4774:4774 -v four-souls-data:/data \
  -e FOUR_SOULS_NAME=Basement \
  four-souls-server:0.3.2             # the tag build.sh printed
docker logs four-souls | grep '^app'   # app 0.3.2, rules engine ...
docker image prune -f                  # removes the old images
```

Replacing the container keeps the running games, as long as the new one gets the same volume; players see a short "Reconnecting…" and play on (see Updating on [Dedicated server on a VPS](Dedicated-server-on-a-VPS)).

To also pick up a newer Alpine base after a new Dockerfile, download the Dockerfile and `build.sh` again first (step 1); the Dockerfile pins the Alpine version.

## A fixed release

To stay on one release instead of the newest, give its version to `build.sh`:

```sh
./build.sh 0.3.1
```

Then run `four-souls-server:0.3.1`. This works for releases that have server archives (from the first release after 0.1.1 on).
