# Test timings

Every test and check task logs how long it took, so the time of real runs can be followed while the app grows. The logs stay on your machine in `.cache/timings/` (not tracked).

## Which tasks

`mise run test`, `vet`, `lint`, `frontend`, `e2e`, `e2e-small`, `e2e-stress`, `e2e-games`, `screenshots`, `sims`, `fuzz-game`, `bots` and `bot-values`. Each runs its body (the hidden task `_test`, `_e2e`, …) through `scripts/timed.sh`, which prints one line at the end:

```text
timing: e2e took 11m42s (exit 0), logged in .cache/timings/runs.tsv
```

A failed or interrupted (Ctrl-C) run is logged too; its exit code says which. `mise run lint && mise run test` logs two rows, one per task.

To time a command of your own the same way:

```sh
scripts/timed.sh my-check go test -count=1 ./pkg/server
```

## runs.tsv

One row per run, tab-separated:

| Column  | Meaning                                                          |
|---------|------------------------------------------------------------------|
| started | start time, UTC                                                  |
| target  | the mise task, or the name given to `timed.sh`                   |
| seconds | wall time                                                        |
| exit    | the command's exit code; 130 is Ctrl-C                           |
| branch  | git branch                                                       |
| commit  | short commit hash                                                |
| dirty   | `yes` when tracked files had changes                             |
| cpus    | CPUs online                                                      |
| load    | the 1-minute load average at the start: other work on the machine |
| vars    | task variables that change a run: `TAGS`, `E2E_WORKERS`, …       |

A high `load` means something else ran at the same time (another gate, an agent), and the time is not comparable.

## e2e-tests.tsv

Every Playwright run, through mise or `npx playwright test`, also logs each test (`e2e/timing-reporter.ts`): `run` (the run's start, UTC), `project` (chromium, webkit), `file` (`spec:line`), `title`, `ms`, `status`, `retry`, `worker`. All rows of one run share its `run` value.

The slowest tests of the last run:

```sh
f=.cache/timings/e2e-tests.tsv
last=$(tail -1 $f | cut -f1)
awk -F'\t' -v r="$last" '$1 == r' $f | sort -t$'\t' -k5 -nr | head -20
```

Time per spec file over the last run:

```sh
awk -F'\t' -v r="$last" '$1 == r {split($3, a, ":"); s[a[1]] += $5} END {for (k in s) printf "%7.0fs %s\n", s[k]/1000, k}' $f | sort -nr | head
```

## Go tests

`mise run test` runs one `go test` over the packages of every module (`packages` in `mise.toml`), so packages of different modules share the CPUs. The root module's folders are named, not `./...`: that would also take the Go file an npm package ships in `frontend/node_modules` (GR-68). A new top-level Go folder goes into `packages` and `root_packages`; `mise run build` and `lint` use them too.

The second, `embed` pass runs only the packages whose test binary changes with `-tags embed`: those that build other files with the tag, and those that import one (`scripts/tag-packages.sh`). Go's test cache keys on the tags, so without that list it would run every changed package twice on the same code. The engine's tests run in its own repo (ADR 047). `mise run vet` does the same. To see the list:

```sh
scripts/tag-packages.sh embed "" . ./bindings/... ./cmd/... ./internal/... ./pkg/card_db/... ./pkg/record/... ./pkg/server/...
```

A new `//go:build embed` file joins the list by itself; nothing to edit.

For one package's slowest tests:

```sh
go test -count=1 -json ./pkg/server | jq -r 'select(.Action == "pass" and .Test != null) | "\(.Elapsed) \(.Test)"' | sort -nr | head
```
