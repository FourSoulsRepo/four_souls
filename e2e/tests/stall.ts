// Load made on purpose (40.2): E2E_STALL=<ms> makes every page of a
// test stop now and then, for up to that long, as pages do on a machine
// with too much to do. Busy processes beside the run hardly slow the
// browsers on a Mac (docs/roadmap/40-e2e-stability.md, "Trial under
// load"). mise run e2e-stress sets it.
import { test, type Browser, type BrowserContext } from '@playwright/test';
import { testSeed } from './game';

// longest is the longest stop, in ms; 0 is none.
const longest = Number(process.env.E2E_STALL ?? 0);

// stops is the page's part. A stop keeps the page's one thread busy: no
// timer, frame, message or question from the test gets through, and
// motions the browser runs by itself go on. The times come from the
// seed, so a page stops for the same lengths, after the same pauses, on
// every run.
export function stops({ longest, seed }: { longest: number; seed: number }): void {
  // A page clock (page.clock) would never end the loop below.
  if (!Function.prototype.toString.call(performance.now).includes('[native code]')) {
    return;
  }
  const now = performance.now.bind(performance);
  const later = window.setTimeout.bind(window);
  let a = seed;
  // mulberry32: a small generator with a seed.
  const random = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const next = () => {
    later(
      () => {
        const end = now() + longest * (0.2 + 0.8 * random());
        while (now() < end);
        next();
      },
      50 + 2 * longest * random(),
    );
  };
  next();
}

const stalled = new WeakSet<BrowserContext>();
let last = '';
let pages = 0;

// stallContext makes the context's pages stop now and then. Each context
// of a test, and each repeat, gets its own times.
export async function stallContext(context: BrowserContext): Promise<void> {
  if (longest <= 0 || stalled.has(context)) {
    return;
  }
  stalled.add(context);
  const { testId, repeatEachIndex } = test.info();
  const key = `${testId} ${String(repeatEachIndex)}`;
  pages = key === last ? pages + 1 : 0;
  last = key;
  await context.addInitScript(stops, { longest, seed: (testSeed() + 7919 * repeatEachIndex + 104729 * pages) >>> 0 });
}

// stallBrowser does it for every context a test opens itself.
export function stallBrowser(browser: Browser): void {
  if (longest <= 0) {
    return;
  }
  const open = browser.newContext.bind(browser);
  browser.newContext = async (options) => {
    const context = await open(options);
    await stallContext(context);
    return context;
  };
}
