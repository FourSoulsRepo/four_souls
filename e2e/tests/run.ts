// The run's own folder (40.2): .cache/e2e-runs/<start>/ holds what the
// run leaves: results/ (Playwright's), and <port>/records and
// <port>/saves of each test server. A next run never deletes it;
// timing-reporter.ts keeps the newest few. A file of its own, so
// playwright.config.ts can read it without loading the test runner.
import { join } from 'node:path';

// The first to load this names the run; Playwright's workers get its
// environment, so they find the same name.
process.env.E2E_RUN ??= new Date().toISOString().replace(/[:.]/g, '-');

export const runsDir = join(import.meta.dirname, '..', '..', '.cache', 'e2e-runs');
export const runDir = join(runsDir, process.env.E2E_RUN);

// serverDir is the folder of the test server on that port.
export function serverDir(port: number): string {
  return join(runDir, String(port));
}
