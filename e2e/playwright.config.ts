// End-to-end UI tests (ADR 008). Vite serves the frontend with fake
// Wails bindings (?fake), so no Wails window is needed; network play
// runs against the real Go server. The frontend is the e2e build
// (ADR 044), made fresh at each start; E2E_DEV=1 serves the dev server
// instead.
// SCREENSHOTS=1 also saves each screen into .cache/screenshots/;
// LOCALE=qps runs the pages in that language (16.2).
import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
import { smallSet } from './small';
import { appPort, serverPorts, sitePort } from './tests/ports';
import { runDir, serverDir } from './tests/run';

const port = appPort;
const dev = process.env.E2E_DEV === '1';
// Only what CI uploads is left of a failure there.
const ci = !!process.env.CI;
// E2E_SMALL=1 (mise run e2e-small): only the specs of small.ts.
const small = process.env.E2E_SMALL === '1';
const gone = smallSet.filter((f) => !existsSync(new URL(`tests/${f}`, import.meta.url)));
if (gone.length > 0) {
  throw new Error(`e2e/small.ts names specs that do not exist: ${gone.join(', ')}`);
}
const siteBuilt = existsSync(new URL('../frontend/dist-site/index.html', import.meta.url));

export default defineConfig({
  testDir: 'tests',
  ...(small ? { testMatch: smallSet.map((f) => `**/${f}`) } : {}),
  outputDir: `${runDir}/results`,
  // Guards against a test that hangs, the same on every machine; no test
  // relies on them to be fast (docs/wiki/E2E-test-rules.md, 27). An
  // action has its own, so a blocked click says so.
  timeout: 180_000,
  expect: { timeout: 15_000, toPass: { timeout: 30_000 } },
  // Never a retry: a test that passes the second time still failed
  // (CLAUDE.md 5.16).
  retries: 0,
  forbidOnly: ci,
  fullyParallel: true,
  // Each test opens two to four pages; they close when it ends (19.38).
  // Five since its flaky tests were fixed (19.38 sweep, 19.14 – 19.51);
  // The mise e2e task passes E2E_WORKERS (default 5) as --workers.
  workers: 5,
  // timing-reporter.ts logs each test's time (docs/wiki/Test-timings.md).
  reporter: [['list'], ['./timing-reporter.ts']],
  use: {
    actionTimeout: 30_000,
    navigationTimeout: 60_000,
    baseURL: `http://127.0.0.1:${port}`,
    // Same size as the window in main.go.
    viewport: { width: 1024, height: 768 },
    // What happened in a failed test, for CI's artifact.
    trace: ci ? 'retain-on-failure' : 'off',
  },
  // Chromium, and WebKit as the nearest check for Linux's WebKitGTK and
  // macOS's WKWebView (7.12).
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: [
    {
      // The e2e build: production React with the test hooks (ADR 044),
      // built first, so a run never tests a stale bundle.
      command: dev
        ? `npx vite --host 127.0.0.1 --port ${port} --strictPort`
        : `npx vite build --mode e2e --logLevel warn && npx vite preview --mode e2e --host 127.0.0.1 --port ${port} --strictPort`,
      cwd: '../frontend',
      // No file watching on the dev server: see frontend/vite.config.ts.
      // LOCALE: the language fresh fake settings start in
      // (tests/locale.ts); the e2e build takes it in at build time.
      env: { FOUR_SOULS_E2E: '1', VITE_LOCALE: process.env.LOCALE ?? '' },
      url: `http://127.0.0.1:${port}`,
      // The build is part of it; as long as the Go servers below.
      timeout: 300_000,
      reuseExistingServer: false,
    },
    // The built rules website (12.2): mise run e2e runs mise run site first.
    // Without a build, site.spec.ts skips and says so.
    ...(siteBuilt
      ? [
          {
            command: `npx vite preview site --host 127.0.0.1 --port ${String(sitePort)} --strictPort`,
            cwd: '../frontend',
            url: `http://127.0.0.1:${String(sitePort)}/four_souls/`,
            timeout: 300_000,
            reuseExistingServer: false,
          },
        ]
      : []),
    ...Object.values(serverPorts).map((p) => ({
      // The run's own folder: saved games from earlier runs would show.
      // The name shows instead of the address (N-18). -test_seeds lets
      // startGame fix each test's deal (ADR 032); -test_tutorials lets the
      // app's tutorial entry start its game there (30.4). -max_games 0:
      // a run leaves hundreds of empty games for 30 minutes (EV-70).
      // -kick_seconds 2: a kick vote waits for an away seat (GR-11).
      // FOUR_SOULS_CARDS: the card data for records; the server never
      // looks in the working folder (GR-85).
      command: `FOUR_SOULS_CARDS=pkg/card_db go run ./pkg/server/cmd/server -test_seeds -test_tutorials -max_games 0 -kick_seconds 2 -name "Test server" -addr 127.0.0.1 -port ${String(p)} -records "${serverDir(p)}/records" -saves "${serverDir(p)}/saves"`,
      cwd: '..',
      port: p,
      // go run compiles the server first; from an empty cache on CI that
      // takes longer than the default minute.
      timeout: 300_000,
      reuseExistingServer: false,
    })),
  ],
});
