import { describe, expect, it } from 'vitest';
import { away, inRow, settle, watchPace } from './skyPace';

// stopsAt feeds frames, each a gap in ms after the one before, and gives
// the second in which the sky stops; undefined when it moves on.
function stopsAt(gaps: Iterable<number>): number | undefined {
  const tooSlow = watchPace();
  let at = 5000; // no page's first frame comes at 0
  tooSlow(at);
  for (const gap of gaps) {
    at += gap;
    if (tooSlow(at)) {
      return (at - 5000) / 1000;
    }
  }
  return undefined;
}

// frames are gaps for ms at a steady rate.
function frames(rate: number, ms: number): number[] {
  return Array<number>(Math.round((ms * rate) / 1000)).fill(1000 / rate);
}

const soonest = settle / 1000 + inRow;

describe('watchPace', () => {
  it('stops the sky after four slow seconds, the first second not counted', () => {
    // 37 frames a second as a 60 Hz screen shows it: some frames wait
    // for two refreshes, as software drawing was measured (FR-31).
    const software = Array<number[]>(200).fill([16.7, 33.3, 33.3, 16.7, 33.3]).flat();
    expect(stopsAt(software)).toBeGreaterThanOrEqual(soonest);
    expect(stopsAt(software)).toBeLessThan(soonest + 0.2);
    // The owner's laptop with FOURSOULS_GPU_POLICY=never (ADR 036).
    expect(stopsAt(frames(6.3, 20_000))).toBeLessThan(soonest + 0.8);
  });

  it('stops it too when the menu gets slow later, as in a larger window', () => {
    expect(stopsAt([...frames(60, 30_000), ...frames(30, 10_000)])).toBeGreaterThan(30 + inRow - 1);
  });

  it('never stops it on a screen that keeps up', () => {
    for (const rate of [50, 60, 120, 144]) {
      expect([rate, stopsAt(frames(rate, 60_000))]).toEqual([rate, undefined]);
    }
  });

  it('never stops it for a busy moment', () => {
    const busy: Record<string, number[]> = {
      'one long frame': [...frames(60, 2000), 900, ...frames(60, 10_000)],
      'a slow start': [...frames(10, 900), ...frames(60, 10_000)],
      'three slow seconds': [...frames(60, 2000), ...frames(15, 3000), ...frames(60, 10_000)],
      'a hitch every other second': Array<number[]>(20)
        .fill([...frames(60, 1000), 400, ...frames(60, 600)])
        .flat(),
    };
    for (const [name, gaps] of Object.entries(busy)) {
      expect([name, stopsAt(gaps)]).toEqual([name, undefined]);
    }
  });

  it('starts over after the window was hidden', () => {
    // Three slow seconds, away, three more: never four in a row.
    expect(stopsAt([...frames(20, 4000), away, ...frames(20, 3900)])).toBeUndefined();
    // A minute away is no slow frame either.
    expect(stopsAt([...frames(60, 3000), 60_000, ...frames(60, 10_000)])).toBeUndefined();
  });
});
