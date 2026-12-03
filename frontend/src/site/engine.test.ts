import { describe, expect, it } from 'vitest';
import { seatHPs, type Engine } from './engine';

function engineAnswering(answer: string): Engine {
  return { version: () => '', sets: () => '', cards: () => '', check: () => '', notice: () => '', image: () => null, hp: () => answer };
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
