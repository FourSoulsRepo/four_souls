// Logs every test of a run into .cache/timings/e2e-tests.tsv
// (docs/wiki/Test-timings.md): one row per test attempt, written as the
// test ends, so a stopped run leaves its rows too. The run's start time
// comes first, so one run's rows can be summed or compared with another
// run's. The wall time of the whole run is in runs.tsv.
// It also keeps the folders of the newest runs (tests/run.ts).
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { loadavg } from 'node:os';
import { join, relative } from 'node:path';
import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter';
import { runDir, runsDir } from './tests/run';

const dir = new URL('../.cache/timings/', import.meta.url);
const file = new URL('e2e-tests.tsv', dir);
// New columns go at the end: older rows then lack them.
const header = 'run\tproject\tfile\ttitle\tms\tstatus\tretry\tworker\tstarted\tload\tseed\tstall\terror\n';

// How many run folders stay: a passed run is worth little.
const keptFailed = 10;
const keptPassed = 2;
const passedMark = 'passed';

// oldRuns are the folders to delete, of the names, newest kept. A run
// with no mark failed, was stopped, or still runs.
export function oldRuns(names: string[], passed: (name: string) => boolean): string[] {
  const newest = [...names].sort().reverse();
  return [...newest.filter((n) => !passed(n)).slice(keptFailed), ...newest.filter(passed).slice(keptPassed)];
}

function prune(): void {
  if (!existsSync(runsDir)) {
    return;
  }
  const names = readdirSync(runsDir).filter((n) => /^\d{4}-\d\d-\d\dT[\d-]+Z$/.test(n));
  for (const name of oldRuns(names, (n) => existsSync(join(runsDir, n, passedMark)))) {
    rmSync(join(runsDir, name), { recursive: true, force: true });
  }
}

// line makes a text fit one field: no tab, no newline, no colors.
function line(text: string): string {
  return text.replace(/\u001b\[[\d;]*m/g, '').replace(/\s+/g, ' ').trim();
}

export default class TimingReporter implements Reporter {
  private run = '';
  private rootDir = '';

  onBegin(config: FullConfig, _suite: Suite): void {
    this.run = new Date().toISOString();
    this.rootDir = config.rootDir;
    mkdirSync(dir, { recursive: true });
    const old = existsSync(file) ? readFileSync(file, 'utf8') : '';
    const end = old.indexOf('\n') + 1;
    if (old.slice(0, end) !== header) {
      // A file from before a new column gets today's header.
      writeFileSync(file, header + old.slice(end));
    }
    prune();
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const project = test.parent.project()?.name ?? '';
    const where = `${relative(this.rootDir, test.location.file)}:${String(test.location.line)}`;
    const seed = result.annotations.find((a) => a.type === 'seed')?.description ?? '';
    const error = line(result.error?.message ?? '').slice(0, 300);
    const row = [
      this.run, project, where, line(test.title), String(result.duration), result.status, String(result.retry), String(result.workerIndex),
      result.startTime.toISOString(), (loadavg()[0] ?? 0).toFixed(1), seed, process.env.E2E_STALL ?? '', error,
    ];
    appendFileSync(file, `${row.join('\t')}\n`);
  }

  onEnd(result: FullResult): void {
    if (result.status === 'passed' && existsSync(runDir)) {
      writeFileSync(join(runDir, passedMark), '');
    } else if (existsSync(runDir)) {
      console.log(`\n  What this run left: ${runDir}`);
    }
  }

  printsToStdio(): boolean {
    return false;
  }
}
