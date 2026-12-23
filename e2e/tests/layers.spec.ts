// Layers (19.26, ADR 015): a window that must be on top is on top. The
// order is docs/wiki/Layers.md; these tests check the pairs a player
// meets.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { appURL, serverPort } from './server';
import { shot } from './shot';
import { tr, trRe } from './locale';
import { activePage, click, endTurnButton, endTurnQuestion, Intent, may, until } from './turn';

const fast = () => `${appURL()}&anim=off`;

test.setTimeout(120_000);

async function box(l: Locator) {
  const b = await l.boundingBox();
  if (!b) {
    throw new Error('no box');
  }
  return b;
}

// onTop is true when the element drawn at the middle of where a and b
// overlap belongs to a. The zoom and the aiming arrows let the pointer
// through, so the probe turns hit testing back on for them first, and
// off again in the same task: a hover check in between would close the
// zoom.
async function onTop(a: Locator, b: Locator): Promise<boolean> {
  const [ba, bb] = [await box(a), await box(b)];
  const left = Math.max(ba.x, bb.x);
  const right = Math.min(ba.x + ba.width, bb.x + bb.width);
  const top = Math.max(ba.y, bb.y);
  const bottom = Math.min(ba.y + ba.height, bb.y + bb.height);
  expect(right - left, 'the two overlap').toBeGreaterThan(0);
  expect(bottom - top, 'the two overlap').toBeGreaterThan(0);
  return a.evaluate(
    (el, p) => {
      const probe = document.createElement('style');
      probe.textContent = '.card-zoom, .card-zoom *, .aim-arrow * { pointer-events: auto !important; }';
      document.head.append(probe);
      const at = document.elementFromPoint(p.x, p.y);
      probe.remove();
      return at !== null && el.contains(at);
    },
    { x: (left + right) / 2, y: (top + bottom) / 2 },
  );
}

test('a card zoomed from the discard window shows above it (19.26)', async ({ browser }) => {
  const [lyra] = await startGame(browser, ['Lyra', 'Orrin'], { url: fast() });
  if (!lyra) {
    throw new Error('no pages');
  }
  // The discard prompt as the server sends it: one card from the hand.
  await lyra.evaluate(() => {
    interface S {
      game: { step: number; view: { players: { hand?: { id: number }[] }[]; waiting: unknown }; allowed: unknown[] };
      lobby: { table: { you: number } };
      receive: (env: unknown) => void;
    }
    const store = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store;
    const s = store.getState();
    const game = structuredClone(s.game);
    const you = s.lobby.table.you;
    const hand = (game.view.players[you]?.hand ?? []).map((c) => c.id);
    game.view.waiting = { kind: 2, player: you, count: 1 };
    game.allowed = [{ player: you, kind: 2, objects: hand }];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [] } });
  });
  const dialog = lyra.getByRole('dialog', { name: tr('discard.label'), exact: true });
  const card = dialog.locator('.card').first();
  await expect(card).toBeVisible();
  await card.hover();
  const zoom = lyra.getByTestId('card-zoom').locator('.card-zoom-body');
  await expect(zoom).toBeVisible();
  await shot(lyra, 'discard-zoom');
  expect(await onTop(zoom, dialog)).toBe(true);
});

test('the Menu button stays above a choice and opens over it (15.29)', async ({ browser }) => {
  const [tamsin] = await startGame(browser, ['Tamsin', 'Ivor'], { url: fast() });
  if (!tamsin) {
    throw new Error('no pages');
  }
  // A choice as the server sends it: its backdrop dims the whole table.
  await tamsin.evaluate(() => {
    interface S {
      game: { step: number; view: { waiting: unknown }; allowed: unknown[] };
      lobby: { table: { you: number } };
      receive: (env: unknown) => void;
    }
    const s = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState();
    const game = structuredClone(s.game);
    const you = s.lobby.table.you;
    game.view.waiting = { kind: 4, player: you, purpose: 9, text: { key: 'card.sack_of_pennies.recharge_sack_of_pennies' }, options: [{ key: 'ask.yes' }, { key: 'ask.no' }] };
    game.allowed = [
      { player: you, kind: 4, choice: 0 },
      { player: you, kind: 4, choice: 1 },
    ];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [] } });
  });
  const backdrop = tamsin.locator('.choice-backdrop');
  await expect(backdrop).toBeVisible();
  const menu = tamsin.getByRole('button', { name: tr('game_menu.button') });
  expect(await onTop(menu, backdrop)).toBe(true);
  await menu.click();
  await expect(tamsin.getByRole('dialog', { name: tr('game_menu.label') })).toBeVisible();
});

test('the rollback vote covers the table; the game menu opens over it (17.4)', async ({ browser }) => {
  const [uma] = await startGame(browser, ['Uma', 'Vik'], { url: fast() });
  if (!uma) {
    throw new Error('no pages');
  }
  // A Soft vote as the server sends it: Vik asks to undo a step.
  await uma.evaluate(() => {
    interface S {
      game: { step: number };
      lobby: { table: { you: number } };
      receive: (env: unknown) => void;
    }
    const s = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState();
    const you = s.lobby.table.you;
    const vote = { step: s.game.step, seat: 1 - you, author: 1 - you, undo: 1, voters: [you], votes: [], need: 1 };
    s.receive({ type: 'update', data: { ...structuredClone(s.game), events: [], rollback_mode: 'soft', rollback_vote: vote } });
  });
  const panel = uma.getByRole('dialog', { name: tr('rollback.label') });
  await expect(panel).toBeVisible();
  expect(await onTop(panel, uma.getByRole('main'))).toBe(true);
  await uma.getByRole('button', { name: tr('game_menu.button') }).click();
  const menu = uma.getByRole('dialog', { name: tr('game_menu.label') });
  await expect(menu).toBeVisible();
  expect(await onTop(menu, panel)).toBe(true);
});

test('the game settings cover a zoomed card (19.230)', async ({ browser }) => {
  const [ida] = await startGame(browser, ['Ida', 'Jon'], { url: fast() });
  if (!ida) {
    throw new Error('no pages');
  }
  await ida.getByRole('button', { name: tr('game_menu.button') }).click();
  await ida.getByRole('button', { name: tr('game_menu.settings') }).click();
  const settings = ida.getByRole('dialog', { name: tr('settings.title') }).locator('.game-settings');
  await expect(settings).toBeVisible();
  // A held zoom, as a touch leaves it, in the middle of the settings:
  // the player opened the menu on purpose, so it covers the zoom.
  const s = await box(settings);
  await ida.evaluate((at) => {
    interface S {
      setZoom: (z: unknown) => void;
    }
    const store = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store;
    store.getState().setZoom({ ref: 'isaac', touch: true, rise: false, at });
  }, { left: s.x + s.width / 2 - 30, right: s.x + s.width / 2 + 30, top: s.y + s.height / 2 - 40, bottom: s.y + s.height / 2 + 40 });
  const zoom = ida.getByTestId('card-zoom').locator('.card-zoom-body');
  await expect(zoom).toBeAttached();
  await shot(ida, 'layers-settings-zoom');
  expect(await onTop(settings, zoom)).toBe(true);
});

// noPresence drops the server's presence frames on the way to the page:
// the other seat's real pointer would replace the injected one (19.48).
function noPresence(page: Page): Promise<void> {
  return page.routeWebSocket(`ws://127.0.0.1:${String(serverPort())}/ws`, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((msg) => {
      if ((JSON.parse(String(msg)) as { type: string }).type !== 'presence') {
        ws.send(msg);
      }
    });
  });
}

test("another player's arrow stays under a choice (15.36)", async ({ browser }) => {
  const [wren] = await startGame(browser, ['Wren', 'Abel'], { url: fast(), open: noPresence });
  if (!wren) {
    throw new Error('no pages');
  }
  // A choice for this player, while the other one aims from their
  // character at the board's middle, as the server relays it.
  await wren.evaluate(() => {
    interface S {
      game: { step: number; view: { waiting: unknown; players: { character: { id: number } }[] }; allowed: unknown[] };
      lobby: { table: { you: number } };
      receive: (env: unknown) => void;
    }
    const s = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState();
    const game = structuredClone(s.game);
    const you = s.lobby.table.you;
    const other = 1 - you;
    game.view.waiting = { kind: 4, player: you, purpose: 9, text: { key: 'card.sack_of_pennies.recharge_sack_of_pennies' }, options: [{ key: 'ask.yes' }, { key: 'ask.no' }] };
    game.allowed = [
      { player: you, kind: 4, choice: 0 },
      { player: you, kind: 4, choice: 1 },
    ];
    s.receive({ type: 'update', data: { ...game, step: game.step + 1, events: [] } });
    const from = game.view.players[other]?.character.id ?? 0;
    s.receive({ type: 'presence', data: { seat: other, from: { object: from }, point: { x: 0.5, y: 0.5 } } });
  });
  const backdrop = wren.locator('.choice-backdrop');
  const head = wren.locator('.aim-arrow.others .aim-head');
  await expect(backdrop).toBeVisible();
  await expect(head).toBeAttached();
  expect(await onTop(backdrop, head)).toBe(true);
});

test('the board dims under a hovered history strip; the strip and the zoom stay above (20.21)', async ({ browser }) => {
  const [page] = await startGame(browser, ['Tess', 'Ugo'], { url: fast() });
  if (!page) {
    throw new Error('no pages');
  }
  // A headline as the store keeps it: a buy of Bomb!.
  await page.evaluate(() => {
    interface S {
      history: { key: number }[];
    }
    const { store } = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: Partial<S>) => void } } }).fourSouls;
    const { history } = store.getState();
    const key = (history.at(-1)?.key ?? 0) + 1;
    store.setState({ history: [...history, { key, turn: 1, icon: '¢', text: 'a buy', card: 'bomb', headline: true, badge: 'buy', owner: 0 } as { key: number }] });
  });
  const strip = page.getByRole('complementary', { name: tr('history.strip') });
  const tile = strip.locator('.strip-item').first();
  await expect(tile).toBeVisible();
  const dim = page.getByTestId('strip-dim');
  // The decks at the board's right edge: the zoom opens far from them.
  const decks = page.locator('.board-decks .deck-pair').last();
  await tile.hover();
  await expect(dim).toHaveClass(/on/);
  // drawn is what is drawn at the middle of l. The dim and the zoom let
  // the pointer through: the probe turns hit testing on for the dim and
  // the zoom's card, and off for the zoom's frame, which covers the window.
  const drawn = async (l: Locator) => {
    const b = await box(l);
    return page.evaluate(
      (p) => {
        const probe = document.createElement('style');
        probe.textContent = '.strip-dim, .card-zoom .card { pointer-events: auto !important; } .card-zoom, .card-zoom-body { pointer-events: none !important; }';
        document.head.append(probe);
        const top = document.elementFromPoint(p.x, p.y);
        probe.remove();
        return top?.closest('.strip-dim') ? 'dim' : top?.closest('.strip-item') ? 'tile' : top?.closest('.card-zoom') ? 'zoom' : (top?.className ?? '');
      },
      { x: b.x + b.width / 2, y: b.y + b.height / 2 },
    );
  };
  expect(await drawn(decks)).toBe('dim');
  expect(await drawn(tile)).toBe('tile');
  const zoom = page.getByTestId('card-zoom').locator('.card.size-zoom');
  await expect(zoom).toBeVisible();
  expect(await drawn(zoom)).toBe('zoom');
  await shot(page, 'layers-strip-dim');
});

test('a zoomed card shows above the replay bar (10.2)', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.records'), exact: true }).click();
  await page
    .getByRole('list', { name: tr('records.list_label') })
    .getByRole('listitem')
    .filter({ hasText: /Ann, Bo(?!,)/ })
    .getByRole('button', { name: trRe('records.watch_label') })
    .click();
  const bar = page.getByRole('region', { name: tr('replay.label') });
  await expect(bar).toBeVisible();
  // A hand card's zoom rises from it, standing on the window's bottom
  // edge: here from the middle of the bar, as from a hand card there.
  // The pointer rests on the bar, so no table card it was left over
  // (the Watch click's place) opens its own zoom meanwhile.
  const b = await box(bar);
  await page.mouse.move(b.x + 4, b.y + 4);
  await page.evaluate((at) => {
    interface S {
      setZoom: (z: unknown) => void;
    }
    const store = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store;
    store.getState().setZoom({ ref: 'isaac', touch: false, rise: true, at });
  }, { left: b.x + b.width / 2 - 30, right: b.x + b.width / 2 + 30, top: b.y + b.height - 80, bottom: b.y + b.height });
  const zoom = page.getByTestId('card-zoom').locator('.card-zoom-body');
  await expect(zoom).toBeVisible();
  await shot(page, 'layers-replay-zoom');
  expect(await onTop(zoom, bar)).toBe(true);
});

test('the band of a card under an item shows over the board; the item over its band (19.244)', async ({ browser }) => {
  const [page] = await startGame(browser, ['Vic', 'Wes'], { url: fast() });
  if (!page) {
    throw new Error('no pages');
  }
  // Fly under the viewer's first item, as the server sends Friendly
  // Ball's catch. Only the screen changes; nobody acts on it.
  await page.evaluate(() => {
    interface S {
      game: { view: { players: { id: number; in_play: { under?: string[] }[] | null }[] } } | null;
    }
    const { store } = (window as unknown as { fourSouls: { store: { getState: () => S; setState: (s: Partial<S>) => void } } }).fourSouls;
    const { game } = store.getState();
    if (!game) {
      throw new Error('no game');
    }
    const you = Number(document.querySelector('.player-bottom')?.getAttribute('data-zone')?.replace('player-', ''));
    const players = game.view.players.map((p) => (p.id === you ? { ...p, in_play: (p.in_play ?? []).map((c, i) => (i === 0 ? { ...c, under: ['fly'] } : c)) } : p));
    store.setState({ game: { ...game, view: { ...game.view, players } } });
  });
  const holder = page.getByRole('group', { name: tr('table.your_items') }).locator('.card-holder.has-under');
  const band = holder.locator('.card-under-peek');
  await expect(band).toBeVisible();
  // The band rises over the board's rim: it is drawn there.
  expect(await onTop(band, page.locator('.board'))).toBe(true);
  // The item lies on its own band.
  expect(await onTop(holder.locator(':scope > .card'), band)).toBe(true);
  await shot(page, 'layers-under-board');
});

test('the Give ¢ dialog covers the hand and the Menu button (28.4)', async ({ browser }) => {
  const pages = await startGame(browser, ['Gil', 'Hal'], { url: fast() });
  const giver = await activePage(pages, click);
  await until(giver, may(Intent.give));
  await click(giver, giver.getByRole('button', { name: tr('give.button'), exact: true }));
  const dialog = giver.getByRole('dialog', { name: tr('give.title') });
  await expect(dialog).toBeVisible();
  // The player opened it on purpose: its backdrop is over the table, the
  // hand and the Menu button, as the ability dialog's (the menu layer).
  const backdrop = giver.locator('.action-backdrop').filter({ has: dialog });
  const hand = giver.getByRole('group', { name: tr('table.your_hand') }).locator('.card').first();
  expect(await onTop(backdrop, hand)).toBe(true);
  expect(await onTop(backdrop, giver.getByRole('button', { name: tr('game_menu.button') }))).toBe(true);
  await shot(giver, 'layers-give');
});

// guide shows a two-step tutorial list made in the page (ADR 043): a
// text step on the coins, then an action step on target that never
// ends. Which comes first: text first, or the action at once.
async function guide(page: Page, target: string, action: boolean): Promise<void> {
  await page.evaluate(
    ({ target, action }) => {
      interface S {
        startGuide: (steps: unknown[]) => void;
      }
      const s = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState();
      const act = { id: 'act', text: () => 'act', target, keys: [' '], done: () => false };
      const steps = [{ id: 'look', text: () => 'look', target: 'coins' }, act, { id: 'end', text: () => 'end' }];
      s.startGuide(action ? steps.slice(1) : steps);
    },
    { target, action },
  );
}

test('the tutorial dims a throw; through its cut-out the throw takes the click (30.3)', async ({ browser }) => {
  const [mira] = await startGame(browser, ['Mira', 'Nils'], { url: fast(), roll: false });
  if (!mira) {
    throw new Error('no pages');
  }
  const throwing = mira.getByRole('region', { name: tr('throw.label') }).getByRole('button', { name: trRe('throw.button') });
  await expect(throwing).toBeVisible();
  const dim = mira.getByTestId('tutorial-catch');
  // A text step on the coins: the throw lies under the dim.
  await guide(mira, 'throw', false);
  await expect(mira.locator('.tutorial[data-step="look"]')).toBeAttached();
  expect(await onTop(dim, throwing)).toBe(true);
  await shot(mira, 'layers-tutorial-throw');
  // The step that asks for the throw cuts it out: it is on top there.
  await mira.getByRole('dialog', { name: tr('tutorial.label') }).getByRole('button', { name: tr('tutorial.next') }).click();
  await expect(mira.locator('.tutorial[data-step="act"]')).toBeAttached();
  await expect.poll(() => onTop(throwing, dim)).toBe(true);
});

test('a zoomed card and the End turn question show above the tutorial (30.3)', async ({ browser }) => {
  const pages = await startGame(browser, ['Odo', 'Pia'], { url: fast() });
  const odo = await activePage(pages, click);
  await guide(odo, 'end-turn', true);
  const dim = odo.getByTestId('tutorial-catch');
  await expect(odo.locator('.tutorial[data-step="act"]')).toBeAttached();
  // A held zoom in the middle of the window, as a touch leaves it.
  const v = odo.viewportSize() ?? { width: 1280, height: 720 };
  await odo.evaluate((at) => {
    interface S {
      setZoom: (z: unknown) => void;
    }
    const store = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store;
    store.getState().setZoom({ ref: 'isaac', touch: true, rise: false, at });
  }, { left: v.width / 2 - 30, right: v.width / 2 + 30, top: v.height / 2 - 40, bottom: v.height / 2 + 40 });
  const zoom = odo.getByTestId('card-zoom').locator('.card-zoom-body');
  await expect(zoom).toBeAttached();
  expect(await onTop(zoom, dim)).toBe(true);
  await odo.evaluate(() => {
    (window as unknown as { fourSouls: { store: { getState: () => { setZoom: (z: null) => void } } } }).fourSouls.store.getState().setZoom(null);
  });
  // End turn with plays left asks first (V-46); the question is above
  // the dim, so the asked action can be finished.
  await click(odo, endTurnButton(odo));
  const question = endTurnQuestion(odo).locator('.overlay-box');
  await expect(question).toBeVisible();
  expect(await onTop(question, dim)).toBe(true);
  await shot(odo, 'layers-tutorial-question');
});

// The close question (35.15, UC-62) covers everything: the table, the
// game menu and a held zoom. Friends play the hosted game here as the
// fake says (fakeOthers); the window closes as Go's OnBeforeClose does.
test('the close question covers the table, the game menu and a zoom (35.15)', async ({ browser }) => {
  const [kai] = await startGame(browser, ['Kai', 'Lux'], { url: fast() });
  if (!kai) {
    throw new Error('no pages');
  }
  await kai.getByRole('button', { name: tr('game_menu.button') }).click();
  const menu = kai.getByRole('dialog', { name: tr('game_menu.label') });
  await expect(menu).toBeVisible();
  // A held zoom in the middle of the window, as a touch leaves it.
  const v = kai.viewportSize() ?? { width: 1024, height: 768 };
  await kai.evaluate((at) => {
    interface S {
      setZoom: (z: unknown) => void;
    }
    const store = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store;
    store.getState().setZoom({ ref: 'isaac', touch: true, rise: false, at });
  }, { left: v.width / 2 - 30, right: v.width / 2 + 30, top: v.height / 2 - 40, bottom: v.height / 2 + 40 });
  const zoom = kai.getByTestId('card-zoom').locator('.card-zoom-body');
  await expect(zoom).toBeAttached();
  interface Fake {
    fakeOthers?: boolean;
    fakeQuit: boolean;
    fakeCloseWindow: () => void;
  }
  await kai.evaluate(() => {
    const w = window as unknown as Fake;
    w.fakeOthers = true;
    w.fakeCloseWindow();
  });
  const ask = kai.getByRole('dialog', { name: tr('app.close_ask.title') });
  const question = ask.locator('.overlay-box');
  await expect(question).toBeVisible();
  await shot(kai, 'layers-close-ask');
  expect(await onTop(question, kai.getByRole('main'))).toBe(true);
  expect(await onTop(question, menu.locator('.overlay-box').first())).toBe(true);
  expect(await onTop(question, zoom)).toBe(true);
  // Keep playing: the question goes, the app stays.
  await ask.getByRole('button', { name: tr('app.close_ask.stay') }).click();
  await expect(ask).toBeHidden();
  expect(await kai.evaluate(() => (window as unknown as Fake).fakeQuit)).toBe(false);
  // Close anyway: hosting stops, then the app quits.
  await kai.evaluate(() => {
    (window as unknown as Fake).fakeCloseWindow();
  });
  await ask.getByRole('button', { name: tr('app.close_ask.quit') }).click();
  await expect.poll(() => kai.evaluate(() => (window as unknown as Fake).fakeQuit)).toBe(true);
});
