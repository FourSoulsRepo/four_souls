import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Update } from '../protocol';
import { createConnectionWatch, onReturn, tellsNothing, type ConnectionWatch } from './connectionWatch';

// The times are UC-07, 1g: 5 s after a move, 30 s of silence, 10 s for
// the answer. Each may run one tick (1 s) over.
let watch: ConnectionWatch;
const ask = vi.fn<() => void>();
const lost = vi.fn<() => void>();
const tick = (ms: number) => {
  vi.advanceTimersByTime(ms);
};
// sleep passes time in which no timer runs.
const sleep = (ms: number) => {
  vi.setSystemTime(Date.now() + ms);
};
const calls = () => [ask.mock.calls.length, lost.mock.calls.length];

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  watch = createConnectionWatch({ ask, lost });
  watch.start();
});

afterEach(() => {
  watch.stop();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the connection watch', () => {
  it('asks after 30 s of silence, and gives up 10 s later', () => {
    tick(29_000);
    expect(calls()).toEqual([0, 0]);
    tick(2000);
    expect(calls()).toEqual([1, 0]);
    tick(8000);
    expect(calls()).toEqual([1, 0]);
    tick(3000);
    expect(calls()).toEqual([1, 1]);
  });

  it('asks 5 s after a move with no answer, counted from the first', () => {
    watch.acted();
    tick(3000);
    watch.acted();
    tick(1000);
    expect(calls()).toEqual([0, 0]);
    tick(2000);
    expect(calls()).toEqual([1, 0]);
  });

  it('anything the server says ends every wait', () => {
    watch.acted();
    tick(4000);
    watch.heard();
    tick(20_000);
    expect(calls()).toEqual([0, 0]);
    watch.check();
    tick(9000);
    watch.heard();
    tick(20_000);
    expect(calls()).toEqual([1, 0]);
  });

  it('a wake from sleep asks at once', () => {
    tick(2000);
    sleep(60 * 60_000);
    tick(1000);
    expect(calls()).toEqual([1, 0]);
  });

  it('a clock set back asks and goes on', () => {
    sleep(-60 * 60_000);
    tick(1000);
    expect(calls()).toEqual([1, 0]);
    tick(11_000);
    expect(calls()).toEqual([1, 1]);
  });

  it('a sleep during the question gives the answer its whole time again', () => {
    watch.check();
    tick(2000);
    sleep(60 * 60_000);
    tick(9000);
    expect(calls()).toEqual([1, 0]);
    tick(3000);
    expect(calls()).toEqual([1, 1]);
  });

  // A browser may run a hidden page's timers once a minute.
  it('ticks that are always late still find a dead connection', () => {
    for (let i = 0; i < 3; i++) {
      sleep(60_000);
      tick(1000);
    }
    expect(calls()).toEqual([1, 1]);
  });

  it('one question at a time', () => {
    watch.check();
    watch.check();
    watch.acted();
    tick(7000);
    expect(calls()).toEqual([1, 0]);
  });

  it('does nothing while stopped, and starts afresh', () => {
    watch.acted();
    watch.check();
    watch.stop();
    watch.check();
    tick(60_000);
    expect(calls()).toEqual([1, 0]);
    watch.start();
    tick(29_000);
    expect(calls()).toEqual([1, 0]);
  });
});

describe('tellsNothing', () => {
  const shown = { step: 3, events: [{ kind: 'x' }], view: { players: [{ id: 0, hp: 2 }] }, allowed: null, seats: [{ seat: 0, name: 'A', connected: true }] } as unknown as Update;
  const answer = { ...structuredClone(shown), events: null };

  it('is true for the state on the table, whatever events brought it', () => {
    expect(tellsNothing(shown, answer)).toBe(true);
  });

  it('is false for any news', () => {
    expect(tellsNothing(null, answer)).toBe(false);
    expect(tellsNothing(shown, { ...answer, step: 4 })).toBe(false);
    expect(tellsNothing(shown, { ...answer, events: shown.events })).toBe(false);
    expect(tellsNothing(shown, { ...answer, seats: [{ seat: 0, name: 'A', connected: false }] })).toBe(false);
    expect(tellsNothing(shown, { ...answer, pause: { away: [1], votes: [] } })).toBe(false);
  });
});

describe('onReturn', () => {
  it('calls back when the network or the window is there again, not when it goes', () => {
    const page = Object.assign(new EventTarget(), { visibilityState: 'hidden' });
    const win = new EventTarget();
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', page);
    const back = vi.fn<() => void>();
    const off = onReturn(back);
    page.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(new Event('offline'));
    expect(back).toHaveBeenCalledTimes(0);
    page.visibilityState = 'visible';
    page.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(new Event('online'));
    expect(back).toHaveBeenCalledTimes(2);
    off();
    win.dispatchEvent(new Event('online'));
    expect(back).toHaveBeenCalledTimes(2);
  });
});
