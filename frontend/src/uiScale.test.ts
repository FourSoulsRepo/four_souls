import { afterEach, describe, expect, it, vi } from 'vitest';
import { menuShape, px, rem, scaleOf, scaleThatFits, setUiScale, uiScale, type Shape } from './uiScale';

// The interface scale (ST-10, 18.18).
describe('uiScale', () => {
  afterEach(() => {
    setUiScale(100);
  });

  it('reads a percent out of bounds as 100', () => {
    expect(scaleOf(150)).toBe(150);
    expect(scaleOf(75)).toBe(75);
    expect(scaleOf(200)).toBe(200);
    expect(scaleOf(0)).toBe(100);
    expect(scaleOf(74)).toBe(100);
    expect(scaleOf(201)).toBe(100);
    expect(scaleOf(Number.NaN)).toBe(100);
  });

  it('scales px numbers by the setting', () => {
    expect(px(12)).toBe(12);
    setUiScale(150);
    expect(uiScale()).toBe(1.5);
    expect(px(12)).toBe(18);
  });

  it('writes CSS lengths in rem, 16 px a rem', () => {
    expect(rem(24)).toBe('1.5rem');
    expect(rem(-70)).toBe('-4.375rem');
  });
});

// The largest scale a window has room for (37.5, FR-20): the owner's
// answer to question 3 of docs/roadmap/37-frontend-review.md.
describe('scaleThatFits', () => {
  const four: Shape = { ...menuShape, players: 4 };
  const all: Shape[] = [2, 3, 4].flatMap((players) => [false, true].flatMap((rooms) => [false, true].map((challenge) => ({ players, rooms, challenge }))));

  // docs/wiki/Client.md has this table; scale.spec.ts hit-tests it.
  it.each([
    [1024, 768, 130, 115],
    [1280, 720, 120, 120],
    [1920, 1080, 185, 185],
    [2560, 1440, 200, 200],
  ])('%i x %i: %i %% for two players, %i %% for four', (width, height, two, more) => {
    expect(scaleThatFits({ width, height }, menuShape)).toBe(two);
    expect(scaleThatFits({ width, height }, four)).toBe(more);
  });

  it('never goes under 100 %, over 200 %, or off the slider', () => {
    for (const shape of all) {
      expect(scaleThatFits({ width: 300, height: 200 }, shape)).toBe(100);
      expect(scaleThatFits({ width: 9000, height: 9000 }, shape)).toBe(200);
      for (let width = 600; width < 3000; width += 37) {
        expect(scaleThatFits({ width, height: 1000 }, shape) % 5).toBe(0);
      }
    }
  });

  it('allows no more to a table that needs more room', () => {
    for (const shape of all) {
      for (const size of [{ width: 1100, height: 2000 }, { width: 3000, height: 1000 }, { width: 1400, height: 1000 }]) {
        expect(scaleThatFits(size, { ...shape, players: 4 })).toBeLessThanOrEqual(scaleThatFits(size, shape));
        expect(scaleThatFits(size, { ...shape, rooms: true })).toBeLessThanOrEqual(scaleThatFits(size, shape));
        expect(scaleThatFits(size, { ...shape, challenge: true })).toBeLessThanOrEqual(scaleThatFits(size, shape));
      }
    }
  });
});

// The applied scale follows the window and the table; the saved one is
// kept, so a larger window brings it back.
describe('the applied scale', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('is limited by the window and the table, and comes back', async () => {
    const page = Object.assign(new EventTarget(), { innerWidth: 1024, innerHeight: 768 });
    vi.stubGlobal('window', page);
    vi.resetModules();
    const scale = await import('./uiScale');
    const resize = (innerWidth: number, innerHeight: number) => {
      Object.assign(page, { innerWidth, innerHeight });
      page.dispatchEvent(new Event('resize'));
    };
    scale.setUiScale(150);
    expect(scale.uiScale()).toBe(1.3);
    scale.setTable({ ...menuShape, players: 4 });
    expect(scale.uiScale()).toBe(1.15);
    expect(scale.px(100)).toBeCloseTo(115);
    resize(1920, 1080);
    expect(scale.uiScale()).toBe(1.5);
    resize(1024, 768);
    scale.setTable(menuShape);
    expect(scale.uiScale()).toBe(1.3);
    // At or under 100 % nothing is limited.
    resize(400, 300);
    expect(scale.uiScale()).toBe(1);
    scale.setUiScale(75);
    expect(scale.uiScale()).toBe(0.75);
  });
});
