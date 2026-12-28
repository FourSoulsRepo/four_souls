// The replay player (10.2, ADR 031): which step of the record comes
// next, by a click, a jump or the autoplay. Steps are read one at a
// time; the store draws them.
import type { RecordStep, RecordSummary } from '../bridge';
import { messageOf } from '../messageOf';
import type { Update } from '../protocol';
import { animates, autoplayPause, clampStep, hideHands, replayUpdate, type Replaying } from '../replay';

export interface ReplayDeps {
  // get and set are the store's: the replay, and why a step failed.
  get: () => { replay: Replaying | null };
  set: (patch: { replay?: Replaying; error?: string }) => void;
  // read gives the record's step index.
  read: (index: number) => Promise<RecordStep>;
  // play plays a step's effects after what still plays, then shows it;
  // idle waits for that.
  play: (u: Update) => void;
  idle: () => Promise<void>;
  // jump shows a step at once, with no effects.
  jump: (u: Update) => void;
}

export interface ReplayPlayer {
  // stop drops every move on its way: the record closes, or another
  // one opens.
  stop: () => void;
  // to goes to step index; a newer to drops the moves still on their way.
  to: (index: number) => Promise<void>;
  // step goes by steps from where the moves before it end.
  step: (by: 1 | -1) => Promise<void>;
  // play starts or stops the autoplay.
  play: (on: boolean) => void;
  // hands shows or hides every hand, on the step shown.
  hands: (show: boolean) => Promise<void>;
  // again shows the step the bar is at once more, at once; false when
  // it was not taken. The autoplay goes on.
  again: () => Promise<boolean>;
}

// atStart is a record just opened, at its first step.
export function atStart(summary: RecordSummary): Replaying {
  return { summary, at: 0, speed: 1, playing: false, hands: true, bar: true, seat: 0 };
}

export function createReplayPlayer({ get, set, read, play, idle, jump }: ReplayDeps): ReplayPlayer {
  // opened counts the records opened and closed, so a late answer for
  // another one is dropped; moved counts the jumps, so a move before a
  // newer jump is dropped; played counts the autoplay runs, so a paused
  // one stops.
  let opened = 0;
  let moved = 0;
  let played = 0;
  // taking is the last takeStep; the next one waits for it.
  let taking: Promise<unknown> = Promise.resolve();
  // takeStep takes the replay to step to(at), and only then moves at, so
  // the bar and the table agree (FR-15). Steps are read one at a time, so
  // their answers never swap (FR-16); to is asked when its turn comes,
  // and null means nothing to do. One step forward plays its effects; any
  // other move, or the same step again, shows its view at once. hands
  // switches Show hands with it. It gives the step, or null when it was
  // not taken: a failed read says why in error.
  const takeStep = (to: (at: number) => number | null, live: () => boolean, hands?: boolean): Promise<Update | null> => {
    const record = opened;
    const counts = () => record === opened && live();
    const turn = taking.then(async () => {
      const r = get().replay;
      const at = r && counts() ? to(r.at) : null;
      if (at === null) {
        return null;
      }
      try {
        const step = await read(at);
        const now = get().replay;
        if (!now || !counts()) {
          return null;
        }
        const show = hands ?? now.hands;
        const all = replayUpdate(step, now.summary);
        const u = show ? all : hideHands(all);
        set({ replay: { ...now, at, hands: show }, error: '' });
        // A step forward plays on after what still plays; a jump stops it.
        if (animates(now.at, at)) {
          play(u);
        } else {
          jump(u);
        }
        return u;
      } catch (e) {
        if (counts()) {
          set({ error: messageOf(e) });
        }
        return null;
      }
    });
    taking = turn;
    return turn;
  };
  // goingTo is where a move ends: inside the record; null for no move.
  const goingTo = (index: number, at: number): number | null => {
    const to = clampStep(index, get().replay?.summary.steps ?? 1);
    return to === at ? null : to;
  };
  // pause stops the autoplay; the step it is reading is dropped.
  const pause = () => {
    played++;
    const r = get().replay;
    if (r) {
      set({ replay: { ...r, playing: false } });
    }
  };
  // autoplay plays step after step until a pause, the end, or a step that
  // can't be read: each step's effects, then a short pause (ADR 031, 4.6).
  const autoplay = async () => {
    const run = ++played;
    const on = () => run === played && get().replay?.playing === true;
    while (on()) {
      const u = await takeStep((at) => goingTo(at + 1, at), on);
      if (!on()) {
        return;
      }
      if (!u) {
        pause();
        return;
      }
      await idle();
      const wait = autoplayPause(u.events?.length ?? 0, get().replay?.speed ?? 1);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  };

  return {
    stop: () => {
      played++;
      opened++;
      taking = Promise.resolve();
    },
    to: async (index) => {
      pause();
      const me = ++moved;
      await takeStep(
        (at) => goingTo(index, at),
        () => me === moved,
      );
    },
    step: async (by) => {
      pause();
      const me = moved;
      await takeStep(
        (at) => goingTo(at + by, at),
        () => me === moved,
      );
    },
    play: (on) => {
      const r = get().replay;
      if (!r) {
        return;
      }
      played++;
      set({ replay: { ...r, playing: on } });
      if (on) {
        void autoplay();
      }
    },
    hands: async (show) => {
      pause();
      // The switch moves with the table, as at does.
      await takeStep(
        (at) => at,
        () => true,
        show,
      );
    },
    again: async () => {
      const step = await takeStep(
        (at) => at,
        () => true,
      );
      return step !== null;
    },
  };
}
