// Logs every test's time of a run into .cache/timings/e2e-tests.tsv
// (docs/wiki/Test-timings.md): one row per test attempt, the run's
// start time first, so one run's rows can be summed or compared with
// another run's. The wall time of the whole run is in runs.tsv.
import { appendFileSync, existsSync, mkdirSync } from 'node:fs';
import { relative } from 'node:path';
import type { FullConfig, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter';

const dir = new URL('../.cache/timings/', import.meta.url);
const file = new URL('e2e-tests.tsv', dir);
const header = 'run\tproject\tfile\ttitle\tms\tstatus\tretry\tworker\n';

export default class TimingReporter implements Reporter {
  private run = '';
  private rootDir = '';
  private rows: string[] = [];

  onBegin(config: FullConfig, _suite: Suite): void {
    this.run = new Date().toISOString();
    this.rootDir = config.rootDir;
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const project = test.parent.project()?.name ?? '';
    const where = `${relative(this.rootDir, test.location.file)}:${String(test.location.line)}`;
    // A tab or newline in a title would break the row.
    const title = test.title.replace(/\s+/g, ' ');
    this.rows.push(
      [this.run, project, where, title, String(result.duration), result.status, String(result.retry), String(result.workerIndex)].join('\t'),
    );
  }

  onEnd(): void {
    if (this.rows.length === 0) {
      return;
    }
    mkdirSync(dir, { recursive: true });
    if (!existsSync(file)) {
      appendFileSync(file, header);
    }
    appendFileSync(file, `${this.rows.join('\n')}\n`);
  }

  printsToStdio(): boolean {
    return false;
  }
}
