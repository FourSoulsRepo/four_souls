// Leaving a game and failing safely (37.6, UC-63): nothing of a left
// game shows or comes back, and an error never empties the window. The
// errors are injected through the store: no natural one is known.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { tr } from './locale';
import { appURL } from './server';
import { shot } from './shot';

const fast = () => `${appURL()}&anim=off`;

test.setTimeout(90_000);

interface CardView {
  id: number;
}
interface Game {
  step: number;
  view: { players: { id: number; character: CardView | null }[]; monsters: { top?: CardView }[]; turn: { active: number } };
}
interface State {
  screen: string;
  game: Game | null;
  playing: { effect: { kind: string } } | null;
  connected: boolean;
  settings: object;
  receive: (env: unknown) => void;
  quit: () => Promise<void>;
  setZoom: (zoom: unknown) => void;
}
interface W {
  fourSouls: { store: { getState: () => State; setState: (s: object) => void; subscribe: (f: (s: State) => void) => () => void } };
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
  await page.evaluate((combat) => {
    const { store } = (window as unknown as W).fourSouls;
    const s = store.getState();
    const g = s.game;
    const from = g?.view.players[0]?.character;
    const to = g?.view.monsters.find((m) => m.top)?.top;
    if (!g || !from || !to) {
      throw new Error('no game');
    }
    store.setState({ settings: { ...s.settings, animation: 'normal' } });
    s.receive({
      type: 'update',
      data: {
        ...g,
        step: g.step + 1,
        events: [
          { kind: 'damaged', player: -1, object: to.id, amount: 1, source: from.id, ...(combat ? { text: 'combat' } : {}) },
          { kind: 'dice_rolled', player: 0, amount: 4 },
          { kind: 'turn_started', player: 0 },
        ],
      },
    });
  }, combat);
}

// breakTable gives the page an update it cannot draw.
async function breakTable(page: Page): Promise<void> {
  await page.evaluate(() => {
    const s = (window as unknown as W).fourSouls.store.getState();
    const game = structuredClone(s.game);
    if (!game) {
      throw new Error('no game');
    }
    for (const p of game.view.players) {
      p.character = null;
    }
    s.receive({ type: 'update', data: { ...game, events: null } });
  });
}

test('leaving while a shot flies: nothing lands on the menu, and the game stays left (FR-03)', async ({ browser }) => {
  const [page] = await startGame(browser, ['Amy', 'Ben'], { url: fast() });
  if (!page) {
    throw new Error('no pages');
  }
  await hit(page, false);
  // Leave in the frame that shows the shot.
  await page.evaluate(async () => {
    const w = window as unknown as W;
    const trail = () => document.querySelector('.effects-trail');
    while (!trail()?.querySelector('[data-testid="hit-shot"]')) {
      await new Promise(requestAnimationFrame);
    }
    void w.fourSouls.store.getState().quit();
    w.marks = trail()?.childElementCount ?? 0;
    new MutationObserver((list) => {
      w.marks += list.reduce((n, m) => n + m.addedNodes.length, 0);
    }).observe(trail() ?? document.body, { childList: true });
    w.fourSouls.store.subscribe((s) => {
      w.marks += s.playing || s.game ? 1 : 0;
    });
  });
  await expect(menuPlay(page)).toBeVisible();
  // The shot, the dice and the banner would have played by now.
  await page.waitForTimeout(4000);
  expect(await page.evaluate(() => (window as unknown as W).marks)).toBe(0);
  expect(await page.evaluate(() => (window as unknown as W).fourSouls.store.getState().game)).toBeNull();
  await expect(page.locator('.effects, .effects-trail > *')).toHaveCount(0);
});

test('a rollback takes the undone marks off the table (FR-46)', async ({ browser }) => {
  const [page] = await startGame(browser, ['Amy', 'Ben'], { url: fast() });
  if (!page) {
    throw new Error('no pages');
  }
  await hit(page, true);
  await expect(page.getByTestId('burst')).toBeVisible();
  // The burst stays 3 s and nothing waits for it: end the rest, then
  // undo the step.
  await page.evaluate(async () => {
    const { store } = (window as unknown as W).fourSouls;
    const before = store.getState().game?.step ?? 0;
    store.setState({ settings: { ...store.getState().settings, animation: 'off' } });
    const s = store.getState();
    s.receive({ type: 'update', data: { ...s.game, step: before + 2, events: null, rollback: { seat: 0, to: before, undid: 1 } } });
    while ((store.getState().game?.step ?? 0) < before + 2) {
      (store.getState().playing as { done?: () => void } | null)?.done?.();
      await new Promise((r) => setTimeout(r, 0));
    }
  });
  expect(await page.locator('.effects-trail > *').count()).toBe(0);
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
    const { store } = (window as unknown as W).fourSouls;
    store.subscribe((s) => {
      for (const p of s.game?.view.players ?? []) {
        p.character = null;
      }
    });
  });
  await breakTable(ben);
  await expect(crash(ben)).toBeVisible();
  await expect.poll(() => lines).toBe(1);
  await button(ben, 'crash.table').click();
  await expect.poll(() => lines).toBe(2);
  await expect(crash(ben)).toBeVisible();
  await ben.waitForTimeout(1000);
  expect(lines).toBe(2);

  await button(ben, 'crash.menu').click();
  await expect(menuPlay(ben)).toBeVisible();
  await expect(crash(ben)).toHaveCount(0);
  expect(
    await ben.evaluate(() => {
      const s = (window as unknown as W).fourSouls.store.getState();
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
    const { store } = (window as unknown as W).fourSouls;
    const done = () => {
      store.setState({ playing: null });
    };
    store.setState({ playing: { effect: { kind: 'popup', at: null, text: 'x', tone: 'good' }, scale: 1, key: 1e6, done } });
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as W).fourSouls.store.getState().playing)).toBeNull();
  await expect(table(page)).toBeVisible();
  await page.evaluate(() => {
    (window as unknown as W).fourSouls.store.getState().setZoom({ ref: 'isaac', touch: false, at: null });
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as { fourSouls: { store: { getState: () => { zoom: unknown } } } }).fourSouls.store.getState().zoom)).toBeNull();
  await expect(table(page)).toBeVisible();
  await expect(crash(page)).toHaveCount(0);
  // The next ones show.
  await hit(page, true);
  await expect(page.getByTestId('burst')).toBeVisible();
});

test('a menu screen that cannot be drawn offers the main menu only (FR-11)', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await expect(menuPlay(page)).toBeVisible();
  await page.evaluate(() => {
    (window as unknown as W).fourSouls.store.setState({ screen: 'join', path: 'lan', lan: null });
  });
  await expect(crash(page)).toBeVisible();
  await expect(button(page, 'crash.table')).toHaveCount(0);
  await button(page, 'crash.menu').click();
  await expect(menuPlay(page)).toBeVisible();
  await expect(crash(page)).toHaveCount(0);
});
