# Developer setup

Commands are [mise](https://mise.jdx.dev/) tasks, and mise also installs the tools they need at the versions in `mise.toml` (ADR 045). One script installs mise and everything mise cannot, on macOS and Linux (16.8). `mise run doctor` then checks them. Windows is not covered yet.

Translators need only `--profile translator`; their guides are [Translate the interface](Translate-the-interface) and [Translate cards](Translate-cards).

## Run it

The rules engine is a Go module, [FourSoulsRepo/rules_engine](https://github.com/FourSoulsRepo/rules_engine), pinned in `go.mod` and `pkg/server/go.mod` (ADR 055); Go fetches it. A plain clone is enough:

```sh
git clone https://github.com/FourSoulsRepo/four_souls.git
cd four_souls
```

Never `git clone --recurse-submodules`: it also tries the private card images submodule. `mise run doctor` shows the pinned engine version, and `mise run lint` fails when the two `go.mod` differ.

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

## Work on the modules side by side

To play or to change the game, the plain clone above is enough. To change the rules engine too, clone it next to the game and link the two:

```
any-folder/
├── four_souls/      the game
└── rules_engine/    the rules engine
```

Start in an empty folder:

```sh
git clone https://github.com/FourSoulsRepo/four_souls.git
git clone https://github.com/FourSoulsRepo/rules_engine.git
cd four_souls
scripts/setup.sh
mise run engine-link
mise run dev
```

`scripts/setup.sh` is needed only the first time: it installs the tools and asks before it does. `engine-link` makes the game build with `../rules_engine` from now on. `mise run dev` opens the game, running your engine; on Linux it is `TAGS=webkit2_41 mise run dev`. Cards show as text without the private images.

The engine has its own checks. The first time, let mise read its tasks and install its tools:

```sh
cd ../rules_engine
mise trust && mise install
mise run check
```

Then, in `four_souls/`:

| To | Do |
|---|---|
| see which engine the game uses | `mise run doctor`: the row "engine link" and the notes under the table; no such row means the pinned one |
| try an engine edit in the game | stop `mise run dev` and start it again: it does not watch the engine's folder |
| go back to the pinned engine | `mise run engine-unlink` |
| pin the newest pushed engine | `mise run engine-bump`; another one: `REF=<commit or tag> mise run engine-bump` |
| use a clone in another folder | `ENGINE=<path> mise run engine-link` |

* **Before a commit in the game:** `mise run engine-unlink`, then `mise run lint` and the other checks. They must pass with the pinned engine.
* **Only mise knows the link.** Plain `go` builds with the pinned engine; write `mise exec -- go …`. An IDE needs the variable `GOWORK` set to the full path of `four_souls/.cache/engine/go.work`; remove it after an unlink, which deletes that file.
* **An engine change goes first:** commit and push it there, then pin it here ([Where the commits go](Adding-a-card#where-the-commits-go)).

The modules, and where each one lives:

| Module | What it is | Repo |
|---|---|---|
| `four_souls` | the app | [FourSoulsRepo/four_souls](https://github.com/FourSoulsRepo/four_souls) |
| `rules_engine` | the rules and the cards | its own: [FourSoulsRepo/rules_engine](https://github.com/FourSoulsRepo/rules_engine) |
| `server` | the game server | in the game repo for now, `pkg/server`; it gets its own repo later |
| `card_db` | card names and texts | in the game repo for now, `pkg/card_db` |
| `record` | the match record format | in the game repo for now, `pkg/record` |

A module that gets its own repo becomes one more folder next to these.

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
| `i18n` | Node, `frontend/` npm deps |
| `frontend`, `frontend-deps` | Node, `frontend/` and `e2e/` npm deps |
| `site` | Go, Node, `frontend/` npm deps |
| `e2e`, `e2e-games` | Node, npm deps, Playwright Chromium and WebKit, Go (the test server) |
| `screenshots`, `e2e-small` | the same, Chromium only |
| `app`, `internal`, `dev` | Wails CLI, Go, Node, what `build` needs; `internal` and `test-images`: the private images submodule |
| `server-archives` | Go, `zip`, macOS (`lipo` for the universal binary) |
| `product-version`, `release-notes` | Node; Go. For CI and releases |

`mise run e2e`, `e2e-small` and `screenshots` also run `npm install` and `playwright install` in `e2e/` themselves; the script does it once ahead.

On Linux, the Go tasks that link the app take `TAGS=webkit2_41`: `TAGS=webkit2_41 mise run build` (and `vet`, `test`, `lint`, `internal`). Without it Wails looks for WebKitGTK 4.0, which current distributions no longer ship.

| Variable | Default | Tasks | What it does |
|---|---|---|---|
| `TAGS` | empty | `build`, `vet`, `test`, `lint`, `site`, `app`, `internal`, `dev` | extra Go build tags, e.g. `webkit2_41`; `site`: `cardimages` embeds the thumbnails |
| `VERSION` | `dev` | `site`, `app`, `server-archives`, `product-version`, `release-notes` | the version stamped into the build |
| `PLATFORM` | this machine | `app`, `internal` | Wails target, e.g. `windows/amd64` |
| `SERVER_DIR` | `.cache/server` | `server-archives` | where the archives go |
| `PROFILE` | `developer` | `doctor` | `translator`: the smaller set |
| `E2E_WORKERS` | `5` | `e2e`, `e2e-small`, `screenshots` | Playwright workers at once (19.38) |
| `E2E_BROWSERS` | empty | `e2e` | `chromium` or `webkit`: only that browser; empty is both (37.11) |
| `SPECS`, `REPEAT`, `STALL` | empty, `5`, `300` | `e2e-stress` | specs to run, empty is the changed ones; times each; longest stop of a page in ms ([Frontend tests](Frontend-tests#load-made-on-purpose-402)) |
| `LOCALE`, `AREA` | empty | `i18n`, `screenshots` | one language in full; one area of it ([Client](Client)) |
| `BOT_GAMES`, `BOT_TEAMS`, `BOT_VALUES` | `50`, empty, empty | `bots`, `bot-values` | games per line-up; 2 vs 2 line-ups; flags such as `-missing` ([Bots](https://github.com/FourSoulsRepo/four_souls/blob/main/pkg/server/docs/wiki/Bots.md)) |
| `FUZZTIME` | `60s` | `fuzz-game` | how long each fuzz target runs |
| `SEQ_ITERS`, `SEQ_SEED` | `300`, the clock | `sims` | random hub and room sequences, and the first one's seed ([Fuzz and sequence tests](Fuzz-and-sequence-tests)) |

## By hand

When the script cannot run (another distribution, no `sudo`), install these yourself, then run `mise run doctor`:

1. git.
2. mise: [mise.jdx.dev](https://mise.jdx.dev/getting-started.html).
3. `mise trust mise.toml`, then `mise install` (translators: `mise install go node`).
4. `mise run frontend-deps` (the npm deps of `frontend/` and `e2e/`).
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
