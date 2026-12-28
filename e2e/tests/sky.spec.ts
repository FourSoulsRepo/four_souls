// The menu's sky stops for the session when the menu draws slowly
// (37.20, FR-31). The page's frame times are made up, so the test's
// machine may be as slow as it likes; the rule itself is a unit test
// (frontend/src/skyPace.test.ts).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { frameEvery } from './frames';
import { tr } from './locale';
import { backToMenu, openHost } from './menu';

// moving is each sky layer's play state; the sky and five star layers.
function moving(page: Page): Promise<string[]> {
  return page.locator('.sky .sky-layer').evaluateAll((layers) => layers.flatMap((l) => l.getAnimations().map((a) => a.playState)));
}

const all = (state: string) => Array<string>(6).fill(state);

test('a menu that draws slowly holds the sky still, on every later screen too', async ({ page }) => {
  await frameEvery(page, 100);
  await page.goto('/?fake&nosplash');
  await expect.poll(() => moving(page)).toEqual(all('paused'));
  // It stops where it got to: no layer jumps back to its start.
  const at = () => page.locator('.sky-layer').last().evaluate((l) => getComputedStyle(l).transform);
  const stopped = await at();
  expect(stopped).not.toBe('matrix(1, 0, 0, 1, 0, 0)');
  // Off the sky and back, as after a game: a new sky, still at once. The
  // splash goes to the menu by itself (?nosplash).
  await page.evaluate(() => {
    document.querySelector('.sky')?.setAttribute('data-before', '');
    window.fourSouls.store.getState().show('splash');
  });
  await expect(page.locator('.sky:not([data-before]) .sky-layer')).toHaveCount(6);
  expect(await moving(page)).toEqual(all('paused'));
  await openHost(page);
  await expect(page.getByRole('heading', { name: tr('host.title_host') })).toBeVisible();
  expect(await moving(page)).toEqual(all('paused'));
  await backToMenu(page);
});

test('--diagnose keeps the sky moving, however slow the frames (ADR 035)', async ({ page }) => {
  await frameEvery(page, 100);
  await page.goto('/?fake&nosplash&probe=default');
  await expect(page.locator('.sky-layer')).toHaveCount(6);
  // Well past the five seconds that stop the sky in a normal start.
  await page.waitForFunction(() => (window as unknown as { frameTime: number }).frameTime > 10_000);
  expect(await moving(page)).toEqual(all('running'));
});
