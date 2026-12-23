# 45. mise for tasks and tool versions

* **Status:** Accepted
* **Date:** 2026-12-21
* **Authors:** @HardDie

---

## Context

1. Commands were `make` targets in a `Makefile` (ADR 003).
2. Tool versions lived in `scripts/versions.env`.
   1. `scripts/setup.sh` installed Go, Node, Wails, golangci-lint itself.
   2. Linux: Go and Node archives into `~/.local`, with checksums.
   3. golangci-lint was built into `.cache/bin`, to match the local Go.
3. CI did not run the make targets everywhere.
   1. Jobs used `setup-go`, `setup-node` and their own `go install` lines.
   2. Some jobs ran raw `go test` or `npm run` steps.
   3. Each job copied `versions.env` into its env.
4. The owner asked to move every command and CI to mise (2026-12-21).

## Considered options

1. **mise tasks and mise tools**
   1. Won. One file holds the versions and the commands.
   2. mise installs Go, Node, Wails, golangci-lint, shellcheck per repo.
   3. CI installs the same versions with `jdx/mise-action`.
2. **mise tasks, versions stay in `versions.env`**
   1. Lost. Two version sources; CI still needs setup-go and setup-node.
3. **Keep make**
   1. Lost. The owner chose mise.

## Decision

Use option 1.

1. `mise.toml` holds the tools, the settings and the tasks.
   1. `[tools]`: Go, Node, Wails CLI, golangci-lint, shellcheck.
   2. Go is pinned; doctor checks it reaches `go.mod`'s go line.
   3. Node is a major version; mise takes its newest release.
   4. Wails and golangci-lint are `go:` tools, built with mise's Go.
   5. Playwright stays in `e2e/package.json`.
2. Every make target became a task of the same name.
   1. `mise tasks` lists them; `mise run <task>` runs one.
   2. New tasks for CI steps: `frontend-deps`, `test-images`, `app`.
   3. Also `product-version`, `release-notes`.
   4. `internal` runs `app` with the card images.
3. Variables are environment variables.
   1. `TAGS=webkit2_41 mise run test`, as `make test TAGS=…` was.
   2. A default sits in the task's `env`, through `get_env`.
   3. The shell's value wins; mise's `[env]` would override it.
   4. Fuzz defaults live in the engine repo's `scripts/fuzz.sh` (ADR 047).
4. Timed tasks keep `scripts/timed.sh`.
   1. Task `X` runs `scripts/timed.sh X mise run _X`.
   2. `_X` is the hidden body.
5. Settings.
   1. `task.quiet`: a task prints its output, not its script.
   2. `task.run_auto_install` off: the setup script installs tools.
   3. So a translator never builds golangci-lint by running a task.
6. Scripts are Tera templates.
   1. `{{` and `{#` are template syntax; tasks avoid them.
   2. Go templates stay in `scripts/tag-packages.sh`.
7. `scripts/setup.sh` installs mise and what mise cannot.
   1. Xcode tools; apt or dnf packages; npm deps; Playwright browsers.
   2. Then `mise trust mise.toml` and `mise install`.
   3. Translators: `mise install go node` only.
8. CI runs tasks.
   1. `.github/actions/tools`: mise-action, then Go and npm caches.
   2. It sets `MISE_TRUSTED_CONFIG_PATHS` to the workspace.
   3. Every job installs every tool; one cache key per OS.
   4. The frontend job runs `mise run frontend`, so Vitest too.
9. Windows CI runs `app` and `product-version`.
   1. They set `shell = "bash -o errexit -c"`: Git for Windows' bash.
   2. A project file may not set the Windows default shell.

## Consequences

### Positive

1. One place for tool versions, local and CI.
2. CI runs the same commands as a developer.
3. No Go or Node archive code in `setup.sh`.
4. golangci-lint always builds with the repo's Go.

### Negative and risks

1. Every contributor needs mise; `make` no longer works.
2. mise must trust `mise.toml` once per clone.
3. Raising Go keeps the old golangci-lint build.
   1. `mise install -f` rebuilds it; doctor reports it.
4. A CI cache miss rebuilds Wails and golangci-lint from source.
5. `bash` on Windows runners must be Git's, not WSL's.
6. Finished roadmap steps and CHANGELOG still say `make`.

### Neutral

1. Wiki: Developer setup (tasks, variables), Linters, Test timings.
2. ADR 003's tooling line points here.
