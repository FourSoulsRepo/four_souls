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
  view: { players: { cents: number; hp: number }[] };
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
function drawsOf(page: Page, change: 'nothing' | 'cents' | 'health' | 'line'): Promise<Draws> {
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
    if (change === 'health' && other) {
      other.hp--;
    }
    // The history tells of cents gained; nothing plays at speed "off".
    const events = change === 'line' ? [{ kind: 'gained_cents', player: 1, amount: 1 }] : [];
    store.getState().receive({ type: 'update', data: { ...data, events } });
    await drawn();
    return { table: draws.get('table') ?? 0, card: draws.get('card') ?? 0, row: draws.get('row') ?? 0 };
  }, change);
}

test('an update draws the table once, and only the cards it changed', async ({ browser }) => {
  const [page] = await startGame(browser, ['Ama', 'Ben']);
  if (!page) {
    throw new Error('no page');
  }
  expect(await drawsOf(page, 'nothing')).toEqual({ table: 1, card: 0, row: 0 });
  // Cents are on no card.
  expect(await drawsOf(page, 'cents')).toEqual({ table: 1, card: 0, row: 0 });
  // Health is a badge on the character.
  expect(await drawsOf(page, 'health')).toEqual({ table: 1, card: 1, row: 0 });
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

// A memoised card keeps the click it was drawn with, so that click must
// ask what the table offers now: the server refuses an old action.
test('a card not drawn for new actions sends the new one', async ({ browser }) => {
  const [page] = await startGame(browser, ['Eli', 'Fay']);
  if (!page) {
    throw new Error('no page');
  }
  // offer lets the player pick a monster or a hand card, each of them by
  // the option of its place in picks; it tells how many cards were drawn.
  const offer = (picks: number[]) =>
    page.evaluate(async (picks) => {
      interface Store {
        getState: () => {
          game: { step: number; view: { players: { hand: { id: number }[] }[]; monsters: { top: { id: number } }[] } };
          receive: (env: unknown) => void;
        };
        setState: (s: unknown) => void;
      }
      const w = window as unknown as { fourSouls: { store: Store; draws: Map<string, number> }; sent?: unknown[] };
      const { store, draws } = w.fourSouls;
      // What the player sends stays here: the server offered nothing.
      if (!w.sent) {
        const sent: unknown[] = [];
        w.sent = sent;
        store.setState({ act: (intent: { choice: number }) => sent.push(intent.choice) });
      }
      const drawn = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await drawn();
      draws.clear();
      const data = structuredClone(store.getState().game);
      const monster = data.view.monsters[0]?.top.id ?? 0;
      const card = data.view.players[0]?.hand[0]?.id ?? 0;
      // Options 0 and 1 are the monster, 2 and 3 the hand card. Kind 4:
      // a choice; purpose 2: a monster slot, picked on the table.
      const options = [monster, monster, card, card].map((object) => ({ player: -1, object }));
      const view = { ...data.view, waiting: { kind: 4, player: 0, purpose: 2 }, options };
      const allowed = picks.map((choice) => ({ player: 0, kind: 4, choice }));
      store.getState().receive({ type: 'update', data: { ...data, step: data.step + 1, view, allowed, events: [] } });
      await drawn();
      return { drawn: draws.get('card') ?? 0, monster, card };
    }, picks);
  const { monster, card } = await offer([0, 2]);
  expect((await offer([1, 3])).drawn).toBe(0);
  await page.locator(`.card[data-zone="obj-${String(monster)}"]`).click();
  await page.locator(`.hand-card[data-hand="${String(card)}"] .card`).click();
  expect(await page.evaluate(() => (window as unknown as { sent: number[] }).sent)).toEqual([1, 3]);
});
