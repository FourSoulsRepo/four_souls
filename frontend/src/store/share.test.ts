import { describe, expect, it } from 'vitest';
import { share } from './share';
import { must } from '../testing';

// tree is a table as an update brings it: always fresh objects.
const tree = () => ({
  turn: { number: 3, active: 0 },
  players: [
    { id: 0, cents: 3, hand: [{ id: 11, card: 'bomb' }], in_play: [{ id: 1, card: 'd6' }, { id: 2, card: 'dagger' }, { id: 3, card: 'halo' }] },
    { id: 1, cents: 5, in_play: [{ id: 4, card: 'pyro', counters: [{ name: 'charge', count: 1 }] }] },
  ],
  shop: [{ top: { id: 20, card: 'battery' } }, { top: null }],
});

// frozen fails a write to any part of v.
function frozen<T>(v: T): T {
  if (typeof v === 'object' && v !== null) {
    Object.values(v).forEach(frozen);
    Object.freeze(v);
  }
  return v;
}

describe('share', () => {
  it('gives the old tree when nothing changed', () => {
    const prev = frozen(tree());
    expect(share(prev, frozen(tree()))).toBe(prev);
  });

  it('gives new objects only on the way to a change', () => {
    const prev = frozen(tree());
    const next = tree();
    must(next.players[1]).cents = 6;
    const out = share(prev, frozen(next));
    expect(out).toEqual(next);
    expect(out).not.toBe(prev);
    expect(out.players).not.toBe(prev.players);
    expect(out.players[1]).not.toBe(prev.players[1]);
    expect(out.players[0]).toBe(prev.players[0]);
    expect(must(out.players[1]).in_play).toBe(must(prev.players[1]).in_play);
    expect(out.turn).toBe(prev.turn);
    expect(out.shop).toBe(prev.shop);
  });

  it('sees a change deep in a card', () => {
    const cards = (count: number) => [{ id: 4, card: 'pyro', counters: [{ name: 'charge', count }] }, { id: 5, card: 'd6', counters: [] }];
    const prev = frozen(cards(1));
    const out = share(prev, cards(2));
    expect(out).toEqual(cards(2));
    expect(out[0]).not.toBe(prev[0]);
    expect(out[1]).toBe(prev[1]);
  });

  it('keeps the other cards when one comes, leaves or moves', () => {
    const [a, b, c] = [{ id: 1, n: 1 }, { id: 2, n: 1 }, { id: 3, n: 1 }];
    const fresh = (...list: { id: number; n: number }[]) => list.map((x) => ({ ...x }));
    const prev = frozen([a, b, c]);
    const parts = (next: { id: number; n: number }[]) => {
      const out = share(prev, frozen(next));
      expect(out).toEqual(next);
      return out;
    };
    const less = parts(fresh(a, c));
    expect(less[0]).toBe(a);
    expect(less[1]).toBe(c);
    const more = parts([{ id: 9, n: 1 }, ...fresh(a, b, c)]);
    expect(more.slice(1).every((x, i) => x === prev.at(i))).toBe(true);
    const moved = parts(fresh(c, a, b));
    expect(moved).not.toBe(prev);
    expect(moved[0]).toBe(c);
    expect(parts([])).not.toBe(prev);
  });

  it('matches lists without ids by place', () => {
    const prev = frozen([[1, 2], [3]]);
    const out = share(prev, [[1, 2], [4]]);
    expect(out).toEqual([[1, 2], [4]]);
    expect(out[0]).toBe(prev[0]);
    expect(share(frozen([1, 2]), [1, 2, 3])).toEqual([1, 2, 3]);
    expect(share(frozen([1, 2, 3]), [1, 2])).toEqual([1, 2]);
  });

  it('tells a missing key from an undefined one, and a list from an object', () => {
    const missing = share<{ a: number; b?: undefined }>(frozen({ a: 1, b: undefined }), { a: 1 });
    expect('b' in missing).toBe(false);
    const there = share<{ a: number; b?: undefined }>(frozen({ a: 1 }), { a: 1, b: undefined });
    expect('b' in there).toBe(true);
    // The same number of keys, another key.
    expect(share<object>(frozen({ a: undefined }), { b: undefined })).toEqual({ b: undefined });
    expect(share<unknown>(frozen({}), [])).toEqual([]);
    expect(share<unknown>(frozen([]), {})).toEqual({});
    expect(share<unknown>(frozen({ a: null }), { a: {} })).toEqual({ a: {} });
    expect(share<unknown>(frozen({ a: {} }), { a: null })).toEqual({ a: null });
  });

  it('has nothing to keep without an old tree', () => {
    const next = frozen(tree());
    expect(share(null, next)).toBe(next);
    expect(share(undefined, next)).toBe(next);
  });
});
