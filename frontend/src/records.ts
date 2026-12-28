// The Records screen's words (M-01, ADR 031).
import type { RecordEntry, RecordWhy } from './bridge';
import { dateText, t } from './i18n';
import { seatName, seatNameOf } from './lobby';
import { teamName, teamWin, type TeamWin } from './teams';

// whyText says why a record can't be watched; '' when it can.
export function whyText(why: RecordWhy): string {
  switch (why) {
    case 'newer':
      return t('error.record_newer');
    case 'unreadable':
      return t('error.record_unreadable');
    case '':
      return '';
  }
}

// recordTitle names a listed record: its start and players, a bot as
// in the game (19.216), or its file name when the header could not be
// read.
export function recordTitle(e: RecordEntry): string {
  if (e.started <= 0 || e.players.length === 0) {
    return e.name;
  }
  return t('records.title', { date: dateText(e.started), players: e.players.map(seatName).join(', ') });
}

// resultText is how a game ended: its winners, or that it never did.
// A 2 vs 2 game names the winning team, or says it was a tie (ADR 040,
// item 8.4; R-WIN-03).
export function resultText(finished: boolean, winners: string[], team: TeamWin = null): string {
  if (!finished) {
    return t('records.unfinished');
  }
  if (winners.length === 0) {
    return t('records.finished');
  }
  const players = winners.join(', ');
  if (team === 'tie') {
    return t('records.team_tie', { players });
  }
  return team ? t('records.team_won', { team: teamName(team.team), players }) : t('records.won', { players });
}

// entryLine is the line under a listed record: the reason it can't be
// watched, else how it ended and its length.
export function entryLine(e: RecordEntry): string {
  if (e.why) {
    return whyText(e.why);
  }
  const winners = e.winners.map((w) => seatNameOf(e.players, w));
  return `${resultText(e.finished, winners, teamWin(e.winners, e.teams))} · ${t('records.steps', { n: e.steps })}`;
}
