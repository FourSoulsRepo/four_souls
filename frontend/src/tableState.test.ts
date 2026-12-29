import { describe, expect, it } from 'vitest';
import { PromptKind, Purpose, type Choice } from './actions';
import type { GameView, Update } from './protocol';
import { choiceDialog, tableState, type TableFlags } from './tableState';

const view: GameView = {
  players: [],
  shop: null,
  monsters: [],
  deck_sizes: [1, 1, 1, 0],
  discards: [null, null, null, null],
  discard_sizes: [0, 0, 0, 0],
  stack: null,
  turn: { active: 0, number: 3, step: 4, loot_plays: 0, attacks: 0, purchases: 0 },
  waiting: { kind: PromptKind.priority, player: 0 },
};
const running: Update = { step: 7, view, events: null, allowed: null, seats: null };
const vote: Update['rollback_vote'] = { step: 3, seat: 0, author: 0, undo: 1, voters: [1], votes: null, need: 1 };
const pause: Update['pause'] = { away: [1], votes: null };

// A player at the table, on the latest state.
const seated: TableFlags = { replaying: false, behind: false, sent: null, connected: true, quiet: false, picks: false, asked: false };

// The game's phases, and what each alone decides. Nobody has a turn
// before turn 1 (15.43, 19.142); a Soft vote holds the game while it
// runs (ADR 020, 5.8).
const phases: { name: string; game: Update; started: boolean; voting: boolean; paused: '' | 'paused' | 'vote'; over: boolean }[] = [
  { name: 'start-of-game choices', game: { ...running, view: { ...view, turn: { ...view.turn, number: 0 } } }, started: false, voting: false, paused: '', over: false },
  { name: 'first-player roll', game: { ...running, view: { ...view, first_roll: { round: 1, players: [0, 1] } } }, started: false, voting: false, paused: '', over: false },
  { name: 'a turn', game: running, started: true, voting: false, paused: '', over: false },
  { name: 'a pause', game: { ...running, pause }, started: true, voting: false, paused: 'paused', over: false },
  { name: 'a rollback vote', game: { ...running, rollback_vote: vote }, started: true, voting: true, paused: 'vote', over: false },
  { name: 'a vote in a pause', game: { ...running, pause, rollback_vote: vote }, started: true, voting: true, paused: 'paused', over: false },
  { name: 'the end', game: { ...running, view: { ...view, over: true } }, started: true, voting: false, paused: '', over: true },
  { name: 'the end with a vote open', game: { ...running, rollback_vote: vote, view: { ...view, over: true } }, started: true, voting: false, paused: '', over: true },
];

const flagSets: TableFlags[] = [false, true].flatMap((replaying) =>
  [false, true].flatMap((behind) =>
    [null, 6, 7].flatMap((sent) =>
      [false, true].flatMap((connected) =>
        [false, true].flatMap((quiet) => [false, true].flatMap((picks) => [false, true].map((asked) => ({ replaying, behind, sent, connected, quiet, picks, asked })))),
      ),
    ),
  ),
);

describe('tableState', () => {
  it.each(phases)('$name: the same under every flag', ({ game, over, started, voting, paused }) => {
    for (const flags of flagSets) {
      const got = tableState(game, flags);
      expect(got).toMatchObject({ started, voting, paused });
      // A replay is watched, not played (10.2).
      expect(got.live).toBe(!over && !flags.replaying);
      // Acting needs the latest state, once per step, and no vote.
      const free = !flags.replaying && !flags.behind && flags.sent !== game.step && !voting;
      expect(got.canAct).toBe(free);
      // Only a player who may act has targets to pick or a move to make;
      // the board does not call for a move in a pause (15.95).
      expect(got.dim).toBe(free && flags.picks);
      expect(got.glow).toBe(free && flags.asked && paused === '');
    }
  });

  it('lets the player act on the latest state only, once per step', () => {
    expect(tableState(running, seated).canAct).toBe(true);
    expect(tableState(running, { ...seated, behind: true }).canAct).toBe(false);
    expect(tableState(running, { ...seated, sent: 7 }).canAct).toBe(false);
    expect(tableState(running, { ...seated, sent: 6 }).canAct).toBe(true);
    expect(tableState(running, { ...seated, replaying: true }).canAct).toBe(false);
  });

  // The replay bar in a replay (ADR 031); the badge while the app
  // reconnects by itself, then the dialog (N-20); the end once connected.
  it.each(phases)('$name: puts one thing over the table', ({ game, over }) => {
    const cover = (flags: Partial<TableFlags>) => tableState(game, { ...seated, ...flags }).cover;
    expect(cover({ replaying: true, connected: false })).toBe('replay');
    expect(cover({ replaying: true })).toBe('replay');
    expect(cover({ connected: false, quiet: true })).toBe('reconnecting');
    expect(cover({ connected: false })).toBe('lost');
    expect(cover({})).toBe(over ? 'end' : 'pause');
  });
});

describe('choiceDialog', () => {
  const intent = { player: 0, kind: 4 };
  const modes: GameView['modes'] = [{ text: 'Gain 1¢.', option: 0 }];
  const ask = (purpose: number): Choice => ({ purpose, title: '', options: [{ intent, label: 'Yes' }] });
  const onTable: Choice = { purpose: Purpose.attackTarget, title: '', options: [{ intent, label: 'Gaper', target: { object: 9, player: -1 } }] };

  it('asks nothing without a choice, or while it is aimed (15.34)', () => {
    expect(choiceDialog(null, modes, null)).toBeNull();
    expect(choiceDialog(ask(Purpose.mode), modes, { source: 1, targets: [], choice: ask(Purpose.mode) })).toBeNull();
    expect(choiceDialog(ask(Purpose.target), undefined, { source: 1, targets: [], choice: ask(Purpose.target) })).toBeNull();
  });

  it("shows a card's modes, or a list when the view names none", () => {
    expect(choiceDialog(ask(Purpose.mode), modes, null)).toBe('mode');
    expect(choiceDialog(ask(Purpose.mode), undefined, null)).toBe('list');
  });

  it('lists any other choice, unless it is picked on the table (18.11)', () => {
    expect(choiceDialog(ask(Purpose.target), modes, null)).toBe('list');
    expect(choiceDialog(ask(Purpose.attackTarget), undefined, null)).toBe('list');
    expect(choiceDialog(onTable, undefined, null)).toBeNull();
    // A click-started aim holds no choice, so it hides none.
    expect(choiceDialog(ask(Purpose.target), undefined, { source: 1, targets: [] })).toBe('list');
  });
});
