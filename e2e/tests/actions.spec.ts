// Player actions (7.7): a full turn with the mouse, and with touch, on
// real games.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { giveLooks } from './looks';
import { fast, serverPort } from './server';
import { shot } from './shot';
import { act, activePage, Ask, asked, canEndTurn, click, endTurn, endTurnButton, endTurnQuestion, expectNextTurn, holds, Intent, may, nameOf, otherPage, passButton, playLoot, playSpot, Purpose, seen, sends, settle, tablePicks, tap, throwButton, turnAction, turnNumber, until, untilAttackRoll, untilBack, untilPick, watchSent, type Tap } from './turn';
import { abilityWords, cardName, tr, trRe } from './locale';
import { feed, recordEvents } from './feed';
import { saveAndContinue } from './saves';
import { box, middle } from './boxes';

// fullTurn plays one loot card with play, attacks a monster, ends the
// turn, and checks that each of them happened.
async function fullTurn(pages: Page[], press: Tap, play: (active: Page, loot: Locator) => Promise<void>) {
  await activePage(pages, press);
  // A Penny!: "Gain 1¢.", so it asks for no target. The Fly has 1 HP and
  // evasion 2 (b2.json); with +1 to the roll every roll hits it
  // (R-ATK-12), so the attack kills it, whatever the dice.
  await saveAndContinue(pages, 'a_penny', undefined, true, {}, undefined, 'fly');
  const active = await activePage(pages, press);
  const turn = await turnNumber(active);
  const { you } = await seen(active);
  const cents = () => active.evaluate((you) => window.fourSouls.inGame().game.view.players[you]?.cents, you);
  const events = await recordEvents(active);
  const before = (await cents()) ?? 0;

  await shot(active, 'actions');
  await play(active, active.getByRole('group', { name: tr('table.your_hand') }).getByRole('button', { name: cardName('a_penny') }).first());
  await untilBack(pages, press, active, turn);
  expect(await events()).toContainEqual(expect.objectContaining({ kind: 'loot_played', player: you, card: 'a_penny' }));
  expect(await cents()).toBe(before + 1);

  await act(active, () => press(active, turnAction(active, 'Attack')));
  await untilPick(pages, press, active, Purpose.attackTarget);
  const fly = active.getByRole('group', { name: tr('board.monsters') }).getByLabel(cardName('fly'), { exact: true });
  await act(active, () => press(active, fly.first()));
  await untilBack(pages, press, active, turn);
  expect(await events()).toContainEqual(expect.objectContaining({ kind: 'attack_declared', player: you }));
  expect(await events()).toContainEqual(expect.objectContaining({ kind: 'died', card: 'fly' }));

  await endTurn(active, press);
  await expectNextTurn(pages, press, turn);
}

test('a full turn with the mouse: drag a loot card, attack, end the turn', async ({ browser }) => {
  const pages = await startGame(browser, ['Max', 'Nia'], { url: fast() });
  await fullTurn(pages, click, async (active, loot) => {
    // By its top left: the next card in the fan covers its middle.
    const from = await box(loot);
    const to = await middle(playSpot(active));
    await active.mouse.move(from.x + 40, from.y + 40);
    await active.mouse.down();
    // The first moves stay on the card, so it takes the pointer.
    await active.mouse.move(from.x + 40, from.y + 28, { steps: 2 });
    await active.mouse.move(to.x, to.y, { steps: 12 });
    await expect(active.locator('.hand-card.dragging')).toHaveClass(/\bover\b/);
    await act(active, () => active.mouse.up());
  });
});

test('a full turn with touch: tap a loot card to play it, attack, end the turn', async ({ browser }) => {
  const pages = await startGame(browser, ['Oz', 'Pia'], { url: fast(), touch: true });
  await fullTurn(pages, tap, (active, loot) => playLoot(active, loot, tap));
});

test('a refused action shows the reason', async ({ browser }) => {
  const pages = await startGame(browser, ['Quin', 'Ray'], { url: fast() });
  const active = await activePage(pages, click);
  // Send what the server must refuse: the other player cannot end this turn.
  const other = otherPage(pages, active);
  await other.evaluate(() => {
    const store = window.fourSouls.store;
    store.getState().act({ player: 0, kind: 1 });
  });
  await expect(other.getByRole('region', { name: tr('actions.label') }).getByRole('status')).toContainText(/\(R-[A-Z]+-\d+\)/);
});

test('buy and attack icons are lit only when the engine allows them; B buys', async ({ browser }) => {
  const pages = await startGame(browser, ['Sol', 'Tia'], { url: fast() });
  const active = await activePage(pages, click);
  const turn = await turnNumber(active);
  for (const page of pages) {
    const kinds = (await seen(page)).allowed;
    const buy = turnAction(page, 'Buy');
    const attack = turnAction(page, 'Attack');
    await expect(buy).toBeVisible();
    await expect(attack).toBeVisible();
    await (kinds.includes(6) ? expect(buy).toBeEnabled() : expect(buy).toBeDisabled());
    await (kinds.includes(5) ? expect(attack).toBeEnabled() : expect(attack).toBeDisabled());
  }
  await expect(turnAction(active, 'Buy')).toBeEnabled();
  const other = otherPage(pages, active);
  await expect(turnAction(other, 'Buy')).toBeDisabled();
  await expect(turnAction(other, 'Attack')).toBeDisabled();
  await shot(active, 'turn-actions');

  // B declares the purchase; once the others pass, the Buy icon stays
  // pressed while the player picks what to buy on the table (F-13, 18.11).
  await active.keyboard.press('b');
  await untilPick(pages, click, active, Purpose.purchase);
  await expect(tablePicks(active).first()).toBeVisible();
  await expect(active.locator('.choice')).toHaveCount(0);
  await expect(active.locator('.prompt-hint')).toHaveText(tr('banner.pick_table'));
  await expect(active.locator('[data-zone="deck-treasure"] .card')).toHaveClass(/hl-pick/);
  const choosing = active
    .getByRole('toolbar', { name: tr('turn.actions') })
    .getByRole('button', { name: tr('turn.choosing_buy') });
  await expect(choosing).toHaveAttribute('aria-pressed', 'true');
  await shot(active, 'turn-actions-buy');
  await untilBack(pages, click, active, turn);
});

// 19.7: an update that lands after the done check must not be answered.
// Updates come late; the slow check sees no pick, then waits while the
// last pass opens it. What to buy is picked on the table (18.11).
test('settle never answers a pick its done check has not seen (19.7)', async ({ browser }) => {
  let lag = 0;
  const late = (page: Page) =>
    page.routeWebSocket(`ws://127.0.0.1:${String(serverPort())}/ws`, (ws) => {
      const server = ws.connectToServer();
      let last = Promise.resolve();
      ws.onMessage((msg) => {
        server.send(msg);
      });
      server.onMessage((msg) => {
        const at = Date.now() + lag;
        last = last
          .then(() => new Promise((r) => setTimeout(r, Math.max(at - Date.now(), 0))))
          .then(() => {
            ws.send(msg);
          });
      });
    });
  const pages = await startGame(browser, ['Ari', 'Ozy'], { url: fast(), open: late });
  const active = await activePage(pages, click);
  const turn = await turnNumber(active);
  lag = 150;
  await active.keyboard.press('b');
  // Back to the action phase without a pick: settle answered it.
  await settle(pages, click, async () => {
    const done = (await holds(active, asked(Ask.choose, Purpose.purchase))) || (await canEndTurn(active));
    await active.waitForTimeout(300);
    return done;
  });
  await expect(tablePicks(active).first()).toBeVisible();
  lag = 0;
  await untilBack(pages, click, active, turn);
});

test('the big End turn button: E ends the turn, Space passes', async ({ browser }) => {
  const pages = await startGame(browser, ['Yan', 'Zoe'], { url: fast() });
  const active = await activePage(pages, click);
  const turn = await turnNumber(active);
  const other = otherPage(pages, active);
  await expect(endTurnButton(active)).toBeEnabled();
  await expect(endTurnButton(other, 'Their turn')).toBeDisabled();
  // The game's fonts are registered from their URLs; without the files
  // they fail to load and the system font shows.
  const families = await active.evaluate(() => [...document.fonts].map((f) => f.family.replace(/"/g, '')));
  expect(families).toEqual(expect.arrayContaining(['Four Souls Title', 'Four Souls Cyrillic']));
  await shot(active, 'end-turn-own');
  // Off the hand, so no card zoom covers the board.
  await other.mouse.move(1200, 420);
  await shot(other, 'end-turn-theirs');

  // Space passes priority, like the Pass button (F-15).
  await active.keyboard.press('b');
  const passing = async () => {
    for (const page of pages) {
      if (await holds(page, may(Intent.pass))) {
        return page;
      }
    }
    return undefined;
  };
  await expect.poll(passing).toBeDefined();
  const page = await passing();
  if (!page) {
    throw new Error('nobody may pass');
  }
  await expect(passButton(page)).toBeEnabled();
  expect((await sends(page, () => page.keyboard.press(' '))).map((i) => i.kind)).toEqual([Intent.pass]);
  await untilBack(pages, click, active, turn);

  // E ends the turn, like the button. With plays left it asks first,
  // and E again confirms (V-46).
  expect(await canEndTurn(active), 'the purchase left the turn to its player').toBe(true);
  await expect(endTurnButton(active)).not.toHaveClass(/\bidle\b/);
  expect(await sends(active, () => active.keyboard.press('e'))).toEqual([]);
  await expect(endTurnQuestion(active)).toBeVisible();
  expect((await sends(active, () => active.keyboard.press('e'))).map((i) => i.kind)).toEqual([Intent.endTurn]);
  await expectNextTurn(pages, click, turn);
});

test('End turn asks first while plays are left (V-46)', async ({ browser }) => {
  const pages = await startGame(browser, ['Ida', 'Jon'], { url: fast() });
  const active = await activePage(pages, click);
  const turn = await turnNumber(active);
  const button = endTurnButton(active);
  // A turn starts with its attack left, so End turn does not glow.
  await expect(button).not.toHaveClass(/idle/);
  const sent = await watchSent(active);

  const question = endTurnQuestion(active);
  await button.click();
  await expect(question).toBeVisible();
  await expect(question.getByRole('listitem').first()).toBeVisible();
  await shot(active, 'end-turn-question');
  await question.getByRole('button', { name: tr('turn.keep_playing') }).click();
  await expect(question).toBeHidden();

  // E asks too; Esc keeps playing.
  await active.keyboard.press('e');
  await expect(question).toBeVisible();
  await active.keyboard.press('Escape');
  await expect(question).toBeHidden();
  expect(await sent()).toEqual([]);
  expect(await turnNumber(active)).toBe(turn);

  await button.click();
  await question.getByRole('button', { name: tr('turn.end') }).click();
  expect((await sent()).map((i) => i.kind)).toEqual([Intent.endTurn]);
  await expectNextTurn(pages, click, turn);
});

test('with the question off in the settings, End turn ends at once (V-46)', async ({ browser }) => {
  const pages = await startGame(browser, ['Kit', 'Lev'], { url: `${fast()}&noendask` });
  const active = await activePage(pages, click);
  const turn = await turnNumber(active);
  const button = endTurnButton(active);
  await expect(button).not.toHaveClass(/idle/);
  expect((await sends(active, () => button.click())).map((i) => i.kind)).toEqual([Intent.endTurn]);
  await expect(endTurnQuestion(active)).toHaveCount(0);
  await expectNextTurn(pages, click, turn);
});

test('idle End turn glows softly and breathes, no ring (H-20, 19.76)', async ({ browser }) => {
  // Animations on: the breath is an animation.
  const pages = await startGame(browser, ['Mo', 'Ned'], { animations: true });
  const active = await activePage(pages, click);
  const button = endTurnButton(active);
  await expect(button).toBeEnabled();
  // A turn starts with its attack left: no glow yet.
  await expect(button).not.toHaveClass(/\bidle\b/);
  // Nothing is left to do but end the turn, as the server says it.
  await feed(
    active,
    (game, endTurn) => {
      game.allowed = (game.allowed ?? []).filter((a) => a.kind === endTurn);
    },
    Intent.endTurn,
  );
  await expect(button).toHaveClass(/\bidle\b/);
  const look = await button.evaluate((b) => {
    const halo = b.parentElement ? getComputedStyle(b.parentElement, '::before') : undefined;
    return {
      shadow: getComputedStyle(b).boxShadow,
      halo: halo?.backgroundImage,
      breath: halo?.animationName,
    };
  });
  // No glow in the button's own shadow: macOS WebKit clipped it to a
  // box. The halo is a gradient behind the button that breathes.
  expect(look.shadow).not.toMatch(/rgba?\((\d+), (2\d\d), /);
  expect(look.halo).toMatch(/^radial-gradient/);
  expect(look.breath).toBe('breathe');
  await active.mouse.move(600, 300);
  await shot(active, 'end-turn-idle');
});

// replay plays the current view again as the next update, with events;
// player 'you' is the page's seat, 'other' the next one.
async function replay(page: Page, events: Record<string, unknown>[]) {
  await feed(
    page,
    (game, events) => {
      const { you } = window.fourSouls.atTable().lobby.table;
      game.events = events.map((e) => ({ kind: '', ...e, player: e.player === 'you' ? you : 1 - you }));
    },
    events,
  );
}

test('a "look at the top card" effect shows the card until it is closed (V-07)', async ({ browser }) => {
  const [pip, rue] = await startGame(browser, ['Pip', 'Rue'], { url: fast() });
  if (!pip || !rue) {
    throw new Error('no pages');
  }
  // Forever Alone's "Look at the top card of a deck", as the server
  // sends it: the looker gets the card, the others only the event.
  await replay(pip, [
    { kind: 'stack_resolved', player: 'you', card: 'forever_alone' },
    { kind: 'looked_at', player: 'you', object: 900, card: 'a_dime', private: true },
  ]);
  await replay(rue, [{ kind: 'looked_at', player: 'other', private: true }]);
  const look = pip.getByRole('dialog', { name: tr('look.title') });
  await expect(look.getByRole('img', { name: cardName('a_dime') })).toBeVisible();
  await shot(pip, 'look-at');
  // It stays through the next update; only OK closes it.
  await replay(pip, []);
  await expect(look).toBeVisible();
  await look.getByRole('button', { name: tr('look.ok') }).click();
  await expect(look).toHaveCount(0);
  await expect(rue.getByRole('dialog', { name: tr('look.title') })).toHaveCount(0);
});

test('a look at hands groups the cards by whose hand they are (19.71)', async ({ browser }) => {
  const [pip] = await startGame(browser, ['Pip', 'Rue', 'Sol'], { url: fast() });
  if (!pip) {
    throw new Error('no pages');
  }
  // XXI. The World, as the server sends it to the looker: each other
  // hand's cards, with by naming the hand's owner (seat plus 1).
  const [first, second] = await feed(pip, (g) => {
    const s = window.fourSouls.atTable();
    const you = s.lobby.table.you;
    const seats = (s.game.seats ?? []).filter((x) => x.seat !== you);
    const look = (seat: number, object: number, card: string) => ({ kind: 'looked_at', player: you, object, card, private: true, by: seat + 1 });
    const [a, b] = seats;
    if (!a || !b) {
      throw new Error('no seats');
    }
    g.events = [
      { kind: 'stack_resolved', player: you, card: 'xxi_the_world' },
      look(a.seat, 900, 'a_dime'),
      look(a.seat, 901, 'a_penny'),
      look(b.seat, 902, 'a_nickel'),
    ];
    return [a.name, b.name];
  });
  const look = pip.getByRole('dialog', { name: tr('look.title') });
  await expect(look.getByRole('img', { name: cardName('a_nickel') })).toBeVisible();
  await shot(pip, 'look-at-hands');
  const hands = look.getByRole('group');
  await expect(hands).toHaveCount(2);
  const one = look.getByRole('group', { name: tr('look.hand_of', { player: String(first) }) });
  const two = look.getByRole('group', { name: tr('look.hand_of', { player: String(second) }) });
  await expect(one.getByText(tr('look.hand_of', { player: String(first) }))).toBeVisible();
  await expect(one.getByRole('img', { name: cardName('a_dime') })).toBeVisible();
  await expect(one.getByRole('img', { name: cardName('a_penny') })).toBeVisible();
  await expect(two.getByRole('img', { name: cardName('a_nickel') })).toBeVisible();
  await expect(two.getByRole('img')).toHaveCount(1);
  // The groups keep the events' order.
  await expect(hands.first()).toHaveAccessibleName(tr('look.hand_of', { player: String(first) }));
});

test('a "look, you may put it on the bottom" question shows the card (19.11)', async ({ browser }) => {
  const [opal] = await startGame(browser, ['Opal', 'Reed'], { url: fast() });
  if (!opal) {
    throw new Error('no pages');
  }
  // Cain's Eye at the start of the turn, as the server sends it to the
  // chooser: the question names the deck top and the view holds it.
  await feed(opal, (game) => {
    const s = window.fourSouls.atTable();
    const you = s.lobby.table.you;
    const dime = { card: { card: 'a_dime' } };
    const options = [
      { key: 'ask.keep_on_top', args: dime },
      { key: 'ask.put_on_bottom', args: dime },
    ];
    game.view.subject = { id: 901, card: 'a_dime', charged: false };
    game.view.waiting = { kind: 4, player: you, purpose: 9, text: { key: 'ask.put_bottom' }, options };
    game.view.options = options.map(() => ({ player: -1 }));
    game.allowed = options.map((_, i) => ({ player: you, kind: 4, choice: i }));
  });
  const dialog = opal.getByRole('dialog', { name: tr('ask.put_bottom') });
  await expect(dialog).toBeVisible();
  await shot(opal, 'look-may-bottom');
  await expect(dialog.getByRole('img', { name: cardName('a_dime') })).toBeVisible();
  // The buttons name the card by its title, not its ref.
  await expect(dialog.getByRole('button', { name: tr('ask.keep_on_top', { card: cardName('a_dime') }) })).toBeVisible();
});

test('"put them back in any order" shows each card in its place (19.16)', async ({ browser }) => {
  const [olaf] = await startGame(browser, ['Olaf', 'Rhea'], { url: fast() });
  if (!olaf) {
    throw new Error('no pages');
  }
  // Sleight of Hand's order prompt, as the server sends it to the
  // chooser. act is caught, so the test reads the intent it would send.
  const title = tr('ask.put_back');
  await feed(olaf, (game) => {
    const store = window.fourSouls.store;
    const s = window.fourSouls.atTable();
    const you = s.lobby.table.you;
    const refs = ['a_dime', 'a_penny', 'bomb'];
    game.view.ordering = refs.map((card, i) => ({ id: 901 + i, card, charged: false }));
    game.view.waiting = { kind: 5, player: you, purpose: 17, count: 3, text: { key: 'ask.put_back' } };
    game.allowed = [{ player: you, kind: 8, objects: [901, 902, 903] }];
    store.setState({
      act: (intent: unknown) => {
        (window as unknown as { sentOrder: unknown }).sentOrder = intent;
      },
    });
  });
  const dialog = olaf.getByRole('dialog', { name: title });
  await expect(dialog).toBeVisible();
  const place = (n: number) => dialog.getByRole('group', { name: tr('order.place', { n }) });
  const left = dialog.getByRole('group', { name: tr('order.not_placed') });
  const putBack = dialog.getByRole('button', { name: tr('order.put_back') });
  await expect(place(1)).toContainText(tr('order.top'));
  await expect(putBack).toBeDisabled();
  // Bomb on top, then A Dime!!; A Penny! is still to place.
  await left.getByRole('button', { name: cardName('bomb') }).click();
  await left.getByRole('button', { name: cardName('a_dime') }).click();
  await expect(place(1).getByRole('button', { name: cardName('bomb') })).toBeVisible();
  await expect(place(2).getByRole('button', { name: cardName('a_dime') })).toBeVisible();
  await shot(olaf, 'order-two-placed');
  // A click on a placed card takes it back; the later ones move up.
  await place(1).getByRole('button', { name: cardName('bomb') }).click();
  await expect(place(1).getByRole('button', { name: cardName('a_dime') })).toBeVisible();
  await expect(left.getByRole('button', { name: cardName('bomb') })).toBeVisible();
  await left.getByRole('button', { name: cardName('bomb') }).click();
  await left.getByRole('button', { name: cardName('a_penny') }).click();
  await expect(left).toHaveCount(0);
  await expect(place(2).getByRole('button', { name: cardName('bomb') })).toBeVisible();
  await expect(place(3).getByRole('button', { name: cardName('a_penny') })).toBeVisible();
  await shot(olaf, 'order-all-placed');
  await putBack.click();
  const sent = await olaf.evaluate(() => (window as unknown as { sentOrder: unknown }).sentOrder);
  expect(sent).toMatchObject({ kind: 8, objects: [901, 903, 902] });
});

test('two "instead" effects: each card says what it gives first (19.17)', async ({ browser }) => {
  const [ugo] = await startGame(browser, ['Ugo', 'Wren'], { url: fast() });
  if (!ugo) {
    throw new Error('no pages');
  }
  // Bum-Bo! and Counterfeit Penny replace a gain of 10¢; the order
  // prompt as the server sends it to the chooser. act is caught.
  const title = tr('prompt.replacement_cents', { n: 10 });
  await feed(ugo, (game) => {
    const store = window.fourSouls.store;
    const s = window.fourSouls.atTable();
    const you = s.lobby.table.you;
    const card = (ref: string) => ({ key: 'ask.card', args: { card: { card: ref } } });
    game.view.waiting = { kind: 4, player: you, purpose: 0, options: [card('counterfeit_penny'), card('bum_bo')], text: { key: 'prompt.replacement_cents', args: { n: 10 } } };
    game.view.options = [
      { object: 901, player: -1, outcome: { actions: [{ kind: 14, player: you, amount: 11, card: 'bum_bo' }] } },
      {
        object: 902,
        player: -1,
        outcome: { actions: [{ kind: 14, player: you, amount: 10, card: 'bum_bo' }], unused: ['counterfeit_penny'] },
      },
    ];
    game.allowed = [
      { player: you, kind: 4, choice: 0 },
      { player: you, kind: 4, choice: 1 },
    ];
    store.setState({
      act: (intent: unknown) => {
        (window as unknown as { sentChoice: unknown }).sentChoice = intent;
      },
    });
  });
  const dialog = ugo.getByRole('dialog', { name: title });
  await expect(dialog).toBeVisible();
  const option = (card: string) => dialog.locator('.choice-option').filter({ has: ugo.getByRole('button', { name: card, exact: true }) });
  await expect(option(cardName('counterfeit_penny')).getByRole('list', { name: tr('choice.result') })).toHaveText(`→ ${tr('choice.outcome.level_up', { card: cardName('bum_bo'), n: 11 })}`);
  await expect(option(cardName('bum_bo')).getByRole('list', { name: tr('choice.result') })).toHaveText(
    `→ ${tr('choice.outcome.level_up', { card: cardName('bum_bo'), n: 10 })}→ ${tr('choice.outcome.unused', { card: cardName('counterfeit_penny') })}`,
  );
  await shot(ugo, 'instead-order');
  await option(cardName('counterfeit_penny')).locator('button').click();
  const sent = await ugo.evaluate(() => (window as unknown as { sentChoice: unknown }).sentChoice);
  expect(sent).toMatchObject({ kind: 4, choice: 0 });
});

// Equality: "instead each player gains that much ¢"; Counterfeit Penny
// is the chooser's. Lucky Toe: "instead loot that much +1"; the Krampus
// rule: "you may instead forego the reward … and put counters on the
// present" (R-KRAMPUS-07). The outcomes are the engine's (its
// outcome_view_test.go files).
test('two "instead" effects: who gains, and both answers of an optional one (37.26)', async ({ browser }) => {
  const [ugo] = await startGame(browser, ['Ugo', 'Wren'], { url: fast() });
  if (!ugo) {
    throw new Error('no pages');
  }
  // ask shows an order prompt as the server sends it to the chooser.
  const ask = (cards: [string, string], outcomes: [object, object]) =>
    feed(
      ugo,
      (game, { cards, outcomes }) => {
        const s = window.fourSouls.atTable();
        const you = s.lobby.table.you;
        const card = (ref: string) => ({ key: 'ask.card', args: { card: { card: ref } } });
        game.view.waiting = { kind: 4, player: you, purpose: 0, options: cards.map(card), text: { key: 'prompt.replacement' } };
        game.view.options = outcomes.map((outcome, i) => ({ object: 901 + i, player: -1, outcome }));
        game.allowed = [0, 1].map((choice) => ({ player: you, kind: 4, choice }));
      },
      { cards, outcomes },
    );
  const dialog = ugo.getByRole('dialog', { name: tr('prompt.replacement') });
  const lines = (card: string) => dialog.locator('.choice-option').filter({ has: ugo.getByRole('button', { name: cardName(card), exact: true }) }).getByRole('list', { name: tr('choice.result') }).getByRole('listitem');
  const you = await ugo.evaluate(() => window.fourSouls.atTable().lobby.table.you);
  const cents = (player: number, amount: number) => ({ kind: 0, player, amount });
  await ask(['counterfeit_penny', 'equality'], [{ actions: [cents(you, 11), cents(1 - you, 11)] }, { actions: [cents(you, 11), cents(1 - you, 10)] }]);
  await expect(lines('equality')).toHaveText([`→ ${tr('choice.outcome.cents', { n: 11 })}`, `→ ${tr('choice.outcome.cents_other', { player: 'Wren', n: 10 })}`]);
  await expect(lines('counterfeit_penny')).toHaveText([`→ ${tr('choice.outcome.cents', { n: 11 })}`, `→ ${tr('choice.outcome.cents_other', { player: 'Wren', n: 11 })}`]);
  await shot(ugo, 'instead-equality');

  const rule = 'how_the_krampus_stole_christmas_norm';
  const put = 'card.how_the_krampus_stole_christmas.put_loot';
  const offer = (n: number) => [{ player: you, take: { key: put, args: { n } } }];
  const declined = { actions: [{ kind: 2, player: you, amount: 2 }] };
  await ask(['lucky_toe', rule], [{ offers: offer(2), declined }, { unused: ['lucky_toe'], offers: offer(1), declined }]);
  const loot = `→ ${tr('choice.outcome.loot', { n: 2 })}`;
  await expect(lines('lucky_toe')).toHaveText([loot, `→ ${tr('choice.outcome.or', { take: tr(put, { n: 2 }) })}`]);
  await expect(lines(rule)).toHaveText([loot, `→ ${tr('choice.outcome.or', { take: tr(put, { n: 1 }) })}`]);
  await shot(ugo, 'instead-optional');
});

test('damage order: each card says the damage then taken (19.286)', async ({ browser }) => {
  const [ugo] = await startGame(browser, ['Ugo', 'Wren'], { url: fast() });
  if (!ugo) {
    throw new Error('no pages');
  }
  // Dry Baby and The Poop's shield both change 2 damage; the order
  // prompt as the server sends it to the player who takes it (R-ABIL-33).
  // Dry Baby first leaves 1, then the shield prevents it: 0. The shield
  // first prevents 1, then Dry Baby has nothing to cut: 1. act is caught.
  const title = tr('prompt.replacement_damage', { n: 2 });
  await feed(ugo, (game) => {
    const store = window.fourSouls.store;
    const s = window.fourSouls.atTable();
    const you = s.lobby.table.you;
    const card = (ref: string) => ({ key: 'ask.card', args: { card: { card: ref } } });
    game.view.waiting = { kind: 4, player: you, purpose: 0, options: [card('dry_baby'), card('the_poop')], text: { key: 'prompt.replacement_damage', args: { n: 2 } } };
    game.view.options = [
      { object: 901, player: -1, outcome: { damage: 0 } },
      { object: 902, player: -1, outcome: { damage: 1 } },
    ];
    game.allowed = [
      { player: you, kind: 4, choice: 0 },
      { player: you, kind: 4, choice: 1 },
    ];
    store.setState({
      act: (intent: unknown) => {
        (window as unknown as { sentChoice: unknown }).sentChoice = intent;
      },
    });
  });
  const dialog = ugo.getByRole('dialog', { name: title });
  await expect(dialog).toBeVisible();
  const option = (card: string) => dialog.locator('.choice-option').filter({ has: ugo.getByRole('button', { name: card, exact: true }) });
  await expect(option(cardName('dry_baby')).getByRole('list', { name: tr('choice.result') })).toHaveText(`→ ${tr('choice.outcome.damage', { n: 0 })}`);
  await expect(option(cardName('the_poop')).getByRole('list', { name: tr('choice.result') })).toHaveText(`→ ${tr('choice.outcome.damage', { n: 1 })}`);
  await shot(ugo, 'damage-order');
  await option(cardName('dry_baby')).locator('button').click();
  const sent = await ugo.evaluate(() => (window as unknown as { sentChoice: unknown }).sentChoice);
  expect(sent).toMatchObject({ kind: 4, choice: 0 });
});

test('trigger order: the title says the first one resolves last (19.19)', async ({ browser }) => {
  const [quill] = await startGame(browser, ['Quill', 'Zinnia'], { url: fast() });
  if (!quill) {
    throw new Error('no pages');
  }
  // Cain's Eye and Golden Horseshoe trigger at the start of the turn;
  // the order prompt as the server sends it to the chooser. act is caught.
  await feed(quill, (game) => {
    const store = window.fourSouls.store;
    const s = window.fourSouls.atTable();
    const you = s.lobby.table.you;
    game.view.waiting = {
      kind: 4,
      player: you,
      purpose: 7,
      options: [
        { key: 'ask.ability', args: { card: { card: 'cains_eye' }, text: 'At the start of your turn, look at the top card of the loot deck. You may put it on the bottom.' } },
        {
          key: 'ask.ability',
          args: { card: { card: 'golden_horseshoe' }, text: 'At the start of your turn, look at the top card of the treasure deck. You may put it on the bottom.' },
        },
      ],
    };
    game.view.options = [{ player: -1 }, { player: -1 }];
    game.allowed = [
      { player: you, kind: 4, choice: 0 },
      { player: you, kind: 4, choice: 1 },
    ];
    store.setState({
      act: (intent: unknown) => {
        (window as unknown as { sentChoice: unknown }).sentChoice = intent;
      },
    });
  });
  const dialog = quill.getByRole('dialog', { name: trRe('choice.title.trigger_order') });
  await shot(quill, 'trigger-order');
  await expect(dialog).toBeVisible();
  const option = (card: string) => dialog.locator('.choice-option').filter({ has: quill.getByRole('button', { name: card, exact: true }) });
  // The engine's words for each (cains_eye.go, golden_horseshoe.go), in
  // the tests' language as the client shows them (29.11).
  await expect(option(cardName('cains_eye'))).toContainText(abilityWords('At the start of your turn, look at the top card of the loot deck. You may put it on the bottom.', 'cains_eye'));
  await expect(option(cardName('golden_horseshoe'))).toContainText(
    abilityWords('At the start of your turn, look at the top card of the treasure deck. You may put it on the bottom.', 'golden_horseshoe'),
  );
  await expect(dialog).not.toContainText('cains_eye');
  await option(cardName('golden_horseshoe')).locator('button').click();
  const sent = await quill.evaluate(() => (window as unknown as { sentChoice: unknown }).sentChoice);
  expect(sent).toMatchObject({ kind: 4, choice: 1 });
});

// recordRolls keeps every dice_rolled the page's updates bring, in
// window.rolls: the values the engine drew.
async function recordRolls(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as Window & {
      rolls: number[];
      finals: number[];
    };
    w.rolls = [];
    w.finals = [];
    w.fourSouls.store.subscribe((s, old) => {
      if (s.game && s.game.step !== old.game?.step) {
        for (const e of s.game.events ?? []) {
          if (e.kind === 'dice_rolled' && e.amount !== undefined) {
            w.rolls.push(e.amount);
          }
          // Every value a roll takes; the last one is the final (15.63).
          if (['dice_rolled', 'roll_changed', 'roll_resolved'].includes(e.kind) && e.amount) {
            w.finals.push(e.amount);
          }
        }
      }
    });
  });
}

async function rolls(page: Page): Promise<number[]> {
  return page.evaluate(() => (window as unknown as { rolls: number[] }).rolls);
}

test('an attack waits for the roller to throw; the die shows the engine\'s value; the last roll stays (15.61, 15.63)', async ({ browser }) => {
  // Animations on: the thrown die is an effect.
  const pages = await startGame(browser, ['Thea', 'Ruan'], { animations: true });
  const active = await activePage(pages, click);
  const other = otherPage(pages, active);
  await until(active, may(Intent.attack));
  await click(active, turnAction(active, 'Attack'));
  // Settle stops before the throw: the attack's target is picked first.
  await untilAttackRoll(pages, click, active);

  // The roller sees the glowing button and the stack says it waits for them.
  const stack = (page: Page) => page.getByRole('complementary', { name: tr('stack.title') });
  await expect(throwButton(active)).toBeEnabled();
  await expect(stack(active).getByLabel(tr('stack.waiting_label'))).toHaveText(tr('banner.throw'));
  await expect(active.locator('.prompt-banner.mine .prompt-title')).toHaveText(trRe('banner.throw'));
  await shot(active, 'throw-button');
  // The others see who throws, and the die shaking in their hand.
  const roller = await nameOf(active);
  const shaking = other.getByRole('region', { name: tr('throw.label') });
  await expect(shaking.locator('.throw-shake .die')).toHaveAttribute('aria-label', tr('throw.dice_of', { player: String(roller) }));
  await expect(shaking).toContainText(tr('throw.throwing', { player: String(roller) }));
  await expect(throwButton(other)).toHaveCount(0);
  await expect(stack(other).getByLabel(tr('stack.waiting_label'))).toHaveText(
    new RegExp(`^${String(roller)}: (${trRe('banner.throw').source}|${trRe('banner.throw_for_other').source})`),
  );
  await expect(other.locator('.prompt-title')).toHaveText(tr('banner.waiting_for', { player: String(roller) }));
  await shot(other, 'throw-others');

  // Space throws. The die that lands shows the engine's value, the same
  // on both screens.
  for (const page of pages) {
    await recordRolls(page);
  }
  await active.keyboard.press(' ');
  const effect = active.getByTestId('effect-dice').locator('.die');
  await expect(effect).toBeVisible();
  const label = await effect.getAttribute('aria-label');
  await expect(active.getByRole('region', { name: tr('throw.label') })).toHaveCount(0);
  await expect(other.getByRole('region', { name: tr('throw.label') })).toHaveCount(0);
  for (const page of pages) {
    await expect.poll(async () => (await rolls(page)).map((v) => tr('dice.rolled', { n: v }))).toEqual([label]);
  }

  // Once the attack is over, the last roll stays as a small die by the
  // stack with its final value (15.63); hover names the roller.
  await untilBack(pages, click, active, await turnNumber(active));
  for (const page of pages) {
    const last = stack(page).getByRole('group', { name: tr('stack.last_roll') });
    const final = await page.evaluate(() => (window as unknown as { finals: number[] }).finals.at(-1));
    await expect(last.locator('.die')).toHaveAttribute('aria-label', tr('dice.rolled', { n: String(final) }));
    await last.hover();
    await expect(last.getByRole('tooltip')).toBeVisible();
    await expect(last.getByRole('tooltip')).toHaveText(
      new RegExp(`^(${trRe('dice.last_roll', { n: String(final) }).source}|${trRe('dice.last_roll_for', { n: String(final) }).source})$`),
    );
  }
  await shot(active, 'last-roll');
});

test("every screen draws a roll with the roller's dice look (15.6)", async ({ browser }) => {
  // Animations on: the thrown die is an effect.
  const pages = await startGame(browser, ['Odile', 'Pavo'], { animations: true });
  const active = await activePage(pages, click);
  const other = otherPage(pages, active);
  // Both said hello with the default look; each seat lists it.
  for (const page of pages) {
    const looks = await page.evaluate(() => {
      const s = window.fourSouls.store.getState();
      return s.game?.seats?.map((x) => x.dice);
    });
    expect(looks).toEqual(['tear', 'tear']);
  }
  // The other player now likes gold dice; the roller's look still wins.
  const images = await giveLooks(active, 'tear');
  await giveLooks(other, 'gold');
  const image = (die: ReturnType<Page['locator']>) => die.locator('img').getAttribute('src');

  await until(active, may(Intent.attack));
  await click(active, turnAction(active, 'Attack'));
  await untilAttackRoll(pages, click, active);
  const shaking = other.getByRole('region', { name: tr('throw.label') }).locator('.throw-shake .die');
  await expect(shaking).toBeVisible();
  expect(await image(shaking)).toBe(images.tear);
  await shot(other, 'dice-roller-look');

  await expect(throwButton(active)).toBeEnabled();
  await active.keyboard.press(' ');
  // A thrown die is a cube; its top face shows the roll (15.69, 15.82).
  const landed = active.getByTestId('effect-dice').locator('.die-top');
  await expect(landed).toBeVisible();
  expect(await image(landed)).toBe(images.tear);
  await untilBack(pages, click, active, await turnNumber(active));
  for (const page of pages) {
    const last = page.getByRole('complementary', { name: tr('stack.title') }).getByRole('group', { name: tr('stack.last_roll') }).locator('.die');
    expect(await image(last)).toBe(images.tear);
  }
});
