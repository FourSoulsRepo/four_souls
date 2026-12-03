import { describe, expect, it } from 'vitest';
import { monsterHPs, seatHPs, type Engine } from './engine';

function engineAnswering(answer: string): Engine {
  return { version: () => '', sets: () => '', cards: () => '', check: () => '', notice: () => '', image: () => null, hp: () => answer, monsterHP: () => answer };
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
