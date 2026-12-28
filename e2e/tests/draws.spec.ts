// The table draws little (37.19, FR-29): once for each update, and only
// the cards and history rows that changed. The counts are the app's own
// (frontend/src/draws.ts), of the production React the e2e build has;
// E2E_DEV=1 draws everything twice (StrictMode) and fails these tests.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { tr, trIn } from './locale';

interface Game {
  step: number;
  view: { players: { cents: number }[] };
}

interface Draws {
  table: number;
  card: number;
  row: number;
}

interface Hooks {
  store: {
    getState: () => { game: Game; receive: (env: unknown) => void; patchSettings: (s: { language: string }) => Promise<boolean> };
  };
  draws: Map<string, number>;
}

// drawsOf is what the page draws for one update: the state on screen a
// step later, changed by change. Animations are off (startGame).
function drawsOf(page: Page, change: 'nothing' | 'cents' | 'line'): Promise<Draws> {
  return page.evaluate(async (change) => {
    const { store, draws } = (window as unknown as { fourSouls: Hooks }).fourSouls;
    // Two frames: every draw the update asks for is over.
    const drawn = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    await drawn();
    draws.clear();
    // As from the server: nothing in it is an object the app has seen.
    const data = structuredClone(store.getState().game);
    data.step++;
    const other = data.view.players[1];
    if (change === 'cents' && other) {
      other.cents++;
    }
    // The history tells of cents gained; nothing plays at speed "off".
    const events = change === 'line' ? [{ kind: 'gained_cents', player: 1, amount: 1 }] : [];
    store.getState().receive({ type: 'update', data: { ...data, events } });
    await drawn();
    return { table: draws.get('table') ?? 0, card: draws.get('card') ?? 0, row: draws.get('row') ?? 0 };
  }, change);
}

test('an update draws the table once', async ({ browser }) => {
  const [page] = await startGame(browser, ['Ama', 'Ben']);
  if (!page) {
    throw new Error('no page');
  }
  expect((await drawsOf(page, 'nothing')).table).toBe(1);
  expect((await drawsOf(page, 'cents')).table).toBe(1);
});

test('the open history draws only its new rows, and all in a new language', async ({ browser }) => {
  const [page] = await startGame(browser, ['Cleo', 'Dov']);
  if (!page) {
    throw new Error('no page');
  }
  await page.getByRole('button', { name: tr('history.title') }).click();
  const rows = page.locator('.history li');
  await expect(rows.first()).toBeVisible();
  expect((await drawsOf(page, 'nothing')).row).toBe(0);
  const count = await rows.count();
  expect((await drawsOf(page, 'line')).row).toBe(1);
  await expect(rows).toHaveCount(count + 1);
  // A row's title says its turn in the language chosen now.
  await expect(rows.last()).toHaveAttribute('title', new RegExp(`^${tr('history.row', { n: 1, line: '' })}`));
  await page.evaluate(() => (window as unknown as { fourSouls: Hooks }).fourSouls.store.getState().patchSettings({ language: 'ru' }));
  await expect(rows.last()).toHaveAttribute('title', new RegExp(`^${trIn('ru', 'history.row', { n: 1, line: '' })}`));
});
