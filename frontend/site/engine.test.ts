import { describe, expect, it } from 'vitest';
import { monsterHPs, seatHPs, stackOf, type Engine } from './engine';

function engineAnswering(answer: string): Engine {
  return { version: () => '', sets: () => '', cards: () => '', check: () => '', notice: () => '', image: () => null, hp: () => answer, monsterHP: () => answer, stack: () => answer };
}

describe('seatHPs (26.13)', () => {
  it("reads each seat's HP", () => {
    expect(seatHPs(engineAnswering('[3,2]'), '{}')).toEqual([3, 2]);
  });

  it('an error answer or a wrong shape throws', () => {
    expect(() => seatHPs(engineAnswering('{"error":"situation: unknown card"}'), '{}')).toThrow('unknown card');
    expect(() => seatHPs(engineAnswering('{"hp":3}'), '{}')).toThrow();
  });
});

describe('monsterHPs (26.8)', () => {
  it("reads each monster slot card's HP", () => {
    expect(monsterHPs(engineAnswering('[1,3]'), '{}')).toEqual([1, 3]);
    expect(monsterHPs(engineAnswering('[]'), '{}')).toEqual([]);
  });

  it('an error answer or a wrong shape throws', () => {
    expect(() => monsterHPs(engineAnswering('{"error":"situation: unknown card"}'), '{}')).toThrow('unknown card');
    expect(() => monsterHPs(engineAnswering('[1,"3"]'), '{}')).toThrow();
  });
});

describe('stackOf (26.10)', () => {
  it('reads the moves and the state', () => {
    const answer = { moves: [{ allowed: true }], state: { stack: [], active: 0, phase: 'action', players: [] } };
    expect(stackOf(engineAnswering(JSON.stringify(answer)), '{}')).toEqual({ answer });
  });

  it('an error answer or a wrong shape is an error, never a throw', () => {
    expect(stackOf(engineAnswering('{"error":"explore: move 1 (throw): no roll"}'), '{}')).toEqual({ error: 'explore: move 1 (throw): no roll' });
    expect(stackOf(engineAnswering('[1]'), '{}')).toHaveProperty('error');
    expect(stackOf(engineAnswering('not json'), '{}')).toHaveProperty('error');
  });
});
