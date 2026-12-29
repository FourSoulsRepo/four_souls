// Leaving a game and failing safely (37.6): nothing of an old game
// stays in the store, and one bad update never locks the table.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeRecord, logError, recordStep, saveSettings, stopHosting, stopTutorialServer, type RecordSummary } from './bridge';
import { clashes, resetClaims } from './animations';
import { unknownCard } from './cards';
import { emptyLobby } from './lobby';
import { send } from './net';
import type { GameEvent, GameView, Update } from './protocol';
import { useApp, type Playing } from './store';
import { message } from './testing';

vi.mock('./bridge', () => ({ closeRecord: vi.fn(), logError: vi.fn(), recordStep: vi.fn(), saveSettings: vi.fn(), stopHosting: vi.fn(), stopTutorialServer: vi.fn() }));
vi.mock('./net', () => ({ disconnect: vi.fn(), drop: vi.fn(), giveUp: vi.fn(), send: vi.fn() }));
vi.mock('./sounds', () => ({ playSound: vi.fn(), setSoundVolume: vi.fn(), loadSounds: vi.fn() }));

type State = ReturnType<typeof useApp.getState>;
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
const update = (step: number, events: GameEvent[] | null = null, more: Partial<Update> = {}): Update => ({ step, events, view, allowed: null, seats: [{ seat: 0, name: 'Ann', connected: true }], ...more });
const summary: RecordSummary = { handle: 7, path: '', game: 'g', server: '', started: 0, seats: [{ seat: 0, name: 'Ann' }], sets: [], challenge: '', difficulty: '', cards: [], steps: 3, turns: [] };
const receive = (u: Update) => {
  app().receive(message('update', u));
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  vi.resetAllMocks();
  vi.mocked(closeRecord).mockResolvedValue();
  vi.mocked(saveSettings).mockImplementation((s) => Promise.resolve(s));
  vi.mocked(stopHosting).mockResolvedValue();
  vi.mocked(stopTutorialServer).mockResolvedValue();
  resetClaims();
  useApp.setState(initial, true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// The app's own fields, which outlive a game. A new field of the store
// is the game's until it is listed here, with why it may stay.
const stays = new Set<keyof State>([
  // What the app loaded.
  'settings', 'cards', 'cardSets', 'languages', 'dice', 'mats', 'backs', 'icons',
  // The menus: what is open there, and which servers are up.
  'playOpen', 'path', 'recentStatus', 'lan', 'rejoinable',
  // The server last joined: the finished game's record is there.
  'address',
  // Windows over every screen, until the player answers them.
  'notice', 'closeAsk',
  // Where the way out leads to.
  'screen',
]);
// While the connection stays, so does the lobby; hosting and the guide
// end with quit alone: a tutorial's guide starts before its table comes.
const online = ['connected', 'lobby', 'hosting', 'autoJoin', 'reconnecting', 'lostLong', 'guide', 'guideLooked', 'tutorial'] as const;

// real are the values the way out itself reads.
const playing: Playing = { effect: { kind: 'sound', sound: 'soulGain' }, scale: 1, key: 1, done: () => undefined };
const real: Partial<State> = {
  game: update(9),
  playing,
  replay: { summary, at: 0, speed: 1, playing: false, hands: true, bar: true, seat: 0 },
  lobby: { ...emptyLobby, table: { game: 'g', you: 0, seats: [], sets: [] } },
  guide: { steps: [], index: 0 },
  hosting: { port: 1, addresses: [] },
};

// other is a value of the field's own kind that is not its first one.
function other(first: unknown): unknown {
  switch (typeof first) {
    case 'string':
      return `${first}old`;
    case 'number':
      return first + 1;
    case 'boolean':
      return !first;
    default:
      return Array.isArray(first) ? ['old'] : { old: true };
  }
}

const field = (s: State, k: keyof State): unknown => new Map<string, unknown>(Object.entries(s)).get(k);
const fields = (Object.keys(initial) as (keyof State)[]).filter((k) => typeof field(initial, k) !== 'function' && !stays.has(k));

// The ways out of a game: where they start, and what may stay.
const ways: { way: string; from?: Partial<State>; keeps?: readonly (keyof State)[]; out: () => unknown }[] = [
  { way: 'quit', out: () => app().quit() },
  { way: 'Main menu on the crash screen', out: () => { app().crashMenu(); } },
  { way: 'Leave at the table', from: { hosting: null, tutorial: '' }, keeps: online, out: () => app().leaveTable() },
  { way: 'the end of a replay', keeps: online, out: () => { app().leaveReplay(); } },
  { way: 'the game ended by its host', from: { tutorial: '' }, keeps: online, out: () => { app().receive(message('notice', { kind: 'game_ended' })); } },
  { way: 'the game saved for later', keeps: online, out: () => { app().receive(message('saved', { save: 's' })); } },
  { way: 'the next table', keeps: online, out: () => { app().receive(message('table', { game: 'n', you: 0, seats: [], sets: [] })); } },
];

describe('a left game leaves nothing behind (FR-03, FR-04)', () => {
  it.each(ways)('$way', async ({ from, keeps = [], out }) => {
    const old = Object.fromEntries(fields.map((k) => [k, other(field(initial, k))]));
    useApp.setState({ ...old, ...real, screen: 'game', ...from });
    await out();
    await tick(10_000);
    const now = app();
    const left = fields.filter((k) => !keeps.includes(k) && JSON.stringify(field(now, k)) !== JSON.stringify(field(initial, k)));
    expect(left).toEqual([]);
  });

  it('the update being played does not come back, nor do its effects', async () => {
    app().receive(message('table', { game: 'g', you: 0, seats: [], sets: [] }));
    receive(update(1));
    receive(update(2, [{ kind: 'dice_rolled', player: 0, amount: 4 }, { kind: 'turn_started', player: 0 }]));
    await tick(10);
    expect(app().playing?.effect.kind).toBe('dice');
    const seen: string[] = [];
    const stop = useApp.subscribe((s) => {
      if (s.screen === 'menu') {
        seen.push(s.playing?.effect.kind ?? '', s.game ? 'game' : '');
      }
    });
    await app().quit();
    await tick(60_000);
    stop();
    expect(seen.filter((x) => x !== '')).toEqual([]);
    expect(app()).toMatchObject({ screen: 'menu', game: null, history: [] });
  });
});

describe('one bad update (FR-12)', () => {
  it('still shows, and the next one plays', async () => {
    receive(update(1));
    // An event the client cannot read: its effects and its words fail.
    receive(update(2, [null as unknown as GameEvent]));
    await tick(10_000);
    expect(app()).toMatchObject({ behind: false, game: { step: 2 } });
    expect(vi.mocked(logError).mock.calls.length).toBeGreaterThan(0);
    receive(update(3, [{ kind: 'dice_rolled', player: 0, amount: 4 }]));
    await tick(10);
    expect(app().playing?.effect.kind).toBe('dice');
    await tick(10_000);
    expect(app()).toMatchObject({ behind: false, game: { step: 3 } });
  });
});

describe('a jump (FR-46)', () => {
  it('a rollback takes a choice\'s cards away too', async () => {
    receive(update(5, null, { rollback_mode: 'god' }));
    await tick(10);
    const box = {} as DOMRect;
    useApp.setState({ flight: { key: 1, deck: 'loot', scale: 1, cards: [], under: 0 }, kept: { key: 2, card: 'x', box, zone: 'z', step: 5 } });
    receive(update(6, null, { rollback_mode: 'god', rollback: { seat: 0, to: 4, undid: 1 } }));
    await tick(10);
    expect(app()).toMatchObject({ jumped: true, flight: null, kept: null });
  });

  it('a step played again after a jump back shows its card again', async () => {
    const events: GameEvent[][] = [[], [{ kind: 'card_revealed', player: 0, card: 'fly', object: 9 }], []];
    vi.mocked(recordStep).mockImplementation((i) => Promise.resolve({ index: i, n: i + 1, events: events.at(i) ?? [], view }));
    useApp.setState({ cards: new Map([['fly', { ...unknownCard('fly'), kind: 'monster' }]]) });
    await app().watch(summary);
    const shown: string[] = [];
    const stop = useApp.subscribe((s, before) => {
      if (s.playing && s.playing !== before.playing) {
        shown.push(s.playing.effect.kind);
      }
    });
    for (let i = 0; i < 2; i++) {
      await app().replayTo(1);
      await tick(10_000);
      await app().replayTo(0);
      await tick(10);
    }
    stop();
    expect(shown).toEqual(['reveal', 'reveal']);
    expect(clashes).toEqual([]);
  });
});

describe('Back to the table (UC-63)', () => {
  it('stops what plays and asks the server for the state', async () => {
    useApp.setState({ connected: true });
    receive(update(1));
    receive(update(2, [{ kind: 'dice_rolled', player: 0, amount: 4 }]));
    await tick(10);
    app().redraw();
    expect(app().playing).toBeNull();
    expect(vi.mocked(send).mock.calls).toEqual([['resync', {}]]);
    receive(update(2));
    await tick(10);
    expect(app()).toMatchObject({ behind: false, game: { step: 2 } });
  });

  it('draws the same update when nothing new will come', async () => {
    receive(update(1));
    await tick(10);
    // The next update still plays as the connection is gone.
    receive(update(2, [{ kind: 'dice_rolled', player: 0, amount: 4 }]));
    await tick(10);
    const before = app().game;
    app().redraw();
    expect(app()).toMatchObject({ behind: false, playing: null });
    expect(app().game).not.toBe(before);
    expect(app().game).toEqual(before);
    expect(send).not.toHaveBeenCalled();
  });

  it('reads the step of a replay again; an unreadable one is drawn as it is', async () => {
    vi.mocked(recordStep).mockResolvedValue({ index: 0, n: 1, events: [], view });
    await app().watch(summary);
    for (const fails of [false, true]) {
      if (fails) {
        vi.mocked(recordStep).mockRejectedValue(new Error('disk'));
      }
      const before = app().game;
      app().redraw();
      await tick(10);
      expect(app().game).not.toBe(before);
      expect(app().game?.step).toBe(1);
    }
  });
});
