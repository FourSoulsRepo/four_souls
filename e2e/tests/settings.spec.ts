// Settings screen (7.10): ST-01, ST-03, ST-06, ST-07, V-46.
import { expect, test } from './fixtures';
import { startGame } from './game';
import { appURL } from './server';
import { realAssets, shot } from './shot';
import { pseudo } from '../../frontend/src/locale';
import { languageNames, locale, tr, trIn, trRe } from './locale';

// One dark theme (15.80, ST-07): nothing to pick, nothing on the page.
test('there is no theme to pick', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await expect(page.getByRole('combobox', { name: tr('settings.mat') })).toBeVisible();
  await expect(page.getByLabel('Theme')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
});

// Owner review of 15.80: Animations on its own line, then the game mat
// and the dice side by side.
test('animations sit above the game mat and the dice', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  const box = async (name: string) => {
    const b = await page.getByRole('combobox', { name }).boundingBox();
    if (!b) {
      throw new Error(`no ${name} field`);
    }
    return b;
  };
  const [animations, mat, dice] = [await box(tr('settings.animations')), await box(tr('settings.mat')), await box(tr('settings.dice'))];
  expect(animations.y + animations.height).toBeLessThan(mat.y);
  expect(Math.abs(mat.y - dice.y)).toBeLessThan(1);
  expect(mat.x).toBeLessThan(dice.x);
});

test('the first start asks for a nickname, once', async ({ page }) => {
  await realAssets(page);
  await page.goto('/?fake&nosplash&firstrun');
  await expect(page.getByRole('heading', { name: tr('welcome.title') })).toBeVisible();
  await shot(page, 'welcome');
  await page.getByLabel(tr('lobby.nickname')).fill('Ada');
  await page.getByRole('button', { name: tr('lobby.games.continue') }).click();
  // Then the tutorial offer, once (30.4; learn.spec.ts).
  await page.getByRole('button', { name: tr('welcome.offer_later') }).click();
  await expect(page.getByRole('button', { name: tr('menu.play'), exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: tr('menu.play'), exact: true })).toBeVisible();
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await expect(page.getByLabel(tr('settings.nickname'))).toHaveValue('Ada');
});

test('the question before ending the turn can be turned off (V-46)', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  const ask = page.getByLabel(tr('settings.end_turn_ask'));
  await expect(ask).toBeChecked();
  await ask.uncheck();
  await page.getByRole('button', { name: tr('settings.save') }).click();
  await expect(page.getByRole('status')).toHaveText(tr('settings.saved'));
  await page.reload();
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await expect(ask).not.toBeChecked();
});

// The app saves settings by itself too, e.g. a server's name in Recent;
// the form sends only what was changed in it (FR-13).
test('the form keeps what the app saved while it was open (37.7)', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  const ask = page.getByLabel(tr('settings.end_turn_ask'));
  await ask.uncheck();
  const recent = [{ address: 'games.example.com', name: 'Basement' }];
  await page.evaluate(async (list) => {
    interface S {
      patchSettings: (change: object) => Promise<boolean>;
    }
    await (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState().patchSettings({ recent: list });
  }, recent);
  await expect(ask).not.toBeChecked();
  await page.getByRole('button', { name: tr('settings.save') }).click();
  await expect(page.getByRole('status')).toHaveText(tr('settings.saved'));
  const kept = await page.evaluate(() => {
    interface S {
      settings: { recent: object[]; no_end_turn_ask: boolean };
    }
    const { settings } = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState();
    return { recent: settings.recent, no_end_turn_ask: settings.no_end_turn_ask };
  });
  expect(kept).toEqual({ recent, no_end_turn_ask: true });
});

test('fullscreen and mat apply at once and survive a restart', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await page.getByLabel(tr('settings.fullscreen')).check();
  await page.getByRole('combobox', { name: tr('settings.mat') }).selectOption('basement');
  await expect(page.getByLabel(tr('settings.mat_preview'))).toHaveClass(/mat-basement/);
  await page.getByRole('button', { name: tr('settings.save') }).click();
  await expect(page.getByRole('status')).toHaveText(tr('settings.saved'));
  expect(await page.evaluate(() => (window as unknown as { fakeFullscreen: boolean }).fakeFullscreen)).toBe(true);

  await page.reload();
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await expect(page.getByLabel(tr('settings.fullscreen'))).toBeChecked();
  await expect(page.getByRole('combobox', { name: tr('settings.mat') })).toHaveValue('basement');
  await page.getByLabel(tr('settings.fullscreen')).uncheck();
  await page.getByRole('button', { name: tr('settings.save') }).click();
  await expect(page.getByRole('status')).toHaveText(tr('settings.saved'));
  expect(await page.evaluate(() => (window as unknown as { fakeFullscreen: boolean }).fakeFullscreen)).toBe(false);
});

// Mat images (15.10, V-24): the setting puts the image under the table;
// without images, or with a missing one, the table shows colors.
test('a mat image lies under the table', async ({ browser }) => {
  const [mat] = await startGame(browser, ['Mat', 'Ned'], { url: `${appURL()}&mat=basement` });
  if (!mat) {
    throw new Error('no pages');
  }
  const table = mat.getByRole('main', { name: new RegExp(`^${trRe('game.turn').source}`) });
  await expect(table).toHaveClass(/mat-basement mat-image/);
  expect(await table.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('/cardimg/assets/mats/basement.webp');
  await shot(mat, 'table-mat');
});

// The Halloween mat (14.35): its image, or its own colors without it.
test('the Halloween mat lies under the table', async ({ browser }) => {
  const [mat] = await startGame(browser, ['Mat', 'Ned'], { url: `${appURL()}&mat=halloween` });
  if (!mat) {
    throw new Error('no pages');
  }
  const table = mat.getByRole('main', { name: new RegExp(`^${trRe('game.turn').source}`) });
  await expect(table).toHaveClass(/mat-halloween mat-image/);
  const background = await table.evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(background).toContain('/cardimg/assets/mats/halloween.webp');
  // The colors under the image: the pumpkin glow in the middle.
  expect(background).toContain('rgb(138, 74, 42)');
  await shot(mat, 'table-mat-halloween');
});

// The Christmas mat (14.36), for the Krampus challenge: as Halloween.
test('the Christmas mat lies under the table', async ({ browser }) => {
  const [mat] = await startGame(browser, ['Mat', 'Ned'], { url: `${appURL()}&mat=christmas` });
  if (!mat) {
    throw new Error('no pages');
  }
  const table = mat.getByRole('main', { name: new RegExp(`^${trRe('game.turn').source}`) });
  await expect(table).toHaveClass(/mat-christmas mat-image/);
  const background = await table.evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(background).toContain('/cardimg/assets/mats/christmas.webp');
  // The colors under the image: the fireside glow in the middle.
  expect(background).toContain('rgb(122, 74, 50)');
  await shot(mat, 'table-mat-christmas');
});

test('the mat menu lists the mat images', async ({ page }) => {
  await realAssets(page);
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  const mats = page.getByRole('combobox', { name: tr('settings.mat') });
  await expect(mats.getByRole('option')).toHaveText([
    tr('mat.basement'),
    tr('mat.cathedral'),
    tr('mat.halloween'),
    tr('mat.christmas'),
  ]);
  await mats.selectOption('basement');
  await expect(page.getByLabel(tr('settings.mat_preview'))).toHaveClass(/mat-image/);
  await shot(page, 'settings-mat');
});

test('the first mat image is the default', async ({ page }) => {
  await page.goto(appURL());
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await expect(page.getByRole('combobox', { name: tr('settings.mat') })).toHaveValue('basement');
  await expect(page.getByLabel(tr('settings.mat_preview'))).toHaveClass(/mat-basement mat-image/);
  // The image fails to load here; the basement colors stay under it.
  expect(await page.getByLabel(tr('settings.mat_preview')).evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('rgb(90, 67, 48)');
});

test('without mat images the table shows colors', async ({ browser }) => {
  for (const [query, colors] of [
    ['&nomats', 'mat-basement'],
    ['&nomats&mat=cathedral', 'mat-cathedral'],
    ['&nomats&mat=halloween', 'mat-halloween'],
    ['&nomats&mat=christmas', 'mat-christmas'],
    // Green felt is gone (ST-08): a saved one is the default.
    ['&nomats&mat=felt', 'mat-basement'],
    ['&mat=dark_room', 'mat-basement'],
  ]) {
    const page = await (await browser.newContext()).newPage();
    await page.goto(`${appURL()}${query ?? ''}`);
    await page.getByRole('button', { name: tr('menu.settings') }).click();
    await expect(page.getByLabel(tr('settings.mat_preview'))).toHaveClass(new RegExp(`${colors ?? ''}$`));
    await expect(page.getByLabel(tr('settings.mat_preview'))).not.toHaveClass(/mat-image/);
  }
});

// Dice looks (15.64, V-19): the menu groups every d6 by its set, the
// preview shows the picked look's six faces, and the pick is saved; the
// next hello sends it (15.6).
test('the dice menu picks the look of your dice', async ({ page }) => {
  // Any small image does: the test checks which texture is asked for.
  // Real dice images, when there, win in a screenshot run (19.82).
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  await page.route(/\/cardimg\/assets\/dices\//, (route) => route.fulfill({ contentType: 'image/png', body: pixel }));
  await realAssets(page);
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  const dice = page.getByRole('combobox', { name: tr('settings.dice') });
  await expect(dice).toHaveValue('tear');
  expect(await dice.locator('optgroup').evaluateAll((gs) => gs.map((g) => g.getAttribute('label')))).toEqual([tr('settings.dice_set.holy'), tr('settings.dice_set.unholy')]);
  await expect(dice.getByRole('option')).toHaveCount(10);
  const faces = page.getByRole('group', { name: tr('settings.dice_preview') }).locator('.die img');
  await expect(faces).toHaveCount(6);
  await expect(faces.first()).toHaveAttribute('src', /d6_tear\.webp$/);

  await dice.selectOption('poop');
  await expect(faces.first()).toHaveAttribute('src', /unholy_set\/d6_poop\.webp$/);
  await shot(page, 'settings-dice');
  await page.getByRole('button', { name: tr('settings.save') }).click();
  await expect(page.getByRole('status')).toHaveText(tr('settings.saved'));
  await page.reload();
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await expect(page.getByRole('combobox', { name: tr('settings.dice') })).toHaveValue('poop');
});

test('without dice images there is no dice menu', async ({ page }) => {
  await page.goto('/?fake&nosplash&nodice');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await expect(page.getByRole('combobox', { name: tr('settings.mat') })).toBeVisible();
  await expect(page.getByRole('combobox', { name: tr('settings.dice') })).toHaveCount(0);
  await expect(page.getByRole('group', { name: tr('settings.dice_preview') })).toHaveCount(0);
});

// Language (16.2, ADR 021): each in its own name; English and Russian
// for players, the test language in development builds. Russian has the
// menus only (12.12): its own lines there, English elsewhere. It
// applies on Save.
test('the language applies at once and survives a restart', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  // Found by its choices, as its label changes with the language.
  const lang = page.getByRole('combobox').filter({ has: page.getByRole('option', { name: 'English' }) });
  const save = page.locator('form button[type=submit]');
  // A language file adds its choice (ADR 021, 11): ['English', 'Русский', 'qps (test)'] now.
  await expect(lang.getByRole('option')).toHaveText(languageNames());

  await lang.selectOption('qps');
  await save.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(pseudo('Settings'));
  await expect(page.getByRole('status')).toHaveText(pseudo('Saved.'));
  await expect(page.getByRole('combobox', { name: pseudo('Language') })).toHaveValue('qps');

  await lang.selectOption('ru');
  await save.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(trIn('ru', 'settings.title'));
  await page.reload();
  await page.getByRole('button', { name: trIn('ru', 'menu.settings') }).click();
  await expect(page.getByRole('combobox', { name: trIn('ru', 'settings.language') })).toHaveValue('ru');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(trIn('ru', 'settings.title'));
});

// A language with card names only (16.10): listed without a locale
// file, so a work-in-progress card translation can be played. The
// interface stays English; its cards show their names in it. The fake
// bridge names Isaac in the test code xx (?cardlang); no other card.
test('a card-only language is listed and names the cards', async ({ page }) => {
  await page.goto('/?fake&nosplash&cardlang=xx');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  const lang = page.getByRole('combobox').filter({ has: page.getByRole('option', { name: 'English' }) });
  await expect(lang.getByRole('option')).toHaveCount(languageNames('xx').length);
  await expect(lang.locator('option[value="xx"]')).toHaveCount(1);
  await lang.selectOption('xx');
  await page.locator('form button[type=submit]').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
  await page.goto('/?fake&nosplash&screen=cards&cardlang=xx');
  const table = page.getByLabel('Table size');
  await expect(table.getByRole('img', { name: 'Isaac (xx)' })).toBeVisible();
  await expect(table.getByRole('img', { name: 'Soul of Greed' })).toBeVisible();
  // Without the card names the language is gone; English shows.
  await page.goto('/?fake&nosplash&screen=cards');
  await expect(table.getByRole('img', { name: 'Isaac', exact: true })).toBeVisible();
});

test('the language follows the OS until one is picked', async ({ browser }) => {
  test.skip(locale !== 'en', 'LOCALE picks the language instead of the OS');
  for (const [os, want] of [
    ['ru-RU', 'ru'],
    ['de-DE', 'en'],
  ]) {
    const page = await (await browser.newContext({ locale: os })).newPage();
    await page.goto('/?fake&nosplash');
    // The page starts in the OS language: Russian shows its own lines.
    await page.getByRole('button', { name: trIn(want ?? 'en', 'menu.settings') }).click();
    await expect(page.getByRole('combobox', { name: trIn(want ?? 'en', 'settings.language') })).toHaveValue(want ?? '');
  }
});

// Interface scale (ST-10, 18.18): the root font size, so every rem in
// the window grows with it; it survives a restart.
test('the interface scale applies at once and survives a restart', async ({ page }) => {
  // Large enough for 150 %: a smaller window limits it (scale.spec.ts).
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  const save = page.getByRole('button', { name: tr('settings.save') });
  const before = await save.boundingBox();
  const scale = page.getByLabel(tr('settings.scale'));
  await expect(scale).toHaveValue('100');
  await scale.fill('150');
  await save.click();
  await expect(page.getByRole('status')).toHaveText(tr('settings.saved'));
  await expect(page.locator('html')).toHaveCSS('font-size', '24px');
  const after = await save.boundingBox();
  expect(after?.height ?? 0).toBeGreaterThan((before?.height ?? 0) * 1.4);
  await page.reload();
  await expect(page.locator('html')).toHaveCSS('font-size', '24px');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await expect(scale).toHaveValue('150');
  await shot(page, 'settings-scale-150');
});

// Settings in the game (ST-11, 18.19): the game menu opens the form over
// the table; a saved mat and scale show at once, without leaving.
test('the game menu changes the settings at the table', async ({ browser }) => {
  // Large enough for 125 %: a smaller window limits it (scale.spec.ts).
  const [ida] = await startGame(browser, ['Ida', 'Jon'], { url: `${appURL()}&mat=basement`, viewport: { width: 1440, height: 900 } });
  if (!ida) {
    throw new Error('no pages');
  }
  const table = ida.getByRole('main', { name: new RegExp(`^${trRe('game.turn').source}`) });
  await expect(table).toHaveClass(/mat-basement/);
  await ida.getByRole('button', { name: tr('game_menu.button') }).click();
  await ida.getByRole('button', { name: tr('game_menu.settings') }).click();
  const dialog = ida.getByRole('dialog', { name: tr('settings.title') });
  await expect(dialog).toBeVisible();
  // What the running game would not take is not offered here.
  await expect(dialog.getByLabel(tr('settings.nickname'))).toHaveCount(0);
  await expect(dialog.getByRole('combobox', { name: tr('settings.language') })).toHaveCount(0);
  await expect(dialog.getByRole('combobox', { name: tr('settings.dice') })).toHaveCount(0);
  await dialog.getByRole('combobox', { name: tr('settings.mat') }).selectOption('cathedral');
  await dialog.getByLabel(tr('settings.scale')).fill('125');
  await dialog.getByLabel(tr('settings.volume')).fill('40');
  await shot(ida, 'game-settings');
  await dialog.getByRole('button', { name: tr('settings.save') }).click();
  await expect(dialog.getByRole('status')).toHaveText(tr('settings.saved'));
  await expect(table).toHaveClass(/mat-cathedral/);
  await expect(ida.locator('html')).toHaveCSS('font-size', '20px');
  await dialog.getByRole('button', { name: tr('settings.back') }).click();
  await expect(ida.getByRole('dialog', { name: tr('game_menu.label') })).toBeVisible();
  await ida.getByRole('button', { name: tr('game_menu.cancel') }).click();
  await expect(ida.getByRole('dialog')).toHaveCount(0);
  await expect(table).toHaveClass(/mat-cathedral/);
});

// 19.252: Esc in the game menu goes one level up, as each level's Back
// or Cancel does: the end question and the settings back to the menu,
// nothing saved; the menu closed. The game goes on under it.
test('Esc closes the game menu one level at a time (19.252)', async ({ browser }) => {
  const [ida] = await startGame(browser, ['Ida', 'Jon']);
  if (!ida) {
    throw new Error('no pages');
  }
  const open = ida.getByRole('button', { name: tr('game_menu.button') });
  const menu = ida.getByRole('dialog', { name: tr('game_menu.label') });
  const title = menu.getByRole('heading', { name: tr('game_menu.title') });

  // The menu: Esc closes it, as Cancel.
  await open.click();
  await expect(title).toBeVisible();
  await ida.keyboard.press('Escape');
  await expect(ida.getByRole('dialog')).toHaveCount(0);
  await expect(open).toBeVisible();

  // The host's end question: Esc is Back, the menu; the game goes on.
  await open.click();
  await menu.getByRole('button', { name: tr('game_menu.end') }).click();
  await expect(menu.getByRole('heading', { name: tr('game_menu.end_title') })).toBeVisible();
  await ida.keyboard.press('Escape');
  await expect(title).toBeVisible();

  // Settings: Esc is Back, the menu; a changed field is not saved.
  await menu.getByRole('button', { name: tr('game_menu.settings') }).click();
  const form = ida.getByRole('dialog', { name: tr('settings.title') });
  await form.getByLabel(tr('settings.scale')).fill('150');
  await ida.keyboard.press('Escape');
  await expect(title).toBeVisible();
  await expect(ida.locator('html')).toHaveCSS('font-size', '16px');
  await ida.keyboard.press('Escape');
  await expect(ida.getByRole('dialog')).toHaveCount(0);
  await open.click();
  await menu.getByRole('button', { name: tr('game_menu.settings') }).click();
  await expect(form.getByLabel(tr('settings.scale'))).toHaveValue('100');
});

// 19.249: Esc on Settings is Back. It shows the menu and never saves
// (the item's Decision 1), from a text field or a closed dropdown too.
test('Esc on Settings goes back to the menu, unsaved (19.249)', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  const menu = page.getByRole('button', { name: tr('menu.settings') });
  await menu.click();
  const nickname = page.getByLabel(tr('settings.nickname'));
  await expect(nickname).toHaveValue('Player');
  await nickname.fill('Zed');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: tr('settings.title') })).toHaveCount(0);
  await expect(page.getByRole('button', { name: tr('menu.play'), exact: true })).toBeVisible();

  await menu.click();
  await expect(nickname).toHaveValue('Player');
  await page.getByRole('combobox', { name: tr('settings.animations') }).focus();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: tr('menu.play'), exact: true })).toBeVisible();
});
