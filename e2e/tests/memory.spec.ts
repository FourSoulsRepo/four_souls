// Leaving a game gives its memory back (FR-35): one page plays ten games
// in a row, and at the menu after the last it holds no more than after
// the third. games.spec.ts cannot see this: its pages play one game.
// Chromium only: the numbers come from its DevTools.
import type { CDPSession, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { addBot, createOptions, setSpeed, testSeed, throwFirstRoll } from './game';
import { tr } from './locale';
import { openHost } from './menu';
import { appURL } from './server';

// The first two games fill what is made once and kept: the parsed code,
// the caches of the card texts, the styles.
const warm = 3;
const games = 10;

// limits are what the page may hold more after game 10 than after game 3,
// and how many of the ten last views may live. Everything unused is
// collected before each reading, so the machine's load changes nothing.
// Measured on 2026-12-28, three runs: heap 0.96 MB more, mostly compiled
// code (40 games: it levels off at 11.3 MB); nodes and listeners the
// same; no view alive. A leaked view is small beside the code, so the
// views are counted themselves.
const limits = { heap: 2_000_000, nodes: 5, listeners: 5, views: 1 };

interface Held {
  heap: number;
  nodes: number;
  listeners: number;
  // views is how many of the games' last views are still alive.
  views: number;
}

// held is what the page keeps once everything unused is collected.
async function held(cdp: CDPSession): Promise<Held> {
  await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters');
  const { result } = await cdp.send('Runtime.evaluate', { expression: 'window.lastViews.filter((v) => v.deref()).length' });
  return { heap: usedSize, nodes, listeners: jsEventListeners, views: Number(result.value) };
}

// playOne hosts a game with a bot, plays the first roll, and leaves.
async function playOne(page: Page): Promise<void> {
  await openHost(page);
  await page.getByLabel(tr('lobby.nickname')).fill('Mem');
  await page.getByLabel(tr('host.players')).selectOption('2');
  await page.getByRole('button', { name: tr('host.host'), exact: true }).click();
  await addBot(page, 1, tr('bot.level.standard'));
  await setSpeed(page, 'off');
  await page.getByRole('button', { name: tr('lobby.seats.ready'), exact: true }).click();
  await expect(page.getByRole('main')).toBeVisible();
  await throwFirstRoll([page]);
  await page.evaluate(() => {
    const w = window as unknown as { lastViews?: WeakRef<object>[] };
    (w.lastViews ??= []).push(new WeakRef(window.fourSouls.inGame().game.view));
  });
  await page.getByRole('button', { name: tr('game_menu.button') }).click();
  await page.getByRole('button', { name: tr('game_menu.leave') }).click();
  await expect(page.getByRole('button', { name: tr('menu.play'), exact: true })).toBeVisible();
}

test('ten games in one page leave no memory behind (FR-35)', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'the heap comes from Chromium DevTools');
  test.setTimeout(180_000);
  // The same deal each time, so each game leaves the same.
  await createOptions(page, { seed: testSeed() });
  await page.goto(appURL());
  const cdp = await page.context().newCDPSession(page);
  const after: Held[] = [];
  for (let i = 0; i < games; i++) {
    await playOne(page);
    after.push(await held(cdp));
  }
  console.log(after.map((h, i) => `game ${String(i + 1)}: ${(h.heap / 1e6).toFixed(2)} MB, ${String(h.nodes)} nodes, ${String(h.listeners)} listeners, ${String(h.views)} views`).join('\n'));
  const early = after[warm - 1];
  const late = after[games - 1];
  if (!early || !late) {
    throw new Error('no games');
  }
  expect(late.views, 'views of left games').toBeLessThanOrEqual(limits.views);
  expect(late.heap - early.heap, 'bytes of heap').toBeLessThan(limits.heap);
  expect(late.nodes - early.nodes, 'page nodes').toBeLessThan(limits.nodes);
  expect(late.listeners - early.listeners, 'event listeners').toBeLessThan(limits.listeners);
});
