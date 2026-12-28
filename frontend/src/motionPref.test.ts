import { afterEach, describe, expect, it, vi } from 'vitest';
import { calmAt, isCalm, motionOff, motionScale, reducedMotion, speedScale, viewScale } from './motionPref';
import type { Speed } from './playback';

const at = (animation: Speed, jumped = false) => ({ settings: { animation }, jumped });

// system answers the page's question about reduced motion.
function system(reduce: boolean): void {
  const matchMedia = (query: string) => ({ matches: reduce && query === '(prefers-reduced-motion: reduce)' });
  vi.stubGlobal('window', { matchMedia });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the speed setting (ST-05)', () => {
  it('is a factor of the normal time', () => {
    const speeds: [Speed, number][] = [
      ['normal', 1],
      ['slow', 1.6],
      ['fast', 0.5],
      ['off', 0],
    ];
    for (const [speed, scale] of speeds) {
      expect(speedScale(speed)).toBe(scale);
      expect(motionScale(at(speed))).toBe(scale);
      expect(viewScale(at(speed))).toBe(scale);
      expect(motionOff(at(speed))).toBe(scale === 0);
    }
  });

  it("stops the view's own motions while a rollback's table shows (ADR 020)", () => {
    expect(viewScale(at('normal', true))).toBe(0);
    expect(motionScale(at('normal', true))).toBe(1);
  });
});

describe('reduced motion', () => {
  it('is what the system asks for', () => {
    system(true);
    expect(reducedMotion()).toBe(true);
    system(false);
    expect(reducedMotion()).toBe(false);
  });

  it('is off without a page, or without matchMedia', () => {
    expect(reducedMotion()).toBe(false);
    vi.stubGlobal('window', {});
    expect(reducedMotion()).toBe(false);
  });
});

describe('calm', () => {
  it('is speed "off" or reduced motion', () => {
    system(false);
    expect(isCalm(at('normal'))).toBe(false);
    expect(isCalm(at('off'))).toBe(true);
    system(true);
    expect(isCalm(at('normal'))).toBe(true);
    expect(isCalm(at('off'))).toBe(true);
  });

  it('is asked by a scale too', () => {
    system(false);
    expect(calmAt(0.4)).toBe(false);
    expect(calmAt(0)).toBe(true);
    system(true);
    expect(calmAt(1)).toBe(true);
  });
});
