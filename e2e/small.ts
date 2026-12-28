// The small e2e set (37.11): the specs CI runs in Chromium on every push,
// and mise run e2e-small here. The full suite runs in the local gate
// and on a release. This list is the only place to change the set.
//
// Chosen from .cache/timings/e2e-tests.tsv and the review's planted bugs
// (37, J): what failed most often in full runs, or caught a bug no unit
// test sees, for the least time. The long specs (playback, actions,
// choice, table, site) stay out: they took half of a full run and
// failed less.
export const smallSet: string[] = [
  // What failed most in 65 full runs.
  'duties.spec.ts',
  'pause.spec.ts', // also the seat kept over a lost connection
  'arrow.spec.ts',
  'must-attack.spec.ts',
  'lobby.spec.ts', // hosting, joining, the games list
  // What caught the planted bugs: sending, a refused play, aiming.
  'hand.spec.ts',
  'aim.spec.ts',
  // Connection, replay, crash and keys: the serious findings of step 37.
  'reconnect.spec.ts',
  'replay.spec.ts',
  'crash.spec.ts',
  'windows.spec.ts',
  // Seconds each: every menu screen, the card zoom, the first start.
  'page.spec.ts',
  'cards.spec.ts',
  'start.spec.ts',
  'fixtures.spec.ts',
];
