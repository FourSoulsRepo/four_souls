// Guards the clash check (19.6): a spec that imports test from
// @playwright/test would skip it.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { oldRuns } from '../timing-reporter';
import { expect, test } from './fixtures';
import { stops } from './stall';

test('every spec takes test from fixtures.ts', () => {
  const dir = import.meta.dirname;
  const wrong = readdirSync(dir)
    .filter((f) => f.endsWith('.spec.ts'))
    .filter((f) => /import \{[^}]*\btest\b[^}]*\} from '@playwright\/test'/.test(readFileSync(join(dir, f), 'utf8')));
  expect(wrong).toEqual([]);
});

test('the newest run folders stay, failed ones longer (40.2)', () => {
  const names = Array.from({ length: 30 }, (_, i) => `2026-01-${String(i + 1).padStart(2, '0')}T00-00-00-000Z`);
  // Every third passed; the rest failed or were stopped.
  const passed = (n: string) => names.indexOf(n) % 3 === 0;
  const gone = oldRuns(names, passed);
  const kept = names.filter((n) => !gone.includes(n));
  expect(kept.filter(passed)).toEqual(names.filter(passed).slice(-2));
  expect(kept.filter((n) => !passed(n))).toEqual(names.filter((n) => !passed(n)).slice(-10));
});

test('a stalled page really stops (40.2)', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  // At least a fifth of the longest: 200 ms with no timer let through.
  await page.evaluate(stops, { longest: 1000, seed: 1 });
  const gap = await page.evaluate(async () => {
    for (let last = performance.now(); ; ) {
      await new Promise((r) => setTimeout(r, 1));
      const now = performance.now();
      if (now - last >= 200) {
        return now - last;
      }
      last = now;
    }
  });
  expect(gap).toBeGreaterThanOrEqual(200);
});
