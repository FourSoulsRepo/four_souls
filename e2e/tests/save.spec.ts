// Save and continue (7.13, N-11).
import { expect, test } from './fixtures';
import { gameId, lobbyGame, startGame } from './game';
import { appURL } from './server';
import { shot } from './shot';
import { tr } from './locale';
import { continueSave, savedRow } from './saves';

// Saved games stand above the Games list (owner, 2026-12-29): a table
// that opens or closes never moves Continue from under the pointer
// (19.280). The lists are made up: on the test server they change by
// themselves.
test('Continue stays put while games come and go, and a click opens that save', async ({ page }) => {
  await page.goto(appURL());
  await expect(page.getByRole('button', { name: tr('menu.play'), exact: true })).toBeVisible();
  await page.evaluate(() => {
    const store = window.fourSouls.store;
    store.setState({
      screen: 'join',
      connected: true,
      loadSave: (save) => {
        document.body.dataset.loaded = save;
      },
    });
  });
  const list = (open: number) =>
    page.evaluate((open) => {
      const games = Array.from({ length: open }, (_, i) => ({ id: `g${String(i)}`, host: `Host${String(i)}`, seats: 2, taken: 1, started: false, sets: [] }));
      const saves = ['s1', 's2'].map((id) => ({ id, host: 'Gil', seats: ['Gil', 'Hob'], saved: 1, engine: '' }));
      window.fourSouls.store.getState().receive({ type: 'games', data: { games, saves } });
    }, open);
  await list(0);
  const go = savedRow(page, 's2').getByRole('button', { name: tr('lobby.games.continue') });
  const before = await go.boundingBox();
  if (!before) {
    throw new Error('no Continue');
  }
  await list(3);
  await expect(lobbyGame(page, 'g2')).toBeVisible();
  expect(await go.boundingBox()).toEqual(before);
  await shot(page, 'saved-games-first');
  // More games than fit: their list scrolls.
  await list(40);
  await expect(lobbyGame(page, 'g39')).toBeAttached();
  expect(await go.boundingBox()).toEqual(before);
  await page.mouse.click(before.x + before.width / 2, before.y + before.height / 2);
  await expect(page.locator('body')).toHaveAttribute('data-loaded', 's2');
});

test('the host saves the game; everyone comes back and plays on', async ({ browser }) => {
  const [gil, hob] = await startGame(browser, ['Gil', 'Hob'], { url: `${appURL()}&anim=off` });
  if (!gil || !hob) {
    throw new Error('no pages');
  }
  const turn = await gil.getByRole('main').getAttribute('aria-label');

  // Only the host is offered saving.
  await hob.getByRole('button', { name: tr('game_menu.button') }).click();
  await expect(hob.getByRole('dialog', { name: tr('game_menu.label') }).getByRole('button', { name: tr('game_menu.save') })).toHaveCount(0);
  await hob.getByRole('button', { name: tr('actions.cancel') }).click();

  const game = await gameId(gil);
  await gil.getByRole('button', { name: tr('game_menu.button') }).click();
  await gil.getByRole('button', { name: tr('game_menu.save') }).click();
  for (const page of [gil, hob]) {
    await expect(page.getByText(tr('lobby.games.saved'))).toBeVisible();
  }

  // The host continues it later, from the LAN screen (19.250).
  // Back from the Games list is the LAN screen.
  await gil.getByRole('button', { name: tr('lobby.back') }).click();
  await gil.getByRole('button', { name: tr('host.continue_saved') }).click();
  const save = savedRow(gil, game);
  // Its date is in the app's language, not the browser's (FR-109);
  // WebKit writes English with "at".
  const settings = await gil.evaluate(() => window.fourSouls.store.getState().settings.language);
  for (const [language, date] of [
    ['ru', / г\., \d{2}:\d{2}/],
    ['en', /[A-Z][a-z]{2} \d{1,2}, \d{4}(,| at) \d{1,2}:\d{2}\s[AP]M/],
    [settings, /\d{4}/],
  ] as const) {
    await gil.evaluate((l) => window.fourSouls.store.getState().patchSettings({ language: l }), language);
    await expect(save).toContainText(date);
  }
  await continueSave(gil, game);
  await expect(gil.getByRole('heading', { name: tr('lobby.seats.saved_title') })).toBeVisible();
  const seats = gil.getByRole('list', { name: tr('lobby.seats.seats') });
  await expect(seats).toContainText(`Hob · ${tr('lobby.seats.not_back')}`);
  await shot(gil, 'saved-game');

  await continueSave(hob, game);
  await expect(seats).toContainText(`Hob · ${tr('lobby.seats.back')}`);
  for (const page of [gil, hob]) {
    await page.getByRole('button', { name: tr('lobby.seats.ready'), exact: true }).click();
  }
  for (const page of [gil, hob]) {
    await expect(page.getByRole('main', { name: turn ?? '' })).toBeVisible();
  }
});

test('the host ends the game; everyone is back on the game list (19.84)', async ({ browser }) => {
  const [gil, hob] = await startGame(browser, ['Gil', 'Hob'], { url: `${appURL()}&anim=off` });
  if (!gil || !hob) {
    throw new Error('no pages');
  }
  const id = await gameId(gil);

  // Only the host is offered ending it.
  await hob.getByRole('button', { name: tr('game_menu.button') }).click();
  await expect(hob.getByRole('dialog', { name: tr('game_menu.label') }).getByRole('button', { name: tr('game_menu.end') })).toHaveCount(0);
  await hob.getByRole('button', { name: tr('game_menu.cancel') }).click();

  // Back on the confirm step keeps the game.
  await gil.getByRole('button', { name: tr('game_menu.button') }).click();
  await gil.getByRole('button', { name: tr('game_menu.end') }).click();
  await expect(gil.getByRole('heading', { name: tr('game_menu.end_title') })).toBeVisible();
  await shot(gil, 'end-game');
  await gil.getByRole('button', { name: tr('game_menu.back') }).click();
  await gil.getByRole('button', { name: tr('game_menu.end') }).click();
  await gil.getByRole('dialog', { name: tr('game_menu.label') }).getByRole('button', { name: tr('game_menu.end') }).click();

  const ended = hob.getByRole('dialog', { name: tr('notice.game_idle.title') });
  await expect(ended).toContainText(tr('notice.game_ended.text'));
  await shot(hob, 'game-ended');
  await ended.getByRole('button', { name: tr('notice.ok') }).click();
  for (const page of [gil, hob]) {
    await expect(page.getByRole('heading', { name: tr('lobby.games.title'), exact: true })).toBeVisible();
    await expect(lobbyGame(page, id)).toHaveCount(0);
  }
  await expect(gil.getByRole('dialog', { name: tr('notice.game_idle.title') })).toHaveCount(0);
});
