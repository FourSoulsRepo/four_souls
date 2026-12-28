// Which connection attempt counts (FR-05): at most one at a time. A
// newer attempt, or leaving the screen that began one, makes the old one
// stale, and its late answers are dropped. Pure.

// AttemptKind is what an attempt is for. A stale one that started a
// server stops it, unless a newer attempt of its kind uses that server.
export type AttemptKind = 'join' | 'reconnect' | 'host' | 'tutorial';

export interface Attempt {
  // live: still the attempt that counts.
  live: () => boolean;
  // end: it is over, whatever its outcome.
  end: () => void;
}

export interface Attempts {
  // begin starts an attempt; the one before it goes stale.
  begin: (kind: AttemptKind) => Attempt;
  // leave makes the attempt on its way stale; false when there is none.
  leave: () => boolean;
  // kind is what the attempt on its way is for; null when there is none.
  kind: () => AttemptKind | null;
}

export function createAttempts(): Attempts {
  let now: { kind: AttemptKind } | null = null;
  return {
    begin: (kind) => {
      const me = { kind };
      now = me;
      return {
        live: () => now === me,
        end: () => {
          if (now === me) {
            now = null;
          }
        },
      };
    },
    leave: () => {
      const was = now !== null;
      now = null;
      return was;
    },
    kind: () => now?.kind ?? null,
  };
}
