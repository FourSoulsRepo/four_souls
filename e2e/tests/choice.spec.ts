// Choosing cards (20.18, ADR 027 "Choosing cards"): a look at a deck's
// top cards, a pick, and what follows it. The card is given by a saved
// game, so no test depends on the deal (CLAUDE.md 5.16).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { giveLooks } from './looks';
import { cardName, tr, trRe } from './locale';
import { editSave, giveCard, saveAndContinue, saveEditContinue } from './saves';
import { appURL } from './server';
import { shot } from './shot';
import { activePage, click, endTurn, holds, Intent, may, passButton, playLoot, question, throwButton, turnAction, until, untilAttackRoll, untilStackWaits } from './turn';

const fast = () => `${appURL()}&anim=off`;

test.setTimeout(120_000);

// names are the players' names; a repeat (--repeat-each) gets its own,
// as the saved games list keeps the earlier repeats' games.
function names(base: string[]): string[] {
  const r = test.info().repeatEachIndex;
  return base.map((n) => (r > 0 ? `${n}${String(r)}` : n));
}

// playMoon gives the active player XVIII The Moon by a saved game and
// plays it; the pages pass until its question shows. It returns the
// active page and the other one.
async function playMoon(pages: Page[], who: string[], before: (active: Page, other: Page) => Promise<void> = () => Promise.resolve()): Promise<{ active: Page; other: Page }> {
  await activePage(pages, click);
  await saveAndContinue(pages, who.join(', '), 'xviii_the_moon');
  const active = await activePage(pages, click);
  const other = pages.find((p) => p !== active);
  if (!other) {
    throw new Error('no other page');
  }
  await before(active, other);
  const moon = active.getByRole('group', { name: tr('table.your_hand') }).getByRole('button', { name: cardName('xviii_the_moon') });
  await playLoot(active, moon.first(), click);
  await passUntil(pages, active, 'ask.one_on_top');
  await expect(active.getByRole('dialog', { name: tr('ask.one_on_top') })).toBeVisible();
  return { active, other };
}

// passUntil passes on every page until the game asks the asked page's
// player this question (its text key).
async function passUntil(pages: Page[], asked: Page, key: string): Promise<void> {
  await expect
    .poll(
      async () => {
        if (await holds(asked, question(key))) {
          return true;
        }
        for (const page of pages) {
          if (await holds(page, may(Intent.pass))) {
            await passButton(page).click({ timeout: 1000 }).catch(() => undefined);
          }
        }
        return false;
      },
      { timeout: 20_000 },
    )
    .toBe(true);
}

// listenSounds records the file of every sound played from now on, in
// window.played (15.50). Each sound still plays.
async function listenSounds(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { played: string[] };
    w.played = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      w.played.push(new URL(this.src).pathname);
      return play.call(this);
    };
  });
}

function played(page: Page, sound: string): Promise<number> {
  return page.evaluate((s) => (window as unknown as { played: string[] }).played.filter((p) => p === `/cardimg/assets/sounds/${s}.mp3`).length, sound);
}

// watchDeal keeps where each choice card first shows, and the deck's
// centre then, in window.dealtAt: a dealt card starts on its deck.
async function watchDeal(page: Page, deck: string): Promise<void> {
  await page.evaluate((deck) => {
    const w = window as unknown as { dealtAt: { x: number; y: number; dx: number; dy: number }[] };
    w.dealtAt = [];
    const centre = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    };
    new MutationObserver(() => {
      // A deck option is no dealt card (20.26).
      const cards = [...document.querySelectorAll('.choice-card:not(.choice-pile)')];
      const pile = document.querySelector(`[data-zone="deck-${deck}"]`);
      if (w.dealtAt.length === 0 && cards.length > 0 && pile) {
        const d = centre(pile);
        w.dealtAt = cards.map((c) => ({ ...centre(c), dx: d.x, dy: d.y }));
      }
    }).observe(document.body, { childList: true, subtree: true });
  }, deck);
}

// dealtFar is how far the first dealt card was from its deck's centre
// when it showed, in px.
function dealtFar(page: Page): Promise<number> {
  return page.evaluate(() => {
    const at = (window as unknown as { dealtAt: { x: number; y: number; dx: number; dy: number }[] }).dealtAt[0];
    return at ? Math.hypot(at.x - at.dx, at.y - at.dy) : Infinity;
  });
}

// nameOf is the page's own player name.
function nameOf(page: Page): Promise<string> {
  return page.evaluate(() => {
    interface S {
      game: { seats?: { seat: number; name: string }[] } | null;
      lobby: { table: { you: number } | null };
    }
    const s = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState();
    return s.game?.seats?.find((x) => x.seat === s.lobby.table?.you)?.name ?? '';
  });
}

// history is the page's history lines.
function history(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    interface S {
      history: { text: string }[];
    }
    return (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState().history.map((e) => e.text);
  });
}

test('after The Moon\'s pick no look window repeats the cards; the history keeps the look (19.130)', async ({ browser }) => {
  const who = names(['Ama', 'Bex']);
  const pages = await startGame(browser, who, { url: fast() });
  const { active } = await playMoon(pages, who);
  const dialog = active.getByRole('dialog', { name: tr('ask.one_on_top') });
  const options = dialog.locator('.choice-option');
  await expect(options).toHaveCount(5);
  const shown = await options.locator('.card').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label') ?? ''));
  await options.first().getByRole('button').first().click();
  await expect(dialog).toHaveCount(0);
  // The look's events came: the history tells each card looked at.
  await expect.poll(async () => (await history(active)).filter((l) => shown.some((c) => l === tr('history.look.you', { card: c }))).length).toBeGreaterThan(0);
  await expect(active.getByRole('dialog', { name: tr('look.title') })).toHaveCount(0);
});

test('Friendly Sack shows its 3 cards in the choice only, with no look window (19.306)', async ({ browser }) => {
  const who = names(['Eli', 'Fay']);
  // The pages offer Requiem (?requiem), so they can continue a game
  // with Friendly Sack's set; the deal stays the Base Game's.
  const pages = await startGame(browser, who, {
    url: `${fast()}&requiem`,
    setup: (host) => host.getByRole('group', { name: tr('host.sets') }).getByLabel(tr('set.requiem')).uncheck(),
  });
  await activePage(pages, click);
  await saveAndContinue(pages, who.join(', '), 'bomb', 'friendly_sack', false, { r: 'Requiem' });
  const active = await activePage(pages, click);
  const item = active.getByRole('button', { name: cardName('friendly_sack'), exact: true }).first();
  await click(active, item);
  await click(active, active.getByRole('menu').getByRole('menuitem', { name: tr('actions.use') }));
  const text = 'card.friendly_sack.put_which_card_in_your';
  await passUntil(pages, active, text);
  // The card text: "Look at the top 3 cards of the loot deck. Put one
  // in your hand": the choice shows the 3 cards it looks at.
  const dialog = active.getByRole('dialog', { name: tr(text) });
  await expect(dialog.locator('.choice-option')).toHaveCount(3);
  // The look's events came: the history tells each card looked at.
  await expect.poll(async () => (await history(active)).filter((l) => l.startsWith(tr('history.look.you', { card: '' }))).length).toBe(3);
  await shot(active, '19.306-friendly-sack-choice');
  await expect(active.getByRole('dialog', { name: tr('look.title') })).toHaveCount(0);
});

test('The Moon deals its cards from the loot deck; a pick sends them back; others see backs (20.18)', async ({ browser }) => {
  const who = names(['Cye', 'Dov']);
  // Animations on: the deal and the flight back are the test.
  const pages = await startGame(browser, who, { animations: true });
  const { active, other } = await playMoon(pages, who, async (a, o) => {
    await listenSounds(a);
    await listenSounds(o);
    await watchDeal(a, 'loot');
  });
  const dialog = active.getByRole('dialog', { name: tr('ask.one_on_top') });
  await active.waitForTimeout(150);
  await shot(active, '20.18-moon-deal-mid');
  // Each card starts on the deck and lands in one row; the card is the
  // button, named by the card, with no name button under it.
  expect(await dealtFar(active)).toBeLessThan(40);
  await expect(active.locator('.choice.dealing')).toHaveCount(0, { timeout: 5000 });
  const cards = dialog.locator('.choice-option > button.choice-card');
  await expect(cards).toHaveCount(5);
  await expect(dialog.locator('.choice-option > button:not(.choice-card)')).toHaveCount(0);
  const tops = await cards.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);
  await expect.poll(() => played(active, 'choice-deal')).toBeGreaterThan(0);
  await shot(active, '20.18-moon-choice');

  // The other player sees five small backs over the loot deck.
  const player = await nameOf(active);
  const backs = other.locator('[data-zone="deck-loot"]').getByRole('img', { name: tr('deck.looking', { player, n: 5 }) });
  await expect(backs).toBeVisible();
  await expect(backs.locator('.deck-look-back')).toHaveCount(5);
  await other.waitForTimeout(800);
  await shot(other, '20.18-moon-choice-other');

  // Hover lifts the card; its zoom waits; a right click opens it at once.
  const first = cards.first();
  await first.hover();
  await expect.poll(() => first.evaluate((el) => getComputedStyle(el).translate)).toBe('0px -8px');
  await shot(active, '20.18-moon-choice-hover');
  await active.mouse.move(5, 5);
  await expect(active.getByTestId('card-zoom')).toHaveCount(0);
  await cards.nth(1).click({ button: 'right' });
  await expect(active.getByTestId('card-zoom')).toBeVisible({ timeout: 300 });
  await active.mouse.move(5, 5);

  // View board shrinks the cards away; back, they grow in with no deal.
  await dialog.getByRole('button', { name: tr('choice.view_board') }).click();
  await active.waitForTimeout(80);
  await shot(active, '20.18-moon-hide-mid');
  const peek = active.getByRole('group', { name: tr('choice.viewing') });
  await expect(peek).toBeVisible();
  await shot(active, '20.18-moon-view-board');
  await peek.getByRole('button', { name: tr('choice.back') }).click();
  await expect(dialog).toBeVisible();
  await expect(active.locator('.choice.dealing')).toHaveCount(0);

  // The pick sounds; the cards fly back to the deck, the window closes.
  await cards.nth(2).click();
  await expect.poll(() => played(active, 'choice-pick')).toBe(1);
  await expect(active.getByTestId('choice-back')).toBeVisible();
  await active.waitForTimeout(150);
  await shot(active, '20.18-moon-picked-150ms');
  await expect(dialog).toHaveCount(0);
  await expect(active.getByTestId('choice-back')).toHaveCount(0, { timeout: 5000 });
  await expect(backs).toHaveCount(0, { timeout: 5000 });
  await expect(active.getByRole('dialog', { name: tr('look.title') })).toHaveCount(0);
  await shot(active, '20.18-moon-after');
});

// feedOrder shows the page an order prompt of these cards on the monster
// deck, as the server sends it to the chooser (19.16, 20.18). act is
// caught: window.sentOrder is the intent it would send.
async function feedOrder(page: Page, refs: string[]): Promise<void> {
  await page.evaluate((refs) => {
    interface S {
      game: { step: number; view: Record<string, unknown>; allowed: unknown[] };
      lobby: { table: { you: number } };
      receive: (env: unknown) => void;
    }
    const store = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: object) => void } } }).fourSouls.store;
    const s = store.getState();
    const game = structuredClone(s.game);
    const you = s.lobby.table.you;
    game.view.ordering = refs.map((card, i) => ({ id: 901 + i, card, charged: false }));
    // 2 is the monster deck (protocol Deck).
    game.view.waiting = { kind: 5, player: you, purpose: 17, count: refs.length, text: { key: 'ask.put_back' }, look: { deck: 2, count: refs.length } };
    game.allowed = [{ player: you, kind: 8, objects: refs.map((_, i) => 901 + i) }];
    store.setState({
      act: (intent: unknown) => {
        (window as unknown as { sentOrder: unknown }).sentOrder = intent;
      },
    });
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [] } });
  }, refs);
}

test('an order shows its cards at a choice\'s size when they fit one row; speed off moves nothing (20.18)', async ({ browser }) => {
  const [ola] = await startGame(browser, names(['Ola', 'Pim']), { url: fast() });
  if (!ola) {
    throw new Error('no pages');
  }
  const dialog = ola.getByRole('dialog', { name: tr('ask.put_back') });
  const left = dialog.getByRole('group', { name: tr('order.not_placed') });
  await feedOrder(ola, ['fly', 'leech', 'pooter']);
  await expect(left.locator('.choice-card')).toHaveCount(3);
  // Speed off: no deal, no flight.
  await expect(ola.locator('.choice.dealing')).toHaveCount(0);
  // Script motion only: a CSS hover transition may run under the pointer.
  expect(await dialog.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)).length)).toBe(0);
  const width = (await left.locator('.card').first().boundingBox())?.width ?? 0;
  expect(width).toBeGreaterThan(100);
  for (const ref of ['pooter', 'fly', 'leech']) {
    await left.getByRole('button', { name: cardName(ref) }).click();
  }
  await expect(dialog.getByRole('group', { name: tr('order.place', { n: 1 }) }).getByRole('button', { name: cardName('pooter') })).toBeVisible();
  await dialog.getByRole('button', { name: tr('order.put_back') }).click();
  await expect(ola.getByTestId('choice-back')).toHaveCount(0);
  expect(await ola.evaluate(() => (window as unknown as { sentOrder: unknown }).sentOrder)).toMatchObject({ kind: 8, objects: [903, 901, 902] });
});

test('an order of more cards than one row holds keeps table size (20.18)', async ({ browser }) => {
  const [rex] = await startGame(browser, names(['Rex', 'Sia']), { url: fast() });
  if (!rex) {
    throw new Error('no pages');
  }
  await feedOrder(rex, ['fly', 'leech', 'pooter', 'dip', 'clotty', 'hopper', 'horf']);
  const left = rex.getByRole('dialog', { name: tr('ask.put_back') }).getByRole('group', { name: tr('order.not_placed') });
  await expect(left.locator('.choice-card')).toHaveCount(7);
  expect(Math.round((await left.locator('.card').first().boundingBox())?.width ?? 0)).toBe(80);
});

test('Sleight of Hand deals the monster deck into the order and puts it back (20.18)', async ({ browser }) => {
  const who = names(['Tam', 'Uri']);
  const pages = await startGame(browser, who, { animations: true });
  await activePage(pages, click);
  await saveAndContinue(pages, who.join(', '), 'bomb', 'sleight_of_hand');
  const active = await activePage(pages, click);
  const other = pages.find((p) => p !== active);
  if (!other) {
    throw new Error('no other page');
  }
  await watchDeal(active, 'monster');
  const item = active.getByRole('button', { name: cardName('sleight_of_hand'), exact: true }).first();
  await click(active, item);
  await click(active, active.getByRole('menu').getByRole('menuitem', { name: tr('actions.use') }));
  const deck = active.getByRole('button', { name: tr('ask.deck.monster') });
  await passUntil(pages, active, 'card.sleight_of_hand.look_at_the_top_n');
  await shot(active, '20.18-sleight-deck');
  await deck.click();
  const dialog = active.getByRole('dialog', { name: tr('ask.put_back') });
  await expect(dialog).toBeVisible();
  await active.waitForTimeout(150);
  await shot(active, '20.18-sleight-deal-mid');
  expect(await dealtFar(active)).toBeLessThan(40);
  await expect(active.locator('.choice.dealing')).toHaveCount(0, { timeout: 5000 });
  await shot(active, '20.18-sleight-order');
  const backs = other.locator('[data-zone="deck-monster"]').getByRole('img', { name: tr('deck.looking', { player: await nameOf(active), n: 5 }) });
  await expect(backs.locator('.deck-look-back')).toHaveCount(5);
  await other.waitForTimeout(800);
  await shot(other, '20.18-sleight-order-other');
  const left = dialog.getByRole('group', { name: tr('order.not_placed') });
  for (let i = 0; i < 5; i++) {
    await left.locator('.choice-card').first().click();
    if (i === 1) {
      await shot(active, '20.18-sleight-two-placed');
    }
  }
  await dialog.getByRole('button', { name: tr('order.put_back') }).click();
  await expect(active.getByTestId('choice-back')).toBeVisible();
  await active.waitForTimeout(200);
  await shot(active, '20.18-sleight-back-mid');
  await expect(active.getByTestId('choice-back')).toHaveCount(0, { timeout: 5000 });
  await expect(backs).toHaveCount(0, { timeout: 5000 });
});

// feedCards shows the page a choice of these cards with no deck look,
// as Eden's start or Red Key ask (20.18). act is caught.
async function feedCards(page: Page, refs: string[]): Promise<void> {
  await page.evaluate((refs) => {
    interface S {
      game: { step: number; view: Record<string, unknown>; allowed: unknown[] };
      lobby: { table: { you: number } };
      receive: (env: unknown) => void;
    }
    const w = window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: object) => void } }; grown: number };
    const store = w.fourSouls.store;
    const s = store.getState();
    const game = structuredClone(s.game);
    const you = s.lobby.table.you;
    const options = refs.map((card) => ({ key: 'ask.card', args: { card: { card } } }));
    game.view.waiting = { kind: 4, player: you, purpose: 9, options, text: { key: 'ask.one_on_top' } };
    game.view.options = options.map(() => ({ player: -1 }));
    game.allowed = options.map((_, i) => ({ player: you, kind: 4, choice: i }));
    store.setState({ act: () => undefined });
    // The cards' motion as they show: noted when they come in.
    w.grown = -1;
    const seen = new MutationObserver(() => {
      const card = document.querySelector('.choice-card');
      if (card && w.grown < 0) {
        w.grown = card.getAnimations().length;
        seen.disconnect();
      }
    });
    seen.observe(document.body, { childList: true, subtree: true });
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [] } });
  }, refs);
}

for (const anim of ['on', 'off'] as const) {
  test(`a card choice with no deck grows in; speed ${anim} (20.18)`, async ({ browser }) => {
    const [vic] = await startGame(browser, names(['Vic', 'Wes']), { url: anim === 'on' ? appURL() : fast(), animations: anim === 'on' });
    if (!vic) {
      throw new Error('no pages');
    }
    await feedCards(vic, ['a_dime', 'bomb', 'the_d6']);
    const dialog = vic.getByRole('dialog', { name: tr('ask.one_on_top') });
    await expect(dialog.locator('.choice-card')).toHaveCount(3);
    const grown = await vic.evaluate(() => (window as unknown as { grown: number }).grown);
    // On: each card grows from 0; never a deal. Off: they are there at once.
    expect(grown).toBe(anim === 'on' ? 1 : 0);
    await expect(vic.locator('.choice.dealing')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: cardName('bomb') })).toBeVisible();
  });
}

// Tuck is one tuck effect a page showed (19.147): its deck, its tag,
// where each card went, and the faces it showed.
interface Tuck {
  deck: string;
  tag: string;
  where: string[];
  faces: string[];
}

// watchTucks keeps every tuck effect the page shows from now on, in
// window.tucks; the effect lasts about 1.5 s.
async function watchTucks(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { tucks: Tuck[] };
    w.tucks = [];
    const seen = new WeakSet<Element>();
    new MutationObserver(() => {
      for (const el of document.querySelectorAll('.effect-tuck')) {
        if (seen.has(el)) {
          continue;
        }
        seen.add(el);
        w.tucks.push({
          deck: el.getAttribute('data-deck') ?? '',
          tag: el.querySelector('.effect-tuck-tag')?.textContent ?? '',
          where: [...el.querySelectorAll('[data-where]')].map((c) => c.getAttribute('data-where') ?? ''),
          faces: [...el.querySelectorAll('[data-face]')].map((c) => c.getAttribute('data-face') ?? ''),
        });
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
}

function tucks(page: Page): Promise<Tuck[]> {
  return page.evaluate(() => (window as unknown as { tucks: Tuck[] }).tucks);
}

test('XII. The Hanged Man: others see each look; the board shows each card go on top or under (19.147)', async ({ browser }) => {
  const who = names(['Gil', 'Hal']);
  // Animations on: the tuck is the test.
  const pages = await startGame(browser, who, { animations: true });
  await activePage(pages, click);
  await saveAndContinue(pages, who.join(', '), 'xii_the_hanged_man');
  const active = await activePage(pages, click);
  const other = pages.find((p) => p !== active);
  if (!other) {
    throw new Error('no other page');
  }
  await watchTucks(active);
  await watchTucks(other);
  const player = await nameOf(active);
  const card = active.getByRole('group', { name: tr('table.your_hand') }).getByRole('button', { name: cardName('xii_the_hanged_man') });
  await playLoot(active, card.first(), click);
  await active.mouse.move(5, 5);
  const dialog = active.getByRole('dialog', { name: tr('card.xii_the_hanged_man.put_this_card_on_the') });
  await passUntil(pages, active, 'card.xii_the_hanged_man.put_this_card_on_the');
  await expect(dialog).toBeVisible();
  // One question per deck: bottom, top, bottom. Others see one back
  // over the deck each question is about.
  const answers = [
    { deck: 'treasure', bottom: true },
    { deck: 'loot', bottom: false },
    { deck: 'monster', bottom: true },
  ];
  for (const [i, a] of answers.entries()) {
    const backs = other.locator(`[data-zone="deck-${a.deck}"]`).getByRole('img', { name: tr('deck.looking', { player, n: 1 }) });
    await expect(backs.locator('.deck-look-back')).toHaveCount(1);
    if (i === 0) {
      await other.waitForTimeout(600);
      await shot(other, '19.147-hanged-look-other');
    }
    await expect(dialog.locator('.choice-subject .card')).toBeVisible();
    await dialog.getByRole('button', { name: trRe(a.bottom ? 'ask.put_on_bottom' : 'ask.keep_on_top') }).click();
    await active.mouse.move(5, 5);
    if (i < answers.length - 1) {
      await expect(other.locator(`[data-zone="deck-${answers[i + 1]?.deck ?? ''}"] .deck-look-back`)).toHaveCount(1);
    }
  }
  // Mid-way: the treasure card slides beside its deck on both pages.
  await expect(other.locator('.effect-tuck[data-deck="treasure"] .effect-tuck-tag')).toBeVisible();
  await other.waitForTimeout(300);
  await shot(other, '19.147-hanged-bottom-other');
  await active.waitForTimeout(50);
  await shot(active, '19.147-hanged-bottom-own');
  const want = answers.map((a) => ({ deck: a.deck, tag: tr(a.bottom ? 'effect.tuck_bottom' : 'effect.tuck_top'), where: [a.bottom ? 'bottom' : 'top'] }));
  for (const page of [active, other]) {
    await expect.poll(async () => (await tucks(page)).map(({ deck, tag, where }) => ({ deck, tag, where })), { timeout: 15_000 }).toEqual(want);
  }
  // Only the chooser saw the faces.
  expect((await tucks(active)).every((t) => t.faces.length === 1)).toBe(true);
  expect((await tucks(other)).every((t) => t.faces.length === 0)).toBe(true);
  await expect(other.locator('.deck-look-back')).toHaveCount(0, { timeout: 5000 });
});

test("The Moon: others see the rest go under the deck; the chooser's flight tucks them (19.147)", async ({ browser }) => {
  const who = names(['Ivo', 'Jem']);
  const pages = await startGame(browser, who, { animations: true });
  const { active, other } = await playMoon(pages, who, async (a, o) => {
    await watchTucks(a);
    await watchTucks(o);
  });
  const dialog = active.getByRole('dialog', { name: tr('ask.one_on_top') });
  await expect(active.locator('.choice.dealing')).toHaveCount(0, { timeout: 5000 });
  await expect(other.locator('[data-zone="deck-loot"] .deck-look-back')).toHaveCount(5);
  await dialog.locator('.choice-option > button.choice-card').nth(2).click();
  await active.mouse.move(5, 5);
  // The chooser's 4 other cards fly beside the deck and under it.
  await expect(active.getByTestId('choice-back')).toBeVisible();
  await active.waitForTimeout(450);
  await shot(active, '19.147-moon-own-under');
  await expect(other.locator('.effect-tuck[data-deck="loot"] .effect-tuck-tag')).toBeVisible();
  await other.waitForTimeout(450);
  await shot(other, '19.147-moon-other-under');
  const tag = tr('effect.tuck_bottom_n', { n: 4 });
  await expect.poll(async () => (await tucks(other)).map(({ deck, tag, where }) => ({ deck, tag, where })), { timeout: 10_000 }).toEqual([{ deck: 'loot', tag, where: ['bottom', 'bottom', 'bottom', 'bottom'] }]);
  // The chooser's window flew the cards already: the tag only.
  await expect.poll(async () => (await tucks(active)).map(({ deck, tag, where }) => ({ deck, tag, where })), { timeout: 10_000 }).toEqual([{ deck: 'loot', tag, where: [] }]);
  // The kept card's back sinks into the deck as before.
  await expect(other.locator('.deck-look-back')).toHaveCount(0, { timeout: 5000 });
});

// CurseSave is the part of a save the Curse tests change (20.26).
interface CurseSave {
  state: {
    turn: { active: number };
    players: { in_play: number[] }[];
    objects: { card: string; zone: { kind: number; deck?: number } }[];
    decks: number[][];
    discards: number[][];
  };
}

// LOOT is the engine's LootDeck; DISCARD its ZoneDiscard (state.go).
const LOOT = 1;
const DISCARD = 2;

// giveCurse makes the first card in play of the player `seat` seats
// after the active one The Curse. With penny, the loot deck's top card
// becomes A Penny! in the loot discard, so a discard has a card.
function giveCurse(game: string, seat: number, penny: boolean): void {
  editSave(game, (raw) => {
    const { state } = raw as unknown as CurseSave;
    const player = state.players[(state.turn.active + seat) % state.players.length];
    const at = player?.in_play[0];
    const item = at === undefined ? undefined : state.objects[at];
    if (!item) {
      throw new Error('the player has no card in play');
    }
    item.card = 'the_curse';
    if (penny) {
      const top = state.decks[LOOT]?.pop();
      const card = top === undefined ? undefined : state.objects[top];
      if (top === undefined || !card) {
        throw new Error('the loot deck is empty');
      }
      card.card = 'a_penny';
      card.zone = { kind: DISCARD, deck: LOOT };
      state.discards[LOOT] = [...(state.discards[LOOT] ?? []), top];
    }
  });
}

test('The Curse asks for a deck with the decks\' backs, not buttons (20.26)', async ({ browser }) => {
  const who = names(['Vic', 'Wren']);
  const pages = await startGame(browser, who, { url: fast() });
  const first = await activePage(pages, click);
  // The other player holds The Curse; its trigger asks at their turn.
  await saveEditContinue(pages, who.join(', '), (game) => {
    giveCurse(game, 1, false);
  });
  const active = await activePage(pages, click);
  expect(await nameOf(active)).toBe(await nameOf(first));
  await endTurn(active);
  const cursed = pages.find((p) => p !== active);
  if (!cursed) {
    throw new Error('no other page');
  }
  const text = 'card.the_curse.put_the_top_card_of';
  await passUntil(pages, cursed, text);
  const dialog = cursed.getByRole('dialog', { name: tr(text) });
  await expect(dialog).toBeVisible();
  // Card text: "put the top card of a deck into discard": every deck
  // in play is an option; the Base Game deals no room deck.
  for (const kind of ['treasure', 'loot', 'monster']) {
    const option = dialog.getByRole('button', { name: tr(`ask.deck.${kind}`) });
    await expect(option).toHaveClass(/\bchoice-pile\b/);
    await expect(option.locator(`.card.kind-${kind}`)).toHaveCount(1);
  }
  await expect(dialog.locator('.choice-pile')).toHaveCount(3);
  await shot(cursed, '20.26-curse-decks');
  await dialog.getByRole('button', { name: tr('ask.deck.loot') }).click();
  await expect(dialog).toHaveCount(0);
});

test('The Curse\'s ↷ shows a discard pile by its top card (20.26)', async ({ browser }) => {
  const who = names(['Xan', 'Yul']);
  const pages = await startGame(browser, who, { url: fast() });
  await activePage(pages, click);
  await saveEditContinue(pages, who.join(', '), (game) => {
    giveCurse(game, 0, true);
  });
  const active = await activePage(pages, click);
  const item = active.getByRole('button', { name: cardName('the_curse'), exact: true }).first();
  await click(active, item);
  await click(active, active.getByRole('menu').getByRole('menuitem', { name: tr('actions.use') }));
  const text = 'card.the_curse.put_the_top_card_of';
  await passUntil(pages, active, text);
  const dialog = active.getByRole('dialog', { name: tr(text) });
  // Card text: "put the top card of any discard on top of its deck":
  // only the loot discard has a card, A Penny!, given by the save.
  const option = dialog.getByRole('button', { name: tr('ask.discard.loot') });
  await expect(option).toHaveClass(/\bchoice-pile\b/);
  await expect(option.locator('.card')).toHaveAttribute('aria-label', cardName('a_penny'));
  await expect(dialog.locator('.choice-pile')).toHaveCount(1);
  await shot(active, '20.26-curse-discard');
  await option.click();
  await expect(dialog).toHaveCount(0);
});

test('God Head asks for a 1 or 6 with dice in the chooser\'s look (18.27)', async ({ browser }) => {
  const who = names(['Zed', 'Ama']);
  const pages = await startGame(browser, who, { url: fast() });
  await activePage(pages, click);
  // Every slot gets a plain monster: none has a trigger that asks first.
  await saveAndContinue(pages, who.join(', '), 'bomb', 'godhead', false, {}, undefined, ['fatty', 'pale_fatty', 'conjoined_fatty', 'monstro']);
  const active = await activePage(pages, click);
  await click(active, turnAction(active, 'Attack'));
  await untilAttackRoll(pages, click, active);
  await throwButton(active).click();
  await untilStackWaits(pages);
  // God Head aims; the attack roll on the stack is its target.
  await click(active, active.getByRole('button', { name: cardName('godhead'), exact: true }).first());
  await click(active, active.locator('.stack-row.hl-aim').first());
  const text = 'card.godhead.change_it_to';
  await passUntil(pages, active, text);
  const dialog = active.getByRole('dialog', { name: tr(text) });
  await expect(dialog).toBeVisible();
  // Card text: "change the result of a dice roll to a 1 or 6": two
  // dice, no text button.
  await expect(dialog.locator('.choice-dice .die')).toHaveCount(2);
  await shot(active, '18.27-godhead-dice');
  // Each die has the chooser's own look (V-19): plain colours tell
  // them apart without the private textures.
  const images = await giveLooks(active, 'tear');
  for (const n of ['1', '6']) {
    const option = dialog.getByRole('button', { name: n, exact: true });
    await expect(option).toHaveClass(/\bchoice-dice\b/);
    await expect(option.locator('.die img')).toHaveAttribute('src', images.tear ?? '');
  }
  await dialog.getByRole('button', { name: '6', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  // The roll is now a 6 (card text); the stack row's die shows it.
  const stack = active.getByRole('complementary', { name: tr('stack.title') });
  await expect(stack.locator(`.stack-icon .die[aria-label="${tr('dice.rolled', { n: '6' })}"]`)).toHaveCount(1);
});

test("The Magician on another player's roll shows the roller's dice (19.301)", async ({ browser }) => {
  const who = names(['Yva', 'Bram']);
  const pages = await startGame(browser, who, { url: fast() });
  const first = await activePage(pages, click);
  const you = (page: Page) =>
    page.evaluate(() => {
      interface S {
        lobby: { table: { you: number } | null };
      }
      return (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState().lobby.table?.you ?? -1;
    });
  const attacker = await you(first);
  // Every slot gets a plain monster: none has a trigger that asks first.
  // The other player's first hand card becomes I. The Magician, with an
  // extra loot play: off their turn they have none (R-CARD-08), as Cain's
  // ↷ gives in the report's game.
  await saveEditContinue(pages, who.join(', '), (game) => {
    editSave(game, (save) => {
      const state = (save as { state: { players: { hand: number[]; extra_loot_plays?: number }[]; objects: { card: string }[] } }).state;
      const pl = state.players[1 - attacker];
      const id = pl?.hand[0];
      const obj = id === undefined ? undefined : state.objects[id];
      if (!pl || !obj) {
        throw new Error('the other player has no hand card');
      }
      obj.card = 'i_the_magician';
      pl.extra_loot_plays = 1;
    });
    giveCard(game, 'bomb', undefined, false, {}, undefined, ['fatty', 'pale_fatty', 'conjoined_fatty', 'monstro']);
  });
  const active = await activePage(pages, click);
  const other = pages.find((p) => p !== active);
  if (!other) {
    throw new Error('no other page');
  }
  await click(active, turnAction(active, 'Attack'));
  await untilAttackRoll(pages, click, active);
  await throwButton(active).click();
  await untilStackWaits(pages);
  await passButton(active).click();
  await until(other, may(Intent.playLoot));
  // The other player plays The Magician on the attack roll.
  const magician = other.getByRole('group', { name: tr('table.your_hand') }).getByRole('button', { name: cardName('i_the_magician') });
  // The attack roll is the only roll: the engine aims at it by itself.
  await playLoot(other, magician.first(), click);
  const text = 'card.i_the_magician.change_the_roll_to';
  await passUntil(pages, other, text);
  const dialog = other.getByRole('dialog', { name: tr(text) });
  await expect(dialog).toBeVisible();
  // Card text: "a number of your choosing": the six dice values.
  await expect(dialog.locator('.choice-dice .die')).toHaveCount(6);
  // The roller has gold dice, the chooser tear: plain colours tell them
  // apart without the private textures. Everyone sees the roller's own
  // dice look (V-19).
  const images = await giveLooks(other, 'tear');
  await other.evaluate((roller) => {
    interface S {
      game: { seats: { seat: number; dice?: string }[] | null } | null;
    }
    const store = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (p: object) => void } } }).fourSouls.store;
    const game = store.getState().game;
    if (game?.seats) {
      store.setState({ game: { ...game, seats: game.seats.map((s) => ({ ...s, dice: s.seat === roller ? 'gold' : 'tear' })) } });
    }
  }, attacker);
  for (let n = 1; n <= 6; n++) {
    await expect(dialog.getByRole('button', { name: String(n), exact: true }).locator('.die img')).toHaveAttribute('src', images.gold ?? '');
  }
  await shot(other, '19.301-magician-dice');
  await dialog.getByRole('button', { name: '6', exact: true }).click();
  await expect(dialog).toHaveCount(0);
});
