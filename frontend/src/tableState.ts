// What the game table shows and lets the player do, from the update and
// the app's flags. Pure, so tests check each phase without a browser.
import { Purpose, type Choice } from './actions';
import { tablePick } from './prompt';
import type { Update } from './protocol';
import { beforeStart } from './stack';
import type { Aiming } from './ui';

// TableFlags are what the table depends on besides the update.
export interface TableFlags {
  // replaying: a record plays, so nobody acts.
  replaying: boolean;
  // behind: updates wait to be shown (AppState).
  behind: boolean;
  // sent is the step the player's last intent was sent at.
  sent: number | null;
  connected: boolean;
  // quiet: the app reconnects by itself, not yet for long (N-20).
  quiet: boolean;
  // picks: the player picks a target on the table (picking).
  picks: boolean;
  // asked: the game waits for the player's move (myMove).
  asked: boolean;
}

// Cover is what may lie over the table: the replay bar, the connection's
// state, the end of the game, or else the pause, if there is one.
export type Cover = 'replay' | 'reconnecting' | 'lost' | 'end' | 'pause';

export interface TableState {
  // canAct: the player may act: only on the latest state, once per step,
  // and in no replay. While waiting, buttons stay but are disabled, so
  // they do not blink. A Soft rollback vote holds the game (ADR 020,
  // item 5.8).
  canAct: boolean;
  voting: boolean;
  // paused says why the game stands still; '': it does not.
  paused: '' | 'paused' | 'vote';
  // started: before turn 1, during the start-of-game choices and while
  // the first player is rolled for, nobody has a turn: no active seat,
  // no turn buttons (15.43, 19.142).
  started: boolean;
  // live: a game that is not over, and no replay: the player plays it.
  live: boolean;
  // dim: the player picks a target, so the cards that answer glow and
  // the rest dim (15.28).
  dim: boolean;
  // glow: the board glows while the game waits for the player (15.95,
  // V-52).
  glow: boolean;
  cover: Cover;
}

export function tableState({ view, step, pause, rollback_vote }: Update, flags: TableFlags): TableState {
  const over = !!view.over;
  const voting = !!rollback_vote && !over;
  const canAct = !flags.replaying && !flags.behind && flags.sent !== step && !voting;
  return {
    canAct,
    voting,
    paused: pause ? 'paused' : voting ? 'vote' : '',
    started: !beforeStart(view),
    live: !over && !flags.replaying,
    dim: canAct && flags.picks,
    glow: canAct && !pause && flags.asked,
    cover: coverOf(over, flags),
  };
}

function coverOf(over: boolean, { replaying, connected, quiet }: TableFlags): Cover {
  if (replaying) {
    return 'replay';
  }
  if (!connected) {
    return quiet ? 'reconnecting' : 'lost';
  }
  return over ? 'end' : 'pause';
}

// choiceDialog is the dialog that asks a choice: a card's modes, or the
// options in a list. None while the choice is aimed at the table (15.34)
// or picked there (18.11).
export function choiceDialog(choice: Choice | null, modes: Update['view']['modes'], aiming: Aiming | null): 'mode' | 'list' | null {
  if (!choice || aiming?.choice) {
    return null;
  }
  if (choice.purpose === Purpose.mode && modes) {
    return 'mode';
  }
  return tablePick(choice) ? null : 'list';
}
