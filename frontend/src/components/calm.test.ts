import { describe, expect, it } from 'vitest';
import { feel } from '../feel';
import { calmFade, calmFrames } from './calm';

const offsets = (frames: Keyframe[]) => frames.map((f) => [Number(f.offset).toFixed(3), f.opacity]);

describe('the calm form of a motion (37.16)', () => {
  it('only fades: no place, size or turn', () => {
    for (const look of [{}, { stays: true }, { enter: 0.4 }]) {
      for (const f of calmFrames(1.6, look)) {
        expect(Object.keys(f).sort()).toEqual(['offset', 'opacity']);
      }
    }
  });

  it('fades in and out over feel.calm.fade each', () => {
    expect(feel.calm.fade).toBe(0.2);
    expect(offsets(calmFrames(2))).toEqual([['0.000', 0], ['0.100', 1], ['0.900', 1], ['1.000', 0]]);
  });

  it('stays, or fades in slower, when asked', () => {
    expect(offsets(calmFrames(2, { stays: true }))).toEqual([['0.000', 0], ['0.100', 1], ['1.000', 1]]);
    expect(offsets(calmFrames(2, { enter: 0.5 }))).toEqual([['0.000', 0], ['0.250', 1], ['0.900', 1], ['1.000', 0]]);
  });

  it('keeps a third of a short one in full', () => {
    expect(offsets(calmFrames(0.3))).toEqual([['0.000', 0], ['0.333', 1], ['0.667', 1], ['1.000', 0]]);
  });

  it('plays over its seconds, after its delay, hidden before', () => {
    const calls: unknown[] = [];
    const el = {
      animate: (_: Keyframe[], timing: unknown) => {
        calls.push(timing);
        return {};
      },
    };
    calmFade(el as unknown as Element, 0.8, { delay: 0.1 });
    expect(calls).toEqual([{ duration: 800, delay: 100, fill: 'both' }]);
  });
});
