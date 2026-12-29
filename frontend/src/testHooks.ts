// What the e2e tests reach as window.fourSouls (ADR 044): main.tsx puts
// it there when __TEST_HOOKS__ is on and the page has ?fake. The tests
// take its type (e2e/tests/app.ts), so a test that reads a field the
// app does not have fails the typecheck (FR-94).
import { MotionGlobalConfig, processFrame } from 'motion/react';
import { clashes } from './animations';
import { draws } from './draws';
import { setLostDialogAfter } from './reconnect';
import { liveSounds, loadSounds, onSound, playSound } from './sounds';
import { dropConnection, useApp } from './store';
import { watchTimes } from './store/connectionWatch';
import { testGuide } from './tutorial/testGuide';

type State = ReturnType<typeof useApp.getState>;
type InGame = State & { game: NonNullable<State['game']> };
type AtTable = InGame & { lobby: { table: NonNullable<State['lobby']['table']> } };

// inGame is the store's state when the page must show a game; anywhere
// else it throws. A test that may ask earlier reads store.getState().
function inGame(): InGame {
  const s = useApp.getState();
  if (!s.game) {
    throw new Error('the page shows no game');
  }
  return s as InGame;
}

// atTable is inGame on a page that also has its table, for the player's
// own seat: a page that came back with Rejoin has a game but no table.
function atTable(): AtTable {
  const s = inGame();
  if (!s.lobby.table) {
    throw new Error('the page has no table');
  }
  return s as AtTable;
}

export const testHooks = {
  store: useApp,
  inGame,
  atTable,
  drop: dropConnection,
  clashes,
  draws,
  lostDialogAfter: setLostDialogAfter,
  watchTimes,
  sounds: { load: loadSounds, play: playSound, hear: onSound, live: liveSounds },
  testGuide,
  // A test that owns the page's time gives Motion its frames
  // (e2e/tests/clock.ts, ADR 056).
  motion: { config: MotionGlobalConfig, frame: processFrame },
};

export type TestHooks = typeof testHooks;
