// End-to-end UI tests (ADR 008). Vite serves the frontend with fake
// Wails bindings (?fake), so no Wails window is needed; network play
// runs against the real Go server.
// SCREENSHOTS=1 also saves each screen into .cache/screenshots/;
// LOCALE=qps runs the pages in that language (16.2).
import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
import { sitePort, serverPorts } from './tests/ports';

const port = 5199;
const siteBuilt = existsSync(new URL('../frontend/dist-site/index.html', import.meta.url));

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  // Each test opens two to four pages; they close when it ends (19.38).
  // Five since its flaky tests were fixed (19.38 sweep, 19.14 – 19.51);
  // E2E_WORKERS in the Makefile overrides it.
  workers: 5,
  // timing-reporter.ts logs each test's time (docs/wiki/Test-timings.md).
  reporter: [['list'], ['./timing-reporter.ts']],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    // Same size as the window in main.go.
    viewport: { width: 1024, height: 768 },
  },
  // Chromium, and WebKit as the nearest check for Linux's WebKitGTK and
  // macOS's WKWebView (7.12).
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: [
    {
      command: `npx vite --host 127.0.0.1 --port ${port} --strictPort`,
      cwd: '../frontend',
      // No file watching: see frontend/vite.config.ts. LOCALE: the
      // language fresh fake settings start in (tests/locale.ts).
      env: { FOUR_SOULS_E2E: '1', VITE_LOCALE: process.env.LOCALE ?? '' },
      url: `http://127.0.0.1:${port}`,
      reuseExistingServer: false,
    },
    // The built rules website (12.2): make e2e runs make site first.
    // Without a build, site.spec.ts skips and says so.
    ...(siteBuilt
      ? [
          {
            command: `npx vite preview --mode site --host 127.0.0.1 --port ${String(sitePort)} --strictPort`,
            cwd: '../frontend',
            url: `http://127.0.0.1:${String(sitePort)}/four_souls/`,
            reuseExistingServer: false,
          },
        ]
      : []),
    ...Object.values(serverPorts).map((p) => ({
      // A fresh folder per run: saved games from earlier runs would show.
      // The name shows instead of the address (N-18). -test_seeds lets
      // startGame fix each test's deal (ADR 032).
      command: `rm -rf .cache/e2e/${String(p)} && go run ./cmd/server -test_seeds -name "Test server" -addr 127.0.0.1 -port ${String(p)} -records .cache/e2e/${String(p)}/records -saves .cache/e2e/${String(p)}/saves`,
      cwd: '..',
      port: p,
      reuseExistingServer: false,
    })),
  ],
});
