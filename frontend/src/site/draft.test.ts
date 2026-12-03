import { describe, expect, it } from 'vitest';
import { buildPayload, decodeDraft, encodeDraft, readDraft, stepDone, stepNeeds, stepOpen, steps, type Draft } from './draft';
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
