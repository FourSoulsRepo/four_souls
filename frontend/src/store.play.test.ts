// A game in the store: what is sent, shown and kept, message by message.
// Each test is a planted bug of the frontend review that no unit test
// saw (FR-91), named by its ID there.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetClaims } from './animations';
import { saveSettings, stopTutorialServer } from './bridge';
import { send } from './net';
import type { GameEvent, GameView, Update } from './protocol';
import { useApp } from './store';
import { message, must } from './testing';

vi.mock('./bridge', () => ({ logError: vi.fn(), saveSettings: vi.fn(), stopTutorialServer: vi.fn() }));
vi.mock('./net', () => ({ disconnect: vi.fn(), drop: vi.fn(), giveUp: vi.fn(), send: vi.fn() }));
vi.mock('./sounds', () => ({ playSound: vi.fn(), setSoundVolume: vi.fn() }));

const app = () => useApp.getState();
const initial = app();
const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const view = {
  players: [],
  shop: null,
  monsters: null,
  deck_sizes: [1, 1, 1, 0],
  discards: [null, null, null, null],
  discard_sizes: [0, 0, 0, 0],
  stack: null,
  turn: { active: 0, number: 1, step: 4, loot_plays: 0, attacks: 0, purchases: 0 },
  waiting: { kind: 1, player: 0 },
} as unknown as GameView;
const update = (step: number, events: GameEvent[] | null = null, more: Partial<GameView> = {}): Update => ({
  step,
  events,
  view: { ...view, ...more },
  allowed: null,
  seats: [{ seat: 0, name: 'Ann', connected: true }],
});
const receive = async (...updates: Update[]) => {
  for (const u of updates) {
    app().receive(message('update', u));
    await tick(0);
  }
};
const roll = (amount: number): GameEvent => ({ kind: 'dice_rolled', player: 0, amount });
const playing = () => must(app().playing);
const pass = { player: 0, kind: 0 };

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  vi.resetAllMocks();
  vi.mocked(saveSettings).mockImplementation((s) => Promise.resolve(s));
  vi.mocked(stopTutorialServer).mockResolvedValue();
  resetClaims();
  useApp.setState(initial, true);
});
afterEach(async () => {
  // The next test's updates would wait for this one's effects.
  await app().quit();
  await tick(0);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('an intent', () => {
  // The buttons wait for the answer: the next step, or a refusal.
  it('is marked as sent at its step (S2)', async () => {
    await receive(update(3));
    app().act(pass);
    expect(send).toHaveBeenCalledWith('intent', { intent: pass });
    expect(app().sent).toBe(3);
  });

  it('that is refused frees the buttons and forgets its aim (S3)', async () => {
    await receive(update(3));
    app().playAt(pass, { player: 0, object: 9 });
    app().receive(message('error', { code: 'refused', message: 'no' }));
    expect(app()).toMatchObject({ sent: null, aimed: null });
  });

  // The target prompt that follows the play picks the target (15.25).
  it('keeps the target it was aimed at, once (S10)', async () => {
    await receive(update(3));
    const target = { player: 0, object: 9 };
    app().setAiming({ source: 5, targets: [target] });
    app().playAt(pass, target);
    expect(app().aiming).toBeNull();
    expect(app().takeAimed()).toEqual({ step: 3, target });
    expect(app().takeAimed()).toBeNull();
  });
});

describe('updates', () => {
  // The player acts only on the latest state.
  it('hold the buttons until the last one shows (S4)', async () => {
    await receive(update(1));
    expect(app().behind).toBe(false);
    await receive(update(2, [roll(2)]), update(3, [roll(3)]));
    expect(app()).toMatchObject({ behind: true, game: { step: 1 } });
    playing().done();
    await tick(0);
    expect(app()).toMatchObject({ behind: true, game: { step: 2 } });
    playing().done();
    await tick(0);
    expect(app()).toMatchObject({ behind: false, game: { step: 3 } });
  });

  // The reasons are about one step's state (15.29).
  it('clear the reasons with the next step, not within it (S5)', async () => {
    await receive(update(1));
    const blocked = [{ kind: 0, object: 5, reason: { key: 'k' } }];
    app().receive(message('explained', { blocked }));
    await receive(update(1));
    expect(app().explained).toEqual(blocked);
    await receive(update(2));
    expect(app().explained).toEqual([]);
  });
});

describe('an effect', () => {
  it('that ends twice leaves the next one on screen (S6)', async () => {
    await receive(update(1), update(2, [roll(2), roll(3)]));
    const first = playing();
    first.done();
    await tick(0);
    const second = playing();
    expect(second.effect).toMatchObject({ kind: 'dice', value: 3 });
    first.done();
    expect(app().playing).toBe(second);
  });

  it('whose screen closed ends by itself (S7)', async () => {
    await receive(update(1), update(2, [roll(2)]));
    expect(app().playing).not.toBeNull();
    await tick(10_000);
    expect(app()).toMatchObject({ playing: null, behind: false, game: { step: 2 } });
  });

  // 19.41: the stack row hides as its card flies off, until the view
  // without it shows.
  it('that takes a card off the stack hides its row until the view shows (S12, S13)', async () => {
    await receive(update(1), update(2, [{ kind: 'discarded', player: -1, card: 'bomb', text: 'stack', prev: 70, object: 80 }]));
    expect(app()).toMatchObject({ left: [70], playing: { effect: { kind: 'fly' } } });
    playing().done();
    await tick(0);
    expect(app()).toMatchObject({ left: [], game: { step: 2 } });
  });

  it('leaves nothing hidden, lit or placed after its view shows (S13)', async () => {
    await receive(update(1));
    useApp.setState({ placed: [{ key: 1, card: 'x', x: 0, y: 0 }], left: [1], lifted: [2], charged: [3], cost: 4 });
    await receive(update(2));
    expect(app()).toMatchObject({ placed: [], left: [], lifted: [], charged: [], cost: null });
  });
});

describe("the seat's memory", () => {
  const seat = { address: 'a:1', token: 'tok', game: 'g1', via: 'lan' as const };
  const none = { address: '', token: '', game: '', via: '' };

  // A restarted app takes its seat back (N-08).
  it('keeps the seat of the table joined (S11)', async () => {
    useApp.setState({ address: 'a:1', path: 'lan' });
    app().receive(message('welcome', { token: 'tok', seat: -1 }));
    app().receive(message('table', { game: 'g1', you: 0, seats: [], sets: [] }));
    await tick(0);
    expect(app().settings.rejoin).toEqual(seat);
  });

  it('keeps no seat at a table without a token', async () => {
    app().receive(message('table', { game: 'g1', you: 0, seats: [], sets: [] }));
    await tick(0);
    expect(saveSettings).not.toHaveBeenCalled();
  });

  // Rejoin is for a game that goes on (15.99); a tutorial has no saved
  // seat, the saved one is another game's (ADR 043).
  it.each([
    { tutorial: '', kept: none },
    { tutorial: 'controls', kept: seat },
  ])('a finished game forgets it; tutorial "$tutorial" (S8)', async ({ tutorial, kept }) => {
    useApp.setState({ tutorial, settings: { ...app().settings, rejoin: seat } });
    await receive(update(1));
    await tick(0);
    expect(app().settings.rejoin).toEqual(seat);
    await receive(update(2, null, { over: true }));
    await tick(0);
    expect(app().settings.rejoin).toEqual(kept);
  });
});

describe("another player's presence", () => {
  const point = (seat: number, x = 0.5) => {
    app().receive(message('presence', { seat, point: { x, y: 0.5 } }));
  };

  // ADR 016: a receiver drops one not renewed in 5 s.
  it('goes after 5 s without a renewal (S9)', async () => {
    point(1);
    point(2);
    await tick(4000);
    point(2, 0.6);
    await tick(1000);
    expect(app().presence).toEqual({ 2: { seat: 2, point: { x: 0.6, y: 0.5 } } });
    await tick(4000);
    expect(app().presence).toEqual({});
  });

  it('goes at once when it points at nothing, or the game is left', async () => {
    point(1);
    point(2);
    app().receive(message('presence', { seat: 1 }));
    expect(Object.keys(app().presence)).toEqual(['2']);
    app().receive(message('saved', { save: 's' }));
    expect(app().presence).toEqual({});
    // The old timer takes nothing from the next game.
    await tick(3000);
    point(2);
    await tick(3000);
    expect(Object.keys(app().presence)).toEqual(['2']);
  });
});
