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
cmd/website/           rules website, js/wasm only
cmd/cardgen/           writes engine card stubs from card_db data
cmd/relnotes/          prints a version's release notes from CHANGELOG.md
cmd/stampcheck/        prints version.App: the app and site builds check their -X stamp (GR-98)
internal/assets/       app files, embedded or read from disk
internal/cardinfo/     card display info from card_db, for app and website
internal/diag/         --diagnose: system report, probe runs, frame rates (ADR 035)
internal/enginedir/    finds the rules engine's folder with go list, for cardgen and tests (ADR 055)
internal/instance/     one slot per running app copy
internal/msgerr/       player messages out of the bindings (ADR 021)
internal/replay/       reads a record's live steps and views for the replay player, no engine (ADR 031)
internal/settings/     the player's app settings file
internal/update/       finds, checks and installs app updates (ADR 029)
internal/website/      what the website's .wasm answers, testable in plain Go
pkg/server/            Go module github.com/FourSoulsRepo/server (ADR 054): game rooms and the WebSocket transport (ADR 006)
pkg/server/protocol/   network messages, shared by app and server
pkg/server/lan/        finds hosted games on the LAN (ADR 009)
pkg/server/legal/      fan-game notice used by app and server
pkg/server/version/    app version stamped at link time
pkg/server/tracing/    the trace build tag's profiling (ADR 024)
pkg/server/atomicfile/ writes a file whole or not at all: temp, fsync, rename (GR-26)
pkg/server/internal/config/    the server's settings: flags, ENV, config file
pkg/server/internal/history/   a game's rollback history: base, live steps, checkpoints (ADR 020)
pkg/server/internal/store/     save and restart files: formats, folders, .bad and .lost (N-11, ADR 019)
pkg/server/internal/wsconn/    one WebSocket: send queue, batched frames, token bucket, deadlines
pkg/server/internal/helppage/  the dedicated server's help page on "/" (N-24)
pkg/server/internal/bot/       a bot seat's move; sees only imagined games (ADR 033)
pkg/server/internal/world/     a seat's imagined games, for the arena and the server
pkg/server/internal/tutorial/  tutorial games: fixed start and scripted seats (ADR 043)
pkg/server/internal/arena/     plays and counts bot games for bot_arena and tests
pkg/server/cmd/server/         dedicated server (no UI)
pkg/server/cmd/server_load/    load test: plays whole games against a running server
pkg/server/cmd/bot_arena/      bot arena: whole games between bot levels (mise run bots)
pkg/server/cmd/bot_values/     measures the bots' card values (mise run bot-values)
pkg/server/deploy/             server setups: systemd unit, Dockerfile, compose with Caddy
pkg/server/docs/wiki/          the server's wiki: admin guides, Server, Bots, Load test
pkg/card_db/           Go module: card display data; images/ is a private submodule
pkg/record/            Go module: match record format
frontend/              React + TypeScript (Vite)
e2e/                   Playwright UI tests and screenshots
frontend/src/bridge/   the only code that talks to Wails
frontend/src/store/    the parts of the one store (Client wiki, "The store")
frontend/src/site/     the rules website's page: a second Vite entry (site.html)
docs/                  ideas, roadmap, ADRs, use cases, this wiki
release/               READMEs for the release archives; server.sh packs the servers
.github/               CI, release workflow, shared build and card images actions
scripts/               setup.sh installs mise and the system packages; timed.sh logs run times; tag-packages.sh lists what a build tag changes; check-stamp.sh checks the -X version stamp; engine-files.sh copies the engine files the frontend and e2e read into .cache/engine; engine-version.sh prints the pinned engine version; engine-link.sh and engine-bump.sh link a local engine clone and move the pin
```

## Go modules

Every folder under `pkg/` is its own Go module with its own `go.mod`, so it can later move to a separate repository unchanged. `go.work` at the root joins all modules for local work, and the app's `go.mod` also has `replace` lines so builds work with `GOWORK=off`.

The server is the module `github.com/FourSoulsRepo/server` in `pkg/server` (ADR 054). The app imports it to host games in its own process (`bindings/host`); the server never imports the app. Its public packages are only what the app or the tools import: the root `server`, `protocol`, `lan`, `legal`, `version`, `tracing` and `atomicfile`; the rest is `pkg/server/internal/`. It builds and tests alone (`cd pkg/server && GOWORK=off go test ./...`): its tests that read the frontend or `release/` skip when those files are missing. The card data reaches it from `carddb.Locate` or from the app (`Config.App.Cards`), never from a path guessed from the working folder (GR-85).

The rules engine has its own public repo, [FourSoulsRepo/rules_engine](https://github.com/FourSoulsRepo/rules_engine): the root `go.mod` and `pkg/server/go.mod` pin one version of it (ADR 055). Its card sets are in `cards/`, one package per set. The engine's own `CLAUDE.md` and rules apply there: a linear history, rebase only. Its tests, lint, fuzz targets and random-game sims run there, with its own mise tasks and CI; this repo's tasks only build it. To change it, clone it next to this repo and link it ([Developer setup](Developer-setup#work-on-the-modules-side-by-side)).

The module path prefix is `github.com/FourSoulsRepo`. The rules engine is imported under the alias `engine`:

```go
import engine "github.com/FourSoulsRepo/rules_engine"
```

Rules enforced by the linter (see [Linters](Linters)):

* `pkg/` modules never import the app module or Wails.
* A bot never imports the server or `internal/world`; the server and bots never import `enginetest`. `TestDepguardGlobs` (root package) fails when a depguard `files` glob matches no file, as after a move (GR-82).
* The rules engine never imports `os`, `net`, `time` or `math/rand`, so it stays deterministic and builds for the browser. The engine repo's own `.golangci.yml` enforces it.

## Frontend bridge

`frontend/src/bridge/index.ts` wraps the generated Wails bindings (`frontend/wailsjs/`). Screens import from the bridge only; ESLint rejects any other import of `wailsjs`, but the fake bridge's types. A move to Wails v3, or a browser build for the web client, replaces the bridge and nothing else.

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
| `mise run frontend` | typecheck, lint and Vitest for the frontend; typecheck and lint for `e2e/` |
| `mise run e2e` | `mise run site`, then Playwright UI tests (the app and the rules website) |
| `mise run e2e-small` | the small UI test set CI runs on every push (`e2e/small.ts`, Chromium) |
| `mise run internal` | play-test app with card images; `PLATFORM=windows/amd64` |
| `mise run screenshots` | `mise run e2e`, saving UI screenshots into `.cache/screenshots/` |
| `mise run doctor` | checks the tools each task needs ([Developer setup](Developer-setup)) |
| `mise run engine-link`, `engine-unlink` | build with a local engine clone; back to the pinned version |
| `mise run engine-bump` | pins the newest engine, or `REF=<commit or tag>`, in both `go.mod` |
| `mise run sims` | the bot memory's long stress test (`TestMemoryStress`), then random hub and room sequences |
| `mise run fuzz-game` | each of the game's fuzz targets for `FUZZTIME` ([Fuzz and sequence tests](Fuzz-and-sequence-tests)) |

`mise tasks` prints every task; the variables are in [Developer setup](Developer-setup#tasks). The engine's fuzz and sims tasks are in its repo ([Fuzzing](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Fuzzing.md)).

On Ubuntu 24.04 pass `TAGS=webkit2_41`.
