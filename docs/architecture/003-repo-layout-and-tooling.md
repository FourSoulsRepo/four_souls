# 3. Repo layout, modules, build modes and linters

* **Status:** Accepted
* **Date:** 2026-10-08
* **Authors:** @HardDie

---

## Context

1. One repo holds the app, the server and the website (A-04).
2. Some code may move to its own repo later (A-01, PR-02).
3. The rules engine must build for the browser (A-03, A-09).
4. Files must be editable without a rebuild during development (B-01).
5. Linters must be strict, with security rules (PR-03).

## Considered options

1. **One Go module for everything**
   1. Lost. Splitting a package out later breaks import paths.
2. **Separate Go modules under `pkg/`, joined by `go.work`**
   1. Won. Each module is ready to move; local work stays simple.
3. **`go.work` only, no `replace` in the app module**
   1. Lost. Builds with `GOWORK=off` would fail.
4. **Embed files always**
   1. Lost. Every asset change needs a rebuild.
5. **Build tag `embed` switches between embedded and disk files**
   1. Won. Releases embed; development reads from disk.
6. **ESLint 9 with `eslint-plugin-react`**
   1. Lost. ESLint 9 is end of life; the plugin lacks ESLint 10 support.
7. **ESLint 10 with `@eslint-react/eslint-plugin`**
   1. Won. Supported and strict type-checked presets exist.

## Decision

Use options 2, 5 and 7.

1. Module path prefix: `github.com/FourSoulsRepo`.
   1. Renaming it later is one search-and-replace.
2. Modules
   1. `.`: the app, module `github.com/FourSoulsRepo/four_souls`.
   2. The rules engine: package `rulesengine`, imported as `engine`.
      1. Its own repo, `FourSoulsRepo/rules_engine`; `go.mod` pins it (ADR 055).
   3. `pkg/card_db`: package `carddb`.
   4. `pkg/record`: package `record`.
   5. `go.work` joins those in this repo; the app also has `replace` lines.
   6. `pkg/server`: the server, module `github.com/FourSoulsRepo/server` (ADR 054).
3. Packages in the app module
   1. `pkg/server/protocol`: network messages, in the server module.
      1. Superseded in part by [ADR 054](054-server-module.md): it moved with the server.
      2. It is still one package that app and server share.
   2. `pkg/server/version`: app version, stamped at link time (server module).
   3. `pkg/server/legal`: the fan-game notice (server module).
   4. `internal/assets`: embedded or disk files.
   5. `pkg/server/internal/<name>`: server parts with one job and their own tests.
      1. `history`, `store`, `wsconn`, `helppage` (35.16).
      2. Each knows no `Hub` or `Room`; the server imports them.
      3. They moved with the server into `pkg/server` (35.20, ADR 054).
4. Entry points
   1. `main.go`: the Wails app.
   2. `pkg/server/cmd/server`: the dedicated server.
   3. `cmd/website`: `js/wasm` only.
   4. `bindings/`: Wails bindings, one package per domain (ADR 030).
5. Versions
   1. App: `-X github.com/FourSoulsRepo/server/version.App=…`.
   2. Engine: constant `rulesengine.Version`.
6. Assets
   1. `-tags embed`: files from `internal/assets/files` in the binary.
   2. Default: `$FOUR_SOULS_ASSETS`, then `assets/` next to the binary.
   3. Then `internal/assets/files` (for `wails dev`).
7. Frontend
   1. Only `frontend/src/bridge` imports Wails bindings.
   2. ESLint enforces it.
8. Go linter
   1. golangci-lint v2 config `.golangci.yml`, one for all game modules.
   2. `gosec` and other security linters; strict correctness linters.
   3. `depguard`: `pkg/` never imports the app or Wails.
      1. A root test checks that each depguard `files` glob matches a file (GR-82).
   4. `depguard`: the engine never imports `os`, `net`, `time`, `math/rand`.
      1. The engine repo's own `.golangci.yml` enforces it (ADR 047).
9. Frontend linter
   1. ESLint 10, typescript-eslint strict type-checked.
   2. `@eslint-react` strict type-checked, React Hooks.
   3. `eslint-plugin-security`, `eslint-plugin-no-unsanitized`.
   4. Warnings fail the run.
10. CI (GitHub Actions)
   1. Go build, vet, test, lint for every game module.
   2. Website built for `js/wasm`; the engine repo builds the engine (ADR 047).
   3. Frontend typecheck, lint, build.
   4. App and server for Linux and Windows (x64, ARM), macOS universal.
   5. Each app build runs text-only and with card images (deploy key).
11. Implements from ADR 001: Wails v2, wasm build in CI.

## Consequences

### Positive

1. `pkg/` modules can move to their own repos without code changes.
2. The engine cannot quietly gain OS, network or clock dependencies.
3. Asset edits show up after a restart, without a rebuild.

### Negative and risks

1. golangci-lint must be built with Go ≥ the local toolchain.
   1. An older binary fails with "export data version" errors.
2. Linux builds need `-tags webkit2_41` on Ubuntu 24.04.
3. CI is verified locally only until the repo has a remote.

### Neutral

1. Commands are mise tasks in `mise.toml` (ADR 045; first a `Makefile`).
2. Wiki pages: Repo layout, Build modes, Linters.
