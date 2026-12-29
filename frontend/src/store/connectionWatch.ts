// Is the connection still alive (37.28)? A network path can die without
// a word, as after sleep or a change of network: the socket stays open
// and only silence tells. After too long a silence the watch asks the
// server something it always answers; no answer means it is lost. The
// server's own pings do not help: a browser hides them from the page.
import type { Update } from '../protocol';
import { share } from './share';

// watchTimes are the waits, in ms. Whatever the server says, on any
// matter, ends every wait: it is alive.
export const watchTimes = {
  // action: the server answers a move at once, so this much silence
  // after one is worth a question.
  action: 5000,
  // quiet: a player who waits for the others sends nothing, so no missing
  // answer tells. The server gives the seat up 45 s after the path died
  // at the earliest (readWait less one ping, pkg/server/ws.go) and then
  // pauses the game for all; quiet and answer together stay below that.
  quiet: 30000,
  // answer: as long as the server itself lets one write take (WriteWait,
  // wsconn), so a slow line or a busy server is not taken for a dead one.
  answer: 10000,
  // tick is how often the waits are looked at; nothing is sent.
  tick: 1000,
  // jump: a tick this late means the machine slept, or the page did.
  jump: 5000,
};

export interface WatchDeps {
  // ask sends the question.
  ask: () => void;
  // lost: it got no answer; the connection is dead.
  lost: () => void;
}

export interface ConnectionWatch {
  start: () => void;
  stop: () => void;
  // acted: the player sent something the server answers.
  acted: () => void;
  // heard: the server said something.
  heard: () => void;
  // check asks now: the network or the window came back.
  check: () => void;
}

interface Run {
  timer: ReturnType<typeof setInterval>;
  last: number;
  heard: number;
  acted: number | null;
  // asked is since when the question waits for its answer; again: that
  // wait began anew once, after a sleep.
  asked: { at: number; again: boolean } | null;
}

export function createConnectionWatch(deps: WatchDeps): ConnectionWatch {
  let run: Run | null = null;
  const ask = (r: Run) => {
    r.asked = { at: Date.now(), again: false };
    deps.ask();
  };
  const tick = () => {
    const r = run;
    if (!r) {
      return;
    }
    const now = Date.now();
    // A clock set back is no measure either.
    const jumped = now - r.last > watchTimes.jump || now < r.last;
    r.last = now;
    if (!r.asked) {
      if (jumped || now - r.heard >= watchTimes.quiet || (r.acted !== null && now - r.acted >= watchTimes.action)) {
        ask(r);
      }
    } else if (jumped && !r.asked.again) {
      // The answer had no time to come while the machine slept. Only
      // once: a hidden page may get a late tick every time.
      r.asked = { at: now, again: true };
    } else if (now - r.asked.at >= watchTimes.answer) {
      r.asked = null;
      r.acted = null;
      r.heard = now;
      deps.lost();
    }
  };
  const stop = () => {
    if (run) {
      clearInterval(run.timer);
      run = null;
    }
  };
  return {
    start: () => {
      stop();
      const now = Date.now();
      run = { timer: setInterval(tick, watchTimes.tick), last: now, heard: now, acted: null, asked: null };
    },
    stop,
    acted: () => {
      if (run) {
        run.acted ??= Date.now();
      }
    },
    heard: () => {
      if (run) {
        run.heard = Date.now();
        run.acted = null;
        run.asked = null;
      }
    },
    check: () => {
      if (run && !run.asked) {
        ask(run);
      }
    },
  };
}

// tellsNothing: u, the answer to the watch's question, is what the table
// shows already. Drawing it again would only disturb a quiet player.
export function tellsNothing(shown: Update | null, u: Update): boolean {
  if (!shown || (u.events ?? []).length > 0) {
    return false;
  }
  const before = { ...shown, events: null };
  return share(before, { ...u, events: null }) === before;
}

// onReturn calls back when the network is there again or the window
// shows again: the first signs of a wake or a new network.
export function onReturn(back: () => void): () => void {
  const shown = () => {
    if (document.visibilityState === 'visible') {
      back();
    }
  };
  window.addEventListener('online', back);
  document.addEventListener('visibilitychange', shown);
  return () => {
    window.removeEventListener('online', back);
    document.removeEventListener('visibilitychange', shown);
  };
}
