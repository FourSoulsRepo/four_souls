# Step 36. The rules engine as a Go module

Goal: the game takes the engine from `go.mod`; the submodule at `pkg/rules_engine` is gone.

Ideas: A-01; decision: ADR 055 (supersedes ADR 047).

Order: 36.1 to 36.5, one at a time.

## Owner request (2026-12-26)

1. Replace the engine submodule with a Go module.
2. First the ADR and this plan, for review; no code yet.

## Questions for the owner

1. **Owner:** is ADR 055 accepted as written?
2. **Owner:** where does your engine clone live?
   1. Proposed: `../rules_engine`, the clone from step 33.
   2. It is at `23aeea6`, behind the pin `e69aea3`; pull it first.

## Owner answers (2026-12-26)

1. ADR 055 is accepted as written; do the whole step, 36.1 to 36.5.
   1. Its status changes with the switch, in 36.2.
2. The default clone path stays `../rules_engine`.
3. Ask before any push.
4. Add an easy setup guide: clone every Go module into sibling folders.
   1. The server becomes a module in its own repo later; the guide must fit it.
   2. Today only the engine has its own repo.
   3. `server`, `card_db` data and `record` still live in the game repo.

## What exists

1. The engine is required as `v0.0.0` with a `replace` line.
   1. In `go.mod` and `pkg/server/go.mod`; `go.work` lists it too.
2. Go code that reads engine files by path:
   1. `cmd/cardgen/main.go`: the defaults of `-out` and `-report-file`.
   2. `cmd/cardgen/report_test.go`: three tests.
   3. `internal/website/stack_test.go`: `TestEventRulesExist`.
   4. `pkg/server/internal/history/checkpoint_test.go`: `TestSoftBarrierKinds`.
      1. It skips when the folder is missing.
   5. `lint_rules_test.go`: skips a folder named `rules_engine`.
3. Frontend and e2e code that does:
   1. `frontend/src/site/rules.ts`, `markdown.test.ts`: `docs/rules/*.md`.
   2. `frontend/src/history.test.ts`: `testdata/event_kinds.txt`.
   3. `frontend/src/site/stack.test.ts`: `lucky-foot-bomb.json`.
   4. `frontend/vite.config.ts`: `server.fs.allow`.
   5. `e2e/tests/site.spec.ts`: `fileSituation`, Base Game situations.
4. Setup that inits the submodule:
   1. `.github/actions/tools/action.yml`.
   2. `scripts/setup.sh`: `check_engine` and the `engine` step.
5. `mise run update-deps` runs `go get -t -u` in every module.
   1. Without a guard it moves the engine to its newest tag.

## Rules for this step

1. ADR 055 is the design; follow it.
2. Branch `step-36-engine-module`; gates as CLAUDE.md 5.7 to 5.10.
3. Every sub-step ends with a repo that builds and passes its gates.
4. No engine code changes in this step.
5. Never delete `pkg/rules_engine` before checking it.
   1. No uncommitted files, no stash, no unpushed branch.
   2. Anything found: stop and ask the owner.
6. Push only with the owner's go-ahead.
7. Stop after 36.5 for owner review.

## Sub-steps

### 36.1 Find engine files through the module [x]

1. Goal: nothing but `go.mod`, `go.work` and setup knows the folder.
2. The submodule stays; `go list -m` then names `pkg/rules_engine`.
3. Tasks:
   1. A test helper that returns the engine's folder from `go list -m`.
      1. One in the app, one in `pkg/server`: the modules share no test code.
   2. The Go tests of "What exists" 2 use it.
   3. `TestSoftBarrierKinds` fails, not skips, on a missing file.
   4. `cmd/cardgen`: `-out` and `-report-file` default to that folder.
      1. It stops with a hint when the folder is in the module cache.
      2. A test covers that stop.
   5. `_engine-files` task: copies into `.cache/engine/`.
      1. `docs/rules/`, `testdata/event_kinds.txt`, `cards/b2/testdata/situations/`.
      2. It empties its target first, so no old file stays.
      3. The copies are writable: module cache files are read-only.
   6. `frontend`, `site`, `e2e`, `e2e-games`, `screenshots` and `dev` run it first.
   7. The frontend and e2e code of "What exists" 3 reads `.cache/engine/`.
   8. The site build fails when it finds no rules file.
4. Done when:
   1. A search for `rules_engine/` in Go, TS and `mise.toml` finds only comments and imports.
   2. `mise run test lint frontend site e2e` pass.
   3. The built site shows the same rules topics as before.
5. Result (2026-12-26):
   1. App helper: `internal/enginedir`; `cmd/cardgen` uses it too.
   2. The server's helper is in its history test.
   3. `scripts/engine-files.sh` makes the copy; `_engine-files` runs it.
      1. It replaces only its own folders, so a `go.work` there stays (36.3).
   4. The built site: the same 12 rules files, the same text.
   5. Tried in a scratch clone with the engine from the module cache.
      1. The copy, `cardgen` and the Go tests of "What exists" 2 work.
   6. For 36.2: drop both `require` lines before `go get`.
      1. With only `replace` gone, Go looks for `v0.0.0` and fails.
      2. `go get` then marks the engine `// indirect`; fix that by hand.

### 36.2 Switch to the module [x]

1. Goal: the engine comes from `go.mod`.
2. Tasks:
   1. Check `pkg/rules_engine` (rule 5), then remove the submodule.
      1. `.gitmodules` keeps the images entry.
   2. Both `go.mod`: drop `replace`, require the commit pinned today.
      1. It stays a direct requirement, not `// indirect`.
   3. `go.work`: drop the `use` line.
   4. A check in `mise run lint`: both `go.mod` name one engine version.
   5. `update-deps` keeps the engine version.
   6. CI action: the submodule step goes.
   7. `setup.sh`: the submodule step goes; `doctor` shows the pinned version.
   8. `lint_rules_test.go`: the `rules_engine` skip goes.
   9. `mise.toml`, `release.yml`: comments that say submodule.
   10. ADR 055 Accepted; ADR 047 Superseded; both rows in `INDEX.md`.
   11. ADR 003 and ADR 054: small drift, in place.
3. Done when:
   1. A fresh clone with no submodule builds: `wails build -m -tags embed`.
   2. `mise run build vet test lint wasm` pass.
   3. `mise run frontend` and `mise run e2e` pass.
   4. `rulesengine.Version` and the engine commit are the same as before.
4. Result (2026-12-26):
   1. The pin: `v0.5.21-0.20261223210736-e69aea3e1fe9`, engine 0.5.20.
      1. Its files equal commit `e69aea3`, file by file.
   2. `scripts/engine-version.sh` prints the pin.
      1. It fails on two versions, a missing one, or a `replace` line.
      2. `lint`, `doctor` and `update-deps` use it.
   3. `update-deps` names the engine with its version, so `-u` leaves it.
      1. Tried in a scratch clone pinned to `v0.5.15`: it stayed.
      2. The old task moved it to `v0.5.20`.
   4. The submodule held only a timing log that git ignores.
      1. Kept as `.cache/timings/rules_engine-runs.tsv`.
      2. `.git/modules/pkg/rules_engine` stays on the owner's disk.
   5. Docs that told a reader to init the submodule are fixed already.
      1. Card work steps wait for `engine-link`: 36.3, 36.4.

### 36.3 Work on a local engine [x]

1. Goal: engine and game can change together without touching tracked files.
2. Tasks:
   1. `engine-link`, `engine-unlink`, `engine-bump` tasks (ADR 055, items 2 and 3).
   2. `mise.local.toml` in `.gitignore`.
   3. `engine-link` keeps other keys of an existing `mise.local.toml`.
   4. `doctor` says linked or pinned, with the commit.
   5. A missing clone: `engine-link` stops and prints the `git clone` command.
   6. The script keeps its modules in one list: name, repo, sibling folder.
      1. The list holds the engine only; a server repo adds one line later.
3. Done when:
   1. Linked: `mise run build`, `mise run dev` and `cardgen` use the clone.
   2. Linked, then unlinked: `git status` is clean.
   3. `engine-bump` to the pinned commit changes nothing.
   4. `engine-bump` to an unpushed commit fails and changes nothing.
4. Result (2026-12-26):
   1. `scripts/engine-link.sh`: link, unlink, state; it holds the module list.
      1. The workspace: the modules of `go.work`, plus the clone.
   2. `scripts/engine-bump.sh`: a failure restores all four files.
      1. It drops the old version's lines from `go.sum`.
   3. `lint`, `test` and `doctor` name a linked clone.
   4. `update-deps` ignores the link.
   5. Tried in a scratch clone, with a marker in the engine's version.
      1. The server, `wails build -m` and `mise run dev` had it.
      2. `cardgen -report` wrote into the clone.
   6. Tests: `internal/enginedir/scripts_test.go`, without the network.
   7. For 36.4: `mise run dev` does not watch the clone.
      1. Restart it after an engine change.

### 36.4 Docs [x]

1. Goal: no doc tells a reader to init the engine submodule.
2. Tasks:
   1. `README.md`: the clone steps.
   2. `CLAUDE.md`: 3.7, 3.20, 4.10, 4.13, 4.29, 5.27.
   3. Wiki: `Developer-setup`, `Repo-layout`, `Adding-a-card`, `Releases`, `Linters`, `Website-wasm`.
   4. Paths `pkg/rules_engine/…` in the wiki name the engine repo.
   5. The engine repo's own `CLAUDE.md` and `README.md`, if they name the submodule.
      1. That is an engine commit; it needs no bump.
   6. `Developer-setup`: a short section "Work on the modules side by side".
      1. The folder tree: `four_souls_wails/` and `rules_engine/` as siblings.
      2. Commands from clone to a linked, running game, in order.
      3. How to check the link, unlink, and move the pin.
      4. A table of the modules: its repo, or "in the game repo" for now.
      5. `README.md` links to it.
3. Done when:
   1. A search for "submodule" finds only the images and history.
   2. The "Adding a card" steps work from start to end on a scratch card.
   3. The side-by-side commands work as written, in an empty folder.
4. Result (2026-12-26):
   1. The guide: `Developer-setup`, "Work on the modules side by side".
      1. The clone command makes `four_souls/`, so the tree shows that name.
      2. Run in an empty folder; the game came from the local repo.
      3. `setup.sh` ran with `--check` only; `mise run dev` opened the game.
   2. "Adding a card" walked with a scratch card, from stub to new pin.
      1. The push went to a scratch copy of the engine repo.
      2. The commands use `mise exec -- go`: plain `go` ignores the link.
      3. It lacked the `Version` raise and the golden file; added.
      4. A card in an old set shifts its shuffles; the page now says so.
   3. The old paths in ADRs 005, 026, 028, 034 and three use cases are fixed.
   4. Engine docs: branch `step-36-docs` of the engine repo, not merged.
      1. It needs a merge and a push; no new pin.
   5. Left: one engine test message still says `pkg/rules_engine/docs/rules`.
      1. It is in `enginetest/situations.go`; this step changes no engine code.

### 36.5 Final check [ ]

1. Goal: the game is green without the submodule, locally and on GitHub.
2. Tasks:
   1. A fresh public clone: `scripts/setup.sh`, then every gate.
   2. `mise run internal`: the build with card images.
   3. With the owner's go-ahead: push the branch; CI, site and server image jobs.
3. Done when:
   1. CI is green; the owner reviews.
4. Result, local part (2026-12-26):
   1. Open: the push, CI and the owner's review; so the box stays empty.
   2. A fresh clone of `75fbc9d4`, no submodule, empty Go caches.
      1. Go downloaded the pinned engine; `go.sum` matched.
      2. `setup.sh --check` passed after `npm ci` in `frontend/` and `e2e/`.
   3. Every gate passed there: `build`, `vet`, `test`, `lint`, `wasm`, `frontend`, `site`, `e2e`.
      1. e2e: 790 passed, 26 skipped: 24 whole-game tests, 2 WebKit growth checks.
      2. `wails build -m -tags embed` works, also without `.cache/engine/`.
   4. `mise run internal` and `test-images` passed in the owner's repo.
      1. `internal` leaves a file mode change in `frontend/wailsjs/go/`.
      2. It is older than this step; not fixed here.
   5. No workflow expects the engine submodule or its folder.
      1. The server image takes the release's binaries; it builds no Go.
   6. The Linux and Windows packages without cgo build and vet.
      1. `server-archives` passed on macOS.
      2. In a Linux container: the engine scripts and the tests that read engine files.
   7. Not tried before CI: the Linux and Windows app builds.
5. Result on GitHub (2026-12-29): CI is green on `0ace5aae`, the step 37 branch.
   1. That branch holds this step; both were pushed together.
   2. All 13 jobs pass: Linux, Windows and macOS apps, with and without images.
   3. No job failed; three attempts were canceled while macOS jobs waited for a machine.
   4. Open: the owner's review. The site and server image jobs run after the merge and a release.
