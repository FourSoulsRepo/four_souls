# 47. The rules engine in its own repo

* **Status:** Superseded by [055](055-engine-as-go-module.md)
* **Date:** 2026-12-23
* **Authors:** @HardDie

---

## Context

1. The engine was built to move out later (A-01, ADR 003).
   1. Own Go module, own version, own `docs/`.
   2. It imports nothing outside its module.
2. The owner moves it to `FourSoulsRepo/rules_engine` (2026-12-23).
   1. The repo is public.
   2. Its history must be straight: rebase only.
3. Its tests, fuzz targets and sims run there, with their own CI.
4. The game repo must still build from a public clone (CLAUDE.md 6.7).
5. `cmd/cardgen` writes engine files and reads card_db.

## Considered options

1. **Git submodule at `pkg/rules_engine`**
   1. Won. Paths, `go.work`, `replace`, cardgen and the wasm build stay.
   2. A public HTTPS URL needs no key in a public clone.
2. **Go module required by version tag**
   1. Lost. Every engine change needs a tag before the game sees it.
   2. cardgen would write into a folder outside the game repo.
3. **History: one fresh commit**
   1. Lost. Blame and the reasons in commit messages would be lost.
4. **History: subtree split, then rebased into one line**
   1. Won. Authors, dates and messages kept; no merge commits.

## Decision

Use options 1 and 4.

1. The engine repo
   1. Remote: `https://github.com/FourSoulsRepo/rules_engine.git`.
   2. The module path stays `github.com/FourSoulsRepo/rules_engine`.
   3. Its root is the old `pkg/rules_engine`.
2. History
   1. `git subtree split --prefix=pkg/rules_engine`, then `git rebase --root`.
   2. The newest tree equals the game's `pkg/rules_engine` at the move.
   3. From then on: branch, rebase onto `main`, fast-forward only.
   4. CI fails a pull request that holds a merge commit.
3. Checks in the engine repo
   1. Its own `mise.toml`: Go and golangci-lint at the game's versions.
   2. `mise run check`: build, vet, test, lint, `js/wasm` build.
   3. The fuzz tasks and the engine sims live there.
   4. `.golangci.yml`: a copy of the game's, depguard rules included.
   5. GitHub Actions run `mise run check` on push and pull request.
4. Versions
   1. `Version` in `version.go` still marks rules behavior.
   2. The engine repo tags `vX.Y.Z` when a new `Version` reaches `main`.
   3. The game release no longer tags `rules_engine/vX.Y.Z`.
5. The game repo
   1. `pkg/rules_engine` is a submodule; `go.work` and `replace` stay.
   2. CI and setup init this submodule only, never the private images one.
   3. Its Go tasks build the engine but no longer test, vet or lint it.
   4. cardgen still writes into the submodule; that change is an engine commit.
   5. The server module `pkg/server` has its own `replace` line: `../rules_engine` (ADR 054).
6. Engine change, in order
   1. Commit in the engine repo and push it.
   2. Then commit the submodule bump in the game repo.
7. Docs
   1. Engine-only wiki pages move to the engine's `docs/wiki/`.
   2. ADRs stay in the game repo; the engine `CLAUDE.md` points here.

## Consequences

### Positive

1. Engine checks run on their own, faster than the whole game's.
2. The engine can be used by other projects without the game.
3. No path or import changes in the game code.

### Negative and risks

1. Each engine change takes two commits, in two repos.
2. A game commit pointing to an unpushed engine commit breaks CI.
3. Tool versions are kept equal in two `mise.toml` files by hand.
4. A plain `--recurse-submodules` clone also tries the private images.

### Neutral

1. Supersedes nothing; ADR 003 now names the engine module a submodule.
2. Card data (`pkg/card_db`) and records (`pkg/record`) stay in the game repo.
