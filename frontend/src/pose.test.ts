import { describe, expect, it } from 'vitest';
import { curves } from './feel';
import { centerOf, ease, liftArc, mix, part, sample } from './pose';

describe('centerOf', () => {
  it('is the middle of a box', () => {
    expect(centerOf({ left: 10, top: 20, width: 80, height: 112 })).toEqual({ x: 50, y: 76 });
  });
});

describe('ease', () => {
  it('runs from 0 to 1 on every curve', () => {
    for (const css of Object.values(curves)) {
      expect(ease(css)(0), css).toBe(0);
      expect(ease(css)(1), css).toBe(1);
    }
  });

  it('follows the curve', () => {
    expect(ease(curves.linear)(0.3)).toBeCloseTo(0.3);
    expect(ease(curves.easeInOut)(0.5)).toBeCloseTo(0.5);
    expect(ease(curves.expoOut)(0.2)).toBeGreaterThan(0.6);
    expect(ease(curves.expoIn)(0.8)).toBeLessThan(0.4);
  });

  it('refuses what CSS would not take', () => {
    expect(() => ease('easeIn')).toThrow();
  });
});

describe('part', () => {
  it('goes from 0 to 1 between its start and its end', () => {
    expect(part(1, 1, 2)).toBe(0);
    expect(part(2, 1, 2)).toBe(0.5);
    expect(part(3, 1, 2)).toBe(1);
  });

  it('stays at 0 before and at 1 after', () => {
    expect(part(0, 1, 2)).toBe(0);
    expect(part(9, 1, 2)).toBe(1);
  });

  it('is over at once when it takes no time', () => {
    expect(part(0, 1, 0)).toBe(1);
  });
});

describe('mix', () => {
  it('goes from a to b', () => {
    expect(mix(10, 20, 0)).toBe(10);
    expect(mix(10, 20, 0.25)).toBe(12.5);
    expect(mix(10, 20, 1)).toBe(20);
    expect(mix(20, 10, 0.5)).toBe(15);
  });
});

describe('liftArc', () => {
  const a = { x: 100, y: 200 };
  const b = { x: 500, y: 200 };

  it('starts at a and ends at b', () => {
    expect(liftArc(a, b, 0, 80)).toEqual(a);
    expect(liftArc(a, b, 1, 80)).toEqual(b);
  });

  it('rises first: half way it is half the lift above, a quarter across', () => {
    // A quadratic curve: a quarter of a, half of the lifted point over a,
    // a quarter of b.
    expect(liftArc(a, b, 0.5, 80)).toEqual({ x: 200, y: 160 });
  });

  it('bends sideways only, with no lift', () => {
    expect(liftArc(a, b, 0.5, 0).y).toBe(200);
  });
});

describe('sample', () => {
  it('gives a pose per frame, both ends included', () => {
    expect(sample(0.1, 40, (t) => t)).toEqual([0, 0.025, 0.05, 0.1 * 3 / 4, 0.1]);
    expect(sample(2, 2, (_, offset) => offset)).toEqual([0, 0.25, 0.5, 0.75, 1]);
  });

  it('rounds a part of a frame up, and gives three poses at least', () => {
    expect(sample(1.01, 10, (t) => t)).toHaveLength(12);
    expect(sample(0.001, 60, (_, offset) => offset)).toEqual([0, 0.5, 1]);
  });
});
