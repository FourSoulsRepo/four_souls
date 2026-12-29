import { describe, expect, it, vi } from 'vitest';
import { effectsFor, type Effect } from './effects';
import { ctx } from './effectsFixture';
import { createPlayback } from './playback';
import type { Update } from './protocol';

// update makes an update whose turn number tells it apart, with one dice
// roll in its events.
function update(n: number): Update {
  return {
    step: n,
    events: [{ kind: 'dice_rolled', player: 0, amount: n }],
    view: { turn: { number: n } } as Update['view'],
    allowed: null,
    seats: null,
  };
}

describe('createPlayback', () => {
  // An error no test expects fails the run.
  const rethrow = (e: unknown) => {
    throw e;
  };
  function setup() {
    const shown: number[] = [];
    const played: Effect[] = [];
    let current: Update | null = null;
    const playback = createPlayback({
      begin: () => undefined,
      failed: rethrow,
      show: (u) => {
        current = u;
        shown.push(u.step);
      },
      run: (e) => {
        played.push(e);
        return new Promise((resolve) => setTimeout(resolve, 1));
      },
      effects: (u) => effectsFor(u.events ?? [], ctx),
      speed: () => 'normal',
      shown: () => current,
    });
    return { playback, shown, played };
  }

  it('shows the first update at once, then plays effects before each view', async () => {
    const { playback, shown, played } = setup();
    playback.push({ ...update(1), events: [] });
    playback.push(update(2));
    await playback.idle();
    expect(shown).toEqual([1, 2]);
    expect(played).toEqual([{ kind: 'dice', value: 2, label: '', player: 0, thrown: true }]);
  });

  // An update with nothing to play is on the table in the task that
  // brought it, so the table is drawn once for it (37.19).
  it('shows an update with no effects at once, and in its turn after one that plays', async () => {
    const { playback, shown } = setup();
    playback.push({ ...update(1), events: [] });
    expect(shown).toEqual([1]);
    await playback.idle();
    playback.push({ ...update(2), events: [] });
    expect(shown).toEqual([1, 2]);
    await playback.idle();
    playback.push(update(3));
    playback.push({ ...update(4), events: [] });
    expect(shown).toEqual([1, 2]);
    expect(playback.pending()).toBe(1);
    await playback.idle();
    expect(shown).toEqual([1, 2, 3, 4]);
  });

  it("plays the first update's effects once it is drawn: Cain goes first (15.43)", async () => {
    const shown: number[] = [];
    const order: string[] = [];
    let current: Update | null = null;
    const playback = createPlayback({
      begin: () => undefined,
      failed: rethrow,
      show: (u) => {
        current = u;
        shown.push(u.step);
        order.push('show');
      },
      run: (e) => {
        order.push(e.kind);
        return Promise.resolve();
      },
      effects: (u) => effectsFor(u.events ?? [], ctx),
      speed: () => 'normal',
      shown: () => current,
    });
    playback.push({ ...update(0), events: [{ kind: 'first_player', player: 1, card: 'cain', text: 'character' }] });
    await playback.idle();
    expect(shown).toEqual([0]);
    expect(order).toEqual(['show', 'banner']);
  });

  it('shows every update of a fast burst, in order, ending on the last', async () => {
    const { playback, shown, played } = setup();
    for (let n = 1; n <= 30; n++) {
      playback.push(update(n));
    }
    await playback.idle();
    expect(shown).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
    // A long queue skips effects until it catches up.
    expect(played.length).toBeLessThan(29);
    expect(played.at(-1)).toEqual({ kind: 'dice', value: 30, label: '', player: 0, thrown: true });
  });

  it('plays every key effect of a queue of 20 updates (20.12)', async () => {
    const { playback, shown, played } = setup();
    playback.push({ ...update(0), events: [] });
    for (let n = 1; n <= 20; n++) {
      playback.push({
        ...update(n),
        events: [
          { kind: 'gained_cents', player: 0, amount: 1 },
          { kind: 'dice_rolled', player: 0, amount: n },
          ...(n % 5 === 0 ? [{ kind: 'died' as const, player: 0 }] : []),
        ],
      });
    }
    await playback.idle();
    expect(shown.length).toBe(21);
    expect(played.filter((e) => e.kind === 'deaths')).toHaveLength(4);
    expect(played.filter((e) => e.kind === 'popup').length).toBeLessThan(5);
  });

  it('an error in one update costs its effects only: every view shows (FR-12)', async () => {
    const shown: number[] = [];
    const played: number[] = [];
    const failed: string[] = [];
    let current: Update | null = null;
    const playback = createPlayback({
      begin: () => undefined,
      failed: (e) => failed.push(e instanceof Error ? e.message : ''),
      show: (u) => {
        current = u;
        shown.push(u.step);
        if (u.step === 4) {
          throw new Error('show');
        }
      },
      run: (e) => {
        const value = e.kind === 'dice' ? e.value : 0;
        played.push(value);
        return value === 3 ? Promise.reject(new Error('run')) : Promise.resolve();
      },
      effects: (u) => {
        if (u.step === 2) {
          throw new Error('effects');
        }
        return effectsFor(u.events ?? [], ctx);
      },
      speed: () => 'normal',
      shown: () => current,
    });
    playback.push({ ...update(1), events: [] });
    playback.push(update(2));
    playback.push({ ...update(3), events: [3, 5].map((amount) => ({ kind: 'dice_rolled', player: 0, amount })) });
    playback.push(update(4));
    playback.push(update(5));
    await playback.idle();
    expect(shown).toEqual([1, 2, 3, 4, 5]);
    expect(played).toEqual([3, 5, 4, 5]);
    expect(failed).toEqual(['effects', 'run', 'show']);
  });

  it('cancel also stops the update playing now: no more effects, no view (10.2)', async () => {
    const shown: number[] = [];
    const played: Effect[] = [];
    let end: () => void = () => undefined;
    let current: Update | null = null;
    const playback = createPlayback({
      begin: () => undefined,
      failed: rethrow,
      show: (u) => {
        current = u;
        shown.push(u.step);
      },
      run: (e) => {
        played.push(e);
        return new Promise((resolve) => {
          end = resolve;
        });
      },
      effects: (u) => effectsFor(u.events ?? [], ctx),
      speed: () => 'normal',
      shown: () => current,
    });
    playback.push({ ...update(1), events: [] });
    playback.push({ ...update(2), events: [{ kind: 'dice_rolled', player: 0, amount: 1 }, { kind: 'dice_rolled', player: 0, amount: 2 }] });
    playback.push(update(3));
    await vi.waitFor(() => {
      expect(played).toHaveLength(1);
    });
    playback.cancel();
    end();
    await playback.idle();
    expect(shown).toEqual([1]);
    expect(played).toHaveLength(1);
  });

  it("divides the effects' times by the rate: a replay's speed (10.2)", async () => {
    const scales: number[] = [];
    let current: Update | null = null;
    const playback = createPlayback({
      begin: () => undefined,
      failed: rethrow,
      show: (u) => {
        current = u;
      },
      run: (_, scale) => {
        scales.push(scale);
        return Promise.resolve();
      },
      effects: (u) => effectsFor(u.events ?? [], ctx),
      speed: () => 'normal',
      rate: () => 4,
      shown: () => current,
    });
    playback.push({ ...update(0), events: [] });
    playback.push(update(1));
    await playback.idle();
    expect(scales).toEqual([0.25]);
  });
});
