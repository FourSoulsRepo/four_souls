// The table and the menus fit at every interface scale and window size
// (37.5, FR-20, FR-61). The largest scale each window takes is the table
// in docs/wiki/Client.md (Interface scale).
import type { Page } from '@playwright/test';
import type { CardView } from '../../frontend/src/protocol';
import type { Screen } from '../../frontend/src/lobby';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { locale, tr } from './locale';
import { play } from './menu';
import { menuControls, settingsControls, tableControls, unreachable } from './reach';
import { appURL } from './server';
import { shot } from './shot';
import { activePage, click } from './turn';

// Each window with the largest scale of a table for 2 and for 4.
const windows = [
  { width: 1024, height: 768, 2: 130, 4: 115 },
  { width: 1280, height: 720, 2: 120, 4: 120 },
  { width: 1920, height: 1080, 2: 185, 4: 185 },
] as const;
const scales = [100, 150, 200];
// English, or LOCALE's language, and the long lines of qps.
const languages = [...new Set([locale, 'qps'])];

// save stores settings as the Settings form does.
async function save(page: Page, change: { scale?: number; language?: string }): Promise<void> {
  await page.evaluate(async (change) => {
    await window.fourSouls.store.getState().patchSettings(change);
  }, change);
}

// applied waits until the page shows at n percent: the root font size,
// 16 px at 100 %. Rounded, as WebKit reads 130 % as 20.799999px.
async function applied(page: Page, n: number, at?: string): Promise<void> {
  const shown = () => page.evaluate(() => Math.round((parseFloat(getComputedStyle(document.documentElement).fontSize) / 16) * 100));
  await expect.poll(shown, at).toBe(n);
}

// fill gives every player three more items, the hands more cards, and
// the stack five items: a long game's table, not a fresh deal's.
async function fill(page: Page): Promise<void> {
  await page.evaluate(() => {
    const { store } = window.fourSouls;
    const { game } = window.fourSouls.inGame();
    const loot = game.view.players.find((p) => p.hand)?.hand?.[0];
    if (!loot) {
      throw new Error('no hand');
    }
    let id = 90000;
    const more = (c: CardView | undefined, n: number) => (c ? Array.from({ length: n }, () => ({ ...c, id: ++id })) : []);
    const players = game.view.players.map((p) => ({
      ...p,
      in_play: [...(p.in_play ?? []), ...more(p.in_play?.[0], 3)],
      ...(p.hand ? { hand: [...p.hand, ...more(loot, 4)] } : { hand_size: p.hand_size + 4 }),
    }));
    // Loot items (kind 0) of the first player.
    const none = { card: '', index: 0 };
    const stack = Array.from({ length: 5 }, () => ({ id: ++id, kind: 0, controller: 0, source: 0, card: loot.card, target: { player: -1 }, ability: none, roll_for: none }));
    store.setState({ game: { ...game, view: { ...game.view, players, stack } } });
  });
}

for (const players of [2, 4] as const) {
  test(`every control of a table for ${String(players)} is in reach at every scale`, async ({ browser }) => {
    test.setTimeout(120_000);
    const pages = await startGame(browser, ['Alexandria', 'Bo', 'Christopher', 'Di'].slice(0, players), { url: `${appURL()}&anim=off` });
    const page = await activePage(pages, click);
    await page.mouse.move(2, 2);
    for (const table of ['dealt', 'full']) {
      if (table === 'full') {
        await fill(page);
      }
      for (const language of languages) {
        await save(page, { language });
        for (const scale of scales) {
          await save(page, { scale });
          // The limit follows the window: nothing else tells it the size.
          for (const w of windows) {
            await page.setViewportSize({ width: w.width, height: w.height });
            const at = `${table}, ${language}, ${String(w.width)}x${String(w.height)}, ${String(scale)} %`;
            await expect.poll(() => unreachable(page, tableControls), at).toEqual([]);
            await applied(page, Math.min(scale, w[players]), at);
          }
        }
      }
    }
  });
}

// A system font wider than this machine's own, as on Linux (19.320): a
// long label then takes more lines. Both fonts have the same widths.
const wide = ':root { --font-ui: Verdana, "DejaVu Sans"; }';

for (const players of [2, 4] as const) {
  test(`a wide font keeps the controls of a table for ${String(players)} in reach (19.320)`, async ({ browser }) => {
    const pages = await startGame(browser, ['Alexandria', 'Bo', 'Christopher', 'Di'].slice(0, players), { url: `${appURL()}&anim=off`, viewport: { width: 1024, height: 768 } });
    const page = await activePage(pages, click);
    await page.mouse.move(2, 2);
    await page.addStyleTag({ content: wide });
    for (const language of languages) {
      for (const scale of scales) {
        await save(page, { language, scale });
        await applied(page, Math.min(scale, windows[0][players]));
        await expect.poll(() => unreachable(page, tableControls), `${language}, ${String(scale)} %`).toEqual([]);
      }
    }
  });
}

test('the menu, its title and the settings are in reach at every scale', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(`${appURL()}&anim=off`);
  await play(page);
  const show = (screen: Screen) =>
    page.evaluate((screen) => {
      window.fourSouls.store.getState().show(screen);
    }, screen);
  for (const language of languages) {
    await save(page, { language });
    for (const scale of scales) {
      await save(page, { scale });
      for (const w of windows) {
        await page.setViewportSize({ width: w.width, height: w.height });
        const at = `${language}, ${String(w.width)}x${String(w.height)}, ${String(scale)} %`;
        await show('menu');
        await expect(page.locator('.menu-group')).toBeVisible();
        // The whole title is inside the window (FR-61).
        await expect.poll(async () => (await page.getByRole('heading', { level: 1 }).boundingBox())?.y, at).toBeGreaterThanOrEqual(0);
        await expect.poll(() => unreachable(page, menuControls), at).toEqual([]);
        await show('settings');
        await expect(page.locator('form.panel')).toBeVisible();
        await expect.poll(() => unreachable(page, settingsControls), at).toEqual([]);
      }
    }
  }
});

test('a scale too large for the window says what fits, and comes back in a larger one', async ({ page }) => {
  await page.goto(appURL());
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  const scale = page.getByLabel(tr('settings.scale'));
  const note = page.getByRole('note');
  // 1024x768: 115 % fits every table.
  await scale.fill('115');
  await expect(note).toHaveCount(0);
  await scale.fill('150');
  await expect(note).toHaveText(tr('settings.scale_window', { two: 130, four: 115 }));
  await page.getByRole('button', { name: tr('settings.save') }).click();
  await expect(page.getByRole('status')).toHaveText(tr('settings.saved'));
  await applied(page, 130);
  await note.scrollIntoViewIfNeeded();
  await shot(page, 'settings-scale-note');
  // The saved value stays, also over a restart; a larger window uses it.
  await page.reload();
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  await expect(scale).toHaveValue('150');
  await applied(page, 130);
  await page.setViewportSize({ width: 1920, height: 1080 });
  await applied(page, 150);
  await expect(note).toHaveCount(0);
});

test('the settings in a game say what fits this table', async ({ browser }) => {
  const [page] = await startGame(browser, ['Ida', 'Jon'], { viewport: { width: 1024, height: 768 } });
  if (!page) {
    throw new Error('no pages');
  }
  await page.getByRole('button', { name: tr('game_menu.button') }).click();
  await page.getByRole('button', { name: tr('game_menu.settings') }).click();
  const form = page.getByRole('dialog', { name: tr('settings.title') });
  await form.getByLabel(tr('settings.scale')).fill('130');
  await expect(form.getByRole('note')).toHaveCount(0);
  await form.getByLabel(tr('settings.scale')).fill('200');
  await expect(form.getByRole('note')).toHaveText(tr('settings.scale_table', { n: 130 }));
  await form.getByRole('button', { name: tr('settings.save') }).click();
  await applied(page, 130);
  await expect.poll(() => unreachable(page, settingsControls)).toEqual([]);
});
