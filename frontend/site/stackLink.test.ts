import { describe, expect, it } from 'vitest';
import { decodeStackData, encodeStackData, fromStart, hasSeed, newSeed, readStackData, stackDataOf, withMove, withoutLast, withSeed, type StackData } from './stackLink';

const payload = { title: 'Стек ¢', sets: ['b2'], setup: { players: [{ character: 'isaac' }, { character: 'maggy' }], stack: [{ dice_roll: 2, owner: 0 }] } };

describe('stack links (ADR 039, 1)', () => {
  it('decode gives back what encode got, moves in order', async () => {
    const d: StackData = { payload: { ...payload, seed: 7 }, moves: [{ kind: 'resolve' }, { kind: 'choose', choices: ['2'] }, { kind: 'activate', card: 'the_d6', ability: 1, choices: ['ask.roll_of 2'] }] };
    const data = await encodeStackData(d);
    expect(data).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await decodeStackData(data)).toEqual(d);
  });

  it('keeps only the fields of a move it knows; no moves is none', () => {
    const d = readStackData(JSON.stringify({ payload, moves: [{ kind: 'play', card: 'bomb', ability: 0, choices: [], player: 1, extra: true }] }));
    expect(d.moves).toEqual([{ kind: 'play', card: 'bomb' }]);
    expect(readStackData(JSON.stringify({ payload })).moves).toEqual([]);
  });

  it('a move of no known kind, a missing payload, or no JSON throws', async () => {
    expect(() => readStackData(JSON.stringify({ payload, moves: [{ kind: 'attack' }] }))).toThrow('attack');
    expect(() => readStackData(JSON.stringify({ moves: [] }))).toThrow('no payload');
    expect(() => readStackData(JSON.stringify({ payload: [], moves: [] }))).toThrow('no payload');
    expect(() => readStackData(JSON.stringify({ payload, moves: {} }))).toThrow('moves');
    expect(() => readStackData('not json')).toThrow();
    await expect(decodeStackData('!!')).rejects.toThrow();
  });

  it('adds a seed only when the payload has none (ADR 039, 1.4)', () => {
    const none: StackData = { payload, moves: [] };
    expect(hasSeed(none)).toBe(false);
    const seeded = withSeed(none, 42);
    expect(seeded.payload.seed).toBe(42);
    expect(hasSeed(seeded)).toBe(true);
    expect(withSeed(seeded, 9)).toBe(seeded);
    expect(hasSeed({ payload: { ...payload, seed: 0 }, moves: [] })).toBe(false);
    for (let i = 0; i < 50; i++) {
      const s = newSeed();
      expect(Number.isInteger(s) && s >= 1 && s <= 2 ** 31).toBe(true);
    }
  });

  it('a move is added at the end; Back drops the last; Start over drops all', () => {
    let d: StackData = { payload, moves: [] };
    d = withMove(withMove(d, { kind: 'resolve' }), { kind: 'pass' });
    expect(d.moves).toEqual([{ kind: 'resolve' }, { kind: 'pass' }]);
    expect(withoutLast(d).moves).toEqual([{ kind: 'resolve' }]);
    expect(withoutLast({ payload, moves: [] }).moves).toEqual([]);
    expect(fromStart(d)).toEqual({ payload, moves: [] });
  });

  it("a payload's text makes stack data with no moves", () => {
    expect(stackDataOf(JSON.stringify(payload))).toEqual({ payload, moves: [] });
    expect(() => stackDataOf('[1]')).toThrow('no payload');
  });
});
