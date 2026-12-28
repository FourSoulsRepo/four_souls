// A connection that dies without a word (37.28, FR-07): the machine
// slept, or its network changed. Nothing closes, so only silence tells.
import type { Browser, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { Proxy } from './proxy';
import { appURL, serverPort } from './server';
import { tr } from './locale';
import { activePage, attackRoll, click, markGame, throwButton, turnAction, until, untilAttackRoll, untilResynced } from './turn';

let proxy: Proxy;

test.beforeEach(async () => {
  test.setTimeout(90_000); // the app's own waits, on top of a game
  proxy = new Proxy(serverPort());
  await proxy.start();
});

test.afterEach(() => {
  proxy.stop();
});

const game = (browser: Browser, names: string[]) => startGame(browser, names, { port: proxy.port, url: `${appURL(proxy.port)}&anim=off` });

const step = (page: Page) => page.evaluate(() => window.fourSouls.inGame().game.step);

interface Wire {
  asked: string[];
}

// countQuestions keeps the types of what the page sends from now on.
const countQuestions = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as Wire;
    w.asked = [];
    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (data) {
      w.asked.push((JSON.parse(String(data)) as { type: string }).type);
      send.call(this, data);
    };
  });
const asked = (page: Page, type: string) => page.evaluate((type) => (window as unknown as Wire).asked.filter((t) => t === type).length, type);

// quietAfter shortens the 30 s of silence before the app asks.
const quietAfter = (page: Page, ms: number) =>
  page.evaluate((ms) => {
    window.fourSouls.watchTimes.quiet = ms;
  }, ms);

// pathOf is the page's WebSocket: startGame connects the pages in order.
function pathOf(pages: Page[], page: Page) {
  const path = proxy.paths[pages.indexOf(page)];
  if (!path) {
    throw new Error('no path');
  }
  return path;
}

test('a move into a dead connection: the app reconnects and the move can be made again', async ({ browser }) => {
  const pages = await game(browser, ['Ida', 'Jon']);
  const active = await activePage(pages, click);
  await click(active, turnAction(active, 'Attack'));
  await untilAttackRoll(pages, click, active);
  await markGame(active);
  const before = await step(active);
  const old = pathOf(pages, active);
  old.dead = true;
  await click(active, throwButton(active));
  // 5 s for the throw's answer, 10 s for the question's (UC-07, 1g).
  await expect.poll(() => proxy.paths.length, { timeout: 60_000 }).toBe(3);
  await untilResynced(active);
  await until(active, attackRoll);
  await expect(active.getByRole('dialog', { name: tr('lost.title') })).toHaveCount(0);

  // The throw was sent, and is lost for good: the server closed the old
  // connection as the seat came back, so it never plays late (19.86).
  expect(old.held).not.toBe(0);
  await expect.poll(() => old.server.destroyed).toBe(true);
  expect(await step(active)).toBe(before);
  await click(active, throwButton(active));
  await expect(throwButton(active)).toHaveCount(0);
  expect(proxy.paths).toHaveLength(3);
});

test('players who do nothing: silence, or the network coming back, is enough', async ({ browser }) => {
  const pages = await game(browser, ['Kay', 'Leo']);
  const [kay, leo] = pages;
  if (!kay || !leo) {
    throw new Error('no pages');
  }
  await markGame(kay);
  await markGame(leo);
  pathOf(pages, kay).dead = true;
  pathOf(pages, leo).dead = true;
  await quietAfter(kay, 1000);
  await leo.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => proxy.paths.length, { timeout: 60_000 }).toBe(4);
  await Promise.all([untilResynced(kay), untilResynced(leo)]);
  await expect(kay.getByRole('dialog', { name: tr('pause.label') })).toHaveCount(0);
});

test('a slow but live server is never left', async ({ browser }) => {
  const pages = await game(browser, ['Mia', 'Ned']);
  const active = await activePage(pages, click);
  await click(active, turnAction(active, 'Attack'));
  await untilAttackRoll(pages, click, active);
  await countQuestions(active);
  const before = await step(active);
  // Over the 5 s before the question, and well under the 15 s that end
  // the wait.
  proxy.delay = 7000;
  await click(active, throwButton(active));
  await expect.poll(() => asked(active, 'resync'), { timeout: 30_000 }).toBe(1);
  await expect.poll(() => step(active), { timeout: 30_000 }).toBeGreaterThan(before);
  expect(await asked(active, 'hello')).toBe(0);
  expect(proxy.paths).toHaveLength(2);
});

test('a long think: the question changes nothing at a table or in a game', async ({ browser }) => {
  const pages = await startGame(browser, ['Oda', 'Pip'], {
    port: proxy.port,
    url: `${appURL(proxy.port)}&anim=off`,
    seated: async (page) => {
      await countQuestions(page);
      await quietAfter(page, 1000);
      await expect.poll(() => asked(page, 'list'), { timeout: 20_000 }).toBeGreaterThan(2);
      await expect(page.getByRole('list', { name: tr('lobby.seats.seats') })).toBeVisible();
      expect(await page.evaluate(() => window.fourSouls.store.getState().error)).toBe('');
    },
  });
  const pip = pages[1];
  if (!pip) {
    throw new Error('no page');
  }
  await markGame(pip);
  const before = await asked(pip, 'resync');
  await expect.poll(() => asked(pip, 'resync'), { timeout: 20_000 }).toBeGreaterThan(before + 3);
  // The same object: the real server's answer was not drawn again.
  expect(await pip.evaluate(() => window.fourSouls.inGame().game === (window as unknown as { gameMark: unknown }).gameMark)).toBe(true);
  expect(proxy.paths).toHaveLength(2);
});
