// The tutorial guide over the table (30.3, ADR 043 Decision 5): a test
// list of three steps runs on a real game. A text step takes no input
// but its bubble's; an action step lets only its cut-out and its own
// hotkey through, and ends when the store shows the result.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { tr } from './locale';
import { shot } from './shot';
import { activePage, click, endTurn, endTurnButton, passButton, seen, settle, turnAction, turnNumber } from './turn';

test.setTimeout(120_000);

// startGuide shows the dev-only test list (frontend/src/tutorial/testGuide.ts).
async function startGuide(page: Page): Promise<void> {
  await page.evaluate(() => {
    interface W {
      fourSouls: { store: { getState: () => { startGuide: (steps: unknown) => void } }; testGuide: unknown };
    }
    const w = window as unknown as W;
    w.fourSouls.store.getState().startGuide(w.fourSouls.testGuide);
  });
}

function bubble(page: Page): Locator {
  return page.getByRole('dialog', { name: tr('tutorial.label') });
}

// bar is the corner bar with Skip tutorial and Exit (30.9).
function bar(page: Page): Locator {
  return page.getByRole('toolbar', { name: tr('tutorial.bar') });
}

// sentNothing: the page sent no intent for the shown step (store.sent).
async function sentNothing(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const s = (window as unknown as { fourSouls: { store: { getState: () => { sent: number | null; game: { step: number } | null } } } }).fourSouls.store.getState();
    return s.sent !== s.game?.step;
  });
}

// takesPointer: the element drawn at the middle of l is inside l; false
// when the tutorial's dim catches the pointer there.
async function takesPointer(l: Locator): Promise<boolean> {
  return l.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return at !== null && el.contains(at);
  });
}

test('a three-step guide runs on the table: Next, an action, Finish (30.3)', async ({ browser }) => {
  const pages = await startGame(browser, ['Isla', 'Jory']);
  const page = await activePage(pages, click);
  const turn = await turnNumber(page);
  await startGuide(page);
  const b = bubble(page);
  await expect(b).toContainText(tr('table.coins'));
  await expect(b).toContainText(tr('tutorial.step', { step: 1, total: 3 }));
  // Skip and Exit stand in the corner bar, not in the bubble (30.9).
  await expect(bar(page).getByRole('button', { name: tr('tutorial.skip') })).toBeVisible();
  await expect(bar(page).getByRole('button', { name: tr('tutorial.exit') })).toBeVisible();
  await expect(b.getByRole('button')).toHaveText([tr('tutorial.next')]);
  // The ring stands on the coins.
  const ring = await page.locator('.tutorial-ring').boundingBox();
  const coins = await page.locator('[data-tour="coins"]').boundingBox();
  expect(ring && coins && ring.x <= coins.x && ring.y <= coins.y && ring.x + ring.width >= coins.x + coins.width).toBe(true);
  await shot(page, 'tutorial-text');

  // A text step: End turn shows dimmed and takes neither the pointer nor E.
  const end = endTurnButton(page);
  expect(await takesPointer(end)).toBe(false);
  await page.keyboard.press('e');
  expect(await sentNothing(page)).toBe(true);

  await b.getByRole('button', { name: tr('tutorial.next') }).click();
  await expect(b).toContainText(tr('turn.end_tip'));
  await expect(b.getByRole('button', { name: tr('tutorial.next') })).toHaveCount(0);
  // The action step: End turn and Pass are cut out; Buy stays dimmed,
  // and B, a hotkey of another step, does nothing.
  expect(await takesPointer(end)).toBe(true);
  expect(await takesPointer(passButton(page))).toBe(true);
  expect(await takesPointer(turnAction(page, 'Buy'))).toBe(false);
  await page.keyboard.press('b');
  expect(await sentNothing(page)).toBe(true);
  await shot(page, 'tutorial-action');
  await endTurn(page);
  // Both answer the end of the turn, the guided player through the
  // step's Pass cut-out; the step ends when its store shows the next turn.
  await settle(pages, click, async () => (await seen(page)).turn > turn);
  await expect(b).toContainText(tr('stack.title'));
  await expect(bar(page).getByRole('button', { name: tr('tutorial.skip') })).toHaveCount(0);
  await b.getByRole('button', { name: tr('tutorial.finish') }).click();
  await expect(b).toBeHidden();
  await expect(page.locator('.tutorial')).toHaveCount(0);
});

test('Skip tutorial goes to the last step; Exit leaves for the menu (30.3)', async ({ browser }) => {
  const [page] = await startGame(browser, ['Kit', 'Lev']);
  if (!page) {
    throw new Error('no pages');
  }
  await startGuide(page);
  const b = bubble(page);
  await bar(page).getByRole('button', { name: tr('tutorial.skip') }).click();
  await expect(b).toContainText(tr('tutorial.step', { step: 3, total: 3 }));
  await bar(page).getByRole('button', { name: tr('tutorial.exit') }).click();
  await expect(page.getByRole('button', { name: tr('menu.settings') })).toBeVisible();
  await expect(b).toBeHidden();
});
