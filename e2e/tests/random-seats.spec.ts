// Random seats with a human guest (UC-37, 19.254): the server shuffles
// the seats when the game starts, so the guest may play another seat
// than the table's. Each app plays from the seat the server names.
// Against the real Go server.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { tr } from './locale';
import { activePage, click, endTurn, expectNextTurn, seen } from './turn';

// gameSeats are the started game's seat names, as the page's store has
// them from the server.
async function gameSeats(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    interface S {
      game: { seats: { seat: number; name: string }[] | null } | null;
    }
    const g = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState().game;
    return (g?.seats ?? []).map((s) => s.name);
  });
}

// UC-37 steps 3 to 6: Bo joins lobby seat 1; the shuffle moves Bo.
test('a guest whose seat Random seats moves plays their own seat', async ({ browser }) => {
  test.setTimeout(60_000);
  // Seed 2 shuffles two seats into Bo, Ann (ADR 032: a test seed); the
  // check below fails if it ever stops moving Bo. startGame throws the
  // first-player roll on each page: Bo's page throws only when it plays
  // Bo's seat (19.254).
  const pages = await startGame(browser, ['Ann', 'Bo'], { options: { random_seats: true }, seed: 2 });
  const [ann, bo] = pages;
  if (!ann || !bo) {
    throw new Error('no pages');
  }
  // Every player holds one seat (UC-37 postconditions); Bo's moved
  // from lobby seat 1.
  const seats = await gameSeats(ann);
  expect(seats).toEqual(['Bo', 'Ann']);
  for (const [page, name] of [
    [ann, 'Ann'],
    [bo, 'Bo'],
  ] as const) {
    // The page plays the seat with its name: its area at the bottom,
    // with its hand.
    expect((await seen(page)).you).toBe(seats.indexOf(name));
    await expect(page.locator('.player-bottom')).toHaveAccessibleName(tr('table.own_name', { player: name }));
    await expect(page.locator('.player-bottom').getByRole('group', { name: tr('table.your_hand') })).toBeVisible();
  }
  // The player whose turn it is ends it from their own page.
  const active = await activePage(pages, click);
  const turn = (await seen(active)).turn;
  expect((await seen(active)).active).toBe((await seen(active)).you);
  await endTurn(active);
  await expectNextTurn(pages, click, turn);
});
