# 55. The rules engine as a versioned Go module

* **Status:** Accepted
* **Date:** 2026-12-26
* **Authors:** @HardDie

---

## Context

1. ADR 047 put the engine in its own public repo.
   1. The game reads it as a git submodule at `pkg/rules_engine`.
2. ADR 047 rejected a plain Go module for two reasons.
   1. "Every engine change needs a tag": not so.
      1. `go get <module>@<commit>` takes any pushed commit.
      2. Go writes it as a pseudo-version.
   2. "cardgen would write outside the game repo": still true.
3. The submodule has a cost.
   1. A public clone needs an extra init step before any Go build.
   2. `--recurse-submodules` also tries the private images.
   3. A game commit can point to an unpushed engine commit.
4. A trial in a scratch clone (2026-12-26), engine at `e69aea3`:
   1. The submodule, its `replace` and its `use` line were removed.
   2. `go get` worked without the private images.
   3. `./cmd/...`, `./pkg/server/...` and the website wasm built.
   4. Not tried: the Wails build, the frontend, e2e.
5. Code that reads engine files by path breaks without the folder.
   1. Go: tests in `cmd/cardgen`, `internal/website`, `pkg/server/internal/history`.
   2. The history test skips when the folder is missing, so it fails silently.
   3. Frontend: rules text, event kinds and one situation file.
   4. e2e: Base Game situation files in `site.spec.ts`.
6. The module download holds those files: docs and `testdata` too.

## Considered options

1. **Keep the submodule (ADR 047)**
   1. Lost. Extra clone step; the pin is not in `go.mod`.
   2. It is handier for daily card work; option 2 keeps that with a link.
2. **Go module, pinned to any pushed commit of engine `main`**
   1. Won. A plain clone builds; `go.sum` checks the content.
3. **Go module, pinned to tags only**
   1. Lost. Tags mark rules behavior; other engine changes get none.
4. **Local engine work: a `replace` line, removed before the commit**
   1. Lost. It edits tracked files; easy to commit by mistake.
5. **Local engine work: an untracked workspace file, chosen by `GOWORK`**
   1. Won. Tracked files stay clean; the trial built against a local clone.
6. **Frontend files: a copy committed in the game repo**
   1. Lost. Two copies of the rules text drift apart.
7. **Frontend files: Vite reads the module cache directly**
   1. Lost. Its path holds the version and lies outside the repo.
8. **Frontend files: a task copies them into `.cache/engine/`**
   1. Won. One fixed path; always from the engine Go builds with.

## Decision

Use options 2, 5 and 8.

1. The pin
   1. The root `go.mod` and `pkg/server/go.mod` require the same version.
   2. No `replace` for the engine; `go.work` does not list it.
   3. The pinned commit is on engine `main`.
   4. A check in `mise run lint` fails when the two versions differ.
2. A new pin
   1. `mise run engine-bump`: engine `main`, or `REF=<commit or tag>`.
   2. It changes both `go.mod` and both `go.sum` files.
   3. `mise run update-deps` keeps the pin.
      1. A new engine can change rules; that is its own commit.
   4. `engine-bump` resolves `REF` in the engine repo, not on Go's proxy.
      1. The proxy may answer `@main` with an old commit after a push.
      2. A commit that is not on engine `main` gives a warning.
3. Local engine work
   1. The engine clone lies next to the game: `../rules_engine`.
   2. `mise run engine-link` (`ENGINE=<path>`) makes the game use it.
      1. It writes `.cache/engine/go.work` with absolute paths.
      2. It sets `GOWORK` in `mise.local.toml` (git-ignored), that key only.
      3. It prints the clone's commit, and a warning if it lacks the pin.
   3. `mise run engine-unlink` goes back to the pin.
   4. `mise run doctor` says which engine is in use.
   5. The gates before a commit run unlinked.
   6. `lint` and `test` end with a line that names a linked clone.
   7. `engine-link` never replaces a `GOWORK` it did not write.
4. Where engine files are
   1. One question, everywhere: `go list -m -f '{{.Dir}}'` on the engine module.
   2. It names the module cache, or the clone when linked.
   3. Go tests use it through a small helper; a missing file fails the test.
   4. The `_engine-files` task copies what the frontend and e2e read.
   5. The site build fails when it finds no rules file.
5. `cmd/cardgen` stays in the game repo; it needs card_db.
   1. Its output is the linked clone.
   2. Unlinked, `-set` and `-report` stop with a hint to link first.
   3. Its tests only read, so they run against the pin.
6. Engine change, in order
   1. Link; change the engine in its clone; `mise run check` there.
   2. Rebase onto engine `main`, fast-forward, push.
   3. Unlink, `mise run engine-bump`, run the gates, commit in the game.
7. What stays from ADR 047
   1. The engine repo, its linear history, its checks and its tags.
   2. Engine wiki pages there; ADRs in the game repo.
   3. The private images stay a submodule.
8. When this lands, ADR 047 becomes `Superseded by [055](…)`.

## Consequences

### Positive

1. A public clone builds with no submodule step.
2. `go.mod` shows the engine version; `go.sum` checks its content.
3. An unpushed engine commit can't be pinned: `go get` fails.
4. The engine part of GR-79 is gone: a server repo could fetch the engine.

### Negative and risks

1. Engine and game work together needs a second clone and a link.
2. A forgotten link tests against code that is not pinned.
   1. `doctor`, `lint` and `test` show it; CI always runs unlinked.
3. A tool that does not run through mise ignores the link.
   1. An IDE needs `GOWORK` set by hand.
4. The first build needs the network for the engine, as for Wails.
5. The Go proxy keeps every pinned commit for good.
   1. The engine's history must never be rewritten.
6. Older game commits still need the submodule.

### Neutral

1. Import paths do not change.
2. `wails build` and `wails dev` still take `-m`.
3. An engine change still takes two commits, in two repos.
