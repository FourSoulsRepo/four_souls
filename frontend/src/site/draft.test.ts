import { describe, expect, it } from 'vitest';
import { buildPayload, decodeDraft, encodeDraft, readDraft, removeItem, setCharacter, stepDone, stepNeeds, stepOpen, steps, takenCharacters, twiceAt, type Draft } from './draft';
import { encodePayload } from './link';

const four: Draft = {
  players: 4,
  seats: [{ character: 'isaac' }, { character: 'maggy' }, { character: 'cain' }, { character: 'judas' }],
};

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
    const later = JSON.stringify({ players: 3, stage: { active: 1 }, seats: [{ character: 'isaac', hand: ['bomb'] }, 'x', { character: 5 }] });
    expect(await decodeDraft(await encodePayload(later))).toEqual({ players: 3, seats: [{ character: 'isaac' }, {}, {}] });
    expect(readDraft({ players: 5 })).toEqual({});
    expect(readDraft({ players: 1 })).toEqual({});
    expect(readDraft({ players: 2.5 })).toEqual({});
    expect(readDraft(null)).toEqual({});
    expect(readDraft({ seats: [{}, {}, {}, {}, { character: 'eve' }] }).seats).toHaveLength(4);
  });
});

describe('payload from the draft (ADR 038, 7)', () => {
  it('has the constructor sets and no players before the count is set', () => {
    expect(buildPayload({})).toEqual({ sets: ['b2'], setup: {} });
  });

  it('has one player per seat of the count', () => {
    expect(buildPayload({ players: 2 })).toEqual({ sets: ['b2'], setup: { players: [{}, {}] } });
    expect(buildPayload(four).setup.players).toEqual([{ character: 'isaac' }, { character: 'maggy' }, { character: 'cain' }, { character: 'judas' }]);
  });

  it('3 players leave seat 4 out of the payload, but in the draft', () => {
    const three = { ...four, players: 3 };
    expect(buildPayload(three).setup.players).toEqual([{ character: 'isaac' }, { character: 'maggy' }, { character: 'cain' }]);
    expect(three.seats?.[3]).toEqual({ character: 'judas' });
    expect(buildPayload({ ...three, players: 4 }).setup.players?.[3]).toEqual({ character: 'judas' });
  });
});

describe('step needs (ADR 038, 9)', () => {
  it('lists all eight steps in order', () => {
    expect(steps).toEqual(['players', 'characters', 'stage', 'cards', 'table', 'stack', 'goal', 'review']);
  });

  it('Characters needs Players; every later step needs Characters', () => {
    expect(stepNeeds('players')).toEqual([]);
    expect(stepNeeds('characters')).toEqual(['players']);
    for (const s of steps.slice(2)) {
      expect(stepNeeds(s), s).toContain('characters');
    }
  });

  it('an empty draft opens Players only', () => {
    expect(steps.filter((s) => stepOpen(s, {}))).toEqual(['players']);
  });

  it('a player count opens Characters', () => {
    expect(stepDone('players', { players: 3 })).toBe(true);
    expect(steps.filter((s) => stepOpen(s, { players: 3 }))).toEqual(['players', 'characters']);
  });

  it('a character on every seat of the count opens the rest', () => {
    const partial: Draft = { players: 3, seats: [{ character: 'isaac' }, { character: 'maggy' }] };
    expect(stepDone('characters', partial)).toBe(false);
    expect(stepOpen('stage', partial)).toBe(false);
    // Seat 4 is beyond the count: it needs no character.
    expect(stepDone('characters', { ...four, players: 2, seats: [{ character: 'isaac' }, { character: 'maggy' }, {}, {}] })).toBe(true);
    expect(steps.every((s) => stepOpen(s, four))).toBe(true);
  });
});

// Starting items as card_db relates them (b2.json "related"): Isaac's is
// The D6, Maggy's Yum Heart, Cain's Sleight of Hand. Eden's card text
// has her choose one in the game, so she has none here.
const starting = new Map([
  ['isaac', 'the_d6'],
  ['maggy', 'yum_heart'],
  ['cain', 'sleight_of_hand'],
]);
const startingItemOf = (ref: string) => starting.get(ref);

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

  it('a character brings its starting item as an eternal item', () => {
    const d = setCharacter({ players: 2 }, 1, 'maggy', startingItemOf);
    expect(d.seats).toEqual([{}, { character: 'maggy', items: ['yum_heart'], eternal: ['yum_heart'] }]);
    expect(buildPayload(d).setup.players).toEqual([{}, { character: 'maggy', items: ['yum_heart'], eternal: ['yum_heart'] }]);
  });

  it('a character with no fixed starting item brings none', () => {
    expect(setCharacter({ players: 2 }, 0, 'eden', startingItemOf).seats).toEqual([{ character: 'eden' }]);
  });

  it('another character takes the old starting item out and keeps other items', () => {
    const d: Draft = { players: 2, seats: [{ character: 'isaac', items: ['the_d6', 'razor'], eternal: ['the_d6'] }] };
    expect(setCharacter(d, 0, 'cain', startingItemOf).seats?.[0]).toEqual({ character: 'cain', items: ['sleight_of_hand', 'razor'], eternal: ['sleight_of_hand'] });
    expect(setCharacter(d, 0, 'eden', startingItemOf).seats?.[0]).toEqual({ character: 'eden', items: ['razor'] });
    expect(setCharacter(d, 0, 'isaac', startingItemOf)).toBe(d);
  });

  it('a removed starting item stays out of the payload', () => {
    const d = removeItem(setCharacter({ players: 2 }, 0, 'isaac', startingItemOf), 0, 'the_d6');
    expect(d.seats?.[0]).toEqual({ character: 'isaac' });
    expect(buildPayload(d).setup.players?.[0]).toEqual({ character: 'isaac' });
  });

  it('an eternal card the seat does not have is left out of the payload', () => {
    const d: Draft = { players: 2, seats: [{ character: 'isaac', items: ['razor'], eternal: ['the_d6'] }] };
    expect(buildPayload(d).setup.players?.[0]).toEqual({ character: 'isaac', items: ['razor'] });
  });

  it('a character sits at one seat: the others within the count take it', () => {
    expect([...takenCharacters(four, 0)]).toEqual([
      ['maggy', 1],
      ['cain', 2],
      ['judas', 3],
    ]);
    // Seat 4 is beyond the count of 3: its character is free.
    expect([...takenCharacters({ ...four, players: 3 }, 0).keys()]).toEqual(['maggy', 'cain']);
  });

  it('a character twice within the count leaves Characters undone', () => {
    const d: Draft = { players: 3, seats: [{ character: 'isaac' }, { character: 'maggy' }, { character: 'cain' }, { character: 'isaac' }] };
    expect(stepDone('characters', d)).toBe(true);
    const all = { ...d, players: 4 };
    expect(twiceAt(all, 3)).toBe(true);
    expect(twiceAt(all, 0)).toBe(false);
    expect(stepDone('characters', all)).toBe(false);
    expect(stepOpen('stage', all)).toBe(false);
  });
});
