// Motions that meet the table (37.15): a shot leaves the card, not the
// card with its caption. Each state is built through the store, so no
// test depends on the deal (CLAUDE.md 5.16).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';

interface Player {
  id: number;
}
interface View {
  players: Player[];
  stack: unknown[] | null;
}
interface Game {
  step: number;
  view: View;
}
interface State {
  game: Game | null;
  lobby: { table: { you: number } | null };
  receive: (env: unknown) => void;
}
interface W {
  fourSouls: { store: { getState: () => State; setState: (s: object) => void } };
}

// table starts an animated game for two; the first player's page.
async function table(browser: Parameters<typeof startGame>[0]): Promise<Page> {
  const [page] = await startGame(browser, ['Uma', 'Vic'], { animations: true });
  if (!page) {
    throw new Error('no pages');
  }
  return page;
}

// shown waits until every update sent is on the table.
async function shown(page: Page, step: number): Promise<void> {
  await expect.poll(() => page.evaluate(() => (window as unknown as W).fourSouls.store.getState().game?.step)).toBe(step);
}

test('a shot from the big played card starts at the card, not at the middle of card and caption', async ({ browser }) => {
  const page = await table(browser);
  // The other player's Bomb is on the stack, large beside it.
  const { step, other } = await page.evaluate(() => {
    const s = (window as unknown as W).fourSouls.store.getState();
    const game = structuredClone(s.game);
    if (!game) {
      throw new Error('no game');
    }
    const other = game.view.players.find((p) => p.id !== s.lobby.table?.you)?.id ?? 0;
    const none = { card: '', index: 0 };
    game.view.stack = [{ id: 501, kind: 0, card: 'bomb', source: 9301, controller: other, player: other, target: { object: 0, player: -1 }, ability: none, roll_for: none }];
    game.step++;
    s.receive({ type: 'update', data: { ...game, events: [] } });
    return { step: game.step, other };
  });
  await shown(page, step);
  const big = page.locator('[data-zone="played-9301"]');
  await expect(big.locator('.card')).toBeVisible();
  // Where the shot is put, in the frame it is put there.
  const at = await page.evaluate(async (other) => {
    const s = (window as unknown as W).fourSouls.store.getState();
    const middle = (el: Element | null | undefined) => {
      const r = el?.getBoundingClientRect();
      return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : { x: 0, y: 0 };
    };
    const zone = document.querySelector('[data-zone="played-9301"]');
    const whole = middle(zone);
    const card = middle(zone?.querySelector('.card'));
    s.receive({ type: 'update', data: { ...s.game, step: (s.game?.step ?? 0) + 1, events: [{ kind: 'damaged', player: other, amount: 1, source: 9301 }] } });
    let shot: HTMLElement | null = null;
    while (!shot) {
      await new Promise(requestAnimationFrame);
      shot = document.querySelector<HTMLElement>('[data-testid="shot"]');
    }
    return { whole, card, shot: { x: parseFloat(shot.style.left), y: parseFloat(shot.style.top) } };
  }, other);
  // The caption moves the middle of the two away from the card's.
  expect(Math.hypot(at.whole.x - at.card.x, at.whole.y - at.card.y)).toBeGreaterThan(5);
  expect(Math.hypot(at.shot.x - at.card.x, at.shot.y - at.card.y)).toBeLessThan(1);
});
