import { describe, expect, it } from 'vitest';
import { encodePayload } from '../link';
import { decodeDraft, encodeDraft, readDraft } from './link';
import type { Draft } from './model';
import { buildPayload } from './payload';
import { stepDone } from './steps';
import { four, luckyFootBomb, withD6, withLuckyFoot } from './testDrafts';

describe('wizard draft (ADR 038, 7)', () => {
  it('decode gives back what encode got', async () => {
    const data = await encodeDraft(four);
    expect(data).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await decodeDraft(data)).toEqual(four);
  });

  it('an empty draft is no data, and no data is an empty draft', async () => {
    expect(await encodeDraft({})).toBe('');
    expect(await decodeDraft('')).toEqual({});
  });

  it('a cut link fails to decode', async () => {
    const data = await encodeDraft(four);
    await expect(decodeDraft(data.slice(0, data.length / 2))).rejects.toThrow();
  });

  it('keeps known fields only: a later field or a wrong value is left out', async () => {
    const later = JSON.stringify({ players: 3, stage: { active: 1 }, seats: [{ character: 'isaac', pile: ['bomb'] }, 'x', { character: 5 }] });
    expect(await decodeDraft(await encodePayload(later))).toEqual({ players: 3, seats: [{ character: 'isaac' }, {}, {}] });
    expect(readDraft({ players: 5 })).toEqual({});
    expect(readDraft({ players: 1 })).toEqual({});
    expect(readDraft({ players: 2.5 })).toEqual({});
    expect(readDraft(null)).toEqual({});
    expect(readDraft({ seats: [{}, {}, {}, {}, { character: 'eve' }] }).seats).toHaveLength(4);
  });
});

describe('characters and their starting items (26.5)', () => {
  it('an old link without items still decodes as it was', async () => {
    const old = await encodePayload(JSON.stringify({ players: 2, seats: [{ character: 'isaac' }, { character: 'maggy' }] }));
    expect(await decodeDraft(old)).toEqual({ players: 2, seats: [{ character: 'isaac' }, { character: 'maggy' }] });
  });

  it('items and eternal round-trip; non-strings are left out', async () => {
    const d: Draft = { players: 2, seats: [{ character: 'isaac', items: ['the_d6'], eternal: ['the_d6'] }, {}] };
    expect(await decodeDraft(await encodeDraft(d))).toEqual(d);
    expect(readDraft({ seats: [{ items: ['a', 3, ''], eternal: 'x' }] })).toEqual({ seats: [{ items: ['a'] }] });
  });
});

// The Stage step (26.6). Defaults and limits from the wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md: setup.active (the open action phase with one loot
// play, attack and purchase), its Windows table and its notes.
describe('stage: the active player and the window (26.6)', () => {
  it('an old link without stage fields decodes as before, and the payload has the defaults', async () => {
    const old = await encodePayload(JSON.stringify({ players: 2, seats: [{ character: 'isaac' }, { character: 'maggy' }] }));
    const d = await decodeDraft(old);
    expect(d).toEqual({ players: 2, seats: [{ character: 'isaac' }, { character: 'maggy' }] });
    expect(buildPayload(d).setup).toEqual({ players: [{ character: 'isaac' }, { character: 'maggy' }] });
    // Every Stage answer has a default: done with the characters.
    expect(stepDone('stage', d)).toBe(true);
  });

  it('stage fields round-trip; wrong values are left out', async () => {
    const d: Draft = { ...four, active: 2, phase: 'end', declared: 'purchase', lootPlays: 0, attacks: 2, purchases: 3 };
    expect(await decodeDraft(await encodeDraft(d))).toEqual(d);
    expect(readDraft({ active: 4, phase: 'combat', declared: 'loot', lootPlays: -1, attacks: 1.5, purchases: 10 })).toEqual({});
    expect(readDraft({ active: '1', attacks: '2' })).toEqual({});
  });
});

// The Players' cards step (26.7). Field names and shapes from the wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md: Fields (setup.players[]) and Counters.
describe("players' cards (26.7)", () => {
  const two = withD6;

  it('an old link without the new fields decodes as before', async () => {
    const old = await encodePayload(JSON.stringify(two));
    expect(await decodeDraft(old)).toEqual(two);
    expect(buildPayload(two).setup.players).toEqual([{ character: 'isaac', items: ['the_d6'], eternal: ['the_d6'] }, { character: 'maggy' }]);
  });

  it('the new fields round-trip; wrong values are left out', async () => {
    const d: Draft = {
      players: 2,
      seats: [
        {
          character: 'isaac',
          items: ['the_d6', 'boomerang'],
          eternal: ['the_d6'],
          hand: ['a_penny', 'a_penny'],
          souls: ['monstro'],
          cents: 7,
          damage: 1,
          dead: true,
          deactivated: ['character', 'boomerang'],
          counters: [{ card: 'the_d6', count: 2 }, { card: 'player', name: 'fear', count: 1 }],
        },
      ],
    };
    expect(await decodeDraft(await encodeDraft(d))).toEqual(d);
    expect(
      readDraft({
        seats: [{ hand: 'x', souls: [1, 'gurdy'], cents: -1, damage: 1.5, dead: 'yes', deactivated: [''], counters: [{ card: 'x', count: 0 }, { card: '', count: 1 }, { card: 'y', name: 3, count: 2 }, 'z'] }],
      }),
    ).toEqual({ seats: [{ souls: ['gurdy'], deactivated: [], counters: [{ card: 'y', count: 2 }] }] });
    expect(readDraft({ seats: [{ cents: 100, damage: 100, dead: false }] })).toEqual({ seats: [{}] });
  });
});

// The Table step (26.8): the cards no player controls. Field names and
// forms from the wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md Fields; slot counts from the
// rules: 2 monster slots (R-SETUP-04), 2 shop slots (R-SETUP-03), 3
// active bonus souls (R-SETUP-06).
describe('table (26.8)', () => {
  const two = withD6;

  it('an old link without the table fields decodes as before; the payload has none', async () => {
    const old = await encodePayload(JSON.stringify(two));
    expect(await decodeDraft(old)).toEqual(two);
    expect(Object.keys(buildPayload(two).setup)).toEqual(['players']);
  });

  it('the table fields round-trip; wrong values are left out', async () => {
    const d: Draft = {
      ...two,
      monsters: ['fly', 'big_spider'],
      shop: ['boomerang'],
      bonusSouls: ['soul_of_greed'],
      monsterDamage: { big_spider: 2 },
      tableCounters: [{ card: 'fly', name: 'level', count: 1 }],
      decks: { monster: ['chest', 'monstro'], loot: ['bomb'] },
      rolls: [6, 1],
    };
    expect(await decodeDraft(await encodeDraft(d))).toEqual(d);
    expect(
      readDraft({
        monsters: ['a', 'b', 'c', 1],
        shop: 'x',
        bonusSouls: ['', 'soul_of_greed'],
        monsterDamage: { fly: 0, gaper: 1.5, big_spider: 2, '': 1, dip: 'x' },
        tableCounters: [{ card: 'fly', count: 0 }, { card: 'fly', count: 3 }],
        decks: { treasure: ['boomerang', 2], room: ['red_champions'], loot: 'bomb' },
        rolls: [0, 1, 6, 7, 2.5, '3'],
      }),
    ).toEqual({
      monsters: ['a', 'b'],
      bonusSouls: ['soul_of_greed'],
      monsterDamage: { big_spider: 2 },
      tableCounters: [{ card: 'fly', count: 3 }],
      decks: { treasure: ['boomerang'] },
      rolls: [1, 6],
    });
  });
});

describe('stack, priority and goal in the draft (26.9)', () => {
  const two = withLuckyFoot;

  it('round-trips the new fields; a link without them decodes as before', async () => {
    expect(await decodeDraft(await encodeDraft(luckyFootBomb))).toEqual(luckyFootBomb);
    expect(readDraft({ ...two, stack: [{ kind: 'nope' }, 'x', { kind: 'roll', roll: 9 }], priority: 7, goal: { kind: 'jump', after: [{ player: 0, field: 'hp', value: 1 }] } })).toEqual({
      ...two,
      stack: [{ kind: 'roll' }],
      goal: { after: [] },
    });
    expect(readDraft(two)).toEqual(two);
  });
});
