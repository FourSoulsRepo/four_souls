// Reconnecting by itself to a game whose connection dropped: at once,
// then ever less often; the badge turns into the "Connection lost"
// dialog after a while (N-20, 8.24).
import { lostDialogAfter, retryDelay } from '../reconnect';

export interface RetryDeps {
  // attempt tries once; false when a later try may work. True ends the
  // run: it is connected, or trying again is no use (FR-01).
  attempt: () => Promise<boolean>;
  // on shows the state: retrying at all, and long enough for the dialog.
  on: (state: { reconnecting: boolean; lostLong: boolean }) => void;
}

export interface Retry {
  start: () => void;
  // now tries at once instead of waiting.
  now: () => Promise<void>;
  stop: () => void;
  active: () => boolean;
}

interface Run {
  timer: number;
  dialog: number;
  tries: number;
  busy: boolean;
}

export function createRetry(deps: RetryDeps): Retry {
  // run is this lost connection's own state. stop drops it whole, so an
  // attempt still in flight never holds the next run (FR-02).
  let run: Run | null = null;
  const later = (r: Run) => {
    window.clearTimeout(r.timer);
    r.timer = window.setTimeout(() => void now(), retryDelay(r.tries++));
  };
  const stop = () => {
    if (run) {
      window.clearTimeout(run.timer);
      window.clearTimeout(run.dialog);
      run = null;
    }
    deps.on({ reconnecting: false, lostLong: false });
  };
  const now = async () => {
    const r = run;
    if (!r || r.busy) {
      return;
    }
    window.clearTimeout(r.timer);
    r.busy = true;
    const done = await deps.attempt();
    r.busy = false;
    if (run !== r) {
      return; // stopped meanwhile
    }
    if (done) {
      stop();
    } else {
      later(r);
    }
  };
  return {
    start: () => {
      if (run) {
        return;
      }
      const dialog = window.setTimeout(() => {
        deps.on({ reconnecting: true, lostLong: true });
      }, lostDialogAfter());
      run = { timer: 0, dialog, tries: 0, busy: false };
      deps.on({ reconnecting: true, lostLong: false });
      later(run);
    },
    now,
    stop,
    active: () => run !== null,
  };
}
