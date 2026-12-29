// Reasons and choice dialogs (15.29): a card or turn action the player
// can't use says why, in its zoom and where it is clicked; a choice
// shows big cards over the dimmed board, and "View board" hides it.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { fast } from './server';
import { shot, shotWhen } from './shot';
import { activePage, click, otherPage, reachable, turnAction } from './turn';
import { tr } from './locale';
import { feed, recordEach } from './feed';

const card = (page: Page, id: number) => page.locator(`.card[data-zone="obj-${String(id)}"]`);
const note = (page: Page) => page.locator('.aim-why');

// recordNotes keeps the notes the page shows: one goes after 2.5 s.
const recordNotes = (page: Page) => recordEach(page, '.aim-why', (el) => el.textContent);

// hand lists the ids of the player's hand cards, from the store.
async function hand(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const s = window.fourSouls.atTable();
    return (s.game.view.players[s.lobby.table.you]?.hand ?? []).map((c) => c.id);
  });
}

// explained is the reason key the server gave for card id, after a click
// asked why (15.29); '' until the answer comes.
async function explained(page: Page, id: number): Promise<string> {
  return page.evaluate((object) => {
    const s = window.fourSouls.store.getState();
    return s.explained.find((b) => b.object === object)?.reason.key ?? '';
  }, id);
}

test("an unusable card's zoom and a click on it say why (15.29)", async ({ browser }) => {
  const pages = await startGame(browser, ['Basil', 'Juno'], { url: fast() });
  const active = await activePage(pages, click);
  const other = otherPage(pages, active);

  // Not their turn: the other player's loot waits for it. Its reason
  // comes when asked: a click on the card asks, the zoom says it after.
  const [id] = await hand(other);
  if (id === undefined) {
    throw new Error('no hand card');
  }
  const loot = card(other, id);
  const notes = await recordNotes(other);
  await loot.click();
  await expect.poll(() => explained(other, id)).toBe('refuse.loot_your_turn');
  await shotWhen(note(other), 'why-click');
  // The answer shows at the card, where it was clicked, then fades.
  await expect.poll(notes).toEqual([tr('refuse.loot_your_turn')]);
  await expect(note(other)).toHaveCount(0);

  // Its zoom says it from now on, for as long as the answer holds.
  await other.mouse.move(1, 1);
  await loot.hover();
  const why = other.getByTestId('card-zoom').locator('.card-zoom-why');
  await expect(why).toHaveText(tr('refuse.loot_your_turn'));
  await shot(other, 'zoom-why');

  // A dim turn icon says why too, and stays dim.
  const attack = turnAction(other, 'Attack');
  await expect(attack).toBeDisabled();
  await attack.click({ force: true });
  await expect.poll(notes).toEqual([tr('refuse.loot_your_turn'), tr('refuse.not_your_turn')]);
});

test('"View board" hides a choice and brings it back (15.29)', async ({ browser }) => {
  const [corin] = await startGame(browser, ['Corin', 'Meda'], { url: fast() });
  if (!corin) {
    throw new Error('no pages');
  }
  // A card's target prompt on a monster, as the server sends it. What
  // to attack is picked on the table, with no dialog (18.11).
  const monster = await feed(corin, (game) => {
    const s = window.fourSouls.atTable();
    const you = s.lobby.table.you;
    const m = game.view.monsters?.find((x) => x.top)?.top ?? { id: 0, card: '' };
    game.view.waiting = { kind: 4, player: you, purpose: 6, options: [{ key: 'ask.card', args: { card: { card: m.card } } }] };
    game.view.options = [{ object: m.id, player: 0 }];
    game.allowed = [{ player: you, kind: 4, choice: 0 }];
    return m.id;
  });
  const dialog = corin.getByRole('dialog', { name: tr('choice.title.target') });
  await expect(dialog).toBeVisible();
  // The board under it is dimmed and takes no clicks.
  await expect(corin.locator('.choice-backdrop')).toBeVisible();
  // Its cards beside the dialog too: the backdrop is over them.
  const board = corin.locator('.board .card');
  expect(await reachable(board)).toEqual([]);
  await shot(corin, 'choice-big');

  await dialog.getByRole('button', { name: tr('choice.view_board') }).click();
  await expect(dialog).toHaveCount(0);
  const peek = corin.getByRole('group', { name: tr('choice.viewing') });
  await expect(peek).toContainText(tr('choice.title.target'));
  // The target glows on the table and answers there.
  await expect(card(corin, monster)).toHaveClass(/hl-pick/);
  expect(await reachable(card(corin, monster))).toHaveLength(1);
  expect((await reachable(board)).length).toBeGreaterThan(5);
  await shot(corin, 'choice-view-board');

  await peek.getByRole('button', { name: tr('choice.back') }).click();
  await expect(dialog).toBeVisible();
  await expect(peek).toHaveCount(0);
});
