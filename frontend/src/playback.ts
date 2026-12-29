// Event playback (7.6, V-08). Updates queue up and play one at a time:
// first their events as short effects, then the update's view is shown.
// Playback only changes what is drawn; the game state is the server's.
import type { Effect } from './effects';
import { catchUp, type Planned, type Speed } from './pace';
import type { Update } from './protocol';

interface Deps {
  // begin starts an update, before its effects (animations.ts).
  begin: () => void;
  // show draws an update's view.
  show: (u: Update) => void;
  // run plays one effect and resolves when it ends.
  run: (e: Effect, scale: number) => Promise<void>;
  effects: (u: Update) => Effect[];
  speed: () => Speed;
  // rate divides the effects' times: a replay's speed (ADR 031, 4.5);
  // none plays them at their own pace.
  rate?: () => number;
  // shown is the update on screen now, if any.
  shown: () => Update | null;
  // failed hears of an error in the calls above: what it stopped is
  // skipped, and playback goes on (FR-12).
  failed: (e: unknown) => void;
}

// Playback is the queue of updates waiting to be shown.
export interface Playback {
  push: (u: Update) => void;
  // cancel drops the queue and the update playing now: its effects
  // left are skipped and its view is not shown (a left game, a replay's
  // jump).
  cancel: () => void;
  // idle resolves when everything queued is shown.
  idle: () => Promise<void>;
  // pending is how many updates wait to be shown.
  pending: () => number;
}

export function createPlayback(deps: Deps): Playback {
  let queue: Update[] = [];
  // busy is set while drain runs. An update pushed while drain is
  // finishing would wait forever, so drain starts again if one did.
  let busy = false;
  // waiters are idle() calls waiting for the queue to empty.
  let waiters: (() => void)[] = [];
  // epoch counts cancels; an update of an older epoch stops playing.
  let epoch = 0;

  function settle(): void {
    if (!busy && queue.length === 0) {
      for (const w of waiters) {
        w();
      }
      waiters = [];
    }
  }

  async function drain(): Promise<void> {
    try {
      await play();
    } finally {
      busy = false;
      if (queue.length > 0) {
        start();
      }
      settle();
    }
  }

  function start(): void {
    busy = true;
    void drain();
  }

  // plan is what plays of an update, at the times it plays at.
  function plan(u: Update): Planned[] {
    try {
      const rate = deps.rate?.() ?? 1;
      return catchUp(deps.effects(u), deps.speed(), queue.length).map(({ effect, scale }) => ({ effect, scale: scale / rate }));
    } catch (e) {
      deps.failed(e);
      return [];
    }
  }

  async function playEffects(plan: Planned[], from: number): Promise<void> {
    for (const { effect, scale } of plan) {
      if (from !== epoch) {
        return;
      }
      try {
        await deps.run(effect, scale);
      } catch (e) {
        deps.failed(e);
      }
    }
  }

  function show(u: Update): void {
    try {
      deps.show(u);
    } catch (e) {
      deps.failed(e);
    }
  }

  // play shows an update with no effects at once, in the task that
  // pushed it: it waits only for effects. The table is then drawn once
  // for it, not once more while it waits (37.19).
  async function play(): Promise<void> {
    for (let u = queue.shift(); u; u = queue.shift()) {
      const from = epoch;
      deps.begin();
      // The first update has no table to play on yet: it is drawn
      // first, then its effects play on it. Only a game start brings
      // events then: who goes first without a roll (Cain, 15.43).
      if (deps.shown() === null) {
        show(u);
        const effects = plan(u);
        if (effects.length > 0) {
          await playEffects(effects, from);
        }
        continue;
      }
      const effects = plan(u);
      if (effects.length > 0) {
        await playEffects(effects, from);
      }
      if (from === epoch) {
        show(u);
      }
    }
  }

  return {
    push: (u) => {
      queue.push(u);
      if (!busy) {
        start();
      }
    },
    cancel: () => {
      queue = [];
      epoch++;
    },
    pending: () => queue.length,
    idle: () =>
      new Promise((resolve) => {
        waiters.push(resolve);
        settle();
      }),
  };
}
