// Leaving a game and failing safely (37.6, UC-63): nothing of a left
// game shows or comes back, and an error never empties the window. The
// errors are injected through the store: no natural one is known.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { setSpeed, startGame } from './game';
import { tr } from './locale';
import { fast } from './server';
import { shot } from './shot';
import { feed, recordEach } from './feed';
import { outlast } from './turn';

interface W {
  marks: number;
  crashes: number;
}

const menuPlay = (page: Page) => page.getByRole('button', { name: tr('menu.play'), exact: true });
const table = (page: Page) => page.locator('main.game');
const crash = (page: Page) => page.getByTestId('crash');
const button = (page: Page, key: string) => crash(page).getByRole('button', { name: tr(key), exact: true });

// hit gives the page an update as the server would: the state it has,
// one step on, with a hit on a monster, a roll and a new turn. A combat
// hit is a lunge; any other flies a shot.
async function hit(page: Page, combat: boolean): Promise<void> {
  await setSpeed(page, 'normal');
  await feed(page, (game, combat) => {
    const from = game.view.players[0]?.character;
    const to = game.view.monsters?.find((m) => m.top)?.top;
    if (!from || !to) {
      throw new Error('no game');
    }
    game.events = [
      { kind: 'damaged', player: -1, object: to.id, amount: 1, source: from.id, ...(combat ? { text: 'combat' } : {}) },
      { kind: 'dice_rolled', player: 0, amount: 4 },
      { kind: 'turn_started', player: 0 },
    ];
  }, combat);
}

// whenShown runs act in the page, once, in the task that puts the next
// mark with this test id there. act sees no value of the test.
async function whenShown(page: Page, mark: string, act: () => void | Promise<void>): Promise<void> {
  await page.evaluate(
    ({ mark, act }) => {
      const run = new Function(`return (${act})`)() as () => void | Promise<void>;
      const seen = new MutationObserver(() => {
        if (document.querySelector(`[data-testid="${mark}"]`)) {
          seen.disconnect();
          void run();
        }
      });
      seen.observe(document.body, { childList: true, subtree: true });
    },
    { mark, act: String(act) },
  );
}

// breakTable gives the page an update it cannot draw.
async function breakTable(page: Page): Promise<void> {
  await feed(page, (game) => {
    for (const p of game.view.players) {
      p.character = null as never;
    }
  });
}

test('leaving while a shot flies: nothing lands on the menu, and the game stays left (FR-03)', async ({ browser }) => {
  const [page] = await startGame(browser, ['Amy', 'Ben'], { url: fast() });
  if (!page) {
    throw new Error('no pages');
  }
  // Leave in the task that shows the shot: it flies 0.45 s.
  await whenShown(page, 'shot', () => {
    const w = window as unknown as Window & W;
    const trail = document.querySelector('.effects-trail');
    void w.fourSouls.store.getState().quit();
    w.marks = trail?.childElementCount ?? 0;
    new MutationObserver((list) => {
      w.marks += list.reduce((n, m) => n + m.addedNodes.length, 0);
    }).observe(trail ?? document.body, { childList: true });
    w.fourSouls.store.subscribe((s) => {
      w.marks += s.playing || s.game ? 1 : 0;
    });
  });
  await hit(page, false);
  await expect(menuPlay(page)).toBeVisible();
  // The shot, the dice and the banner would have played by now.
  await outlast(page, 4000);
  expect(await page.evaluate(() => (window as unknown as Window & W).marks)).toBe(0);
  expect(await page.evaluate(() => window.fourSouls.store.getState().game)).toBeNull();
  await expect(page.locator('.effects, .effects-trail > *')).toHaveCount(0);
});

test('a rollback takes the undone marks off the table (FR-46)', async ({ browser }) => {
  const [page] = await startGame(browser, ['Amy', 'Ben'], { url: fast() });
  if (!page) {
    throw new Error('no pages');
  }
  // The burst stays 3 s and nothing waits for it: as it shows, end the
  // rest, then undo the step.
  await whenShown(page, 'burst', async () => {
    const { store } = window.fourSouls;
    const before = store.getState().game?.step ?? 0;
    store.setState({ settings: { ...store.getState().settings, animation: 'off' } });
    const s = window.fourSouls.inGame();
    s.receive({ type: 'update', data: { ...s.game, step: before + 2, events: null, rollback: { seat: 0, to: before, undid: 1 } } });
    while ((store.getState().game?.step ?? 0) < before + 2) {
      (store.getState().playing as { done?: () => void } | null)?.done?.();
      await new Promise((r) => setTimeout(r, 0));
    }
    (window as unknown as { left: number }).left = document.querySelectorAll('.effects-trail > *').length;
  });
  await hit(page, true);
  await expect.poll(() => page.evaluate(() => (window as unknown as { left?: number }).left)).toBe(0);
  await expect(table(page)).toBeVisible();
});

test('a table that cannot be drawn shows the crash screen; Back to the table asks for it again (FR-11)', async ({ browser }) => {
  const [amy, ben] = await startGame(browser, ['Amy', 'Ben'], { url: fast() });
  if (!amy || !ben) {
    throw new Error('no pages');
  }
  await breakTable(ben);
  await expect(crash(ben)).toBeVisible();
  await expect(crash(ben)).toContainText(tr('crash.log'));
  await expect(crash(ben).locator('pre')).toHaveText(/^TypeError: /);
  await shot(ben, 'crash');
  // The seat stays connected: nobody waits for Ben.
  await expect(amy.getByRole('dialog')).toHaveCount(0);

  await button(ben, 'crash.table').click();
  await expect(table(ben)).toBeVisible();
  await expect(crash(ben)).toHaveCount(0);
  // The table is the server's: every character is back.
  await expect(ben.getByRole('region', { name: 'Amy', exact: true })).toBeVisible();
});

test('a crash that repeats does not loop, and Main menu leaves the game (FR-11)', async ({ browser }) => {
  const [, ben] = await startGame(browser, ['Amy', 'Ben'], { url: fast() });
  if (!ben) {
    throw new Error('no pages');
  }
  // From now on no update can be drawn.
  let lines = 0;
  ben.on('console', (m) => {
    lines += m.text().startsWith('screen: ') ? 1 : 0;
  });
  await ben.evaluate(() => {
    const { store } = window.fourSouls;
    store.subscribe((s) => {
      for (const p of s.game?.view.players ?? []) {
        p.character = null as never;
      }
    });
  });
  await breakTable(ben);
  await expect(crash(ben)).toBeVisible();
  await expect.poll(() => lines).toBe(1);
  await button(ben, 'crash.table').click();
  await expect.poll(() => lines).toBe(2);
  await expect(crash(ben)).toBeVisible();
  await outlast(ben, 1000);
  expect(lines).toBe(2);

  await button(ben, 'crash.menu').click();
  await expect(menuPlay(ben)).toBeVisible();
  await expect(crash(ben)).toHaveCount(0);
  expect(
    await ben.evaluate(() => {
      const s = window.fourSouls.store.getState();
      return [s.screen, s.game, s.connected];
    }),
  ).toEqual(['menu', null, false]);
});

test('an effect or a zoom that cannot be drawn is skipped; the table stays (FR-11)', async ({ browser }) => {
  const [page] = await startGame(browser, ['Amy', 'Ben'], { url: fast() });
  if (!page) {
    throw new Error('no pages');
  }
  await page.evaluate(() => {
    const { store } = window.fourSouls;
    const done = () => {
      store.setState({ playing: null });
    };
    store.setState({ playing: { effect: { kind: 'popup', at: null as never, text: 'x', tone: 'good' }, scale: 1, key: 1e6, done } });
  });
  await expect.poll(() => page.evaluate(() => window.fourSouls.store.getState().playing)).toBeNull();
  await expect(table(page)).toBeVisible();
  await page.evaluate(() => {
    window.fourSouls.store.getState().setZoom({ ref: 'isaac', touch: false, at: null as never });
  });
  await expect.poll(() => page.evaluate(() => window.fourSouls.store.getState().zoom)).toBeNull();
  await expect(table(page)).toBeVisible();
  await expect(crash(page)).toHaveCount(0);
  // The next ones show.
  const bursts = await recordEach(page, '[data-testid="burst"]', (el) => el.textContent);
  await hit(page, true);
  await expect.poll(bursts).toEqual(['−1']);
});

test('a menu screen that cannot be drawn offers the main menu only (FR-11)', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await expect(menuPlay(page)).toBeVisible();
  await page.evaluate(() => {
    window.fourSouls.store.setState({ screen: 'join', path: 'lan', lan: null as never });
  });
  await expect(crash(page)).toBeVisible();
  await expect(button(page, 'crash.table')).toHaveCount(0);
  await button(page, 'crash.menu').click();
  await expect(menuPlay(page)).toBeVisible();
  await expect(crash(page)).toHaveCount(0);
});
