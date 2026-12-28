import { describe, expect, it } from 'vitest';
import { cardLines, shownCounters, sourcesOf } from './cardLines';
import type { MonsterStats, StatSource } from './protocol';

const names = new Map([
  ['polyphemus', 'Polyphemus'],
  ['soul_heart', 'Soul Heart'],
  ['cain', 'Cain'],
  ['sibling_rivalry', 'Sibling Rivalry'],
]);
const name = (ref: string | undefined) => (ref ? (names.get(ref) ?? ref) : 'a hidden card');

const poly: StatSource = { stat: 'atk', source: 5, card: 'polyphemus', amount: 2, lasts: 'in_play' };
const heart: StatSource = { stat: 'shield', source: 8, card: 'soul_heart', amount: 1, lasts: 'turn' };
const rivalry: StatSource = { stat: 'next_attack_helper', source: 9, card: 'sibling_rivalry', amount: 1, lasts: 'turn' };
const monster: MonsterStats = { hp: 3, dc: 4, atk: 3, printed_hp: 3, printed_dc: 4, printed_atk: 1 };

describe('cardLines', () => {
  it('says nothing for a plain card', () => {
    expect(cardLines({}, name, '')).toEqual({ stats: [], counters: [] });
    expect(cardLines({ stats: { hp: 2, atk: 1 }, monster: undefined }, name, '')).toEqual({ stats: [], counters: [] });
  });

  // 19.111, then 15.92, 14.33, 19.180; the words are en.json's.
  it('names the copied cards first, then the sums, the rewards and the owed attack', () => {
    const m = { ...monster, sources: [poly], rewards: [{ kind: 'cents' as const, amount: 1 }] };
    expect(cardLines({ monster: m, copies: ['cain', 'soul_heart'], must: true }, name, '').stats).toEqual([
      'Copy of Cain',
      'Copy of Soul Heart',
      'ATK 3 = 1 printed + 2 Polyphemus',
      'Rewards this turn: 1¢',
      'Must be attacked this turn',
    ]);
  });

  it("sums a character's stats from its print", () => {
    expect(cardLines({ stats: { hp: 2, atk: 3, printed_hp: 2, printed_atk: 1, sources: [poly] } }, name, '').stats).toEqual(['ATK 3 = 1 printed + 2 Polyphemus']);
  });

  // 18.26: fear lies on the player, and shows with the card's counters.
  it('names the counters a card has, then the fear', () => {
    const counters = [{ name: 'egg', count: 2 }, { name: 'gut', count: 0 }];
    expect(cardLines({ counters }, name, '').counters).toEqual([{ name: 'egg', count: 2 }]);
    expect(cardLines({ counters, fear: 3 }, name, '').counters).toEqual([{ name: 'egg', count: 2 }, { name: 'fear', count: 3 }]);
  });

  // ADR 037 item 4: a list with a title, and none without hidden effects.
  it('lists the hidden effects only for a titled character that has some', () => {
    const stats = { hp: 2, atk: 1, sources: [heart] };
    expect(cardLines({ stats: { ...stats, effectsOn: 'Effects on you' } }, name, '').effects).toEqual({ title: 'Effects on you', turn: ['Prevents the next 1 damage — Soul Heart'], later: [] });
    expect(cardLines({ stats }, name, '')).not.toHaveProperty('effects');
    expect(cardLines({ stats: { ...stats, sources: [poly], effectsOn: 'Effects on you' } }, name, '')).not.toHaveProperty('effects');
  });

  // 18.38: the line names whose attack is helped.
  it('names the active player whose attack is helped', () => {
    const stats = { hp: 2, atk: 1, sources: [rivalry], effectsOn: 'Effects on you' };
    expect(cardLines({ stats }, name, 'Ann').effects?.turn.join()).toContain('Ann');
  });
});

describe('sourcesOf', () => {
  it("takes the character's, else the monster's", () => {
    expect(sourcesOf({ hp: 1, atk: 1, sources: [heart] }, { ...monster, sources: [poly] })).toEqual([heart]);
    expect(sourcesOf(undefined, { ...monster, sources: [poly] })).toEqual([poly]);
    expect(sourcesOf(undefined, undefined)).toBeUndefined();
  });
});

describe('shownCounters', () => {
  it('leaves out a kind the card has none of', () => {
    expect(shownCounters([{ name: 'egg', count: 0 }, { count: 1 }])).toEqual([{ count: 1 }]);
  });
});
