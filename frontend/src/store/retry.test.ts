import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRetry } from './retry';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('createRetry', () => {
  // The waits and the 30 s are UC-07, 1c.
  it('waits 0, 1, 2, 4 s and shows the dialog after 30 s', async () => {
    const at: number[] = [];
    const t0 = Date.now();
    const on = vi.fn();
    const r = createRetry({
      attempt: () => {
        at.push(Date.now() - t0);
        return Promise.resolve(false);
      },
      on,
    });
    r.start();
    expect(on).toHaveBeenLastCalledWith({ reconnecting: true, lostLong: false });
    await vi.advanceTimersByTimeAsync(8000);
    expect(at).toEqual([0, 1000, 3000, 7000]);
    await vi.advanceTimersByTimeAsync(22000);
    expect(on).toHaveBeenLastCalledWith({ reconnecting: true, lostLong: true });
    r.stop();
    const n = at.length;
    await vi.advanceTimersByTimeAsync(60000);
    expect(at).toHaveLength(n);
    expect(on).toHaveBeenLastCalledWith({ reconnecting: false, lostLong: false });
  });

  it('an attempt that never answers does not hold the next run (FR-02)', async () => {
    const attempt = vi.fn<() => Promise<boolean>>().mockReturnValueOnce(new Promise(() => undefined)).mockResolvedValue(true);
    const r = createRetry({ attempt, on: vi.fn() });
    r.start();
    await vi.advanceTimersByTimeAsync(1);
    r.stop();
    r.start();
    await vi.advanceTimersByTimeAsync(1);
    expect(attempt).toHaveBeenCalledTimes(2);
    expect(r.active()).toBe(false);
  });

  it('a late answer of a stopped run does not touch the next one', async () => {
    let answer: (done: boolean) => void = () => undefined;
    const attempt = vi.fn<() => Promise<boolean>>().mockReturnValueOnce(new Promise((r) => (answer = r))).mockResolvedValue(false);
    const r = createRetry({ attempt, on: vi.fn() });
    r.start();
    await vi.advanceTimersByTimeAsync(1);
    r.stop();
    r.start();
    answer(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(r.active()).toBe(true);
    r.stop();
  });

  it('now tries at once, one attempt at a time; start twice is one run', async () => {
    const attempt = vi.fn<() => Promise<boolean>>().mockResolvedValue(false);
    const r = createRetry({ attempt, on: vi.fn() });
    await r.now(); // nothing runs yet
    expect(attempt).not.toHaveBeenCalled();
    r.start();
    r.start();
    await vi.advanceTimersByTimeAsync(1);
    expect(attempt).toHaveBeenCalledTimes(1);
    await Promise.all([r.now(), r.now()]);
    expect(attempt).toHaveBeenCalledTimes(2);
    r.stop();
  });
});
