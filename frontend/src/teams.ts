// The teams of a 2 vs 2 game as the table, the end screen and the
// records show them (ADR 040, item 8). Pure, so they are tested
// without a browser. The engine names every winner, the teammate too
// (R-WIN-07); these only word it.
import { t } from './i18n';

// teamOf is a seat's team, 0 (Team A) or 1 (Team B); null in a
// free-for-all, where the view has no teams.
export function teamOf(teams: readonly number[] | undefined, seat: number): number | null {
  return teams?.at(seat) ?? null;
}

// teamName is "Team A" or "Team B".
export function teamName(team: number): string {
  return team === 0 ? t('table.team_a') : t('table.team_b');
}

// TeamWin is how a team game ended: one team won, both teams won at
// once (a tie, R-WIN-03), or null when it is no team game or nobody won.
export type TeamWin = { team: number; seats: number[] } | 'tie' | null;

// teamWin reads the winners of a team game. A player's win is the
// team's (R-WIN-07), so the winners are one team, or all four when two
// players of different teams win at once (R-WIN-03).
export function teamWin(winners: readonly number[], teams: readonly number[] | undefined): TeamWin {
  if (!teams || teams.length === 0 || winners.length === 0) {
    return null;
  }
  const won = new Set(winners.map((w) => teams.at(w)));
  if (won.size > 1) {
    return 'tie';
  }
  const team = teams.at(winners[0] ?? 0) ?? 0;
  return { team, seats: teams.flatMap((x, seat) => (x === team ? [seat] : [])) };
}

// teamEndTitle is the end screen's title of a team game (ADR 040, item
// 8.4): "You win with Bo!" for a winner, "Team A wins: Ann and Bo!" for
// the other team, or a tie. Null when it is no team game or nobody won:
// the free-for-all title stays.
export function teamEndTitle(winners: readonly number[], teams: readonly number[] | undefined, you: number, name: (p: number) => string): string | null {
  const won = teamWin(winners, teams);
  if (won === null) {
    return null;
  }
  if (won === 'tie') {
    return t('over.tie');
  }
  const [first = 0, second = 0] = won.seats;
  if (won.seats.includes(you)) {
    return t('over.you_win_with', { player: name(first === you ? second : first) });
  }
  return t('over.team_wins', { team: teamName(won.team), first: name(first), second: name(second) });
}
