import { describe, expect, it } from 'vitest';
import { bubbleAt, clipPath, grow, merge, union } from './spotlight';

describe('spotlight', () => {
  it('joins boxes and grows them', () => {
    expect(union([])).toBeNull();
    expect(union([{ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 5, w: 10, h: 10 }])).toEqual({ x: 0, y: 0, w: 30, h: 15 });
    expect(grow({ x: 10, y: 10, w: 5, h: 5 }, 2)).toEqual({ x: 8, y: 8, w: 9, h: 9 });
  });

  // Even-odd fills two overlapping holes again, so they become one.
  it('merges overlapping holes, keeps apart ones, drops empty ones', () => {
    const a = { x: 0, y: 0, w: 10, h: 10 };
    const b = { x: 5, y: 5, w: 10, h: 10 };
    const c = { x: 50, y: 50, w: 5, h: 5 };
    expect(merge([a, b, c, { x: 1, y: 1, w: 0, h: 4 }])).toEqual([c, { x: 0, y: 0, w: 15, h: 15 }]);
  });

  it('cuts each hole out of the whole layer', () => {
    expect(clipPath(100, 50, [])).toBe("path(evenodd, 'M0 0H100V50H0Z')");
    const one = clipPath(100, 50, [{ x: 10, y: 10, w: 20, h: 20 }], 4);
    expect(one.startsWith("path(evenodd, 'M0 0H100V50H0ZM14 10H26A4 4 0 0 1 30 14")).toBe(true);
    expect(one.match(/Z/g)?.length).toBe(2);
  });

  it('puts the bubble above the target, else below, else beside, else the middle', () => {
    const v = { w: 1000, h: 800 };
    const b = { w: 200, h: 100 };
    expect(bubbleAt({ x: 400, y: 600, w: 200, h: 100 }, b, v)).toEqual({ x: 400, y: 486, side: 'above' });
    expect(bubbleAt({ x: 400, y: 20, w: 200, h: 100 }, b, v)).toEqual({ x: 400, y: 134, side: 'below' });
    expect(bubbleAt({ x: 0, y: 0, w: 300, h: 800 }, b, v)).toMatchObject({ x: 314, side: 'right' });
    expect(bubbleAt(null, b, v)).toEqual({ x: 400, y: 350, side: 'middle' });
    // Kept inside the view at the edge.
    expect(bubbleAt({ x: 950, y: 600, w: 40, h: 40 }, b, v).x).toBe(792);
  });

  // The bubble keeps clear of the step's other holes (30.5).
  it('skips a side that covers another hole; covers one when every side does', () => {
    const v = { w: 1000, h: 800 };
    const b = { w: 200, h: 100 };
    const target = { x: 400, y: 600, w: 200, h: 100 };
    const above = { x: 450, y: 520, w: 50, h: 30 };
    expect(bubbleAt(target, b, v, [above])).toMatchObject({ side: 'right' });
    const all = { x: 0, y: 0, w: 1000, h: 800 };
    expect(bubbleAt(target, b, v, [all])).toEqual({ x: 400, y: 486, side: 'above' });
  });
});
