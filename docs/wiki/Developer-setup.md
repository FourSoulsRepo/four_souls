# Developer setup

Commands are [mise](https://mise.jdx.dev/) tasks, and mise also installs the tools they need at the versions in `mise.toml` (ADR 045). One script installs mise and everything mise cannot, on macOS and Linux (16.8). `mise run doctor` then checks them. Windows is not covered yet.

Translators need only `--profile translator`; their guides are [Translate the interface](Translate-the-interface) and [Translate cards](Translate-cards).

## Run it

The rules engine is a submodule of [FourSoulsRepo/rules_engine](https://github.com/FourSoulsRepo/rules_engine) at `pkg/rules_engine` (ADR 047); every Go build needs it. Clone, then init that submodule only:

```sh
git clone https://github.com/FourSoulsRepo/four_souls.git
cd four_souls
git submodule update --init pkg/rules_engine
```

Never `git clone --recurse-submodules`: it also tries the private card images submodule. The setup script inits the engine submodule itself (after its question), and `mise run doctor` shows a missing one.

The engine's own tests, fuzz targets and long random games run in its repo, with its own mise tasks: see its [README](https://github.com/FourSoulsRepo/rules_engine) and [Fuzzing](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Fuzzing.md). Here `mise run sims` runs the bot memory's long stress test (`TestMemoryStress`) and the random hub and room sequences, and `mise run fuzz-game` the game's own fuzz targets ([Fuzz and sequence tests](Fuzz-and-sequence-tests)).

Then, from the repository root:

| System | Command |
|---|---|
| macOS (Homebrew) | `scripts/setup.sh --profile developer` |
| Debian, Ubuntu (apt) | `scripts/setup.sh --profile developer` |
| Fedora (dnf) | `scripts/setup.sh --profile developer` |

Use `--profile translator` for the smaller set. Then:

```sh
mise run doctor                      # the developer profile
PROFILE=translator mise run doctor   # only what a translator needs
```

The script first checks every tool and prints a table: found version, wanted version, status. Then it prints its plan, every command it will run, `sudo` ones included, and asks once. It changes nothing before that answer.

| Flag | What it does |
|---|---|
| `--profile translator` or `developer` | which tools; `developer` is the default |
| `--check` | only the table, no installs; `mise run doctor` runs this |
| `--yes` | no question; for scripts and containers |

A second run skips what is already there at the right version, so it is safe to run again after a `git pull`.

## What each profile installs

| Tool | translator | developer | macOS | Linux |
|---|---|---|---|---|
| git | yes | yes | Xcode Command Line Tools | apt / dnf |
| mise | yes | yes | `brew install mise` | its installer ([mise.run](https://mise.run)) into `~/.local/bin` |
| Go, Node.js | yes | yes | `mise install go node` | same |
| Wails CLI, golangci-lint, shellcheck | | yes | `mise install` | same |
| npm deps of `frontend/` and `e2e/` | yes | yes | `npm ci` | `npm ci` |
| Playwright Chromium and WebKit | yes | yes | `npx playwright install` | same, plus their system libraries; Fedora: Chromium only |
| C compiler, GTK 3, WebKitGTK 4.1 dev | | yes | Xcode Command Line Tools | apt / dnf |

Translators need Go too: the UI tests behind `mise run screenshots` start the real game server with `go run`.

Tool versions live in one file, `mise.toml` (`[tools]`); the script, `mise run doctor` and CI read it. Playwright's version comes from `e2e/package.json`. mise keeps its tools in its own folder (`~/.local/share/mise`), apart from any Go or Node from Homebrew or the system, and puts them on `PATH` for every task. Go must also reach the `go` line of `go.mod`, and golangci-lint must be built with a Go at least as new as the repo's ([Linters](Linters)); `mise run doctor` checks both.

The script runs `mise trust mise.toml` once: mise reads a repository's tasks and settings only after that. Outside a task, `mise exec -- go version` runs a tool at the repo's version; `mise activate` in your shell profile puts them on `PATH` whenever you are in the repo ([mise docs](https://mise.jdx.dev/getting-started.html)).

## Tasks

`mise tasks` lists every task; `mise run <task>` runs one. A task's variables are environment variables before the command:

```sh
TAGS=webkit2_41 mise run test
LOCALE=de AREA=lobby mise run i18n
```

| Task | Needs |
|---|---|
| `doctor` | bash, mise |
| `build`, `vet`, `test` | Go; Linux: C compiler, GTK 3 and WebKitGTK 4.1 dev packages, `TAGS=webkit2_41`; macOS: Xcode Command Line Tools |
| `wasm`, `sims`, `fuzz-game`, `bots`, `bot-values` | Go |
| `lint` | golangci-lint, Go, plus what `i18n` needs; shellcheck if found |
| `i18n`, `frontend`, `frontend-deps` | Node, `frontend/` npm deps |
| `site` | Go, Node, `frontend/` npm deps |
| `e2e`, `e2e-games` | Node, npm deps, Playwright Chromium and WebKit, Go (the test server) |
| `screenshots` | the same, Chromium only |
| `app`, `internal`, `dev` | Wails CLI, Go, Node, what `build` needs; `internal` and `test-images`: the private images submodule |
| `server-archives` | Go, `zip`, macOS (`lipo` for the universal binary) |
| `product-version`, `release-notes` | Node; Go. For CI and releases |

`mise run e2e` and `mise run screenshots` also run `npm install` and `playwright install` in `e2e/` themselves; the script does it once ahead.

On Linux, the Go tasks that link the app take `TAGS=webkit2_41`: `TAGS=webkit2_41 mise run build` (and `vet`, `test`, `lint`, `internal`). Without it Wails looks for WebKitGTK 4.0, which current distributions no longer ship.

| Variable | Default | Tasks | What it does |
|---|---|---|---|
| `TAGS` | empty | `build`, `vet`, `test`, `lint`, `site`, `app`, `internal`, `dev` | extra Go build tags, e.g. `webkit2_41`; `site`: `cardimages` embeds the thumbnails |
| `VERSION` | `dev` | `site`, `app`, `server-archives`, `product-version`, `release-notes` | the version stamped into the build |
| `PLATFORM` | this machine | `app`, `internal` | Wails target, e.g. `windows/amd64` |
| `SERVER_DIR` | `.cache/server` | `server-archives` | where the archives go |
| `PROFILE` | `developer` | `doctor` | `translator`: the smaller set |
| `E2E_WORKERS` | `5` | `e2e`, `screenshots` | Playwright workers at once (19.38) |
| `LOCALE`, `AREA` | empty | `i18n`, `screenshots` | one language in full; one area of it ([Client](Client)) |
| `BOT_GAMES`, `BOT_TEAMS`, `BOT_VALUES` | `50`, empty, empty | `bots`, `bot-values` | games per line-up; 2 vs 2 line-ups; flags such as `-missing` ([Bots](Bots)) |
| `FUZZTIME` | `60s` | `fuzz-game` | how long each fuzz target runs |
| `SEQ_ITERS`, `SEQ_SEED` | `300`, the clock | `sims` | random hub and room sequences, and the first one's seed ([Fuzz and sequence tests](Fuzz-and-sequence-tests)) |

## By hand

When the script cannot run (another distribution, no `sudo`), install these yourself, then run `mise run doctor`:

1. git; then `git submodule update --init pkg/rules_engine` in the clone.
2. mise: [mise.jdx.dev](https://mise.jdx.dev/getting-started.html).
3. `mise trust mise.toml`, then `mise install` (translators: `mise install go node`).
4. `mise run frontend-deps`, then `cd e2e && mise exec -- npm ci`.
5. `cd e2e && mise exec -- npx playwright install --with-deps chromium webkit` (on apt systems; elsewhere install the libraries Playwright names when a browser fails to start).
6. Developers only: a C compiler and pkg-config; on Linux the GTK 3 and WebKitGTK 4.1 development packages (Arch: `base-devel gtk3 webkit2gtk-4.1`).

The private card images submodule is separate: without access the app builds and shows cards as text ([Build modes](Build-modes)).

## Troubleshooting

* **"Unsupported system"**: the script knows Homebrew, apt and dnf, on x86_64 and arm64. Install by hand as above; `mise run doctor` still works anywhere.
* **mise "not on PATH"**: the installer put it into `~/.local/bin`, but your shell does not look there. Add the folder to `PATH` and open a new terminal.
* **mise.toml "missing" (not trusted)**: mise ignores the repo's tools and tasks until you run `mise trust mise.toml`; the script does it after a yes.
* **A tool "missing" after a `git pull`**: `mise.toml` names a new version. Run the script again, or `mise install`.
* **"golangci (go)" wrong**, or lint errors like "export data version 4 is greater than maximum supported version": golangci-lint was built with an older Go than `mise.toml` now names. `mise install -f go:github.com/golangci/golangci-lint/v2/cmd/golangci-lint` rebuilds it.
* **`go` in your shell is another version**: the shell's `go` is not mise's. Tasks always use mise's; outside one, `mise exec -- go …` or `mise activate`.
* **npm deps "stale"**: `package-lock.json` changed since the last install, for example after a `git pull`. Run the script again, or `npm ci` in that folder.
* **"browser libs" missing**, or a browser fails to start on Linux with a missing `.so` file: the browsers' system libraries are missing. Run the script again; on apt systems it runs `npx playwright install-deps chromium webkit`, which asks for `sudo` itself. `mise run doctor` asks Playwright (apt) or rpm (dnf) whether they are there.
* **WebKit on Fedora**: Playwright's WebKit build links Ubuntu's libraries (ICU 74, GStreamer and more), so it does not start there. The script installs Chromium only, and `mise run doctor` shows WebKit as skipped. `mise run screenshots` and `mise run i18n` work; `mise run e2e`, which runs WebKit too, needs Debian or Ubuntu (a container works). `cd e2e && npx playwright test --project chromium` runs the Chromium half.
* **`mise run build` on Linux fails on `webkit2gtk-4.0`**: add `TAGS=webkit2_41`.
* **macOS asks for the Xcode Command Line Tools**: run `xcode-select --install`, then the script again.
* **Homebrew is missing**: install it from [brew.sh](https://brew.sh), then run the script again. The script never installs Homebrew itself.
