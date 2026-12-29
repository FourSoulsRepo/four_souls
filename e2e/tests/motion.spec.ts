// Motions that meet the table (37.15): a shot leaves the card, not the
// card with its caption; an effect that takes backs over gives them
// back; a played card arrives once (ADR 012). Each state is built
// through the store, so no test depends on the deal (CLAUDE.md 5.16).
import type { Page } from '@playwright/test';
import type { Effect } from '../../frontend/src/effects';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { feed, record, recordEach } from './feed';
import { untilIdle } from './turn';

// table starts an animated game for two; the first player's page.
async function table(browser: Parameters<typeof startGame>[0]): Promise<Page> {
  const [page] = await startGame(browser, ['Uma', 'Vic'], { animations: true });
  if (!page) {
    throw new Error('no pages');
  }
  return page;
}

test('a shot from the big played card starts at the card, not at the middle of card and caption', async ({ browser }) => {
  const page = await table(browser);
  // The other player's Bomb is on the stack, large beside it.
  const other = await feed(page, (game) => {
    const { you } = window.fourSouls.atTable().lobby.table;
    const other = game.view.players.find((p) => p.id !== you)?.id ?? 0;
    const none = { card: '', index: 0 };
    game.view.stack = [{ id: 501, kind: 0, card: 'bomb', source: 9301, controller: other, target: { object: 0, player: -1 }, ability: none, roll_for: none }];
    return other;
  });
  const big = page.locator('[data-zone="played-9301"]');
  await expect(big.locator('.card')).toBeVisible();
  // Where each shot is put.
  const shots = await recordEach(page, '[data-testid="shot"]', (el) => ({ x: Number.parseFloat((el as HTMLElement).style.left), y: Number.parseFloat((el as HTMLElement).style.top) }));
  const at = await feed(page, (game, other) => {
    const middle = (el: Element | null | undefined) => {
      const r = el?.getBoundingClientRect();
      return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : { x: 0, y: 0 };
    };
    const zone = document.querySelector('[data-zone="played-9301"]');
    const whole = middle(zone);
    const card = middle(zone?.querySelector('.card'));
    game.events = [{ kind: 'damaged', player: other, amount: 1, source: 9301 }];
    return { whole, card };
  }, other);
  await untilIdle([page]);
  const [shot, ...more] = await shots();
  if (!shot) {
    throw new Error('no shot');
  }
  expect(more).toEqual([]);
  // The caption moves the middle of the two away from the card's.
  expect(Math.hypot(at.whole.x - at.card.x, at.whole.y - at.card.y)).toBeGreaterThan(5);
  expect(Math.hypot(shot.x - at.card.x, shot.y - at.card.y)).toBeLessThan(1);
});

test('the backs a tuck took over show again when the look goes on (FR-45)', async ({ browser }) => {
  const page = await table(browser);
  // look shows an update in which the other player looks at 3 loot
  // cards, after 2 went to the bottom, if tucked.
  const look = (tucked: boolean) =>
    feed(page, (game, tucked) => {
      const { you } = window.fourSouls.atTable().lobby.table;
      const other = game.view.players.find((p) => p.id !== you);
      if (!other) {
        throw new Error('no game');
      }
      game.view.waiting = { ...game.view.waiting, player: other.id, look: { deck: 1, count: 3 } };
      game.events = tucked ? [{ kind: 'deck_bottom', player: other.id, amount: 2, text: 'loot deck' }] : [];
    }, tucked);
  const backs = page.locator('[data-zone="deck-loot"] .deck-look-back');
  const seen = () => backs.evaluateAll((els) => els.map((el) => getComputedStyle(el).visibility));
  await look(false);
  await expect.poll(seen).toEqual(['visible', 'visible', 'visible']);
  const looks = await record(page, () => [...document.querySelectorAll('[data-zone="deck-loot"] .deck-look-back')].map((el) => getComputedStyle(el).visibility));
  await look(true);
  await untilIdle([page]);
  // The new view looks at three cards: three backs.
  await expect.poll(seen).toEqual(['visible', 'visible', 'visible']);
  // The tuck moved the last two in their place, meanwhile hidden.
  expect(await looks()).toEqual([
    ['visible', 'visible', 'visible'],
    ['visible', 'hidden', 'hidden'],
    ['visible', 'visible', 'visible'],
  ]);
});

// firstCard is the viewer's first hand card, by its object.
function firstCard(page: Page): Promise<number> {
  return page.evaluate(() => {
    const { game, lobby } = window.fourSouls.atTable();
    return game.view.players.find((p) => p.id === lobby.table.you)?.hand?.[0]?.id ?? 0;
  });
}

for (const place of ['in play', 'loot discard'] as const) {
  // ADR 012, Decision 1: an effect that brings a card owns its arrival;
  // the card's own pop-in plays only for cards none brought.
  test(`an own card that lands on the card itself arrives once: ${place} (FR-44)`, async ({ browser }) => {
    const page = await table(browser);
    const id = await firstCard(page);
    const zone = place === 'in play' ? '' : '[data-zone="discard-loot"] ';
    // The scale the card comes at on its place (popIn starts small), and
    // the copy that flies there.
    const came = await recordEach(page, `${zone}[data-zone="obj-${String(id)}"]:not(.hand-card *)`, (el) => new DOMMatrix(getComputedStyle(el).transform).a);
    const ghosts = await recordEach(page, '.hand-drop', () => 'flies');
    await feed(page, (game, place) => {
      const { you } = window.fourSouls.atTable().lobby.table;
      const me = game.view.players.find((p) => p.id === you);
      const card = me?.hand?.shift();
      if (!me || !card) {
        throw new Error('no hand card');
      }
      // The card waits over the board for the server's answer, played.
      const r = document.querySelector(`[data-zone="obj-${String(card.id)}"]`)?.getBoundingClientRect();
      window.fourSouls.store.setState({ dropped: { id: card.id, card: card.card, step: game.step - 1, x: 400, y: 200, w: r?.width ?? 100, h: r?.height ?? 140 } });
      if (place === 'in play') {
        me.in_play = [...(me.in_play ?? []), card];
      } else {
        game.view.discards[1] = card;
      }
    }, place);
    await expect.poll(ghosts).toEqual(['flies']);
    await expect(page.locator('.hand-drop')).toHaveCount(0);
    expect(await came()).toEqual([1]);
  });
}

test('a played card an effect took to the discard does not fly there again (FR-44)', async ({ browser }) => {
  const page = await table(browser);
  // Where the card's copy ends, by its motion's last keyframe.
  const ways = await recordEach(page, '.hand-drop', (el) => {
    const end = (el.getAnimations()[0]?.effect as KeyframeEffect | undefined)?.getKeyframes().at(-1);
    const m = new DOMMatrix(String(end?.transform));
    return { x: m.e, y: m.f };
  });
  await feed(page, (game) => {
    const { you } = window.fourSouls.atTable().lobby.table;
    const card = game.view.players.find((p) => p.id === you)?.hand?.shift();
    if (!card) {
      throw new Error('no hand card');
    }
    window.fourSouls.store.setState({ dropped: { id: card.id, card: card.card, step: game.step - 1, x: 400, y: 200, w: 100, h: 140 } });
    // It left the stack in the same update: its fly brings it.
    const object = card.id + 9000;
    game.view.discards[1] = { ...card, id: object };
    game.events = [{ kind: 'discarded', player: -1, text: 'stack', card: card.card, prev: card.id, object }];
  });
  await untilIdle([page]);
  await expect.poll(async () => (await ways()).length).toBe(1);
  const [way = { x: NaN, y: NaN }] = await ways();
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
    // The Lost Soul's sound holds a beat (18.14, feel.sound); it held 0.6 ms.
    ['a sound alone', 600, { kind: 'sound', sound: 'soulGain' }],
  ];
  const took = await page.evaluate(async (effects) => {
    const { getState, setState } = window.fourSouls.store;
    const card = getState().game?.view.players[0]?.hand?.[0]?.card ?? 'bomb';
    const out: { took: number; late: number }[] = [];
    for (const [i, [, ms, effect]] of effects.entries()) {
      out.push(
        await new Promise<{ took: number; late: number }>((resolve) => {
          // The frame's time, which an effect counts from: it is behind
          // the clock by as much as that frame is late (19.324).
          const start = Number(document.timeline.currentTime);
          // A timer for the motion's own time: a page that stands still
          // has it late too, and that is not the effect's fault.
          let due = ms;
          window.setTimeout(() => (due = Math.max(ms, performance.now() - start)), ms);
          const end = () => {
            window.clearTimeout(limit);
            setState({ playing: null, placed: [] });
            const took = performance.now() - start;
            resolve({ took, late: took - due });
          };
          const limit = window.setTimeout(end, 4000);
          setState({ playing: { key: 100_000 + i, scale: 1, effect: { card, ...effect } as Effect, done: end } });
        }),
      );
    }
    return out;
  }, effects);
  for (const [i, [name, ms]] of effects.entries()) {
    expect.soft(took[i]?.took, name).toBeGreaterThan(ms - 50);
    // The late end of 19.315 came 700 ms late or more.
    expect.soft(took[i]?.late, name).toBeLessThan(500);
  }
});
