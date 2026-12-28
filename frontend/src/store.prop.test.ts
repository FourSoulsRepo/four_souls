// Random runs of the store (37.7): whatever order updates, clicks and
// answers come in, the table ends where the server or the replay bar
// says. Every run is seeded, so a failure repeats: it names its seeds
// and, for a replay, its shortest list of moves.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import kindList from '../../.cache/engine/testdata/event_kinds.txt?raw';
import { closeRecord, recordStep, type RecordStep, type RecordSummary } from './bridge';
import type { GameEvent, GameView, Update } from './protocol';
import { useApp } from './store';
import { must } from './testing';

vi.mock('./bridge', () => ({ closeRecord: vi.fn(), recordStep: vi.fn(), saveSettings: vi.fn() }));
vi.mock('./net', () => ({ disconnect: vi.fn(), drop: vi.fn(), giveUp: vi.fn(), send: vi.fn() }));
vi.mock('./sounds', () => ({ playSound: vi.fn(), setSoundVolume: vi.fn(), loadSounds: vi.fn() }));

const runs = 200;
const kinds = kindList.trim().split('\n');
const speeds = ['normal', 'fast', 'slow', 'off'] as const;

// Dice is a seeded random source (mulberry32): below(n) is 0 to n-1.
interface Dice {
  below: (n: number) => number;
  one: <T>(list: readonly T[]) => T;
}
function dice(seed: number): Dice {
  let a = seed >>> 0;
  const below = (n: number) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return Math.floor((((x ^ (x >>> 14)) >>> 0) / 4294967296) * n);
  };
  return { below, one: (list) => must(list[below(list.length)]) };
}

const card = (id: number, ref = 'x') => ({ id, card: ref, role: 2, charged: true });

function randomView(turn: number, d: Dice): GameView {
  return {
    players: [0, 1].map((id) => ({ id, character: { ...card(100 + id, 'isaac'), role: 1 }, hp: d.below(3), atk: 1, cents: 0, souls: 0, in_play: [card(110 + id)], hand_size: 1, hand: [card(7)], loot_plays: 0, attacks: 0, purchases: 0, printed_hp: 2, printed_atk: 1 })),
    shop: [{ top: card(120 + d.below(3)) }],
    monsters: [{ top: card(130 + d.below(3), 'm') }],
    deck_sizes: [1, 1, 1, 0],
    discards: [null, null, null, null],
    discard_sizes: [0, 0, 0, 0],
    stack: null,
    turn: { active: d.below(2), number: turn, step: 4, loot_plays: 0, attacks: 0, purchases: 0 },
    waiting: { kind: 1, player: 0 },
  };
}

function randomEvents(d: Dice): GameEvent[] | null {
  if (d.below(8) === 0) {
    return null;
  }
  return Array.from({ length: d.below(5) }, () => ({
    kind: d.one(kinds),
    player: d.below(3) - 1,
    ...(d.below(2) ? { object: 100 + d.below(40) } : {}),
    ...(d.below(2) ? { card: d.one(['x', 'm', 'isaac']) } : {}),
    ...(d.below(2) ? { amount: d.below(5) } : {}),
    ...(d.below(3) === 0 ? { prev: 100 + d.below(40) } : {}),
    ...(d.below(3) === 0 ? { source: 100 + d.below(40) } : {}),
    ...(d.below(3) === 0 ? { by: d.below(3) } : {}),
    ...(d.below(3) === 0 ? { text: d.one(['stack', 'combat', 'loot deck top', 'from the discard', 'bonus soul']) } : {}),
    ...(d.below(4) === 0 ? { stack_id: d.below(4) } : {}),
  }));
}

// Problems gathers what went wrong over all runs, one line per kind.
function problems() {
  const seeds = new Map<string, number[]>();
  const shortest = new Map<string, string[]>();
  return {
    note: (what: string, seed: number, moves: string[] = []) => {
      seeds.set(what, [...(seeds.get(what) ?? []), seed]);
      if (moves.length < (shortest.get(what)?.length ?? Infinity)) {
        shortest.set(what, [...moves]);
      }
    },
    lines: () => [...seeds].map(([what, s]) => `${what}: ${String(s.length)} runs, seeds ${s.slice(0, 3).join(', ')}; ${(shortest.get(what) ?? []).join(' ')}`),
  };
}

const initial = useApp.getState();
const app = () => useApp.getState();
const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const animateAt = (animation: (typeof speeds)[number]) => {
  useApp.setState({ settings: { ...app().settings, animation } });
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  // Random events clash and name unknown cards; the store logs those.
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.mocked(closeRecord).mockResolvedValue();
  useApp.setState(initial, true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// 200 runs a test: under 1 s, but past 5 s on a very busy Mac (37.18). A
// test cut off there runs on and disturbs the next one.
describe('random runs of the store', { timeout: 60_000 }, () => {
  it('a live game ends on the last update, with nothing left over', async () => {
    const bad = problems();
    for (let seed = 1; seed <= runs; seed++) {
      const d = dice(seed);
      const note = (what: string) => {
        bad.note(what, seed);
      };
      const table = () => {
        app().receive({ type: 'table', data: { game: 'g', you: 0, seats: [], sets: [] } });
      };
      table();
      animateAt(d.one(speeds));
      let step = 0;
      let turn = 1;
      let last: Update | null = null;
      const shown: number[] = [];
      const stop = useApp.subscribe((s, before) => {
        if (s.game && s.game !== before.game) {
          shown.push(s.game.step);
        }
      });
      for (let i = 0; i < 25; i++) {
        const action = d.below(12);
        if (action < 8) {
          step += 1 + d.below(2);
          turn += d.below(6) === 0 ? 1 : 0;
          const undo = i > 3 && d.below(8) === 0;
          last = {
            step,
            view: randomView(turn, d),
            events: undo ? null : randomEvents(d),
            allowed: null,
            seats: [
              { seat: 0, name: 'Ann', connected: true },
              { seat: 1, name: 'Bo', connected: true },
            ],
            rollback_mode: 'god',
            ...(undo ? { rollback: { seat: d.below(2), to: Math.max(1, step - 1 - d.below(6)), undid: 1 } } : {}),
          };
          app().receive({ type: 'update', data: last });
        } else if (action === 8) {
          app().playing?.done();
        } else if (action === 9) {
          await tick(d.below(3000));
        } else if (action === 10) {
          app().receive({ type: 'error', data: { code: 'refused', message: 'no' } });
        } else if (last) {
          app().act({ player: 0, kind: 0 });
        }
      }
      await tick(1_000_000);
      stop();
      const s = app();
      // Its unchanged parts are the objects already on the table (share.ts).
      if (JSON.stringify(s.game) !== JSON.stringify(last)) {
        note('the table is not at the last update');
      }
      if (s.behind || s.playing) {
        note('playback never ends');
      }
      if (s.left.length + s.lifted.length + s.charged.length + s.placed.length > 0) {
        note('hidden cards stay hidden');
      }
      if (s.history.some((e, i) => i > 0 && e.key <= (s.history[i - 1]?.key ?? 0))) {
        note('history keys do not rise');
      }
      if (shown.some((n, i) => i > 0 && n <= (shown[i - 1] ?? 0))) {
        note('updates show out of order');
      }
      if (s.moves.some((m, i) => i > 0 && m.from <= (s.moves[i - 1]?.to ?? -1))) {
        note('moves overlap');
      }
      table();
      await tick(10_000);
      if (app().game || app().history.length > 0 || app().playing) {
        note('a new table keeps the old game');
      }
      useApp.setState(initial, true);
    }
    expect(bad.lines()).toEqual([]);
  });

  // Go answers each call on its own goroutine, so answers may swap; a
  // step may also fail to be read.
  for (const order of ['in order', 'in any order', 'some failing'] as const) {
    // eslint-disable-next-line complexity -- one random run: a switch over what the player may do
    it(`a replay ends with the bar and the table on one step, answers ${order} (FR-15, FR-16)`, async () => {
      const bad = problems();
      for (let seed = 1; seed <= runs; seed++) {
        const d = dice(seed);
        const moves: string[] = [];
        const note = (what: string) => {
          bad.note(what, seed, moves);
        };
        const steps: RecordStep[] = Array.from({ length: 12 }, (_, index) => ({ index, n: index * 2 + 1, events: randomEvents(d), view: randomView(1 + Math.floor(index / 4), d) }));
        const summary: RecordSummary = { handle: 1, path: '', game: 'g', server: '', started: 0, seats: [{ seat: 0, name: 'Ann' }, { seat: 1, name: 'Bo' }], sets: [], challenge: '', difficulty: '', cards: [], steps: steps.length, turns: [] };
        let free = 0;
        let watching = true;
        vi.mocked(recordStep).mockImplementation(
          (i) =>
            new Promise((resolve, reject) => {
              const now = Date.now();
              const at = order === 'in any order' ? now + d.below(30) : Math.max(now + d.below(30), free);
              free = at;
              const fails = order === 'some failing' && !watching && d.below(4) === 0;
              setTimeout(() => {
                const step = steps.at(i);
                if (step && !fails) {
                  resolve(step);
                } else {
                  reject(new Error('unreadable'));
                }
              }, at - now);
            }),
        );
        animateAt(d.one(speeds));
        void app().watch(summary);
        await tick(100);
        watching = false;
        const count = 2 + d.below(8);
        for (let i = 0; i < count; i++) {
          const at = app().replay?.at ?? 0;
          switch (d.below(10)) {
            case 0:
            case 1:
              moves.push('next');
              void app().replayStep(1);
              break;
            case 2:
              moves.push('back');
              void app().replayStep(-1);
              break;
            case 3: {
              const to = d.below(12);
              moves.push(`to${String(to)}`);
              void app().replayTo(to);
              break;
            }
            case 4:
              // The next turn may be the next step: it plays as one.
              moves.push(`to${String(at + 1)}`);
              void app().replayTo(at + 1);
              break;
            case 5:
            case 6: {
              const on = d.below(2) === 1;
              moves.push(on ? 'play' : 'pause');
              app().replayPlay(on);
              break;
            }
            case 7: {
              const seat = d.below(2);
              moves.push(`seat${String(seat)}`);
              void app().replaySeat(seat);
              break;
            }
            case 8: {
              const show = d.below(2) === 1;
              moves.push(show ? 'show' : 'hide');
              void app().replayHands(show);
              break;
            }
            default: {
              const ms = d.below(400);
              moves.push(`+${String(ms)}ms`);
              await tick(ms);
            }
          }
        }
        app().replayPlay(false);
        moves.push('pause');
        await tick(1_000_000);
        const s = app();
        const want = s.replay ? steps.at(s.replay.at)?.n : undefined;
        if (s.game?.step !== want) {
          note('the table is not at the step of the bar');
        }
        if (s.behind || s.playing) {
          note('playback never ends');
        }
        if ((s.game?.view.players[0]?.hand !== undefined) !== s.replay?.hands) {
          note('the hands do not follow the switch');
        }
        if (s.history.some((e) => (e.step ?? 0) > (want ?? 0))) {
          note('the history goes past the step');
        }
        app().leaveReplay();
        await tick(10_000);
        if (app().game || app().replay) {
          note('leaving keeps the replay');
        }
        useApp.setState(initial, true);
      }
      expect(bad.lines()).toEqual([]);
    });
  }
});
