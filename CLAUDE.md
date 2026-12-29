# Four Souls — agent notes

1. Project
   1. Tabletop card game "Four Souls" as a desktop app.
   2. Network play, 2–4 players.
   3. Wails v2: Go backend, React + TypeScript frontend.
2. Stage
   1. Steps 1–8, 16, 17, 20, 22, 27, 28, 29, 30, 32, 33, 34, 35 and 37 done; 15 paused.
   2. Ideas live in `docs/ideas.md`.
   3. Roadmap: `docs/roadmap.md`; detailed steps in `docs/roadmap/`.
   4. Decisions: `docs/architecture/` (see `INDEX.md`).
3. Layout
   1. `main.go`, `app.go`: Wails entry point and app context.
   2. `frontend/`: React + TS (Vite).
   3. `docs/architecture/`: ADRs.
   4. `docs/use-cases/`: user-visible scenarios.
   5. `docs/wiki/`: package notes.
   6. `pkg/server/cmd/server`, `cmd/website`: server and wasm website entry points.
   7. `pkg/card_db`, `pkg/record`, `pkg/server`: own Go modules (ADR 054).
   8. `internal/`: app-only packages (assets, settings, update, …).
       1. Protocol, version, legal: public packages of `pkg/server`.
   9. `frontend/src/bridge/`: the only code that imports Wails.
   10. Full map: `docs/wiki/Repo-layout.md`; decision: ADR 003.
   11. Card data tools: separate repo `FourSoulsRepo/tools`.
   12. Never add download or scraping code to this repo.
   13. `e2e/`: Playwright UI tests; also makes screenshots.
   14. Wiki groups: players, server admins, translators, developers.
   15. A new wiki page goes into one group in `Home.md` and `_Sidebar.md`.
   16. `pkg/server/deploy/`: server setups: systemd, Docker, compose with Caddy (ADR 018).
   17. `scripts/`: `setup.sh` installs mise and the system packages.
   18. `pkg/server/cmd/server_load`: load test against a running server (wiki Load-test).
   19. `bindings/`: Wails bindings, one package per domain (ADR 030).
   20. Rules engine: Go module `FourSoulsRepo/rules_engine`, pinned in `go.mod` (ADR 055).
       1. Its own `CLAUDE.md` and rules apply inside it.
       2. Its history is linear: rebase, then `--ff-only`.
       3. Both `go.mod` pin one version; `mise run lint` checks it.
       4. Never `--recurse-submodules`: it tries the private images.
   21. Server wiki: `pkg/server/docs/wiki/` (ADR 054).
       1. Server admin pages, `Server`, `Bots`, `Load-test`.
       2. It has its own `Home.md`, `_Sidebar.md` and `images/`.
       3. A link between the two wikis is a full GitHub URL.
       4. The game's `Home.md` and `_Sidebar.md` list its pages too.
4. Commands
   1. `mise run dev` (`wails dev -m`): run with hot reload.
   2. `wails build -m`: release binary to `build/bin/`.
   3. `go build ./...`: quick backend check.
   4. `mise run build`, `vet`, `test`, `lint`, `wasm`: the game's Go modules.
   5. `cd frontend && npm run typecheck && npm run lint`.
   6. Release-style build: `wails build -m -tags "embed cardimages"`.
   7. Linter setup and versions: `docs/wiki/Linters.md`.
   8. `mise run screenshots`: UI PNGs in `.cache/screenshots/` (not tracked).
   9. Use it to check UI changes; a real-window screenshot shows nothing.
   10. `mise exec -- go run ./cmd/cardgen -set b2`: engine card stubs from card_db.
       1. It writes into the linked engine clone; that is an engine commit (5.27).
       2. Unlinked, it stops: `mise run engine-link` first.
   11. `mise exec -- go run ./cmd/cardgen -report`: card status report; rerun after card work.
   12. `mise tasks` lists every task; variables are env vars: `TAGS=… mise run test`.
   13. `mise run fuzz`, `fuzz-sets`, `sims`: long engine checks, run in the engine clone.
       1. Details: https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Fuzzing.md.
       2. The game's own `mise run sims`: only the bot memory stress.
       3. Engine checks: `mise run check` in the engine clone.
   14. `mise run frontend`: typecheck, lint, Vitest.
   15. `mise run e2e`: Playwright UI tests in `e2e/`.
   16. Frontend testing rules: `docs/wiki/Frontend-tests.md`.
   17. `mise run internal`: play-test build with card images; see `docs/wiki/Internal-builds.md`.
   18. `mise run e2e-games`: whole random games, every set, 2–4 players, challenges (slow).
   19. Before a `cardimages` build or test: `go generate ./pkg/card_db/images`.
   20. `wails build` and `wails dev` always take `-m` (19.59).
       1. It skips `go mod tidy`.
       2. Tidy fails without the private images submodule.
   21. `mise run i18n`: translation checks; `mise run lint` runs it.
       1. `LOCALE=xx`: that language in full; `AREA=` one area.
       2. Details: `docs/wiki/Client.md` (Translation checks).
   22. `scripts/setup.sh --profile developer`: installs every tool (macOS, Linux).
       1. `mise run doctor`: checks them; `PROFILE=translator` for the smaller set.
       2. Tool versions: only in `mise.toml`, `go.mod`, `e2e/package.json`.
       3. Details: `docs/wiki/Developer-setup.md`.
   23. `mise run update-deps`: Go modules and npm packages to their latest versions.
       1. Then set the wails tool in `mise.toml` to the `wails/v2` in `go.mod`.
       2. `typescript` stays on 6.0.x: `typescript-eslint` accepts below 6.1 only.
   24. Profiling: `go build -tags trace`; flags `-trace_dir`, `-pprof_addr`.
       1. Details: `docs/wiki/Profiling.md` (ADR 024).
   25. `mise run site`: the website's `site.wasm.gz` into `.cache/site/`.
       1. Fails above 3 MB gzip; then a Node smoke test.
       2. Details: `docs/wiki/Website-wasm.md` (ADR 026).
       3. Then the page: `frontend/dist-site/`; `mise run e2e` runs it first.
   26. `mise run bots`: whole games between bot levels; prints wins (slow).
       1. Details: `pkg/server/docs/wiki/Bots.md` (ADR 033).
   27. `mise run bot-values`: measures the bots' card values into `pkg/server/internal/bot/values.json`.
       1. Run it after adding cards: `BOT_VALUES=-missing` measures only the new ones.
       2. Never edit the file by hand; `TestValuesFile` fails while a card is missing.
   28. `FourSouls --diagnose`: webview report and frame rates (ADR 035).
       1. Details: `docs/wiki/Diagnostics.md`.
   29. Situation files: card tests as JSON (ADR 034).
       1. Run from the engine clone, `../rules_engine`.
       2. One set: `go test ./cards/r -run TestSituations`.
       3. One card: `-run 'TestSituations/^ibs$/'`.
       4. One file: `-run 'TestSituations/^ibs$/^<case>$'`.
       5. Cross-set: `./cards`; rule topics: `.`; same test name.
       6. Draft from a Go test: `SITUATION_DUMP=.cache/situations go test …`.
       7. Details: `docs/wiki/Adding-a-card.md`; the payload format:
          https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md.
   30. Test and check tasks log their wall time (`scripts/timed.sh`).
       1. Totals: `.cache/timings/runs.tsv`; each e2e test: `e2e-tests.tsv`.
       2. A new long task runs `scripts/timed.sh`; its body is the hidden `_<task>`.
       3. Details: `docs/wiki/Test-timings.md`.
   31. e2e runs on a production build with test hooks (ADR 044).
       1. `E2E_DEV=1 mise run e2e`: on the dev server instead, to debug.
       2. Test hooks use `__TEST_HOOKS__` only, never `import.meta.env.DEV`.
   32. Tasks and tool versions live in `mise.toml` (ADR 045).
       1. `scripts/setup.sh` installs mise; mise installs Go, Node and the rest.
       2. CI runs the same tasks (`.github/actions/tools`).
       3. Never `{{` or `{#` in a task script: mise reads it as a template.
   33. `mise run engine-link`: build with the engine clone `../rules_engine` (ADR 055).
       1. `mise run engine-unlink`: back to the pin.
       2. `mise run engine-bump`: pin engine `main`, or `REF=<commit or tag>`.
       3. `mise run doctor` says which engine is in use.
       4. Plain `go` ignores the link; use `mise exec -- go …`.
       5. Gates before a commit run unlinked.
       6. Details: `docs/wiki/Developer-setup.md` (Work on the modules side by side).
   34. `mise exec -- go test . -run TestContract -update`: Go's values for the client.
       1. Run it when `TestContract` says `frontend/src/contract.json` is stale.
       2. Then `mise run frontend` names each value the client lacks.
       3. Details: `docs/wiki/Frontend-tests.md` (Every value from Go is known).
   35. `mise run e2e-small`: the UI tests CI runs on every push (37.11).
       1. Chromium only; the list is `e2e/small.ts`.
       2. It never replaces the full `mise run e2e` in a gate (5.10).
       3. A release runs the full suite; without a pass there is no draft.
   36. `mise run frontend` typechecks and lints `e2e/` too.
       1. `window.fourSouls` has the app's types (`e2e/tests/app.ts`).
       2. Never write a shape of the store by hand in a test.
   37. `mise run e2e-stress`: changed UI tests, repeated, with pages that stop now and then.
       1. `SPECS="hand aim"`: these specs; `SPECS=.`: all; `REPEAT=1`, `STALL=300` (ms).
       2. Details: `docs/wiki/Frontend-tests.md` (Load made on purpose).
5. Workflow
   1. Work follows `docs/roadmap/`, one sub-step at a time.
   2. Commit after every finished sub-step.
   3. Stop after every finished global step for owner review.
   4. Never start the next step without approval.
   5. One branch per global step: `step-NN-short-name`.
   6. After approval: merge into `main` with `--no-ff`, never squash.
   7. Before every commit: tests and lint must pass.
   8. Gate on the tool's own exit code: `mise run lint && git commit …`.
   9. Never pipe lint through `grep` or `tail` in a gate; it hides failures.
   10. Frontend changes also gate on `mise run frontend && mise run e2e`.
   11. Ideas from the owner are not tasks; never implement them unasked.
   12. Ideas go to `docs/ideas.md` and get planned in `docs/roadmap/`.
   13. Open questions wait for the owner at that roadmap step.
   14. A step file may add its own rules in its header; they win.
   15. Step 15: stop after every sub-step, with screenshots, for review.
   16. Unlucky deals in e2e tests: fixed by host bans (14.10).
       1. A random deal can break a test that expects a plain board.
       2. Such a test bans the cards: `startGame(…, { bans })`.
       3. A deal-dependent failure is a bug; find why the card breaks it.
       4. A test that fails again on rerun is a real failure.
       5. Ban only the fewest cards the test needs.
       6. Each ban needs a reason: what the card changes that the test checks.
       7. Write the reason in a comment next to the bans.
       8. Never ban a card only because the test failed on it.
       9. Such a failure may be an engine or client bug; fix that instead.
       10. Wait for the exact state, not a sign of it (18.10).
       11. Named waits live in `e2e/tests/turn.ts`, e.g. `untilAttackRoll`.
   17. Bug reports go to `docs/roadmap/19-bugs.md`, one item each.
       1. Log the item before any code change.
       2. Fix it under the roadmap rules and that file's rules.
   18. Animations: one card, one animation per job (ADR 012).
       1. Rules and inventory: `docs/wiki/Animations.md`.
       2. Every animation has an `anim: <id>` tag and a row there.
       3. One that brings or shows a card claims it (`animations.ts`).
       4. A replaced animation loses its code, tag and row.
       5. e2e specs import `test` from `e2e/tests/fixtures.ts`.
       6. Its fixture fails any test that logs an animation clash.
   19. Read a failed e2e run's evidence before the next run (19.12).
       1. Each run has its own folder, `.cache/e2e-runs/<start>/` (40.2).
       2. The last 10 failed ones stay; copy one out to keep it longer.
       3. A random test logs its seed when it starts, not only on a pass.
       4. `games.spec.ts` keeps its failed records in `.cache/e2e-games/`.
       5. Never rerun to "check again" before the evidence is saved.
   20. Window layers: one ordered list (ADR 015).
       1. Rules and inventory: `docs/wiki/Layers.md`.
       2. Numbers live only in `frontend/src/layers.css`, top first.
       3. Code uses `z-index: var(--z-<id>)`, never a bare number.
       4. Inside one element only: a number tagged `/* layer: local */`.
       5. A new window gets a row there, with why it covers what.
       6. Pairs that overlap get a test in `e2e/tests/layers.spec.ts`.
   21. Roadmap sub-steps run in fresh subagents (owner, 2026-10-26).
       1. One agent per sub-step; one at a time.
       2. Exception: an ADR sub-step is written in the main conversation.
       3. The agent reads `CLAUDE.md`, the roadmap rules and the step file.
       4. So every decision it needs must be in the docs first.
       5. The main agent checks its result before reporting to the owner.
       6. Only when a session implements more than one roadmap item.
       7. A session with one item does it in the main conversation.
   22. Every sound at one loudness (ADR 022, owner 2026-10-27).
       1. Target: -20 LUFS over its loudest 200 ms ("M200"), ±1.5 LU.
       2. A new or changed sound passes `loudness check` before its commit.
       3. The tool: `go run ./loudness` in `FourSoulsRepo/tools`.
       4. Fix one with `loudness level`; never a per-sound volume in code.
       5. Details: `docs/wiki/Card-data-tools.md` (Sound loudness).
   23. Releases come only from `main` (owner, 2026-11-01).
       1. Merge the step branch into `main` first, with `--no-ff`.
       2. Only then tag `vX.Y.Z` on `main` and push the tag.
       3. Never tag a step branch or any other branch.
   24. Fix game-wide, never one card (owner, 2026-11-09).
       1. A bug in one card: find every card with a similar effect.
       2. Search all sets, not only the reported card's set.
       3. Fix them all in the same change.
       4. An agreed rule (e.g. recharge only spent ↷ items) applies to every card.
       5. Put such a rule in one shared place in the engine.
       6. Cards use it; no per-set copies of the rule.
       7. The bug entry lists every card and helper checked.
   25. A test's expected value comes from the rules, not the code (owner, 2026-11-16).
       1. Take it from the card text, an R-xxx rule, or a ruling.
       2. Name the source in a comment next to the check.
       3. Never run the code to learn what to assert.
       4. If the code disagrees with the source, the code is the bug.
       5. Seen in 19.110 (asserted 3 HP) and 19.45 (two uses a turn).
   26. A client fix covers every place with the same mechanism (owner, 2026-11-16).
       1. As 5.24, but for screens, playback and tests.
       2. Search every component for the same pattern.
       3. E.g. a hover on a node that is redrawn (19.99, 19.102).
       4. E.g. a copy mark drawn for players but not monsters (19.157).
       5. Fix them all in the same change.
       6. The bug entry lists every component checked.
   27. An engine change takes two repos, in order (ADR 055, Decision 6).
       1. Link; commit it in the engine clone on a branch; `mise run check` there.
       2. Rebase onto engine `main`, merge `--ff-only`, push.
       3. Then unlink, `mise run engine-bump`, run the gates, commit in the game repo.
       4. Never bump to an engine commit that is not pushed.
       5. Push only with the owner's go-ahead.
   28. A new or changed e2e test follows `docs/wiki/E2E-test-rules.md`.
       1. It passes under load, and fails when the app is wrong.
       2. Findings and fixes: `docs/roadmap/40-e2e-stability.md`.
6. Licenses
   1. Code is MIT (`LICENSE`).
   2. `NOTICE` lists every third-party item and its license.
   3. Update `NOTICE` in the same commit as any dependency change.
   4. Card images live only in the private submodule `pkg/card_db/images`.
   5. Submodule repo: private `FourSoulsRepo/card_db` (images only).
   6. Public clones build without it; cards then show as text.
   7. Every change must still build and run without the private images.
   8. That covers cards, card backs, dice, and mats.
   9. Without them: text cards, plain backs, plain dice, color table.
   10. Check: `wails build -m -tags embed` (no `cardimages`) and `mise run e2e`.
