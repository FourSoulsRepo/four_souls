# 54. The server is its own Go module

* **Status:** Accepted
* **Date:** 2026-12-24
* **Authors:** @HardDie

---

## Context

1. The owner wants a dedicated server that can ship apart from the app (35.1).
   1. Stage 1, a server release artifact, is done (35.19, ADR 018 item 18).
   2. Stage 2, a server module in this repo, is chosen (step 35, owner answer 16).
   3. Stage 3, a separate repo, stays parked (35.21).
2. Before 35.20 the server was `internal/server` in the app module.
   1. Nothing stops app code from leaking into it, or it into the app.
   2. ADR 003 item 3.1 says `internal/protocol` is never split out.
3. A prototype moved it to `pkg/server` with its own `go.mod` (35.1, section I).
   1. 128 files moved; 26 app files changed, imports only.
   2. Build, vet and tests passed in both modules, with and without the images.
   3. The server binary links no Wails; its only third-party module is `gorilla/websocket`.
4. The app hosts a server in its own process (`bindings/host`).
   1. So the app imports the server module; the server never imports the app.
5. The protocol is the contract between the app and the server.
   1. The app needs its types; the frontend tests read its golden file.

## Considered options

1. **Keep `internal/server` in the app module**
   1. Lost. No hard boundary; a later repo split starts from zero.
2. **One server module `pkg/server` that exports the protocol**
   1. Won. One boundary, one `go.mod`; the app imports what it needs.
3. **Two modules: `pkg/server` and `pkg/protocol`**
   1. Lost. Pays off only for third-party clients; two `go.mod` to keep in step.
4. **A separate repo as a submodule, like the engine (ADR 047)**
   1. Lost for now. Needs fetchable `card_db` and `record` paths first (GR-79).

## Decision

Use option 2.

1. Module `github.com/FourSoulsRepo/server` in `pkg/server`.
   1. `go.work` joins it; the app has a `replace` line, as for the other modules.
   2. `pkg/server` never imports the app module or Wails (depguard).
   3. The engine has no `replace` line: both `go.mod` pin one version (ADR 055).
2. Public packages: only what the app or the tools import.
   1. `server` (root): `Start`, `Server`, `Config`, `DefaultConfig`.
   2. `protocol`, `lan`, `legal`, `version`, `tracing`.
   3. `atomicfile`: the app's settings file uses it too (found in the move).
3. Everything else is `pkg/server/internal/…`.
   1. `bot`, `world`, `tutorial`, `arena`.
   2. `history`, `store`, `wsconn`, `helppage`, `config` (35.16).
4. Commands move with it: `pkg/server/cmd/server`, `bot_arena`, `bot_values`, `server_load`.
   1. The server binary keeps its name `four-souls-server`.
5. The server reads no app globals.
   1. App and engine versions come from `version`, stamped at link time.
   2. The stamp path is `github.com/FourSoulsRepo/server/version.App`.
   3. `release/server.sh` checks `-version` (ADR 018 item 18).
   4. App and server keep one version number (owner answer 17).
6. Card loading moves into `pkg/card_db` with an explicit dev path.
   1. No cwd-relative fallback inside the server (GR-85).
   2. `carddb.Locate(devDir)`: embedded, `FOUR_SOULS_CARDS`, `cards/` next to the binary, then `devDir`.
   3. The app passes its own card data in `Config.App.Cards`, found with `pkg/card_db` as `devDir`.
   4. A dedicated server calls `Locate("")`; the e2e servers set `FOUR_SOULS_CARDS`.
7. Contract tests stay where the frontend is.
   1. Go tests that read frontend files skip when the file is missing.
   2. So the module builds and tests alone, as a later repo would.
8. Lint rules keyed on paths move with the code.
   1. A test checks that every depguard `files` glob matches a file (GR-82).
   2. It is `TestDepguardGlobs` in the app's root package.
9. `release/SERVER-NOTICE` stays the server's notice; it lists only what the server links.
10. Server wiki pages live in `pkg/server/docs/wiki/`.
    1. Admin guides, `Server`, `Bots`, `Load-test`.
    2. Links between it and the game's wiki are full GitHub URLs.
    3. ADRs and use cases stay in the game's `docs/`.
11. Server setups live in `pkg/server/deploy/` (ADR 018).
    1. The files that pack a release stay in `release/`.
    2. `server-image.yml` falls back to `deploy/docker` for older tags.

## Consequences

### Positive

1. A hard boundary: the compiler stops app code in the server and the other way round.
2. The server gets its own `go.mod` and dependency list.
3. Stage 3, a repo of its own, starts from a module that builds alone.

### Negative and risks

1. One more `go.mod` to keep tidy.
   1. `go mod tidy` still needs the private images (CLAUDE.md 4.20).
2. Many paths change at once: mise tasks, e2e, CI, release, docs.
3. A missed `-X` path would stamp "dev" silently; the 35.19 check catches it.

### Neutral

1. Wire, save, restart and record formats do not change.
2. The engine, `card_db` and `record` stay their own modules.
3. A protocol version range waits for stage 3.
