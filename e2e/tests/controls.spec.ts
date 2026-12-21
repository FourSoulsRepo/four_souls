// The controls tutorial on its real game (30.5, ADR 043): Learn to play
// starts it on the tutorial server; the table tour and the start of the
// game run to the last step. The steps follow "Script (30.1)" in
// docs/roadmap/30-controls-tutorial.md; 30.6 and 30.7 add the turn.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { tr } from './locale';
import { play } from './menu';
import { appURL } from './server';
import { realAssets, shot } from './shot';
import { Ask, asked, holds, seen, until } from './turn';

test.setTimeout(90_000);

function bubble(page: Page): Locator {
  return page.getByRole('dialog', { name: tr('tutorial.label') });
}

// stepId is the id of the guide's step on screen (Guide.tsx data-step).
function stepId(page: Page): Promise<string | null> {
  return page.locator('.tutorial').getAttribute('data-step');
}

// atStep waits for step id and its text, numbered n of the list.
// timeout: for a step after the game's own moves and their animations.
async function atStep(page: Page, id: string, n: number, text: string, timeout?: number): Promise<void> {
  await expect(page.locator('.tutorial')).toHaveAttribute('data-step', id, timeout === undefined ? {} : { timeout });
  await expect(bubble(page)).toContainText(tr('tutorial.step', { step: n, total }));
  await expect(bubble(page)).toContainText(text);
}

// ringOn: the ring stands around the first element of the tour id.
async function ringOn(page: Page, id: string): Promise<boolean> {
  const ring = await page.locator('.tutorial-ring').boundingBox();
  const el = await page.locator(`[data-tour="${id}"]`).first().boundingBox();
  if (!ring || !el) {
    return false;
  }
  return ring.x <= el.x && ring.y <= el.y && ring.x + ring.width >= el.x + el.width && ring.y + ring.height >= el.y + el.height;
}

// next presses Next on a text step.
async function next(page: Page): Promise<void> {
  await bubble(page).getByRole('button', { name: tr('tutorial.next') }).click();
}

// sentNothing: the page sent no intent for the shown game step.
async function sentNothing(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const s = (window as unknown as { fourSouls: { store: { getState: () => { sent: number | null; game: { step: number } | null } } } }).fourSouls.store.getState();
    return s.sent !== s.game?.step;
  });
}

// The step list of frontend/src/tutorial/controls.ts: Script steps 1 – 13
// and the last step.
const total = 17;

test('the controls tutorial: the table tour and the start of the game (30.5)', async ({ page }) => {
  await realAssets(page);
  await page.goto(appURL());
  await play(page);
  await page.getByRole('button', { name: tr('menu.learn'), exact: true }).click();
  await page.getByRole('button', { name: tr('learn.start_label', { name: tr('learn.controls') }) }).click();

  // Script 1: what the tutorial is; Skip and Exit are there.
  await atStep(page, 'welcome', 1, tr('tutorial.controls.welcome', { skip: tr('tutorial.skip'), exit: tr('tutorial.exit') }));
  await expect(bubble(page).getByRole('button', { name: tr('tutorial.skip') })).toBeVisible();
  await expect(bubble(page).getByRole('button', { name: tr('tutorial.exit') })).toBeVisible();
  // The game waits for Isaac's first-player throw (Script 3.1); a text
  // step lets no Space through to it.
  await until(page, asked(Ask.throw));
  await page.keyboard.press(' ');
  expect(await sentNothing(page)).toBe(true);
  await next(page);

  // Script 2 – 3: the table, the deal.
  await atStep(page, 'table', 2, tr('tutorial.controls.table'));
  expect(await ringOn(page, 'board')).toBe(true);
  await shot(page, 'tutorial-table');
  await next(page);
  await atStep(page, 'deal', 3, tr('tutorial.controls.deal'));
  expect(await ringOn(page, 'character')).toBe(true);
  await next(page);

  // Script 4: Throw (Space); Judas throws by himself. Isaac 1, Judas 6:
  // the lowest goes first (R-SETUP-11, Script 3.1), so turn 1 is Isaac's.
  await atStep(page, 'throw', 4, tr('tutorial.controls.throw', { throw: tr('throw.button') }));
  expect(await ringOn(page, 'throw')).toBe(true);
  await shot(page, 'tutorial-throw');
  await page.keyboard.press(' ');

  // Script 5: the turn start; Pass (Space) through it to the action
  // phase. The step ends on the store, however many passes it asks.
  // Both dice land and the turn starts first: about 5 s of animations.
  await atStep(page, 'turn-start', 5, tr('tutorial.controls.turn_start', { pass: tr('stack.pass') }), 30_000);
  const s = await seen(page);
  expect([s.turn, s.active]).toEqual([1, s.you]);
  await shot(page, 'tutorial-turn-start');
  for (let i = 0; i < 300 && (await stepId(page)) === 'turn-start'; i++) {
    if (await holds(page, asked(Ask.priority))) {
      await page.keyboard.press(' ');
    }
    await page.waitForTimeout(100);
  }

  // Script 6 – 13, one place each.
  await atStep(page, 'stats', 6, tr('tutorial.controls.stats'), 30_000);
  // 3¢ from the deal (R-SETUP-10); the loot step drew one more card
  // than the 3 dealt (R-SETUP-10, R-TURN-04).
  await expect(page.locator('[data-tour="coins"]')).toHaveAccessibleName(tr('table.cents', { n: 3 }));
  await expect(page.locator('[data-tour="hand"] .card')).toHaveCount(4);
  expect(await ringOn(page, 'character')).toBe(true);
  await next(page);
  const tour: [string, string, string][] = [
    ['coins', tr('tutorial.controls.coins'), 'coins'],
    ['souls', tr('tutorial.controls.souls'), 'souls'],
    ['hand', tr('tutorial.controls.hand'), 'hand'],
    ['items', tr('tutorial.controls.items'), 'items'],
    ['left', tr('tutorial.controls.left', { buy: tr('turn.buy'), attack: tr('turn.attack') }), 'turn-actions'],
    ['opponent', tr('tutorial.controls.opponent'), 'opponent'],
    ['board', tr('tutorial.controls.board'), 'shop'],
    ['stack', tr('tutorial.controls.stack', { stack: tr('stack.title'), waiting: tr('stack.waiting_label') }), 'stack'],
    ['history', tr('tutorial.controls.history'), 'history'],
    ['menu', tr('tutorial.controls.menu', { menu: tr('game_menu.button') }), 'game-menu'],
  ];
  for (const [i, [id, text, target]] of tour.entries()) {
    await atStep(page, id, 7 + i, text);
    expect(await ringOn(page, target)).toBe(true);
    await shot(page, `tutorial-${id}`);
    await next(page);
  }

  // The last step: Finish leaves for the menu.
  await atStep(page, 'done', total, tr('tutorial.controls.done', { play: tr('menu.play'), learn: tr('menu.learn') }));
  await expect(bubble(page).getByRole('button', { name: tr('tutorial.skip') })).toHaveCount(0);
  await bubble(page).getByRole('button', { name: tr('tutorial.finish') }).click();
  await expect(page.getByRole('button', { name: tr('menu.play'), exact: true })).toBeVisible();
  await expect(bubble(page)).toBeHidden();
});
