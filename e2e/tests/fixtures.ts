// Every spec imports test and expect from here, not from
// @playwright/test (19.6, ADR 012). After each test, the automatic
// fixture fails it if any app page logged an animation clash: two
// animations brought or showed one card (frontend/src/animations.ts),
// or if a window layer is trapped on one (stacking.ts, 37.17, ADR 015).
// Then it closes the contexts the test opened (startGame's players),
// so no game page outlives its test (19.38).
import { test as base, expect, type Page, type TestInfo } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { TestHooks } from '../../frontend/src/testHooks';
import { realAssets } from './shot';
import { stackingFaults } from './stacking';
import { stallBrowser, stallContext } from './stall';

export { expect };

// check asks an open page; a closed or navigating one has nothing to
// check. Any other error is a fault of the check itself.
async function check(page: Page, ask: (page: Page) => Promise<unknown[]>): Promise<unknown[]> {
  try {
    return await ask(page);
  } catch (e) {
    if (page.isClosed() || /closed|navigat|context was destroyed/i.test(String(e))) {
      return [];
    }
    throw e;
  }
}

function clashesOf(page: Page): Promise<unknown[]> {
  return page.evaluate(() => {
    // None on the rules website, nor without ?fake.
    const hooks: Partial<TestHooks> | undefined = window.fourSouls;
    return hooks?.clashes ?? [];
  });
}

// stateOf says what a page shows and where its app is.
function stateOf(page: Page): Promise<string> {
  return page.evaluate(() => {
    const hooks: Partial<TestHooks> | undefined = window.fourSouls;
    const s = hooks?.store?.getState();
    const app = s && { screen: s.screen, connected: s.connected, reconnecting: s.reconnecting, error: s.error, notice: s.notice, step: s.game?.step, behind: s.behind, sent: s.sent, playing: s.playing?.effect.kind, playOpen: s.playOpen };
    const el = document.activeElement;
    return JSON.stringify({ url: location.href, app, focus: el && `${el.tagName}.${el.className}`, text: document.body.innerText.slice(0, 2000) }, null, 2);
  });
}

// keepPages saves what every page of a failed test shows. Playwright's
// own error context has the first page only, and a guest's page is often
// the one that is stuck (19.316). A page that does not answer in 3 s is
// evidence too.
async function keepPages(pages: Page[], info: TestInfo): Promise<void> {
  const dir = info.outputPath('pages');
  mkdirSync(dir, { recursive: true });
  const late = <T>(ask: Promise<T>) => Promise.race([ask, new Promise<string>((r) => setTimeout(r, 3000, 'the page does not answer'))]).catch(String);
  await Promise.all(
    pages.map(async (page, i) => {
      const said = await late(stateOf(page));
      writeFileSync(join(dir, `${String(i)}.json`), String(said));
      await late(page.screenshot({ path: join(dir, `${String(i)}.png`), timeout: 3000 }));
    }),
  );
}

export const test = base.extend<{ clashCheck: undefined; page: Page }, { stalls: undefined }>({
  // With E2E_STALL every page stops now and then (stall.ts, 40.2).
  stalls: [
    async ({ browser }, use) => {
      stallBrowser(browser);
      await use(undefined);
    },
    { auto: true, scope: 'worker' },
  ],
  context: async ({ context }, use) => {
    await stallContext(context);
    await use(context);
  },
  // Every test's page serves the real images when SCREENSHOTS is set, so
  // a screen shot without its own realAssets call still has the sky,
  // the banner and the card images (shot.ts).
  page: async ({ page }, use) => {
    await realAssets(page);
    await use(page);
  },
  clashCheck: [
    async ({ browser, context }, use, info) => {
      await use(undefined);
      // Playwright closes the test's own context; the rest are ours.
      const others = browser.contexts().filter((c) => c !== context);
      const pages = [context, ...others].flatMap((c) => c.pages());
      try {
        if (info.status !== info.expectedStatus) {
          await keepPages(pages, info);
        }
        for (const page of pages) {
          expect(await check(page, clashesOf), `animation clashes on ${page.url()}`).toEqual([]);
          expect(await check(page, stackingFaults), `window layers on ${page.url()}`).toEqual([]);
        }
      } finally {
        for (const c of others) {
          await c.close();
        }
      }
    },
    { auto: true },
  ],
});
