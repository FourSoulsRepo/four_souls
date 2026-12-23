// Learn to play (30.4, ADR 043 Decision 6): the menu lists the
// tutorials; an entry starts its game on the tutorial server and opens
// the table with its guide; leaving it goes back to the menu and stops
// that server. The first start offers the tutorial once.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { tr } from './locale';
import { play } from './menu';
import { appURL } from './server';
import { realAssets, shot } from './shot';

test.setTimeout(60_000);

function bubble(page: Page): Locator {
  return page.getByRole('dialog', { name: tr('tutorial.label') });
}

// bar is the tutorial's corner bar with Skip tutorial and Exit (30.9).
function bar(page: Page): Locator {
  return page.getByRole('toolbar', { name: tr('tutorial.bar') });
}

function menu(page: Page): Locator {
  return page.getByRole('button', { name: tr('menu.play'), exact: true });
}

// tutorialServer: the fake Host's tutorial server runs (fakeBridge.ts).
function tutorialServer(page: Page): Promise<boolean> {
  return page.evaluate(() => (window as unknown as { fakeTutorial?: boolean }).fakeTutorial === true);
}

// connected: the store's socket to a server is open.
function connected(page: Page): Promise<boolean> {
  return page.evaluate(() => (window as unknown as { fourSouls: { store: { getState: () => { connected: boolean } } } }).fourSouls.store.getState().connected);
}

// atTutorialTable waits for the tutorial table with its first step:
// the guide over a real game, the player's coins on the table.
async function atTutorialTable(page: Page): Promise<void> {
  await expect(bubble(page)).toContainText(tr('tutorial.controls.welcome', { skip: tr('tutorial.skip'), exit: tr('tutorial.exit') }));
  await expect(page.locator('[data-tour="coins"]').first()).toBeVisible();
  expect(await tutorialServer(page)).toBe(true);
}

// leftTutorial checks that nothing of the tutorial runs any more.
async function leftTutorial(page: Page): Promise<void> {
  await expect(menu(page)).toBeVisible();
  await expect(bubble(page)).toBeHidden();
  await expect.poll(() => tutorialServer(page)).toBe(false);
  expect(await connected(page)).toBe(false);
}

test('Learn to play lists the tutorials; the entry opens its table; Exit and Finish go back (30.4)', async ({ page }) => {
  await realAssets(page);
  await page.goto(appURL());
  await play(page);
  await page.getByRole('button', { name: tr('menu.learn'), exact: true }).click();
  await expect(page.getByRole('heading', { name: tr('learn.heading') })).toBeVisible();
  const list = page.getByRole('list', { name: tr('learn.heading') });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list).toContainText(tr('learn.controls'));
  await expect(list).toContainText(tr('learn.controls_about'));
  await shot(page, 'learn');
  const start = page.getByRole('button', { name: tr('learn.start_label', { name: tr('learn.controls') }) });

  await start.click();
  await atTutorialTable(page);
  await shot(page, 'tutorial-start');
  await bar(page).getByRole('button', { name: tr('tutorial.exit') }).click();
  await leftTutorial(page);

  // A second run starts a new game; Skip goes to the last step, whose
  // Finish leaves too.
  await play(page);
  await page.getByRole('button', { name: tr('menu.learn'), exact: true }).click();
  await start.click();
  await atTutorialTable(page);
  await bar(page).getByRole('button', { name: tr('tutorial.skip') }).click();
  await bubble(page).getByRole('button', { name: tr('tutorial.finish') }).click();
  await leftTutorial(page);
});

test('Back and Esc leave Learn to play for the menu (30.4)', async ({ page }) => {
  await page.goto(appURL());
  await play(page);
  await page.getByRole('button', { name: tr('menu.learn'), exact: true }).click();
  await page.getByRole('button', { name: tr('learn.back') }).click();
  await expect(menu(page)).toBeVisible();
  await page.getByRole('button', { name: tr('menu.learn'), exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeVisible();
  expect(await tutorialServer(page)).toBe(false);
});

// Answer one of the offer's buttons after the first start's nickname.
async function firstStart(page: Page): Promise<void> {
  await page.goto(`${appURL()}&firstrun`);
  await page.getByLabel(tr('lobby.nickname')).fill('Ada');
  await page.getByRole('button', { name: tr('welcome.continue') }).click();
  await expect(page.getByRole('heading', { name: tr('welcome.offer_title') })).toBeVisible();
}

test('the first start offers the tutorial; Not now never asks again (30.4)', async ({ page }) => {
  await realAssets(page);
  await firstStart(page);
  await shot(page, 'tutorial-offer');
  await page.getByRole('button', { name: tr('welcome.offer_later') }).click();
  await expect(menu(page)).toBeVisible();
  // A second start: straight to the menu, no nickname and no offer.
  await page.reload();
  await expect(menu(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: tr('welcome.offer_title') })).toHaveCount(0);
});

test('the first start offer starts the tutorial; it is not offered again (30.4)', async ({ page }) => {
  await firstStart(page);
  await page.getByRole('button', { name: tr('welcome.offer_start') }).click();
  await atTutorialTable(page);
  await bar(page).getByRole('button', { name: tr('tutorial.exit') }).click();
  await leftTutorial(page);
  await page.reload();
  await expect(menu(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: tr('welcome.offer_title') })).toHaveCount(0);
});

test('a player with a nickname but no answer is offered it once (30.4, owner)', async ({ page }) => {
  // Settings from before 30.4: a nickname, no tutorial_offered.
  await page.goto(`${appURL()}&offer`);
  await expect(page.getByRole('heading', { name: tr('welcome.offer_title') })).toBeVisible();
  await expect(page.getByLabel(tr('lobby.nickname'))).toHaveCount(0);
  await page.getByRole('button', { name: tr('welcome.offer_later') }).click();
  await expect(menu(page)).toBeVisible();
  await page.reload();
  await expect(menu(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: tr('welcome.offer_title') })).toHaveCount(0);
});
