// The replay player alone, with answers that come when the test says.
// store.prop.test.ts runs it at random inside the store.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { RecordStep, RecordSummary } from '../bridge';
import type { GameView } from '../protocol';
import type { Replaying } from '../replay';
import { must } from '../testing';
import { atStart, createReplayPlayer } from './replayPlayer';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const settle = async () => {
  await vi.advanceTimersByTimeAsync(0);
};
const view = { players: [{ id: 0, hand_size: 1, hand: [{ id: 7, card: 'a_penny' }] }], waiting: { kind: 1, player: 0 } } as unknown as GameView;
const summary = { seats: [], steps: 6 } as unknown as RecordSummary;

// start opens a record of six steps, 1 to 6, and logs what the table is
// told: "play 2", "jump 1".
async function start() {
  const state: { replay: Replaying | null; error: string } = { replay: atStart(summary), error: '' };
  const log: string[] = [];
  const asked: { index: number; give: () => Promise<void>; fail: () => Promise<void> }[] = [];
  let idle: () => void = () => undefined;
  const player = createReplayPlayer({
    get: () => state,
    set: (patch) => Object.assign(state, patch),
    read: (index) =>
      new Promise((resolve, reject) => {
        const step: RecordStep = { index, n: index + 1, events: [{ kind: 'x', player: 0 }], view };
        asked.push({
          index,
          give: () => {
            resolve(step);
            return settle();
          },
          fail: () => {
            reject(new Error('unreadable'));
            return settle();
          },
        });
      }),
    play: (u) => log.push(`play ${String(u.step)}`),
    jump: (u) => log.push(`jump ${String(u.step)}${u.view.players[0]?.hand ? '' : ' hidden'}`),
    idle: () => new Promise((resolve) => (idle = resolve)),
  });
  const next = async () => {
    await settle();
    return must(asked.shift());
  };
  void player.again();
  await (await next()).give();
  const effectsEnd = () => {
    idle();
    return settle();
  };
  return { player, state, log, asked, next, effectsEnd };
}

it('a record starts at its first step, with every hand shown', async () => {
  const r = await start();
  expect(r.log).toEqual(['jump 1']);
  expect(r.state.replay).toMatchObject({ at: 0, speed: 1, playing: false, hands: true, bar: true, seat: 0 });
});

// ADR 031, 4.2 and 4.3.
it('one step forward plays; back, far or past the end jumps', async () => {
  const r = await start();
  for (const [index, want] of [[1, 'play 2'], [0, 'jump 1'], [3, 'jump 4'], [99, 'jump 6']] as const) {
    void r.player.to(index);
    await (await r.next()).give();
    expect(r.log.at(-1)).toBe(want);
  }
  expect(r.state.replay?.at).toBe(5);
  void r.player.to(5);
  void r.player.step(1);
  await settle();
  expect(r.asked).toEqual([]);
});

it('a move of a record closed meanwhile is dropped', async () => {
  const r = await start();
  void r.player.to(3);
  const late = await r.next();
  r.player.stop();
  r.state.replay = atStart(summary);
  await late.give();
  expect(r.log).toEqual(['jump 1']);
  expect(r.state.replay.at).toBe(0);
  // Its unread answer does not hold the new record.
  void r.player.to(2);
  expect((await r.next()).index).toBe(2);
});

// ADR 031, 4.6: 0.8 s after a step with events.
it('the autoplay waits for the effects, then a pause', async () => {
  const r = await start();
  r.player.play(true);
  await (await r.next()).give();
  expect(r.log.at(-1)).toBe('play 2');
  await vi.advanceTimersByTimeAsync(5000);
  expect(r.asked).toEqual([]);
  await r.effectsEnd();
  await vi.advanceTimersByTimeAsync(799);
  expect(r.asked).toEqual([]);
  await vi.advanceTimersByTimeAsync(1);
  expect(r.asked.map((a) => a.index)).toEqual([2]);
});

it('a jump during the autoplay stops it, and drops the step it was reading', async () => {
  const r = await start();
  r.player.play(true);
  const reading = await r.next();
  void r.player.to(4);
  await reading.give();
  await (await r.next()).give();
  await r.effectsEnd();
  await vi.advanceTimersByTimeAsync(5000);
  expect(r.log).toEqual(['jump 1', 'jump 5']);
  expect(r.state.replay).toMatchObject({ at: 4, playing: false });
  expect(r.asked).toEqual([]);
});

// ADR 031, 4.10: the table turns at once and the autoplay goes on.
it('showing a step again keeps the autoplay', async () => {
  const r = await start();
  r.player.play(true);
  await (await r.next()).give();
  const again = r.player.again();
  await (await r.next()).give();
  expect(await again).toBe(true);
  expect(r.log).toEqual(['jump 1', 'play 2', 'jump 2']);
  expect(r.state.replay).toMatchObject({ at: 1, playing: true });
  await r.effectsEnd();
  await vi.advanceTimersByTimeAsync(800);
  expect(r.asked.map((a) => a.index)).toEqual([2]);
});

it('hands are hidden on the step shown and on the next ones, and it pauses', async () => {
  const r = await start();
  r.state.replay = { ...must(r.state.replay), playing: true };
  void r.player.hands(false);
  expect(r.state.replay).toMatchObject({ hands: true, playing: false });
  await (await r.next()).give();
  void r.player.to(3);
  await (await r.next()).give();
  expect(r.log).toEqual(['jump 1', 'jump 1 hidden', 'jump 4 hidden']);
  expect(r.state.replay.hands).toBe(false);
});

it('a step that cannot be read says why and stays; the next move works', async () => {
  const r = await start();
  const again = r.player.again();
  await (await r.next()).fail();
  expect(await again).toBe(false);
  expect(r.state.error).toBe('unreadable');
  void r.player.step(1);
  await (await r.next()).give();
  expect(r.state).toMatchObject({ error: '', replay: { at: 1 } });
});

it('does nothing without a record', async () => {
  const r = await start();
  r.player.stop();
  r.state.replay = null;
  r.player.play(true);
  void r.player.to(2);
  void r.player.step(1);
  expect(await r.player.again()).toBe(false);
  expect(r.asked).toEqual([]);
  expect(r.state.replay).toBeNull();
});
