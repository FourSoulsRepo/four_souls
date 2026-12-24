# Repo layout

```
main.go, app.go        Wails desktop app: entry point, binding list; App keeps the Wails context (not bound)
bindings/              Wails bindings, one package per domain (ADR 030)
bindings/about/        About: app versions, the fan-game notice
bindings/prefs/        Prefs: the player's settings, load and save
bindings/assets/       Assets: card list, backs, dice, mats, fonts, icons, sounds; serves the card files
bindings/setup/        Setup: card sets, challenges, deck ratios for the host screen
bindings/join/         Join: LAN games, seat check, server status
bindings/host/         Host: runs a game server inside the app
bindings/records/      Records: saves a match record
bindings/updater/      Updater: checks, downloads and applies app updates
bindings/probe/        Probe: a --diagnose window's variant and result (ADR 035)
cmd/server/            dedicated server (no UI)
cmd/server_load/       load test: plays whole games against a running server
cmd/bot_arena/         bot arena: whole games between bot levels (mise run bots)
cmd/website/           rules website, js/wasm only
cmd/cardgen/           writes engine card stubs from card_db data
internal/arena/        plays and counts bot games for bot_arena and tests
internal/assets/       app files, embedded or read from disk
internal/atomicfile/   writes a file whole or not at all: temp, fsync, rename (GR-26)
internal/bot/          a bot seat's move; sees only imagined games (ADR 033)
internal/cardinfo/     card display info from card_db, for app and website
internal/diag/         --diagnose: system report, probe runs, frame rates (ADR 035)
internal/instance/     one slot per running app copy
internal/lan/          finds hosted games on the LAN (ADR 009)
internal/legal/        fan-game notice used by app and server
internal/msgerr/       player messages out of the bindings (ADR 021)
internal/protocol/     network messages (never split out)
internal/replay/       reads a record's live steps and views for the replay player, no engine (ADR 031)
internal/server/       game rooms and the WebSocket transport (ADR 006)
internal/server/history/   a game's rollback history: base, live steps, checkpoints (ADR 020)
internal/server/store/     save and restart files: formats, folders, .bad and .lost (N-11, ADR 019)
internal/server/wsconn/    one WebSocket: send queue, batched frames, token bucket, deadlines
internal/server/helppage/  the dedicated server's help page on "/" (N-24)
internal/settings/     the player's app settings file
internal/tutorial/     tutorial games: fixed start and scripted seats (ADR 043)
internal/version/      app version stamped at link time
internal/website/      what the website's .wasm answers, testable in plain Go
internal/world/        a seat's imagined games, for the arena and the server
pkg/rules_engine/      submodule of FourSoulsRepo/rules_engine: the rules engine (package rulesengine, ADR 047)
pkg/rules_engine/cards/  card sets: one package per set, one file per card
pkg/card_db/           Go module: card display data; images/ is a private submodule
pkg/record/            Go module: match record format
frontend/              React + TypeScript (Vite)
e2e/                   Playwright UI tests and screenshots
frontend/src/bridge/   the only code that talks to Wails
frontend/src/site/     the rules website's page: a second Vite entry (site.html)
docs/                  ideas, roadmap, ADRs, use cases, this wiki
release/               READMEs for the release archives; server.sh packs the servers
deploy/                server setups: systemd unit, Dockerfile, compose with Caddy
.github/               CI, release workflow, shared build and card images actions
scripts/               setup.sh installs mise and the system packages; timed.sh logs run times; tag-packages.sh lists what a build tag changes
```

## Go modules

Every folder under `pkg/` is its own Go module with its own `go.mod`, so it can later move to a separate repository unchanged. `go.work` at the root joins all modules for local work, and the app's `go.mod` also has `replace` lines so builds work with `GOWORK=off`.

The rules engine has moved: `pkg/rules_engine` is a git submodule of the public [FourSoulsRepo/rules_engine](https://github.com/FourSoulsRepo/rules_engine) (ADR 047). Init it with `git submodule update --init pkg/rules_engine` ([Developer setup](Developer-setup)). The engine's own `CLAUDE.md` and rules apply inside it: a linear history, rebase only. Its tests, lint, fuzz targets and random-game sims run there, with its own mise tasks and CI; this repo's tasks only build it.

The module path prefix is `github.com/FourSoulsRepo`. The rules engine is imported under the alias `engine`:

```go
import engine "github.com/FourSoulsRepo/rules_engine"
```

Rules enforced by the linter (see [Linters](Linters)):

* `pkg/` modules never import the app module or Wails.
* The rules engine never imports `os`, `net`, `time` or `math/rand`, so it stays deterministic and builds for the browser. The engine repo's own `.golangci.yml` enforces it.

## Frontend bridge

`frontend/src/bridge/index.ts` wraps the generated Wails bindings (`frontend/wailsjs/`). Screens import from the bridge only; ESLint rejects any other import of `wailsjs`. A move to Wails v3, or a browser build for the web client, replaces the bridge and nothing else.

The rules website (`frontend/site.html`, `frontend/src/site/`) shares `t()`, the locale files and the plain helpers with the app, but has no Wails: ESLint rejects any import of the bridge or the store from `src/site/` ([Website wasm](Website-wasm)).

## Tasks

| Task | What it does |
|--------|--------------|
| `mise run build` | `go build` in every module |
| `mise run vet` | `go vet` in every game module, plus embed mode |
| `mise run test` | one `go test` over every game module, plus embed mode on the packages it changes; logs its time |
| `mise run lint` | golangci-lint in every game module, plus embed mode |
| `mise run wasm` | builds the website for `js/wasm` (the engine repo builds the engine itself) |
| `mise run site` | the rules website: `site.wasm.gz` into `.cache/site/` (size budget, Node smoke test), then the page into `frontend/dist-site/` ([Website wasm](Website-wasm)) |
| `mise run frontend` | typecheck, lint and Vitest for the frontend |
| `mise run e2e` | `mise run site`, then Playwright UI tests (the app and the rules website) |
| `mise run internal` | play-test app with card images; `PLATFORM=windows/amd64` |
| `mise run screenshots` | `mise run e2e`, saving UI screenshots into `.cache/screenshots/` |
| `mise run doctor` | checks the tools each task needs ([Developer setup](Developer-setup)) |
| `mise run sims` | the bot memory's long stress test (`TestMemoryStress`), then random hub and room sequences |
| `mise run fuzz-game` | each of the game's fuzz targets for `FUZZTIME` ([Fuzz and sequence tests](Fuzz-and-sequence-tests)) |

`mise tasks` prints every task; the variables are in [Developer setup](Developer-setup#tasks). The engine's fuzz and sims tasks are in its repo ([Fuzzing](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Fuzzing.md)).

On Ubuntu 24.04 pass `TAGS=webkit2_41`.
