import { describe, expect, it } from 'vitest';
import { entriesFor, n } from './fixture';
import { lookGroups, lookedAt } from './look';

describe('lookedAt', () => {
  it('gives the looker the cards, and others only that a card was seen (V-07)', () => {
    const events = [
      { kind: 'looked_at', player: 0, object: 9, card: 'a_dime', private: true },
      { kind: 'looked_at', player: 1, private: true },
      { kind: 'looted', player: 0, card: 'a_nickel' },
    ];
    expect(lookedAt(events, 0)).toEqual([{ id: 9, card: 'a_dime' }]);
    expect(lookedAt(events, 1)).toEqual([]);
    const mine = entriesFor(events, 1, 0, n, 0);
    expect(mine[0]).toMatchObject({ text: 'You look at A_DIME', card: 'a_dime' });
    expect(mine[1]?.text).toBe('Bo looks at a card');
  });

  it('shows a card looked at twice in one update once (19.13)', () => {
    const events = [
      { kind: 'looked_at', player: 0, object: 361, card: 'library_card', private: true },
      { kind: 'looked_at', player: 0, object: 361, card: 'library_card', private: true },
      { kind: 'looked_at', player: 0, object: 430, card: 'a_dime', private: true },
    ];
    expect(lookedAt(events, 0)).toEqual([
      { id: 361, card: 'library_card' },
      { id: 430, card: 'a_dime' },
    ]);
  });

  it('leaves out the cards a choice showed just before (19.130)', () => {
    const events = [
      { kind: 'looked_at', player: 0, object: 7, card: 'a_dime', private: true },
      { kind: 'looked_at', player: 0, object: 8, card: 'bomb', private: true },
    ];
    expect(lookedAt(events, 0, new Set(['a_dime', 'bomb']))).toEqual([]);
    expect(lookedAt(events, 0, new Set(['bomb']))).toEqual([{ id: 7, card: 'a_dime' }]);
    // The history still tells the look.
    expect(entriesFor(events, 1, 0, n, 0)[0]).toMatchObject({ text: 'You look at A_DIME' });
  });

  it('keeps whose hand a card is from; a deck card has no owner (19.71)', () => {
    const events = [
      { kind: 'looked_at', player: 0, object: 7, card: 'a_dime', private: true, by: 2 },
      { kind: 'looked_at', player: 0, object: 8, card: 'a_penny', private: true, by: 3 },
      { kind: 'looked_at', player: 0, object: 9, card: 'a_nickel', private: true },
    ];
    const looked = lookedAt(events, 0);
    expect(looked).toEqual([
      { id: 7, card: 'a_dime', owner: 1 },
      { id: 8, card: 'a_penny', owner: 2 },
      { id: 9, card: 'a_nickel' },
    ]);
    expect(looked[2]).not.toHaveProperty('owner');
  });

  it('groups hand cards by owner in event order; deck cards in one group (19.71)', () => {
    const groups = lookGroups([
      { id: 1, card: 'a', owner: 2 },
      { id: 2, card: 'b', owner: 1 },
      { id: 3, card: 'c', owner: 2 },
      { id: 4, card: 'd' },
    ]);
    expect(groups.map((g) => [g.owner, g.cards.map((c) => c.id)])).toEqual([
      [2, [1, 3]],
      [1, [2]],
      [undefined, [4]],
    ]);
  });
});
