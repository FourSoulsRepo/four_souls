// Motions that meet the table (37.15): a shot leaves the card, not the
// card with its caption; an effect that takes backs over gives them
// back; a played card arrives once (ADR 012). Each state is built
// through the store, so no test depends on the deal (CLAUDE.md 5.16).
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';

interface CardView {
  id: number;
  card: string;
}
interface Player {
  id: number;
  hand: CardView[] | null;
  in_play: CardView[] | null;
}
interface View {
  players: Player[];
  stack: unknown[] | null;
  discards: (CardView | null)[];
  waiting: { player: number; look?: { deck: number; count: number } };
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

test('the backs a tuck took over show again when the look goes on (FR-45)', async ({ browser }) => {
  const page = await table(browser);
  // send shows an update in which the other player looks at 3 loot
  // cards, after 2 went to the bottom, if tucked.
  const send = (tucked: boolean) =>
    page.evaluate((tucked) => {
      const s = (window as unknown as W).fourSouls.store.getState();
      const game = structuredClone(s.game);
      const other = game?.view.players.find((p) => p.id !== s.lobby.table?.you);
      if (!game || !other) {
        throw new Error('no game');
      }
      game.view.waiting = { ...game.view.waiting, player: other.id, look: { deck: 1, count: 3 } };
      game.step++;
      s.receive({ type: 'update', data: { ...game, events: tucked ? [{ kind: 'deck_bottom', player: other.id, amount: 2, text: 'loot deck' }] : [] } });
      return game.step;
    }, tucked);
  const backs = page.locator('[data-zone="deck-loot"] .deck-look-back');
  const seen = () => backs.evaluateAll((els) => els.map((el) => getComputedStyle(el).visibility));
  await shown(page, await send(false));
  await expect.poll(seen).toEqual(['visible', 'visible', 'visible']);
  const step = await send(true);
  // The tuck moves the last two in their place.
  await expect.poll(seen).toEqual(['visible', 'hidden', 'hidden']);
  await shown(page, step);
  // The new view looks at three cards: three backs.
  await expect.poll(seen).toEqual(['visible', 'visible', 'visible']);
});

for (const place of ['in play', 'loot discard'] as const) {
  // ADR 012, Decision 1: an effect that brings a card owns its arrival;
  // the card's own pop-in plays only for cards none brought.
  test(`an own card that lands on the card itself arrives once: ${place} (FR-44)`, async ({ browser }) => {
    const page = await table(browser);
    const low = await page.evaluate(async (place) => {
      const { store } = (window as unknown as W).fourSouls;
      const s = store.getState();
      const game = structuredClone(s.game);
      const me = game?.view.players.find((p) => p.id === s.lobby.table?.you);
      const card = me?.hand?.shift();
      if (!game || !me || !card) {
        throw new Error('no hand card');
      }
      // The card waits over the board for the server's answer, played.
      const r = document.querySelector(`[data-zone="obj-${String(card.id)}"]`)?.getBoundingClientRect();
      store.setState({ dropped: { id: card.id, card: card.card, step: game.step, x: 400, y: 200, w: r?.width ?? 100, h: r?.height ?? 140 } });
      if (place === 'in play') {
        me.in_play = [...(me.in_play ?? []), card];
      } else {
        game.view.discards[1] = card;
      }
      const zone = place === 'in play' ? '' : '[data-zone="discard-loot"] ';
      game.step++;
      s.receive({ type: 'update', data: { ...game, events: [] } });
      // The scales the card shows at on its place while the ghost flies.
      const low: number[] = [];
      let ghost = false;
      for (const start = performance.now(); performance.now() - start < 800; ) {
        await new Promise(requestAnimationFrame);
        ghost ||= document.querySelector('.hand-drop') !== null;
        const el = document.querySelector(`${zone}[data-zone="obj-${String(card.id)}"]:not(.hand-card *)`);
        if (el) {
          low.push(new DOMMatrix(getComputedStyle(el).transform).a);
        }
      }
      if (!ghost) {
        throw new Error('the played card did not fly');
      }
      return low;
    }, place);
    expect(low.length).toBeGreaterThan(0);
    expect(Math.min(...low)).toBe(1);
  });
}

test('a played card an effect took to the discard does not fly there again (FR-44)', async ({ browser }) => {
  const page = await table(browser);
  const way = await page.evaluate(async () => {
    const { store } = (window as unknown as W).fourSouls;
    const s = store.getState();
    const game = structuredClone(s.game);
    const card = game?.view.players.find((p) => p.id === s.lobby.table?.you)?.hand?.shift();
    if (!game || !card) {
      throw new Error('no hand card');
    }
    store.setState({ dropped: { id: card.id, card: card.card, step: game.step, x: 400, y: 200, w: 100, h: 140 } });
    // It left the stack in the same update: its fly brings it.
    const object = card.id + 9000;
    game.view.discards[1] = { ...card, id: object };
    game.step++;
    s.receive({ type: 'update', data: { ...game, events: [{ kind: 'discarded', player: -1, text: 'stack', card: card.card, prev: card.id, object }] } });
    let ghost: Element | null = null;
    while (!ghost?.getAnimations().length) {
      await new Promise(requestAnimationFrame);
      ghost = document.querySelector('.hand-drop');
    }
    const end = (ghost.getAnimations()[0]?.effect as KeyframeEffect).getKeyframes().at(-1);
    const m = new DOMMatrix(String(end?.transform));
    return { x: m.e, y: m.f };
  });
  // It shrinks to its own middle, 100 × 140 px where it was held.
  expect(way.x).toBeGreaterThan(0);
  expect(way.x).toBeLessThan(50);
  expect(way.y).toBeGreaterThan(0);
  expect(way.y).toBeLessThan(70);
});

// Playback waits for each effect's end, so a late one holds the game.
// The times are the look's own (feel.ts, ADR 027), in ms. WebKit told of
// a held reveal's end 2.5 s late, or never (19.315).
test('every effect ends when its motion does (19.315)', async ({ browser }) => {
  const page = await table(browser);
  const [deck, slot] = [['deck-monster'], ['monster-slot-0']];
  const effects: [name: string, ms: number, effect: object][] = [
    ['a held reveal', 1500, { kind: 'reveal', deck, hold: true }],
    ['a reveal', 1500, { kind: 'reveal', deck }],
    ['a held reveal with no deck on screen', 1500, { kind: 'reveal', deck: ['none'], hold: true }],
    ['a flight', 450, { kind: 'fly', from: deck, to: slot, back: 'monster' }],
    ['a flight from the middle', 550, { kind: 'fly', from: deck, to: slot, back: 'monster', middle: true }],
    ['a place', 450, { kind: 'place', from: deck, to: slot, back: 'monster' }],
    ['a popup', 800, { kind: 'popup', at: deck, text: '+1', tone: 'good' }],
    ['a banner', 1100, { kind: 'banner', text: 'Banner' }],
    ['a changed die', 1800, { kind: 'dice', value: 3, old: 2, player: 0, label: '' }],
    ['a thrown die', 1600, { kind: 'dice', value: 3, thrown: true, player: 0, label: '' }],
    ['a theft', 1500, { kind: 'steal', from: deck, to: slot, amount: 2 }],
    ['a gift', 1500, { kind: 'give', from: deck, to: slot, amount: 2 }],
  ];
  const took = await page.evaluate(async (effects) => {
    const { getState, setState } = (window as unknown as W).fourSouls.store;
    const card = getState().game?.view.players[0]?.hand?.[0]?.card ?? 'bomb';
    const out: number[] = [];
    for (const [i, [, , effect]] of effects.entries()) {
      out.push(
        await new Promise<number>((resolve) => {
          const start = performance.now();
          const end = () => {
            window.clearTimeout(limit);
            setState({ playing: null, placed: [] });
            resolve(performance.now() - start);
          };
          const limit = window.setTimeout(end, 4000);
          setState({ playing: { key: 100_000 + i, scale: 1, effect: { card, ...effect }, done: end } });
        }),
      );
    }
    return out;
  }, effects);
  for (const [i, [name, ms]] of effects.entries()) {
    expect.soft(took[i], name).toBeGreaterThan(ms - 50);
    // Room for a busy machine; the late end came 700 ms late or more.
    expect.soft(took[i], name).toBeLessThan(ms + 500);
  }
});
