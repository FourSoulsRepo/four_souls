// Every spec imports test and expect from here, not from
// @playwright/test (19.6, ADR 012). After each test, the automatic
// fixture fails it if any app page logged an animation clash: two
// animations brought or showed one card (frontend/src/animations.ts),
// or if a window layer is trapped on one (stacking.ts, 37.17, ADR 015).
// Then it closes the contexts the test opened (startGame's players),
// so no game page outlives its test (19.38).
import { test as base, expect, type Page } from '@playwright/test';
import type { TestHooks } from '../../frontend/src/testHooks';
import { realAssets } from './shot';
import { stackingFaults } from './stacking';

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

export const test = base.extend<{ clashCheck: undefined; page: Page }>({
  // Every test's page serves the real images when SCREENSHOTS is set, so
  // a screen shot without its own realAssets call still has the sky,
  // the banner and the card images (shot.ts).
  page: async ({ page }, use) => {
    await realAssets(page);
    await use(page);
  },
  clashCheck: [
    async ({ browser, context }, use) => {
      await use(undefined);
      // Playwright closes the test's own context; the rest are ours.
      const others = browser.contexts().filter((c) => c !== context);
      try {
        for (const page of [context, ...others].flatMap((c) => c.pages())) {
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
