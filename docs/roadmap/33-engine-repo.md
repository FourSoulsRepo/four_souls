# Step 33. The rules engine in its own repo

Goal: `pkg/rules_engine` lives in `FourSoulsRepo/rules_engine`, with its own tests, mise tasks and CI.

Ideas: A-01; decision: ADR 047.

Order: 33.1; 33.2; then 33.3 to 33.5 in parallel; 33.6; 33.7; 33.8 last.

## Owner request (2026-12-23)

1. Move `pkg/rules_engine` to its own git repo.
   1. Local folder: `/Users/oleg/Project/go/FourSoulsRepo/rules_engine`.
   2. Remote: `git@github.com:FourSoulsRepo/rules_engine.git`, public.
2. Tests that check only the engine move with it.
3. A `mise.toml` there runs every check.
4. GitHub Actions run CI there.
5. History in the engine repo is straight: rebase only, no merges.
6. Sub-steps may run in parallel agents in this one session only.
   1. Later sessions go back to one agent at a time (CLAUDE.md 5.21).

## Owner answers (2026-12-23)

1. The game repo keeps the engine as a git submodule at `pkg/rules_engine`.
2. The engine's history is kept, made linear.
3. The engine repo is public.
4. Engine-only wiki pages move to the engine repo.
   1. ADRs stay in the game repo.

## What exists

1. `pkg/rules_engine`: own Go module `github.com/FourSoulsRepo/rules_engine`.
   1. No imports outside its module; no third-party modules.
   2. About 2,200 files, 373 commits touch it, 2 of them merges.
   3. Version: `pkg/rules_engine/version.go`.
2. Joined by `go.work`; required as `v0.0.0` in the game `go.mod`.
3. Engine-only mise tasks in the game `mise.toml`:
   1. `fuzz`, `fuzz-engine`, `fuzz-focused`, `fuzz-sets`, `fuzz-new`, `fuzz-challenge`.
   2. `sims`: its first command only; the memory stress stays.
   3. `wasm`: its engine line.
   4. `test`, `vet`, `lint`: the engine module in `modules` and `packages`.
4. `scripts/fuzz.sh`: runs inside `pkg/rules_engine`.
5. `cmd/cardgen` uses card_db and the engine; it stays in the game repo.
   1. It writes stubs into `pkg/rules_engine/cards/<set>/`.
   2. It writes `pkg/rules_engine/docs/card-status.md`.
6. `.github/workflows/release.yml` tags `rules_engine/vX.Y.Z` in the game repo.
7. Engine-only wiki pages: `Rules-engine`, `Effect-blocks`, `Situation-payload`, `Fuzzing`.
   1. `Adding-a-card` stays: it uses `cmd/cardgen`.
8. The private submodule `pkg/card_db/images` already exists.
   1. CI must never init it without its key.

## Rules for this step

1. ADR 047 is the design; follow it.
2. Engine repo history: linear.
   1. Work in a branch, rebase onto `main`, then fast-forward.
   2. Never `git merge` without `--ff-only`, never a merge commit.
3. Game repo: the usual rules (branch `step-33-engine-repo`, `--no-ff` at the end).
4. Commit after each sub-step; gates as CLAUDE.md 5.7 to 5.10.
5. Engine commits: `mise run check` there passes first.
6. Push to GitHub only with the owner's go-ahead.
7. Parallel sub-steps 33.3 to 33.5.
   1. Each in its own worktree and branch of the engine repo.
   2. Each changes only the files its sub-step names.
   3. The main agent rebases them onto engine `main`, one at a time.
8. Stop after 33.8 for owner review.

## Sub-steps

### 33.1 ADR 047 [x]

1. Goal: the decision is written before any code moves.
2. Tasks:
   1. `docs/architecture/047-engine-repo.md`; row in `INDEX.md`.
   2. ADR 003: the engine module is a submodule (small drift, in place).
3. Done when:
   1. ADR 047 is Accepted and answers every question below.

### 33.2 Engine repo with its history [x]

1. Goal: the engine repo holds today's engine with a straight history.
2. Tasks:
   1. `git subtree split --prefix=pkg/rules_engine` from game `main`.
   2. Make it linear: `git rebase --root` onto nothing; resolve each conflict to the next commit's tree.
   3. The last commit's tree equals today's `pkg/rules_engine`.
   4. Fetch it into the engine repo as `main`.
3. Done when:
   1. `git log --merges` in the engine repo prints nothing.
   2. `git diff` between engine `main` and game `main:pkg/rules_engine` is empty.
   3. Authors and dates match the game repo commits.
4. Result (2026-12-23):
   1. 372 commits: 371 from the split, one for the bots merge.
   2. The bots branch (step 23): 16 commits rebased onto main.
   3. Then one commit with the merge's tree: what the merge resolved.
   4. Engine repo config: `pull.rebase=true`, `merge.ff=only`.

### 33.3 Engine tasks and repo files [x]

1. Goal: `mise run check` in the engine repo runs every check.
2. Tasks:
   1. `mise.toml`: Go and golangci-lint at the game repo's versions.
   2. Tasks: `build`, `vet`, `test`, `lint`, `wasm`, `fuzz*`, `sims`, `check`.
   3. `check`: build, vet, test, lint, wasm; exit code of the first failure.
   4. `.golangci.yml`: a copy of the game's.
   5. `scripts/fuzz.sh`, `scripts/timed.sh` from the game repo, paths fixed.
   6. `LICENSE` (MIT), `NOTICE`, `README.md`, `CLAUDE.md`, `.gitignore`.
   7. `CLAUDE.md` states the rebase-only rule.
3. Done when:
   1. `mise run check` passes in the engine repo.
   2. `mise run fuzz-engine` with `FUZZTIME=10s` runs.

### 33.4 Engine CI [x]

1. Goal: GitHub Actions run `mise run check` on every push and pull request.
2. Tasks:
   1. `.github/workflows/ci.yml`: mise action, Go caches, `mise run check`.
   2. A job that fails on a merge commit in a pull request.
   3. `.github/workflows/tag.yml`: on `main`, tag `vX.Y.Z` from `version.go` if new.
3. Done when:
   1. `actionlint` (or a careful read) finds no error.
   2. The tag workflow skips an existing tag.

### 33.5 Engine docs [x]

1. Goal: the engine's developer pages live in the engine repo.
2. Tasks:
   1. Move the four pages of "What exists" 7 into the engine's `docs/wiki/`.
   2. Paths there lose the `pkg/rules_engine/` prefix.
   3. Their images move with them.
3. Done when:
   1. Every link inside the moved pages resolves in the engine repo.

### 33.6 Game repo uses the submodule [x]

1. Goal: the game builds with the engine as a submodule.
2. Tasks:
   1. `git rm -r pkg/rules_engine`; `git submodule add` the public HTTPS URL.
   2. CI, release and site workflows init this submodule only.
   3. `scripts/setup.sh` and `mise run doctor` init it; never the images one.
   4. Game `mise.toml`: engine out of `modules`, `packages`, `fuzz*`, `sims`, `wasm`.
   5. `scripts/fuzz.sh` removed from the game repo.
   6. `release.yml`: the engine tag step goes; the version is still read.
   7. `cmd/cardgen` still writes into the submodule.
3. Done when:
   1. `mise run build vet test lint` pass; `mise run frontend && mise run e2e` pass.
   2. A fresh clone without the images submodule builds (CLAUDE.md 6.10).

### 33.7 Game repo docs [x]

1. Goal: game docs point to the engine repo.
2. Tasks:
   1. Remove the moved wiki pages; `Home.md`, `_Sidebar.md` link to the engine repo.
   2. `Repo-layout`, `Developer-setup`, `Adding-a-card`, `Releases`: submodule steps.
   3. `CLAUDE.md`: layout, commands (`fuzz`, `sims`, situation tests), the engine workflow.
   4. Every other doc path to a moved page updated.
3. Done when:
   1. A search for the moved page slugs finds only engine repo links.

### 33.8 Final check [x]

1. Goal: both repos are green and consistent.
2. Tasks:
   1. Engine repo: `mise run check`; game repo: every gate.
   2. With the owner's go-ahead: push the engine repo, then the game branch.
   3. Engine CI and game CI pass on GitHub.
3. Done when:
   1. Both CI runs are green; the owner reviews.
4. Done (2026-12-23)
   1. Engine `176a26fd` pushed; engine CI green on `23aeea6b` (an empty commit on it).
   2. Game: `mise run lint`, `frontend`, `e2e` pass (784 passed).
   3. Game branch pushed; CI green but the macOS app jobs and server archives.
   4. Those waited for a GitHub macOS runner.
   5. The owner counted CI as passed (owner, 2026-12-23).
