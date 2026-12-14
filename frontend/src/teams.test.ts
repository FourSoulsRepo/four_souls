import { describe, expect, it } from 'vitest';
import { teamEndTitle, teamName, teamOf, teamWin } from './teams';

const names = ['Ann', 'Bo', 'Cid', 'Dee'];
const name = (p: number) => names.at(p) ?? '?';

// A B A B: Ann and Cid are Team A, Bo and Dee Team B (ADR 040, 3.5).
const abab = [0, 1, 0, 1];

// The teams of a 2 vs 2 game (ADR 040, item 8): R-WIN-07, a player's
// win is the team's; R-WIN-03, winners at once tie.
describe('teams', () => {
  it('reads a seat team, none in a free-for-all', () => {
    expect(teamOf(abab, 2)).toBe(0);
    expect(teamOf(abab, 3)).toBe(1);
    expect(teamOf(undefined, 0)).toBeNull();
    expect(teamName(0)).toBe('Team A');
    expect(teamName(1)).toBe('Team B');
  });

  it('finds the winning team, or a tie', () => {
    // R-WIN-07: Bo won, so Dee won too; the engine names both.
    expect(teamWin([1, 3], abab)).toEqual({ team: 1, seats: [1, 3] });
    // R-WIN-03: winners of both teams at once tie.
    expect(teamWin([0, 1, 2, 3], abab)).toBe('tie');
    expect(teamWin([0], undefined)).toBeNull();
    expect(teamWin([], abab)).toBeNull();
  });

  it('titles the end screen for a winner, a loser and a tie', () => {
    // R-WIN-07: Ann's team won; she wins with Cid.
    expect(teamEndTitle([0, 2], abab, 0, name)).toBe('You win with Cid!');
    expect(teamEndTitle([0, 2], abab, 2, name)).toBe('You win with Ann!');
    // The other team sees who won.
    expect(teamEndTitle([0, 2], abab, 1, name)).toBe('Team A wins: Ann and Cid!');
    expect(teamEndTitle([1, 3], abab, 0, name)).toBe('Team B wins: Bo and Dee!');
    // R-WIN-03: all four win at once.
    expect(teamEndTitle([0, 1, 2, 3], abab, 0, name)).toBe('A tie: both teams win!');
    // A free-for-all keeps its own title.
    expect(teamEndTitle([0], undefined, 0, name)).toBeNull();
  });
});
