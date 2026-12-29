// Updates on the table: each one's effects play, one at a time, then its
// view shows (V-08). It holds what lives from effect to effect: the
// queue, the effect on screen, and where the dead cards lie.
import { claim, claimEffect, claimed, forgetClaims, nextBeat } from '../animations';
import { stopMarks } from '../components/lunge';
import { playedEnds, type Death } from '../effects';
import { landsOn } from '../hold';
import { createPlayback } from '../playback';
import type { Update } from '../protocol';
import { report } from '../report';
import { effectsOf, showJump, showUpdate } from './showUpdate';
import { viewerOf, type AppState } from './state';

export interface TableDeps {
  get: () => AppState;
  set: (patch: Partial<AppState>) => void;
}

export interface TablePlayback {
  // push plays an update after those before it.
  push: (u: Update) => void;
  // idle resolves when every update shows.
  idle: () => Promise<void>;
  // stop stops what plays, on the table and over it: the queue, the
  // update playing now, its effect, and every mark.
  stop: () => void;
  // jump shows a replay's step at once, with no effects.
  jump: (u: Update) => void;
}

export function createTablePlayback({ get, set }: TableDeps): TablePlayback {
  // effectKey names each effect, so an old one's end never stops a newer.
  let effectKey = 0;
  // diedAt is where each dead card died, by its held object, until it
  // flies to the discard or a soul (19.73).
  const diedAt = new Map<number, Death>();
  const failed = (e: unknown) => {
    report('playback', e);
  };
  const playback = createPlayback({
    begin: nextBeat,
    failed,
    show: (u) => {
      if (u.rollback) {
        stopMarks(); // no mark of an undone step lands (ADR 020, item 8.5)
      }
      // A played card's flight to its own place brings it there, unless
      // an effect just did (FR-44).
      const { dropped, game } = get();
      const lands = dropped && game && !u.rollback ? landsOn(dropped, game.view, u.view, viewerOf(get())) : null;
      if (dropped && lands && !claimed(dropped.card, 'arrive')) {
        claim(dropped.card, 'arrive', 'hand-play', lands);
      }
      set(showUpdate(get(), u, playback.pending() > 0, failed));
    },
    run: (effect, scale) =>
      new Promise((resolve) => {
        // A card that leaves the stack is gone from it, even when its
        // fly is skipped (19.41).
        const leaves = effect.kind === 'fly' ? effect.leaves : undefined;
        if (leaves !== undefined) {
          set({ left: [...get().left, leaves] });
        }
        const lifts = effect.kind === 'fly' ? effect.lifts : undefined;
        if (lifts !== undefined) {
          set({ lifted: [...get().lifted, lifts] });
        }
        // A turn's recharge readies its cards as the banner shows (20.8).
        const charges = effect.kind === 'turn' ? effect.charges : undefined;
        if (charges) {
          set({ charged: [...get().charged, ...charges] });
        }
        // A big played card goes when the middle is needed (20.9).
        const big = get().big;
        if (big && playedEnds(effect, big.card)) {
          set({ big: null });
        }
        // A clashing effect is logged and skipped (19.6).
        if (!claimEffect(effect)) {
          resolve();
          return;
        }
        const key = ++effectKey;
        const done = () => {
          window.clearTimeout(timer);
          if (get().playing?.key === key) {
            set({ playing: null });
          }
          resolve();
        };
        // An effect that never ends (its screen closed) must not block.
        const timer = window.setTimeout(done, 3000 * scale + 1000);
        set({ playing: { effect, scale, key, done } });
      }),
    effects: (u) => effectsOf(get(), u, diedAt),
    speed: () => get().settings.animation,
    rate: () => get().replay?.speed ?? 1,
    shown: () => get().game,
  });
  const stop = () => {
    playback.cancel();
    get().playing?.done();
    stopMarks();
    diedAt.clear();
    forgetClaims();
  };
  return {
    push: playback.push,
    idle: playback.idle,
    stop,
    jump: (u) => {
      stop();
      set(showJump(get(), u));
    },
  };
}
