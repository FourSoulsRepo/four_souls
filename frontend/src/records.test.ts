import { describe, expect, it } from 'vitest';
import type { RecordEntry } from './bridge';
import { dateText, entryLine, recordTitle, resultText, whyText } from './records';

const entry: RecordEntry = {
  path: '/r/g1.fsrec',
  name: 'g1.fsrec',
  started: Date.UTC(2026, 10, 16, 12, 0),
  players: [
    { seat: 0, name: 'Ann' },
    { seat: 1, name: 'Bo' },
  ],
  finished: true,
  winners: [1],
  steps: 840,
  challenge: '',
  why: '',
};

// The Records screen (M-01): its lines for each kind of record.
describe('records', () => {
  it('says why a record cannot be watched', () => {
    expect(whyText('')).toBe('');
    for (const why of ['before_replays', 'newer', 'unreadable'] as const) {
      expect(whyText(why)).not.toBe('');
    }
    expect(entryLine({ ...entry, why: 'newer' })).toBe(whyText('newer'));
  });

  it('names a record by its start and players, else its file', () => {
    expect(dateText(0)).toBe('');
    expect(recordTitle(entry)).toContain('Ann, Bo');
    expect(recordTitle(entry)).toContain(dateText(entry.started));
    expect(recordTitle({ ...entry, started: 0, players: [] })).toBe('g1.fsrec');
  });

  it('says how a game ended', () => {
    expect(resultText(true, ['Bo'])).toBe('Won by Bo');
    expect(resultText(true, [])).toBe('Finished');
    expect(resultText(false, [])).toBe('Unfinished');
    expect(entryLine(entry)).toBe('Won by Bo · 840 steps');
    expect(entryLine({ ...entry, finished: false, steps: 1 })).toBe('Unfinished · 1 step');
  });

  it('names the winning team of a 2 vs 2 game, or a tie (ADR 040)', () => {
    const players = ['Ann', 'Bo', 'Cid', 'Dee'].map((name, seat) => ({ seat, name }));
    const team: RecordEntry = { ...entry, players, teams: [0, 1, 0, 1], winners: [1, 3] };
    // R-WIN-07: Bo's win is Team B's, Dee's too.
    expect(resultText(true, ['Bo', 'Dee'], { team: 1, seats: [1, 3] })).toBe('Won by Team B: Bo, Dee');
    expect(entryLine(team)).toBe('Won by Team B: Bo, Dee · 840 steps');
    // R-WIN-03: players of both teams won at once.
    expect(resultText(true, ['Ann', 'Bo', 'Cid', 'Dee'], 'tie')).toBe('A tie: Ann, Bo, Cid, Dee');
    expect(entryLine({ ...team, winners: [0, 1, 2, 3] })).toBe('A tie: Ann, Bo, Cid, Dee · 840 steps');
    expect(entryLine({ ...team, finished: false, winners: [] })).toBe('Unfinished · 840 steps');
  });

  it('names a bot as the game did, with its level (19.216)', () => {
    const bots: RecordEntry = { ...entry, players: [{ seat: 0, name: 'Ann' }, { seat: 1, name: 'Bot 1', bot: 'hard', bot_n: 1 }] };
    expect(recordTitle(bots)).toContain('Ann, Bot 1 (Hard)');
    expect(entryLine(bots)).toBe('Won by Bot 1 (Hard) · 840 steps');
  });
});
