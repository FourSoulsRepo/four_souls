# Detailed roadmap

One file per global step from [../roadmap.md](../roadmap.md).
Each sub-step is sized for one agent session.

## Sub-step format

```markdown
### N.M Title

1. Goal: one line.
2. Tasks:
   1. …
3. Done when:
   1. …
```

## Rules for every sub-step

1. Read `CLAUDE.md`, `docs/ideas.md`, and the step file first.
2. Keep it simple (PR-01); one task, done well.
3. Tests come with the code, not after.
4. CI stays green, including the engine `js/wasm` build.
5. Docs in the same change:
   1. New decision: ADR in `docs/architecture/`.
   2. New user-visible behavior: use case in `docs/use-cases/`.
   3. Package notes: `docs/wiki/`.
6. Questions marked **Owner** need the owner's answer first.
7. Mark the sub-step done in its file when finished: `[x]`.
8. Commit after every finished sub-step.
9. Stop after every finished global step.
   1. Wait for the owner's review and approval.
   2. Never start the next step without approval.
10. Keep `NOTICE` current.
   1. Any added, removed or upgraded third-party item updates it.
   2. Same commit as the change.
11. One branch per global step.
   1. Name: `step-NN-short-name`, e.g. `step-01-foundation`.
   2. Created from `main` when the step starts.
   3. After approval: merge into `main` with `--no-ff`.
   4. Never squash; keep every sub-step commit.
12. A moved sub-step keeps its number and gets `[~]`.
   1. Its last item names the new sub-step.

## Files

| Step | File |
|------|------|
| 1 | [01-foundation.md](01-foundation.md) |
| 2 | [02-card-data.md](02-card-data.md) |
| 3 | [03-rules-research.md](03-rules-research.md) |
| 4 | [04-engine-core.md](04-engine-core.md) |
| 5 | [05-base-game-cards.md](05-base-game-cards.md) |
| 6 | [06-server.md](06-server.md) |
| 7 | [07-client.md](07-client.md) |
| 8 | [08-first-release.md](08-first-release.md) |
| 9 | [09-spectators.md](09-spectators.md) |
| 10 | [10-replays.md](10-replays.md) |
| 11 | [11-learning.md](11-learning.md) |
| 12 | [12-rules-website.md](12-rules-website.md) |
| 13 | [13-web-client.md](13-web-client.md) |
| 14 | [14-more-sets.md](14-more-sets.md) |
| 15 | [15-visual-refresh.md](15-visual-refresh.md) |
| 16 | [16-localization.md](16-localization.md) |
| 17 | [17-rollback.md](17-rollback.md) |
| 18 | [18-play-test.md](18-play-test.md) |
| 19 | [19-bugs.md](19-bugs.md) |
| 20 | [20-game-feel.md](20-game-feel.md) |
| 21 | [21-bindings.md](21-bindings.md) |
| 22 | [22-test-reliability.md](22-test-reliability.md) |
| 23 | [23-bots.md](23-bots.md) |
| 24 | [24-situation-tests.md](24-situation-tests.md) |
| 25 | [25-diagnostics.md](25-diagnostics.md) |
| 26 | [26-situation-constructor.md](26-situation-constructor.md) |
| 27 | [27-two-vs-two.md](27-two-vs-two.md) |
| 28 | [28-give-cents.md](28-give-cents.md) |
| 29 | [29-ru-card-texts.md](29-ru-card-texts.md) |
| 30 | [30-controls-tutorial.md](30-controls-tutorial.md) |
| 31 | [31-ts-comparison.md](31-ts-comparison.md) |
| 32 | [32-magic-marker.md](32-magic-marker.md) |
| 33 | [33-engine-repo.md](33-engine-repo.md) |
| 34 | [34-engine-review.md](34-engine-review.md) |
| 35 | [35-go-review.md](35-go-review.md) |
| 36 | [36-engine-module.md](36-engine-module.md) |
| 37 | [37-frontend-review.md](37-frontend-review.md) |
| 39 | [39-website-folder.md](39-website-folder.md) |
| 40 | [40-e2e-stability.md](40-e2e-stability.md) |
