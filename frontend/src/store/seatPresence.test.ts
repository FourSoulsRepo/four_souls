import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Presence } from '../protocol';
import { createSeatPresence, presenceLife, presenceRenew } from './seatPresence';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const at = (seat: number, x = 0.5): Presence => ({ seat, point: { x, y: 0.5 } });
const make = () => {
  let seats: Record<number, Presence> = {};
  const p = createSeatPresence((now) => {
    seats = now;
  });
  return { ...p, seats: () => seats };
};

// ADR 016: a receiver drops a presence not renewed in 5 s; one lost
// renewal must not end it.
it('lives 5 s, more than two renewals', () => {
  expect(presenceLife).toBe(5000);
  expect(2 * presenceRenew).toBeLessThan(presenceLife);
});

it('each seat shows its last one until its own time is up', () => {
  const p = make();
  p.receive(at(1));
  vi.advanceTimersByTime(2000);
  p.receive(at(2));
  p.receive(at(1, 0.7));
  vi.advanceTimersByTime(4999);
  expect(p.seats()).toEqual({ 1: at(1, 0.7), 2: at(2) });
  p.receive(at(2, 0.1));
  vi.advanceTimersByTime(1);
  expect(p.seats()).toEqual({ 2: at(2, 0.1) });
});

it('one that points at nothing goes at once, and its timer with it', () => {
  const p = make();
  p.receive(at(1));
  vi.advanceTimersByTime(3000);
  p.receive({ seat: 1 });
  expect(p.seats()).toEqual({});
  p.receive(at(1));
  vi.advanceTimersByTime(3000);
  expect(p.seats()).toEqual({ 1: at(1) });
});

it('clear forgets every seat and timer', () => {
  const p = make();
  p.receive(at(1));
  p.receive(at(2));
  p.clear();
  expect(p.seats()).toEqual({});
  expect(vi.getTimerCount()).toBe(0);
});
