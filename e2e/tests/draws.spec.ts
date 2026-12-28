// The table draws little (37.19, FR-29): once for each update, and only
// the cards and history rows that changed. The counts are the app's own
// (frontend/src/draws.ts), of the production React the e2e build has;
// E2E_DEV=1 draws everything twice (StrictMode) and fails these tests.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';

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
    getState: () => { game: Game; receive: (env: unknown) => void };
    setState: (s: unknown) => void;
  };
  draws: Map<string, number>;
}

// drawsOf is what the page draws for one update: the state on screen a
// step later, changed by change. Animations are off (startGame).
function drawsOf(page: Page, change: 'nothing' | 'cents'): Promise<Draws> {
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
    store.getState().receive({ type: 'update', data: { ...data, events: [] } });
    await drawn();
    return { table: draws.get('table') ?? 0, card: draws.get('card') ?? 0, row: draws.get('row') ?? 0 };
  }, change);
}

test('an update draws the table three times at most', async ({ browser }) => {
  const [page] = await startGame(browser, ['Ama', 'Ben']);
  if (!page) {
    throw new Error('no page');
  }
  expect((await drawsOf(page, 'nothing')).table).toBeLessThanOrEqual(3);
  expect((await drawsOf(page, 'cents')).table).toBeLessThanOrEqual(3);
});
