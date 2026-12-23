// Table layout (7.5), with real games on the Go server.
import type { Browser, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { expectFits, repeatNames, startGame, statMonsters } from './game';
import { editSave, giveSouls, giveZeroSoul, saveEditContinue, type SoulSave } from './saves';
import { appURL, serverPort } from './server';
import { shot } from './shot';
import { activePage, click, seen } from './turn';
import { abilityWords, anyOf, cardName, tr, trRe, whole } from './locale';

// settled waits until the page has played every update and no new one
// came for a moment: while the start of the game plays, its effects
// still move cards in and out of the player areas (19.28).
async function settled(page: Page): Promise<void> {
  let last = -1;
  await expect
    .poll(
      async () => {
        const s = await seen(page);
        const still = s.ready && s.step === last;
        last = s.ready ? s.step : -1;
        return still;
      },
      { intervals: [300] },
    )
    .toBe(true);
}

// plainBoard bans Eden from tests that check a clear board: Eden's
// starting choice opens over the whole table (15.29, H-11) and covers
// every deck and discard (14.10).
const plainBoard = ['eden'];

// expectDecksClear fails when anything lies over a deck or a discard
// (F-02): their corners and middle must hit the pile itself.
async function expectDecksClear(page: Page): Promise<void> {
  const covered = await page.evaluate(() => {
    const out: string[] = [];
    for (const pile of document.querySelectorAll('[data-zone^="deck-"], [data-zone^="discard-"]')) {
      const r = pile.getBoundingClientRect();
      const points = [
        [r.left + 3, r.top + 3],
        [r.right - 3, r.top + 3],
        [r.left + 3, r.bottom - 3],
        [r.right - 3, r.bottom - 3],
        [(r.left + r.right) / 2, (r.top + r.bottom) / 2],
      ];
      for (const [x = 0, y = 0] of points) {
        const top = document.elementFromPoint(x, y);
        if (!top || !pile.contains(top)) {
          out.push(`${pile.getAttribute('data-zone') ?? ''} under ${top?.className ?? 'nothing'}`);
        }
      }
    }
    return out;
  });
  expect(covered).toEqual([]);
}

// expectOwnArea checks the viewer's place (15.17): the character sits
// under the board's middle with live health and attack on it, coins are
// shown, and every hand card hangs partly past the bottom edge.
async function expectOwnArea(page: Page): Promise<void> {
  const own = page.locator('.player-bottom');
  const character = own.locator('.own-character > .card');
  await expect(character.getByLabel(whole(trRe('badge.hp')))).toBeVisible();
  await expect(character.getByLabel(whole(trRe('badge.atk')))).toBeVisible();
  await expect(own.getByLabel(whole(trRe('table.cents')))).toBeVisible();
  const board = await boardBox(page);
  const card = await character.boundingBox();
  if (!board || !card) {
    throw new Error('no board or character');
  }
  expect(Math.abs(card.x + card.width / 2 - (board.x + board.width / 2))).toBeLessThan(2);
  const height = page.viewportSize()?.height ?? 0;
  const hand = await own.getByRole('group', { name: tr('table.your_hand') }).locator('.hand-card').all();
  expect(hand.length).toBeGreaterThan(0);
  for (const c of hand) {
    const box = await c.boundingBox();
    expect(box?.y ?? height).toBeLessThan(height);
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeGreaterThan(height);
  }
}

// expectOpponents checks every other player's place (15.18): coins
// shown, live health and attack on the character, and the hand as one
// back per card, with its count. At the top, the character sits over
// the board's middle and the hand hangs past the top edge.
async function expectOpponents(page: Page): Promise<void> {
  const others = await page.locator('.player.opponent').all();
  expect(others.length).toBeGreaterThan(0);
  for (const other of others) {
    await expect(other.getByLabel(whole(trRe('table.cents')))).toBeVisible();
    const character = other.locator('.opp-character > .card');
    await expect(character.getByLabel(whole(trRe('badge.hp')))).toBeVisible();
    await expect(character.getByLabel(whole(trRe('badge.atk')))).toBeVisible();
    const hand = other.getByRole('group', { name: whole(trRe('table.hand')) });
    const count = Number((await hand.locator('.pile-count').textContent()) ?? '');
    expect(count).toBeGreaterThan(0);
    await expect(hand.getByRole('img', { name: tr('deck.face_down.loot') })).toHaveCount(Math.min(count, 8));
  }
  const top = page.locator('.player-top');
  if ((await top.count()) === 0) {
    return;
  }
  const board = await boardBox(page);
  const card = await top.locator('.opp-character > .card').boundingBox();
  if (!board || !card) {
    throw new Error('no board or character');
  }
  expect(Math.abs(card.x + card.width / 2 - (board.x + board.width / 2))).toBeLessThan(2);
  for (const back of await top.locator('.hidden-back').all()) {
    expect((await back.boundingBox())?.y ?? 0).toBeLessThan(0);
  }
}

type View = Record<string, unknown>;

// rewriteView changes the page's game updates before the app sees them;
// the real game goes on unchanged.
async function rewriteView(page: Page, change: (view: View) => void): Promise<void> {
  await page.routeWebSocket(new RegExp(`:${String(serverPort())}/`), (ws) => {
    const server = ws.connectToServer();
    server.onMessage((message) => {
      const env = JSON.parse(String(message)) as { type: string; data?: { view?: View } };
      const view = env.data?.view;
      if (env.type === 'update' && view && Array.isArray(view.shop)) {
        change(view);
      }
      ws.send(JSON.stringify(env));
    });
  });
}

// slots makes n slots of the given cards, with ids no real card has.
function slots(cards: string[], n: number, firstId: number): { top: { id: number; card: string; charged: boolean } }[] {
  return Array.from({ length: n }, (_, i) => ({ top: { id: firstId + i, card: cards[i % cards.length] ?? '', charged: true } }));
}

const monsterRefs = ['big_spider', 'black_bony', 'boom_fly', 'clotty', 'cod_worm', 'dinga'];
const treasureRefs = ['baby_haunt', 'belly_button', 'bobs_brain', 'breakfast', 'brimstone', 'bum_bo'];

// startPair starts a two-player game; the second page's updates go
// through change, the first page's do not.
async function startPair(browser: Browser, names: [string, string], change: (view: View) => void): Promise<[Page, Page]> {
  let opened = 0;
  const [plain, changed] = await startGame(browser, names, {
    bans: plainBoard,
    open: (page) => (opened++ === 1 ? rewriteView(page, change) : Promise.resolve()),
  });
  if (!plain || !changed) {
    throw new Error('no pages');
  }
  return [plain, changed];
}

// boardBox is where the board is on screen.
async function boardBox(page: Page) {
  return page.getByRole('region', { name: tr('board.label') }).boundingBox();
}

// slotBoxes are the slots of a row, left to right. A slot, not its card:
// a new card pops in with a scale, which would change its box.
async function slotBoxes(page: Page, row: string) {
  const cards = page.getByRole('group', { name: row }).locator('> *');
  return Promise.all((await cards.all()).map(async (c) => (await c.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 }));
}

test('two players face each other; the table fits 1280x720', async ({ browser }) => {
  const [eve, fay] = await startGame(browser, ['Eve', 'Fay'], { bans: plainBoard });
  if (!eve || !fay) {
    throw new Error('no pages');
  }
  for (const [page, me, other] of [
    [eve, 'Eve', 'Fay'],
    [fay, 'Fay', 'Eve'],
  ] as const) {
    await expect(page.locator('.player-bottom')).toHaveAccessibleName(tr('table.own_name', { player: me }));
    await expect(page.locator('.player-top')).toHaveAccessibleName(other);
    // A card a click can ask about is a button, not an image; count the cards.
    await expect(page.getByRole('group', { name: tr('table.your_hand') }).locator('.card')).not.toHaveCount(0);
    await expect(page.getByRole('group', { name: whole(trRe('deck.loot')) })).toBeVisible();
    await expect(page.getByRole('group', { name: tr('board.shop') }).getByRole('img')).not.toHaveCount(0);
    await expect(page.getByRole('group', { name: tr('board.monsters') }).getByRole('img')).not.toHaveCount(0);
    await settled(page);
    await expectFits(page);
    await expectDecksClear(page);
    await expectOwnArea(page);
    await expectOpponents(page);
  }
  await shot(eve, 'table-2p');
});

test('coins show the coin image, or a drawn coin without it (15.38)', async ({ browser }) => {
  // Coy gets a coin image; Dot's fails to load, as without the images.
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><circle cx="4" cy="4" r="4" fill="#d90"/></svg>';
  let opened = 0;
  const [coy, dot] = await startGame(browser, ['Coy', 'Dot'], {
    open: (page) => {
      const served = opened++ === 0;
      return page.route('**/cardimg/assets/icons/coin.webp', (route) =>
        served ? route.fulfill({ body: svg, contentType: 'image/svg+xml' }) : route.abort(),
      );
    },
  });
  if (!coy || !dot) {
    throw new Error('no pages');
  }
  // Own coins and the opponent's (15.18) use the same icon.
  for (const coins of await coy.getByLabel(whole(trRe('table.cents'))).all()) {
    const image = coins.locator('img.coin');
    await expect(image).toHaveAttribute('src', '/cardimg/assets/icons/coin.webp');
    await expect(image).toBeVisible();
    await expect(coins).not.toContainText('¢');
  }
  for (const coins of await dot.getByLabel(whole(trRe('table.cents'))).all()) {
    await expect(coins.locator('.coin')).toHaveText('¢');
  }
});

test('the Attack icon shows the sword image, or a drawn sword without it (15.24)', async ({ browser }) => {
  // Sid gets a sword image; Uli's fails to load, as without the images.
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#555"/></svg>';
  let opened = 0;
  const [sid, uli] = await startGame(browser, ['Sid', 'Uli'], {
    open: (page) => {
      const served = opened++ === 0;
      return page.route('**/cardimg/assets/icons/sword.webp', (route) =>
        served ? route.fulfill({ body: svg, contentType: 'image/svg+xml' }) : route.abort(),
      );
    },
  });
  if (!sid || !uli) {
    throw new Error('no pages');
  }
  const attack = (page: Page) => page.getByRole('toolbar', { name: tr('turn.actions') }).getByRole('button', { name: tr('turn.attack') });
  const image = attack(sid).locator('img');
  await expect(image).toHaveAttribute('src', '/cardimg/assets/icons/sword.webp');
  await expect(image).toBeVisible();
  await expect(attack(uli).locator('img')).toHaveCount(0);
  await expect(attack(uli).locator('svg')).toBeVisible();
});

test('four players sit left, top and right in turn order', async ({ browser }) => {
  // Four players, and a host whose socket the bans go through: the
  // start alone can pass 30 s on a busy run (19.28).
  test.slow();
  const pages = await startGame(browser, ['Gus', 'Hal', 'Ivy', 'Jo'], { bans: plainBoard });
  const hal = pages[1];
  if (!hal) {
    throw new Error('no pages');
  }
  await expect(hal.locator('.player-bottom')).toHaveAccessibleName(tr('table.own_name', { player: 'Hal' }));
  await expect(hal.locator('.player-left')).toHaveAccessibleName('Ivy');
  await expect(hal.locator('.player-top')).toHaveAccessibleName('Jo');
  await expect(hal.locator('.player-right')).toHaveAccessibleName('Gus');
  for (const page of pages) {
    await settled(page);
    await expectFits(page);
    await expectDecksClear(page);
    await expectOwnArea(page);
    await expectOpponents(page);
  }
  await shot(hal, 'table-4p');
});

test('three players sit left and right; nothing covers the decks', async ({ browser }) => {
  const pages = await startGame(browser, ['Kip', 'Lea', 'Max'], { bans: plainBoard });
  const kip = pages[0];
  if (!kip) {
    throw new Error('no pages');
  }
  await expect(kip.locator('.player-left')).toHaveAccessibleName('Lea');
  await expect(kip.locator('.player-right')).toHaveAccessibleName('Max');
  for (const page of pages) {
    await settled(page);
    await expectFits(page);
    await expectDecksClear(page);
    await expectOpponents(page);
  }
  await shot(kip, 'table-3p');
});

test('the board keeps its size when shop slots empty (V-23)', async ({ browser }) => {
  const [ned, ola] = await startPair(browser, ['Ned', 'Ola'], (view) => {
    const shop = view.shop as unknown[];
    view.shop = [{}, ...shop.slice(1), {}, {}, {}];
    view.monsters = [];
    view.bonus_souls = [];
  });
  await expect(ola.getByRole('group', { name: tr('board.shop') }).locator('.pile-empty')).toHaveCount(4);
  await expect(ola.getByRole('group', { name: tr('board.monsters') }).getByRole('img')).toHaveCount(0);
  await expect(ned.getByRole('group', { name: tr('board.shop') }).locator('.pile-empty')).toHaveCount(0);
  expect(await boardBox(ola)).toEqual(await boardBox(ned));
  await expectDecksClear(ola);
  await shot(ola, 'table-empty-slots');
});

// Some cards add monster or shop slots. Up to four slots show at full
// size; more share the row. The board never changes (V-23).
for (const [n, names] of [
  [3, ['Pam', 'Quy']],
  [4, ['Rex', 'Sol']],
  [6, ['Tom', 'Uma']],
] as const) {
  test(`${String(n)} monster and shop slots fit the same board`, async ({ browser }) => {
    const [plain, many] = await startPair(browser, [...names], (view) => {
      view.monsters = slots(monsterRefs, n, 900000);
      view.shop = slots(treasureRefs, n, 900100);
    });
    for (const row of [tr('board.monsters'), tr('board.shop')]) {
      await expect(many.getByRole('group', { name: row }).locator('.card')).toHaveCount(n);
    }
    const board = await boardBox(plain);
    expect(await boardBox(many)).toEqual(board);
    const full = (await slotBoxes(plain, tr('board.shop')))[0]?.width ?? 0;
    expect(full).toBeGreaterThan(0);
    for (const row of [tr('board.monsters'), tr('board.shop')]) {
      const area = await many.getByRole('group', { name: row }).boundingBox();
      const boxes = await slotBoxes(many, row);
      for (const [i, r] of boxes.entries()) {
        // Full size up to four slots; smaller, never overlapping, past that.
        if (n <= 4) {
          expect(r.width).toBeCloseTo(full, 0);
        } else {
          expect(r.width).toBeLessThan(full);
        }
        // Half a pixel either side for sub-pixel rounding (WebKit).
        expect(r.x).toBeGreaterThanOrEqual((area?.x ?? 0) - 0.5);
        expect(r.x + r.width).toBeLessThanOrEqual((area?.x ?? 0) + (area?.width ?? 0) + 0.5);
        const next = boxes[i + 1];
        if (next) {
          expect(next.x).toBeGreaterThanOrEqual(r.x + r.width);
        }
      }
    }
    await expectDecksClear(many);
    await expectFits(many);
    await shot(many, `table-slots-${String(n)}`);
  });
}

test('counters and changed monster stats show on the card, not in its zoom (15.23)', async ({ browser }) => {
  // Delirium or Stoney dealt into a slot would change the other monster
  // (14.10); Eden's starting choice would cover the monsters it hovers.
  const [page] = await startGame(browser, ['Flo', 'Hux'], { bans: [...statMonsters, ...plainBoard] });
  if (!page) {
    throw new Error('no pages');
  }
  const monster = page.getByRole('group', { name: tr('board.monsters') }).locator('.card').first();
  // The server sends each monster's stats; an untouched one shows the print only.
  await expect(monster).toBeVisible();
  await expect(monster.locator('.card-badge')).toHaveCount(0);

  // The first monster takes 1 damage and gets 2 counters; the second
  // gets +1 attack and is easier to hit, as the server would send it.
  // Only the screen changes; nobody acts on it.
  const hp = await page.evaluate(() => {
    interface Card {
      damage?: number;
      counters?: { count: number }[];
      stats?: { hp: number; dc: number; atk: number; printed_hp: number; printed_dc: number; printed_atk: number };
    }
    interface S {
      game: { step: number; view: { monsters: { top?: Card }[] } } | null;
    }
    const { store } = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: Partial<S>) => void } } })
      .fourSouls;
    const game = store.getState().game;
    const top = game?.view.monsters[0]?.top;
    const next = game?.view.monsters[1]?.top;
    if (!game || !top?.stats || !next?.stats) {
      throw new Error('no monster stats');
    }
    const hit: Card = { ...top, damage: 1, counters: [{ count: 2 }], stats: { ...top.stats, hp: top.stats.printed_hp - 1 } };
    const { printed_dc: dc, printed_atk: atk } = next.stats;
    const boosted: Card = { ...next, stats: { ...next.stats, dc: dc > 1 ? dc - 1 : dc + 1, atk: atk + 1 } };
    const monsters = game.view.monsters.map((s, i) => (i === 0 ? { ...s, top: hit } : i === 1 ? { ...s, top: boosted } : s));
    store.setState({ game: { ...game, view: { ...game.view, monsters } } });
    return top.stats.printed_hp - 1;
  });

  // The new health replaces the damage mark; dice and attack are as printed (C-03).
  await expect(monster.getByLabel(tr('badge.hp', { n: hp }))).toBeVisible();
  await expect(monster.getByLabel(tr('badge.damage', { n: 1 }))).toHaveCount(0);
  await expect(monster.getByLabel(whole(anyOf(trRe('badge.dc'), trRe('badge.atk'))))).toHaveCount(0);
  await expect(monster.getByLabel(tr('badge.counters', { n: 2 }))).toBeVisible();
  const second = page.getByRole('group', { name: tr('board.monsters') }).locator('.card').nth(1);
  await expect(second.getByLabel(whole(trRe('badge.dc')))).toBeVisible();
  await expect(second.getByLabel(whole(trRe('badge.atk')))).toBeVisible();
  await expect(second.getByLabel(whole(trRe('badge.hp')))).toHaveCount(0);
  await shot(page, 'monster-stats');

  // The zoom shows no badges, so none of its words hide (owner, 15.23).
  await monster.hover();
  const zoom = page.getByTestId('card-zoom').locator('.card.size-zoom');
  await expect(zoom).toBeVisible();
  await expect(zoom.locator('.card-badge')).toHaveCount(0);
  await shot(page, 'monster-stats-zoom');
});

test('a gold counter is its own badge, in gold (18.15)', async ({ browser }) => {
  const [page] = await startGame(browser, ['Flo', 'Hux'], { bans: [...statMonsters, ...plainBoard] });
  if (!page) {
    throw new Error('no pages');
  }
  const monster = page.getByRole('group', { name: tr('board.monsters') }).locator('.card').first();
  await expect(monster).toBeVisible();

  // Two kinds on one card: general (green) and gold. Only the screen changes.
  await page.evaluate(() => {
    interface S {
      game: { view: { monsters: { top?: { counters?: { name?: string; count: number }[] } }[] } } | null;
    }
    const { store } = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: Partial<S>) => void } } })
      .fourSouls;
    const game = store.getState().game;
    const top = game?.view.monsters[0]?.top;
    if (!game || !top) {
      throw new Error('no monster');
    }
    const marked = { ...top, counters: [{ count: 2 }, { name: 'gold', count: 1 }] };
    const monsters = game.view.monsters.map((s, i) => (i === 0 ? { ...s, top: marked } : s));
    store.setState({ game: { ...game, view: { ...game.view, monsters } } });
  });

  const general = monster.getByLabel(tr('badge.counters', { n: 2 }));
  const gold = monster.getByLabel(tr('badge.counters_named', { n: 1, name: 'gold' }));
  await expect(general).toBeVisible();
  await expect(gold).toBeVisible();
  expect(await general.evaluate((el) => el.style.getPropertyValue('--fill'))).toBe('#5cb83a');
  expect(await gold.evaluate((el) => el.style.getPropertyValue('--fill'))).toBe('#e0b43a');
  await shot(page, 'counter-kinds');

  // The zoom names each kind under the card, bottom right (owner, 18.15).
  await monster.hover();
  const list = page.getByTestId('card-zoom').locator('.card-zoom-counters');
  await expect(list).toContainText(tr('badge.counters', { n: 2 }));
  await expect(list).toContainText(tr('badge.counters_named', { n: 1, name: 'gold' }));
  await shot(page, 'counter-kinds-zoom');
});

test('a bonus soul shows its counters (19.29)', async ({ browser }) => {
  const [page] = await startGame(browser, ['Rua', 'Vik'], { bans: plainBoard });
  if (!page) {
    throw new Error('no pages');
  }
  const soul = page.getByRole('group', { name: tr('board.bonus_souls') }).locator('.card').first();
  await expect(soul).toBeVisible();
  await expect(soul.locator('.card-badge')).toHaveCount(0);

  // Two players died: the first bonus soul gets 2 counters, as the
  // server would send it (Soul of Wrath). Only the screen changes.
  await page.evaluate(() => {
    interface Card {
      counters?: { count: number }[];
    }
    interface S {
      game: { step: number; view: { bonus_souls?: Card[] } } | null;
    }
    const { store } = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: Partial<S>) => void } } })
      .fourSouls;
    const game = store.getState().game;
    const souls = game?.view.bonus_souls;
    if (!game || !souls?.length) {
      throw new Error('no bonus souls');
    }
    const bonus_souls = souls.map((c, i) => (i === 0 ? { ...c, counters: [{ count: 2 }] } : c));
    store.setState({ game: { ...game, view: { ...game.view, bonus_souls } } });
  });
  await shot(page, 'bonus-soul-counters');
  await expect(soul.getByLabel(tr('badge.counters', { n: 2 }))).toBeVisible();
});

test('a card that keeps a die number shows it as a die, not in its zoom (15.67)', async ({ browser }) => {
  const [page] = await startGame(browser, ['Ash', 'Bix'], { bans: plainBoard });
  if (!page) {
    throw new Error('no pages');
  }
  // The viewer gets Crystal Ball with a guessed 4 and a card with two
  // chosen numbers, as the server would send them. Red Candle keeps two
  // after a recharge, but its set is not in this game, so Mystery Sack
  // stands in. Only the screen changes; nobody acts on it.
  await page.evaluate(() => {
    interface Card {
      id: number;
      card: string;
      role?: number;
      charged: boolean;
      dice?: number[];
    }
    interface S {
      game: { step: number; view: { players: { id: number; in_play: Card[] | null }[] } } | null;
    }
    const { store } = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: Partial<S>) => void } } })
      .fourSouls;
    const { game } = store.getState();
    if (!game) {
      throw new Error('no game');
    }
    const kept: Card[] = [
      { id: 9201, card: 'crystal_ball', role: 2, charged: true, dice: [4] },
      { id: 9202, card: 'mystery_sack', role: 2, charged: true, dice: [2, 5] },
    ];
    const you = Number(document.querySelector('.player-bottom')?.getAttribute('data-zone')?.replace('player-', ''));
    const players = game.view.players.map((p) => (p.id === you ? { ...p, in_play: [...(p.in_play ?? []), ...kept] } : p));
    store.setState({ game: { ...game, view: { ...game.view, players } } });
  });
  const items = page.getByRole('group', { name: tr('table.your_items') });
  const ball = items.locator('[data-zone="obj-9201"]');
  const two = items.locator('[data-zone="obj-9202"]');
  await expect(ball.getByLabel(tr('badge.kept_die', { n: 4 }))).toBeVisible();
  await expect(two.getByLabel(tr('badge.kept_die', { n: 2 }))).toBeVisible();
  await expect(two.getByLabel(tr('badge.kept_die', { n: 5 }))).toBeVisible();
  await expect(ball.getByLabel(trRe('badge.counters'))).toHaveCount(0);
  await expect(ball).toHaveCSS('opacity', '1'); // it has popped in
  await shot(page, 'kept-dice');

  // The zoom shows no badges, as for the others (owner, 15.23).
  await ball.hover();
  const zoom = page.getByTestId('card-zoom').locator('.card.size-zoom');
  await expect(zoom).toBeVisible();
  await expect(zoom.locator('.card-die')).toHaveCount(0);
  await shot(page, 'kept-dice-zoom');
});

test('a card with many abilities opens a dialog that uses the picked line (15.24)', async ({ browser }) => {
  const [page] = await startGame(browser, ['Lux', 'Ivy']);
  if (!page) {
    throw new Error('no pages');
  }
  // The viewer gets The Bone with 3 counters: its first three lines are
  // usable, the last needs 5 counters. Its lines come from the server
  // (C-05); a recorder stands in for sending.
  await page.evaluate(() => {
    interface Intent {
      player: number;
      kind: number;
      objects?: number[];
      choice?: number;
    }
    interface S {
      game: { step: number; view: { players: { in_play: unknown[] | null }[] }; allowed: Intent[] | null } | null;
      lobby: { table: { you: number } | null };
      select: (id: number | null) => void;
    }
    const w = window as unknown as {
      fourSouls: { store: { getState: () => S; setState: (s: object) => void } };
      picked?: Intent;
    };
    const { store } = w.fourSouls;
    const { game, lobby, select } = store.getState();
    const you = lobby.table?.you ?? 0;
    if (!game) {
      throw new Error('no game');
    }
    const bone = {
      id: 9001,
      card: 'the_bone',
      role: 2,
      charged: true,
      counters: [{ count: 3 }],
      abilities: [
        '↷: Put a counter on this.',
        'Remove 1 counter from this: Add +1 to a dice roll.',
        'Remove 2 counters from this: Deal 1 damage to a monster or player.',
        'Remove 5 counters from this: This becomes a soul and loses all abilities.',
      ],
    };
    const players = game.view.players.map((p, i) => (i === you ? { ...p, in_play: [...(p.in_play ?? []), bone] } : p));
    const allowed = [0, 1, 2].map((choice) => ({ player: you, kind: 7, objects: [9001], choice }));
    store.setState({
      game: { ...game, view: { ...game.view, players }, allowed },
      act: (intent: Intent) => {
        w.picked = intent;
        select(null);
      },
    });
  });

  // By its object: The Forgotten starts with a Bone of its own (19.112).
  await page.getByRole('group', { name: tr('table.your_items') }).locator('[data-zone="obj-9001"]').click();
  const dialog = page.getByRole('dialog', { name: tr('actions.use_card', { card: cardName('the_bone') }) });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.card.size-zoom')).toBeVisible();
  // The Bone's last ability (the_bone.go), as the client shows it (29.11).
  const last = dialog.getByRole('button', { name: abilityWords('Remove 5 counters from this: This becomes a soul and loses all abilities.', 'the_bone') });
  await expect(last).toBeDisabled();
  await shot(page, 'ability-dialog');

  // Esc closes it as Cancel does, nothing picked (19.252).
  const bone = page.getByRole('group', { name: tr('table.your_items') }).locator('[data-zone="obj-9001"]');
  const picked = () => page.evaluate(() => (window as unknown as { picked?: { objects?: number[]; choice?: number } }).picked);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  expect(await picked()).toBeUndefined();
  await bone.click();
  await expect(dialog).toBeVisible();

  // The Bone's third ability (the_bone.go), as the client shows it (29.11).
  await dialog.getByRole('button', { name: abilityWords('Remove 2 counters from this: Deal 1 damage to a monster or player.', 'the_bone') }).click();
  await expect(dialog).toBeHidden();
  expect(await picked()).toMatchObject({ kind: 7, objects: [9001], choice: 2 });

  // With one line left to use, the card opens the small action menu;
  // Esc closes it too, nothing picked (19.252).
  await page.evaluate(() => {
    const w = window as unknown as {
      fourSouls: { store: { getState: () => { game: { allowed: unknown[] } }; setState: (s: object) => void } };
      picked?: unknown;
    };
    const { store } = w.fourSouls;
    const { game } = store.getState();
    w.picked = undefined;
    store.setState({ game: { ...game, allowed: game.allowed.slice(0, 1) } });
  });
  await bone.click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  expect(await picked()).toBeUndefined();
});

test('souls show as crystals left of the character; a gained soul fills one more (15.39)', async ({ browser }) => {
  const [page] = await startGame(browser, ['Rho', 'Tau']);
  if (!page) {
    throw new Error('no pages');
  }
  const own = page.locator('.player-bottom');
  const other = page.locator('.player-top');
  // A slot per soul the game needs; none filled at the start (V-30).
  for (const area of [own, other]) {
    await expect(area.getByRole('group', { name: tr('table.souls', { souls: 0, n: 4 }) })).toBeVisible();
    await expect(area.locator('.soul-slot')).toHaveCount(4);
    await expect(area.locator('.soul-slot.filled')).toHaveCount(0);
  }

  // setSouls gives each player souls, as the server would send them.
  // Only the screen changes; nobody acts on it.
  const setSouls = (souls: number[]) =>
    page.evaluate((next) => {
      interface S {
        game: { step: number; view: { players: { souls: number }[] } } | null;
      }
      const { store } = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: Partial<S>) => void } } })
        .fourSouls;
      const game = store.getState().game;
      if (!game) {
        throw new Error('no game');
      }
      const players = game.view.players.map((p, i) => ({ ...p, souls: next[i] ?? p.souls }));
      store.setState({ game: { ...game, view: { ...game.view, players } } });
    }, souls);
  const you = (await own.getAttribute('data-zone')) === 'player-0' ? 0 : 1;
  const souls = (mine: number, theirs: number) => (you === 0 ? [mine, theirs] : [theirs, mine]);

  await setSouls(souls(1, 2));
  await expect(own.locator('.soul-slot.filled')).toHaveCount(1);
  await expect(other.locator('.soul-slot.filled')).toHaveCount(2);
  // A gained soul fills one more slot; the row keeps its four.
  await setSouls(souls(2, 2));
  await expect(own.getByRole('group', { name: tr('table.souls', { souls: 2, n: 4 }) })).toBeVisible();
  await expect(own.locator('.soul-slot.filled')).toHaveCount(2);
  await expect(own.locator('.soul-slot')).toHaveCount(4);

  // The row sits left of the character (V-31); opponents get it smaller.
  for (const area of [own, other]) {
    const row = await area.locator('.souls').boundingBox();
    const card = await area.locator('.own-character .card, .opp-character .card').first().boundingBox();
    expect(row && card && row.x + row.width <= card.x).toBe(true);
  }
  const big = await own.locator('.soul-slot').first().boundingBox();
  const small = await other.locator('.soul-slot').first().boundingBox();
  expect(small?.width ?? 0).toBeLessThan(big?.width ?? 0);
  await shot(page, 'souls');
});

test('soul cards hide behind the crystals; hovering one zooms its card (15.56)', async ({ browser }) => {
  // Eden's starting choice opens over the own area and hides the
  // crystals the test hovers (19.21).
  const [page] = await startGame(browser, ['Sigrid', 'Soren'], { bans: ['eden'] });
  if (!page) {
    throw new Error('no pages');
  }
  const own = page.locator('.player-bottom');
  // Give the viewer two soul cards, as the server would send them: Mom
  // is worth two souls, Soul of Greed (a bonus soul) one. Only the
  // screen changes; nobody acts on it.
  await page.evaluate(() => {
    interface Card {
      id: number;
      card: string;
      role?: number;
      charged: boolean;
      souls?: number;
    }
    interface S {
      game: { step: number; view: { players: { id: number; souls: number; in_play: Card[] | null }[] } } | null;
    }
    const { store } = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: Partial<S>) => void } } })
      .fourSouls;
    const { game } = store.getState();
    if (!game) {
      throw new Error('no game');
    }
    const souls: Card[] = [
      { id: 9101, card: 'mom', role: 5, charged: false, souls: 2 },
      { id: 9102, card: 'soul_of_greed', role: 5, charged: false, souls: 1 },
    ];
    const you = Number(document.querySelector('.player-bottom')?.getAttribute('data-zone')?.replace('player-', ''));
    const players = game.view.players.map((p) =>
      p.id === you ? { ...p, souls: p.souls + 3, in_play: [...(p.in_play ?? []), ...souls] } : p,
    );
    store.setState({ game: { ...game, view: { ...game.view, players } } });
  });
  await expect(own.locator('.soul-slot.filled')).toHaveCount(3);
  await shot(page, 'soul-crystals');

  // No soul card in the items row (V-43).
  const items = own.getByRole('group', { name: tr('table.your_items') });
  await expect(items.getByRole('img', { name: cardName('mom') })).toHaveCount(0);
  await expect(items.getByRole('img', { name: cardName('soul_of_greed') })).toHaveCount(0);

  // Mom fills two crystals, Soul of Greed the third.
  const crystals = own.locator('.soul-slot.filled');
  await expect(crystals.nth(0)).toHaveAttribute('data-zone', 'obj-9101');
  await expect(crystals.nth(1)).toHaveAttribute('data-zone', 'obj-9101');
  await expect(crystals.nth(2)).toHaveAttribute('data-zone', 'obj-9102');

  // Hovering a crystal zooms its card beside it.
  const zoom = page.getByTestId('card-zoom').locator('.card.size-zoom');
  // Ready was clicked where the crystals now stand: move off first, so
  // the hover enters the crystal.
  await page.mouse.move(0, 0);
  await crystals.nth(1).hover();
  await expect(zoom).toHaveAttribute('aria-label', cardName('mom'));
  await shot(page, 'soul-zoom');
  await crystals.nth(2).hover();
  await expect(zoom).toHaveAttribute('aria-label', cardName('soul_of_greed'));
  // An empty crystal zooms nothing.
  await own.locator('.soul-slot:not(.filled)').first().hover();
  await expect(zoom).toBeHidden();

  // An effect that aims at a soul picks it by its crystal: the other
  // player gains Pin, and a target prompt names it, as the server sends
  // it to the chooser. act is caught. (The choice dialog stands over
  // the own area, so the other player's soul is the one clicked.)
  await page.evaluate(() => {
    interface Player {
      id: number;
      souls: number;
      in_play: unknown[] | null;
    }
    interface S {
      game: { step: number; view: { players: Player[] } & Record<string, unknown>; allowed: unknown[] };
      lobby: { table: { you: number } };
      receive: (env: unknown) => void;
    }
    const store = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: object) => void } } }).fourSouls.store;
    const s = store.getState();
    const game = structuredClone(s.game);
    const you = s.lobby.table.you;
    game.view.players = game.view.players.map((p) =>
      p.id === you
        ? p
        : { ...p, souls: p.souls + 1, in_play: [...(p.in_play ?? []), { id: 9103, card: 'pin', role: 5, charged: false, souls: 1 }] },
    );
    const card = (ref: string) => ({ key: 'ask.card', args: { card: { card: ref } } });
    game.view.waiting = { kind: 4, player: you, purpose: 6, options: [card('mom'), card('pin')] };
    game.view.options = [
      { object: 9101, player: -1 },
      { object: 9103, player: -1 },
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
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [] } });
  });
  const pin = page.locator('.player-top .soul-slot.filled');
  await expect(pin).toHaveAttribute('data-zone', 'obj-9103');
  await expect(pin).toHaveClass(/hl-pick/);
  await expect(page.getByRole('dialog', { name: tr('choice.title.target') })).toBeVisible();
  await shot(page, 'soul-pick');
  // The choice covers the table; the player views the board to pick
  // there (15.29, F-20).
  await page.getByRole('button', { name: tr('choice.view_board') }).click();
  await pin.click();
  const sent = await page.evaluate(() => (window as unknown as { sentChoice: unknown }).sentChoice);
  expect(sent).toMatchObject({ kind: 4, choice: 1 });
});

test('a soul worth 0 is one more crystal, grey and empty; it never counts (19.269)', async ({ browser }) => {
  test.setTimeout(150_000);
  const names = repeatNames(['Zia', 'Zane']);
  // Eden's starting choice opens over the own area and hides the
  // crystals the test hovers (19.21).
  const pages = await startGame(browser, names, { bans: ['eden'] });
  await activePage(pages, click);
  // The active player holds 3 one-soul bosses and Pooter as a soul: a
  // basic monster without a soul icon, worth 0 (R-CARD-18, 19.256), as
  // Placebo that copied Pandora's Box. The engine sends it as it is.
  let zero = -1;
  await saveEditContinue(pages, names.join(', '), (game) => {
    editSave(game, (save) => {
      giveSouls(save as unknown as SoulSave, 3);
      zero = giveZeroSoul(save as unknown as SoulSave);
    });
  });
  const active = await activePage(pages, click);
  const zone = `obj-${String(zero)}`;
  for (const page of pages) {
    const area = page.locator('.player').filter({ has: page.locator(`.soul-slot[data-zone="${zone}"]`) });
    // Owner decision 19.269: one more crystal, grey and empty; the
    // count stays 3 of 4 (it never counts toward the win).
    await expect(area.getByRole('group', { name: tr('table.souls', { souls: 3, n: 4 }) })).toBeVisible();
    await expect(area.locator('.soul-slot')).toHaveCount(5);
    await expect(area.locator('.soul-slot.filled')).toHaveCount(3);
    const grey = area.locator('.soul-slot.zero');
    await expect(grey).toHaveCount(1);
    await expect(grey).toHaveAttribute('data-zone', zone);
    await expect(grey).not.toHaveClass(/filled/);
    await expectFits(page);
  }
  await active.mouse.move(1, 1);
  await shot(active, 'soul-zero');
  // It zooms its card like any soul crystal (V-43).
  const own = active.locator('.player-bottom');
  await own.locator('.soul-slot.zero').hover();
  await expect(active.getByTestId('card-zoom').locator('.card.size-zoom')).toHaveAttribute('aria-label', cardName('pooter'));
  await active.mouse.move(1, 1);

  // With 4 filled crystals the row still fits: a fourth soul, as the
  // server would send it at the end of a game. Only the screen changes.
  await active.evaluate(() => {
    interface S {
      game: { step: number; view: { players: { id: number; souls: number; in_play: unknown[] | null }[] } } | null;
    }
    const { store } = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: Partial<S>) => void } } })
      .fourSouls;
    const { game } = store.getState();
    if (!game) {
      throw new Error('no game');
    }
    const you = Number(document.querySelector('.player-bottom')?.getAttribute('data-zone')?.replace('player-', ''));
    const players = game.view.players.map((p) =>
      p.id === you ? { ...p, souls: p.souls + 1, in_play: [...(p.in_play ?? []), { id: 9201, card: 'soul_of_greed', role: 5, charged: false, souls: 1 }] } : p,
    );
    store.setState({ game: { ...game, view: { ...game.view, players } } });
  });
  await expect(own.locator('.soul-slot.filled')).toHaveCount(4);
  await expect(own.locator('.soul-slot')).toHaveCount(5);
  const row = await own.locator('.souls').boundingBox();
  const box = await own.boundingBox();
  expect(row && box && row.y >= box.y && row.y + row.height <= box.y + box.height).toBe(true);
  await expectFits(active);
  await shot(active, 'soul-zero-four');

  // It can be picked as any soul: a target prompt names it, as the
  // server sends it to the chooser ("destroy a soul" may pick it). act
  // is caught.
  await active.evaluate((id) => {
    interface S {
      game: { step: number; view: Record<string, unknown>; allowed: unknown[] };
      lobby: { table: { you: number } };
      receive: (env: unknown) => void;
    }
    const store = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: object) => void } } }).fourSouls.store;
    const s = store.getState();
    const game = structuredClone(s.game);
    const you = s.lobby.table.you;
    game.view.waiting = { kind: 4, player: you, purpose: 6, options: [{ key: 'ask.card', args: { card: { card: 'pooter' } } }] };
    game.view.options = [{ object: id, player: -1 }];
    game.allowed = [{ player: you, kind: 4, choice: 0 }];
    store.setState({
      act: (intent: unknown) => {
        (window as unknown as { sentChoice: unknown }).sentChoice = intent;
      },
    });
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [] } });
  }, zero);
  const grey = own.locator('.soul-slot.zero');
  await expect(grey).toHaveClass(/hl-pick/);
  await active.getByRole('button', { name: tr('choice.view_board') }).click();
  await grey.click();
  const sent = await active.evaluate(() => (window as unknown as { sentChoice: unknown }).sentChoice);
  expect(sent).toMatchObject({ kind: 4, choice: 0 });
});

test('curses sit at the far left of the player, apart from the items (15.55)', async ({ browser }) => {
  const pages = await startGame(browser, ['Cora', 'Dmitri', 'Elsa', 'Fynn']);
  const page = pages[1];
  if (!page) {
    throw new Error('no pages');
  }
  const sizes = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.player, .board')].map((el) => {
        const r = el.getBoundingClientRect();
        return [r.width, r.height];
      }),
    );
  const before = await sizes();
  // Every player gains a curse, the viewer two, as the server would
  // send them. Only the screen changes; nobody acts on it.
  await page.evaluate(() => {
    interface Card {
      id: number;
      card: string;
      role?: number;
      charged: boolean;
    }
    interface S {
      game: { step: number; view: { players: { id: number; in_play: Card[] | null }[] } } | null;
    }
    const { store } = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: Partial<S>) => void } } })
      .fourSouls;
    const { game } = store.getState();
    if (!game) {
      throw new Error('no game');
    }
    const curses = ['curse_of_amnesia', 'curse_of_greed', 'curse_of_loss', 'curse_of_pain'];
    const you = Number(document.querySelector('.player-bottom')?.getAttribute('data-zone')?.replace('player-', ''));
    const players = game.view.players.map((p, i) => {
      const own: Card[] = [{ id: 9201 + i, card: curses[i] ?? 'curse_of_pain', role: 6, charged: false }];
      if (p.id === you) {
        own.push({ id: 9211, card: 'curse_of_the_blind', role: 6, charged: false });
      }
      return { ...p, in_play: [...(p.in_play ?? []), ...own] };
    });
    store.setState({ game: { ...game, view: { ...game.view, players } } });
  });
  // The new cards pop in (card-pop) before the shot.
  await page.waitForTimeout(400);
  await shot(page, 'curses-4p');

  for (const position of ['bottom', 'left', 'top', 'right']) {
    const area = page.locator(`.player-${position}`);
    const curses = area.locator('.curses');
    const cards = curses.locator('.card');
    await expect(cards).toHaveCount(position === 'bottom' ? 2 : 1);
    // None of the given curses in the items row: by their objects, as
    // an item may be named "Curse of the Tower" (19.133).
    await expect(area.locator('[role="group"][aria-label$="items"] .card:is([data-zone^="obj-920"], [data-zone="obj-9211"])')).toHaveCount(0);
    // The curses stand left of the character, and of the soul crystals
    // too, at the far left of the area.
    const character = await area.locator('.player-cards:has(.souls)').boundingBox();
    const souls = await area.locator('.souls').boundingBox();
    const group = await curses.boundingBox();
    if (!character || !souls || !group) {
      throw new Error(`no character or curses at the ${position}`);
    }
    if (position === 'bottom' || position === 'top') {
      expect(group.x + group.width).toBeLessThan(souls.x);
      const own = await area.boundingBox();
      expect(group.x - (own?.x ?? 0)).toBeLessThan(20);
    } else {
      // A side column has no room beside the character: the curses get
      // their own row above it, at its left.
      expect(group.y + group.height).toBeLessThanOrEqual(character.y + 1);
      expect(group.x).toBeLessThanOrEqual(character.x + 1);
    }
  }
  // The table keeps its size (V-23).
  expect(await sizes()).toEqual(before);
  await expectFits(page);
});

test('a revealed hand shows face up; a hidden one stays backs (19.5)', async ({ browser }) => {
  // Eden's starting choice would cover the revealed hand it hovers.
  const pages = await startGame(browser, ['Tam', 'Una', 'Vera', 'Wynn'], { bans: plainBoard });
  const una = pages[1];
  if (!una) {
    throw new Error('no pages');
  }
  // Reveal the hands at the top and right, as Guppy's Eye does: the
  // view sends their cards. Copies of the own hand stand in for them.
  // Only the screen changes; nobody acts on it.
  await una.evaluate(() => {
    interface Card {
      id: number;
      card: string;
    }
    interface S {
      game: { step: number; view: { players: { id: number; hand?: Card[]; hand_size: number }[] } } | null;
    }
    const { store } = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: Partial<S>) => void } } })
      .fourSouls;
    const { game } = store.getState();
    if (!game) {
      throw new Error('no game');
    }
    const own = game.view.players[1]?.hand ?? [];
    const revealed = (p: number) => [0, 1, 2].map((i) => ({ ...own[i % own.length], id: 9000 + p * 10 + i }) as Card);
    // Una is player 1: Wynn (3) sits at the top, Tam (0) at the right.
    const players = game.view.players.map((p) => (p.id === 0 || p.id === 3 ? { ...p, hand: revealed(p.id), hand_size: 3 } : p));
    store.setState({ game: { ...game, view: { ...game.view, players } } });
  });
  for (const name of ['Wynn', 'Tam']) {
    const area = una.getByRole('region', { name, exact: true });
    const hand = area.getByRole('group', { name: tr('table.revealed_hand', { n: 3 }) });
    await expect(hand.locator('.card')).toHaveCount(3);
    await expect(hand.getByRole('img', { name: tr('deck.face_down.loot') })).toHaveCount(0);
    await expect(hand).toHaveAttribute('data-zone', /^hand-\d$/);
  }
  // The hidden hand on the left keeps its backs and count.
  const vera = una.getByRole('region', { name: 'Vera', exact: true });
  await expect(vera.getByRole('group', { name: whole(trRe('table.hand')) })).toBeVisible();
  await expect(vera.getByRole('group', { name: whole(trRe('table.revealed_hand')) })).toHaveCount(0);
  // A revealed card zooms on hover, like any table card.
  const zoom = una.getByTestId('card-zoom');
  await una.getByRole('region', { name: 'Wynn', exact: true }).getByRole('group', { name: whole(trRe('table.revealed_hand')) }).locator('.card').last().hover();
  await expect(zoom).toBeVisible();
  await shot(una, 'revealed-hand-zoom');
  await una.mouse.move(0, 0);
  await expectFits(una);
  await shot(una, 'revealed-hand');
});

test("There's Options shows its owner the top treasure card (19.30)", async ({ browser }) => {
  const [page] = await startGame(browser, ['Tao', 'Fen'], { bans: plainBoard });
  if (!page) {
    throw new Error('no pages');
  }
  const deck = page.locator('[data-zone="deck-treasure"]');
  const back = deck.getByLabel(tr('deck.face_down.treasure'));
  await expect(back).toBeVisible();

  // The viewer owns There's Options on their turn: the server sends them
  // the top treasure card. The first shop card stands in for it. Only
  // the screen changes; nobody acts on it.
  const name = await page.evaluate(() => {
    interface CardView {
      id: number;
      card: string;
    }
    interface S {
      game: { step: number; view: { players: { treasure_top?: CardView }[]; shop: { top?: CardView }[] } } | null;
    }
    const { store } = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: Partial<S>) => void } } })
      .fourSouls;
    const game = store.getState().game;
    const card = game?.view.shop[0]?.top;
    if (!game || !card) {
      throw new Error('no shop card');
    }
    const treasure_top = { id: 9999, card: card.card };
    const players = game.view.players.map((p, i) => (i === 0 ? { ...p, treasure_top } : p));
    store.setState({ game: { ...game, view: { ...game.view, players } } });
    return document.querySelector('[data-zone="shop-slot-0"] .card')?.getAttribute('aria-label') ?? '';
  });
  await shot(page, 'treasure-top');
  await expect(back).toHaveCount(0);
  await expect(deck.getByRole('img', { name })).toBeVisible();
});

// Interface scale (ST-10, 18.18): on a big window a bigger scale grows
// the board's cards past their cap at 100 %, and the board still fits.
test('a bigger interface scale grows the table on a big window', async ({ browser }) => {
  const viewport = { width: 2560, height: 1440 };
  const slotWidth = async (scale: number) => {
    const pages = await startGame(browser, ['Ann', 'Bob'], { viewport, url: `${appURL()}&scale=${String(scale)}` });
    const page = pages[0];
    const board = await page.locator('.board').boundingBox();
    expect(board).not.toBeNull();
    expect((board?.x ?? -1) >= 0 && (board?.y ?? -1) >= 0).toBe(true);
    expect((board?.x ?? 0) + (board?.width ?? 0)).toBeLessThanOrEqual(viewport.width);
    expect((board?.y ?? 0) + (board?.height ?? 0)).toBeLessThanOrEqual(viewport.height);
    await shot(page, `table-scale-${String(scale)}`);
    const w = (board?.width ?? 0) / 12.75;
    for (const p of pages) {
      await p.context().close();
    }
    return w;
  };
  const normal = await slotWidth(100);
  const big = await slotWidth(200);
  expect(big).toBeGreaterThan(normal * 1.5);
});
