# 44. e2e on a production build

* **Status:** Accepted
* **Date:** 2026-12-21
* **Authors:** @HardDie

---

## Context

1. A full `mise run e2e` took 12 min 19 s (2026-12-21).
   1. 786 tests, 5 workers, 10 CPUs.
   2. In October: about 2 min for 160 tests.
   3. Each test's time, summed: 3519 s; the workers never wait.
   4. So the wall time only drops with less work per test.
2. How the tests run today (ADR 008):
   1. One browser per worker, Chromium and WebKit, headless.
   2. Chromium runs as Playwright's headless shell.
   3. Each player is a browser context in that browser, not a new browser.
   4. The load is the app itself: 10 to 20 live game pages at once.
3. The pages come from the Vite dev server (`npx vite`).
   1. One page load: 166 requests, one per source module.
   2. React runs in development mode.
   3. `StrictMode` renders every component twice in development mode.
4. The test hooks exist only in development builds.
   1. `?fake`: the fake Wails bindings (`src/fakeBridge.ts`).
   2. `?nosplash`, `?screen=cards`, the store on `window`.
   3. All behind `import.meta.env.DEV` in `main.tsx`, `Splash.tsx`, `i18n.ts`.
   4. A release build drops them.
5. Probe (2026-12-21): a production bundle with the hooks forced on.
   1. Page load to the menu: about 225 ms to about 100 to 115 ms.
   2. Requests per load: 166 to 35.
   3. Full run: 12 min 19 s to 8 min 46 s, 29 % less.
   4. Summed test time: 3519 s to 2450 s; Chromium and WebKit alike.
   5. Every spec gained, not only page loads: React's production mode.
   6. One test failed: `duties.spec.ts:109`, Chromium.
   7. It passed 5 of 5 alone; a load race, not a build bug.
   8. Evidence: `.cache/e2e-evidence/bundle-probe/` (not in git).
   9. Timings: `.cache/timings/` (wiki Test-timings).

## Considered options

1. **Production build with the test hooks, served by `vite preview`**
   1. Won. 29 % faster in the probe; the same tests, unchanged.
   2. The tests see the code close to what players get.
2. **Keep the dev server, fewer WebKit tests**
   1. Lost. Less coverage; WebKit is the nearest check for WKWebView.
3. **Keep the dev server, more workers**
   1. Lost. Load races are the largest bug group in 19 (group J).
4. **One browser and tabs for every test**
   1. Lost. A context is already as light as a tab.
   2. The cost is the app in each page, the same in a tab.
   3. One crash or leak would break every later test.
5. **Production build with the hooks under `DEV` forced on**
   1. Lost. The probe did this; `DEV` also means the dev server.
   2. A release build must never carry the fakes.

## Decision

Use option 1.

1. A Vite mode `e2e` builds the app into `frontend/dist-e2e/`.
   1. `vite build --mode e2e`; about a second.
   2. `dist-e2e/` is git-ignored.
2. One flag guards every test hook: `__TEST_HOOKS__`.
   1. A Vite `define` in `vite.config.ts`: on for serve and mode `e2e`.
   2. Declared in `src/vite-env.d.ts`; `main.tsx`, `Splash.tsx`, `i18n.ts` use it.
   3. A `define` is replaced as text, so the default build drops the code.
   4. A module constant is not: the bundler kept `fakeBridge` (tried).
   5. The `no-test-hooks` Vite plugin fails a default build that keeps any.
   6. It runs in `wails build` and CI's `npm run build`.
3. Playwright builds it at each start, then serves it.
   1. `vite build --mode e2e && vite preview --mode e2e`, same port.
   2. A bare `npx playwright test` never tests a stale bundle.
   3. `LOCALE` becomes a build input (`VITE_LOCALE`), not a server one.
4. The bundle is not minified and has source maps.
   1. Failure traces keep file names and lines.
5. `E2E_DEV=1` runs the tests on the dev server as before.
   1. For debugging, and for React's development checks.
6. Vitest and `wails dev -m` stay in development mode.

## Consequences

### Positive

1. A full `mise run e2e` about a third shorter, at the same coverage.
2. Less CPU per test: fewer load races under a full run.
3. The tests run production React, as players do.

### Negative and risks

1. React's development checks no longer run in the gate.
   1. Double renders of `StrictMode` find impure renders and effects.
   2. Vitest, `wails dev` and `E2E_DEV=1` still run them.
2. Each start builds the bundle first: about a second.
3. Test hooks are now in two modes; the flag must stay in one place.

### Neutral

1. The test files do not change.
2. The rules website's tests (`site.spec.ts`) already use a build.
