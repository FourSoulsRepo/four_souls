// Updates on the table alone, on a plain state. The buttons and the
// reasons around them are in store.play.test.ts.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clashes, resetClaims } from '../animations';
import { unknownCard } from '../cards';
import { emptyLobby } from '../lobby';
import type { GameEvent, GameView, Update } from '../protocol';
import { must } from '../testing';
import { freshTable, type AppState } from './state';
import { createTablePlayback } from './tablePlayback';

vi.mock('../bridge', () => ({ logError: vi.fn() }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  resetClaims();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const settle = () => vi.advanceTimersByTimeAsync(0);
const view = (more: object = {}) =>
  ({
    players: [],
    shop: null,
    monsters: null,
    deck_sizes: [1, 1, 1, 0],
    discards: [null, null, null, null],
    discard_sizes: [0, 0, 0, 0],
    stack: null,
    turn: { active: 0, number: 1, step: 4, loot_plays: 0, attacks: 0, purchases: 0 },
    waiting: { kind: 1, player: 0 },
    ...more,
  }) as unknown as GameView;
const update = (step: number, events: GameEvent[] | null = null, more: object = {}): Update => ({ step, events, view: view(more), allowed: null, seats: [] });
const roll = (amount: number): GameEvent => ({ kind: 'dice_rolled', player: 0, amount });

function start(): { state: AppState; table: ReturnType<typeof createTablePlayback>; end: () => Promise<unknown> } {
  const cards = new Map([['fly', { ...unknownCard('fly'), kind: 'monster', name: 'Fly' }], ['bomb', { ...unknownCard('bomb'), kind: 'loot' }]]);
  const state = { ...freshTable(), cards, lobby: { ...emptyLobby, seat: 0 }, settings: { animation: 'normal' } } as unknown as AppState;
  const table = createTablePlayback({ get: () => state, set: (patch) => Object.assign(state, patch) });
  // end ends the effect on screen.
  const end = () => {
    must(state.playing).done();
    return settle();
  };
  return { state, table, end };
}

it('an update without effects shows in the task that brings it (37.19)', () => {
  const { state, table } = start();
  table.push(update(1));
  expect(state.game?.step).toBe(1);
});

it('effects play one at a time, then the view shows; idle waits for it', async () => {
  const { state, table, end } = start();
  table.push(update(1));
  await settle();
  table.push(update(2, [roll(3), roll(5)]));
  const idle = vi.fn();
  void table.idle().then(idle);
  expect(state.playing?.effect).toMatchObject({ kind: 'dice', value: 3 });
  await end();
  expect(state.playing?.effect).toMatchObject({ kind: 'dice', value: 5 });
  expect(state.game?.step).toBe(1);
  expect(idle).not.toHaveBeenCalled();
  await end();
  expect(state).toMatchObject({ playing: null, game: { step: 2 } });
  expect(idle).toHaveBeenCalledOnce();
});

// 19.73: the dead card is off its slot as it flies, not twice on screen.
it('a dead card leaves its slot as it flies off, until the view shows', async () => {
  const { state, table, end } = start();
  table.push(update(1, null, { monsters: [{ top: { id: 30, card: 'fly', role: 3 } }] }));
  await settle();
  const died: GameEvent = { kind: 'died', player: -1, card: 'fly', prev: 30, object: 31 };
  table.push(update(2, [died, { kind: 'discarded', player: -1, card: 'fly', prev: 31, object: 32 }]));
  expect(state).toMatchObject({ lifted: [], playing: { effect: { kind: 'deaths' } } });
  await end();
  expect(state).toMatchObject({ lifted: [30], playing: { effect: { kind: 'fly' } } });
  await end();
  expect(state.lifted).toEqual([]);
});

// 20.8: the recharge shows as the banner does.
it("a turn's cards are charged with its banner, until the view shows", async () => {
  const { state, table, end } = start();
  table.push(update(1));
  await settle();
  const players = [{ id: 0, character: { id: 10, card: 'isaac', role: 1, charged: true }, in_play: [{ id: 11, card: 'd6', role: 2, charged: true }] }];
  table.push(update(2, [{ kind: 'turn_started', player: 0 }, { kind: 'recharged', player: 0 }], { players }));
  expect(state).toMatchObject({ charged: [10, 11], playing: { effect: { kind: 'turn' } } });
  await end();
  expect(state.charged).toEqual([]);
});

// 20.9: the middle of the window is needed for the next one.
it('the large played card goes when another effect needs the middle', async () => {
  const { state, table } = start();
  const big = { key: 1, card: 'bomb', who: 'Bo', from: [], to: [], scale: 1 };
  state.big = big;
  table.push(update(1));
  await settle();
  table.push(update(2, [{ kind: 'gained_cents', player: 0, amount: 1 }, roll(3)]));
  expect(state.big).toEqual(big);
  must(state.playing).done();
  await settle();
  expect(state).toMatchObject({ big: null, playing: { effect: { kind: 'dice' } } });
});

// 19.6: one card shown twice is a clash; the second one is skipped.
it('a clashing effect is skipped, and playback goes on', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const { state, table, end } = start();
  table.push(update(1));
  await settle();
  const played: GameEvent = { kind: 'loot_played', player: 1, card: 'bomb', object: 5 };
  table.push(update(2, [{ kind: 'card_revealed', player: 0, card: 'bomb', object: 5 }, played, roll(4)]));
  expect(state.playing?.effect.kind).toBe('reveal');
  await end();
  expect(state.playing?.effect.kind).toBe('dice');
  expect(clashes).toHaveLength(1);
  log.mockRestore();
});

it("a replay's speed shortens the effects (ADR 031, 4.5)", async () => {
  const { state, table } = start();
  table.push(update(1));
  await settle();
  state.replay = { speed: 2 } as unknown as AppState['replay'];
  table.push(update(2, [roll(4)]));
  expect(state.playing?.scale).toBe(0.5);
});

it('stop ends what plays and drops what waits; nothing shows later', async () => {
  const { state, table } = start();
  table.push(update(1));
  await settle();
  table.push(update(2, [roll(2), roll(3)]));
  table.push(update(3));
  table.stop();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(state).toMatchObject({ playing: null, game: { step: 1 } });
  table.push(update(4));
  expect(state.game?.step).toBe(4);
});

it('jump shows its step at once, over what plays', async () => {
  const { state, table } = start();
  table.push(update(1));
  await settle();
  table.push(update(2, [roll(2)]));
  table.jump(update(7));
  expect(state).toMatchObject({ playing: null, jumped: true, game: { step: 7 } });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(state.game?.step).toBe(7);
});
