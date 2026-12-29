// Giving ¢ (28.4, ADR 041, UC-53): a player holding priority offers ¢
// to another player, who accepts or declines; the host may turn it off.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { tr } from './locale';
import { shot } from './shot';
import { activePage, Ask, asked, click, holds, Intent, may, otherPage, Purpose, seen, until, untilIdle } from './turn';
import { recordEach } from './feed';

const names = ['Ann', 'Bo'];

// cents reads every player's ¢ from the page's view.
async function cents(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const s = window.fourSouls.store.getState();
    return (s.game?.view.players ?? []).map((p) => p.cents);
  });
}

// offer opens the dialog on the giver's page and offers n¢ to the
// receiver; the receiver is asked next.
async function offer(giver: Page, receiver: string, n: number, name?: string) {
  await click(giver, giver.getByRole('button', { name: tr('give.button'), exact: true }));
  const dialog = giver.getByRole('dialog', { name: tr('give.title') });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('radio', { name: receiver }).check();
  for (let i = 1; i < n; i++) {
    await click(giver, dialog.getByRole('button', { name: tr('give.more') }));
  }
  await expect(dialog.getByRole('spinbutton')).toHaveValue(String(n));
  if (name) {
    await shot(giver, name);
  }
  await click(giver, dialog.getByRole('button', { name: tr('give.confirm', { n, player: receiver }) }));
  await expect(dialog).toHaveCount(0);
}

test('an offer of ¢ is accepted, another declined; the ¢ match on both sides', async ({ browser }) => {
  // Animated: the accepted ¢ fly as coins from mat to mat (cents-flight).
  const pages = await startGame(browser, names, { animations: true });
  const giver = await activePage(pages, click);
  const receiver = otherPage(pages, giver);
  const g = (await seen(giver)).you;
  const r = (await seen(receiver)).you;
  const giverName = names[g] ?? '';
  const receiverName = names[r] ?? '';
  await until(giver, may(Intent.give));
  const before = await cents(giver);
  const has = before[g] ?? 0;
  expect(has).toBeGreaterThanOrEqual(2);
  // The button shows only where the update allows an offer.
  await expect(receiver.getByRole('button', { name: tr('give.button'), exact: true })).toHaveCount(0);

  // An accept moves the ¢ (R-BARTER-07).
  await offer(giver, receiverName, 2, 'give-dialog');
  await expect(giver.getByText(tr('banner.gift_yours', { n: 2 })).first()).toBeVisible();
  await until(receiver, asked(Ask.choose, Purpose.gift));
  const question = receiver.getByRole('dialog', { name: tr('prompt.gift', { player: giverName, n: 2 }) });
  await expect(question).toBeVisible();
  await shot(receiver, 'give-prompt');
  // The ¢ fly as coins, one for each of the 2¢, and both texts say it.
  const flown = await Promise.all(pages.map((page) => recordEach(page, '[data-testid="cents-coin"], .effect-popup', (el) => (el.matches('.effect-popup') ? el.textContent : 'coin'))));
  await click(receiver, question.getByRole('button', { name: tr('ask.accept'), exact: true }));
  // The giver holds priority again (R-BARTER-08).
  await until(giver, may(Intent.give));
  const accepted = [...before];
  accepted[g] = has - 2;
  accepted[r] = (before[r] ?? 0) + 2;
  for (const page of pages) {
    await expect.poll(() => cents(page)).toEqual(accepted);
  }
  await untilIdle(pages);
  for (const read of flown) {
    expect((await read()).toSorted()).toEqual(['coin', 'coin', '+2¢', '−2¢'].toSorted());
  }
  // Both sides draw it: the own big counter and the other's small one.
  await expect(giver.locator('.own-coins')).toHaveAttribute('aria-label', tr('table.cents', { n: has - 2 }));
  await expect(receiver.locator('.own-coins')).toHaveAttribute('aria-label', tr('table.cents', { n: (before[r] ?? 0) + 2 }));
  await expect(receiver.locator('.opp-coins')).toHaveAttribute('aria-label', tr('table.cents', { n: has - 2 }));

  // A decline changes nothing (R-BARTER-07); the giver still holds
  // priority (R-BARTER-08).
  await offer(giver, receiverName, 1);
  await until(receiver, asked(Ask.choose, Purpose.gift));
  await click(receiver, receiver.getByRole('dialog', { name: tr('prompt.gift', { player: giverName, n: 1 }) }).getByRole('button', { name: tr('ask.decline'), exact: true }));
  await until(giver, may(Intent.give));
  for (const page of pages) {
    await expect.poll(() => cents(page)).toEqual(accepted);
  }
});

test('the button is hidden with giving off; a challenge locks it off', async ({ browser }) => {
  const pages = await startGame(browser, names, {
    setup: async (host) => {
      await host.getByLabel(tr('host.detailed')).check();
      const give = host.getByLabel(tr('host.give_cents'));
      // On by default (R-BARTER-10).
      await expect(give).toBeChecked();
      await expect(give).toBeEnabled();
      // A challenge forbids trading ¢ (R-COOP-06): off and locked.
      await host.getByLabel(tr('host.mode')).selectOption('challenge');
      await expect(give).not.toBeChecked();
      await expect(give).toBeDisabled();
      await host.getByLabel(tr('host.mode')).selectOption('regular');
      await expect(give).toBeChecked();
      await give.scrollIntoViewIfNeeded();
      await shot(host, 'host-give-cents');
      await give.uncheck();
    },
  });
  const active = await activePage(pages, click);
  const s = await seen(active);
  expect(s.allowed).not.toContain(Intent.give);
  expect(await holds(active, may(Intent.endTurn))).toBe(true);
  for (const page of pages) {
    await expect(page.getByRole('button', { name: tr('give.button'), exact: true })).toHaveCount(0);
  }
});
