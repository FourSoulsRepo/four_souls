// 2 vs 2 on the host screen and at the table (27.5, ADR 040, UC-53):
// the play mode select offers two turn orders, locks the seats at 4,
// and the table shows Team A and Team B. The host moves a seat into
// Team A; a guest sees the teams with no buttons. Against the real Go
// server.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { addBot, startGame, tableSeat, throwFirstRoll } from './game';
import { tr, trRe } from './locale';
import { openHost } from './menu';
import { appURL } from './server';
import { realAssets, shot } from './shot';

// Played is the started game's seats, as the page's store has them.
interface Played {
  seats: { seat: number; bot_n?: number; name: string }[];
  teams: number[];
}

async function played(page: Page): Promise<Played> {
  return page.evaluate(() => {
    interface S {
      game: { seats: { seat: number; bot_n?: number; name: string }[] | null; view: { teams?: number[] } } | null;
    }
    const g = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState().game;
    return { seats: (g?.seats ?? []).map((s) => ({ seat: s.seat, bot_n: s.bot_n, name: s.name })), teams: g?.view.teams ?? [] };
  });
}

// team is a team's seat list on the table screen: 0 is Team A.
function team(page: Page, i: number): Locator {
  return page.getByRole('list', { name: tr(i === 0 ? 'lobby.teams.a' : 'lobby.teams.b'), exact: true });
}

// moveButtons are the host's "Move to Team A" buttons.
function moveButtons(page: Page): Locator {
  return page.getByRole('button', { name: trRe('lobby.teams.move_label') });
}

// Use case "Play 2 vs 2" (UC-53), steps 1 to 6.
test('the host makes a 2 vs 2 table, moves a bot into Team A and starts', async ({ browser }) => {
  test.setTimeout(60_000);
  const ann = await (await browser.newContext()).newPage();
  await realAssets(ann);
  await ann.goto(appURL());
  await openHost(ann);
  await ann.getByLabel(tr('lobby.nickname')).fill('Ann');
  // The Base Game only, as startGame plays.
  const sets = ann.getByRole('group', { name: tr('host.sets') });
  for (const set of [tr('set.gold_box'), tr('set.four_souls_plus')]) {
    await sets.getByLabel(set).uncheck();
  }
  await ann.getByLabel(tr('host.players')).selectOption('2');
  await ann.getByLabel(tr('host.mode')).selectOption('abab');
  // 2 vs 2 has exactly 4 seats (ADR 040, item 1.2).
  const players = ann.getByLabel(tr('host.players'));
  await expect(players).toBeDisabled();
  await expect(players).toHaveValue('4');
  await expect(ann.getByText(tr('host.team_seats', { n: 4 }))).toBeVisible();
  await shot(ann, 'host-teams');
  // Random seats stays, and says it mixes the teams (item 3.1).
  await ann.getByLabel(tr('host.detailed')).check();
  await expect(ann.getByLabel(tr('host.random_seats'))).toHaveAccessibleDescription(tr('host.random_seats_teams'));
  await ann.getByText(tr('host.random_seats_teams')).scrollIntoViewIfNeeded();
  await shot(ann, 'host-teams-detailed');
  // Back to a regular game, the chosen 2 seats come back.
  await ann.getByLabel(tr('host.mode')).selectOption('regular');
  await expect(players).toBeEnabled();
  await expect(players).toHaveValue('2');
  await expect(ann.getByText(tr('host.random_seats_teams'))).toHaveCount(0);
  await ann.getByLabel(tr('host.mode')).selectOption('abab');
  await ann.getByRole('button', { name: tr('host.host'), exact: true }).click();

  // Lobby seats 0 and 1 are Team A, 2 and 3 Team B (item 2.1).
  await expect(team(ann, 0)).toContainText(`Ann ${tr('lobby.seats.you')}`);
  await expect(team(ann, 0).locator('li[data-seat]')).toHaveCount(2);
  await expect(team(ann, 1).locator('li[data-seat]')).toHaveCount(2);
  await expect(ann.getByText(tr('lobby.options.teams_abab'))).toBeVisible();
  await addBot(ann, 1, tr('bot.level.standard'));
  await addBot(ann, 2, tr('bot.level.hard'));
  await addBot(ann, 3, tr('bot.level.standard'));
  const bot = (n: number) => tr('bot.number', { n });
  await expect(tableSeat(ann, 3)).toContainText(bot(3));
  // Only Team B's seats move; the host and seat 1 have no button.
  await expect(moveButtons(ann)).toHaveCount(2);
  await expect(tableSeat(ann, 2).getByRole('button', { name: tr('lobby.teams.move_label', { name: bot(2) }) })).toBeVisible();
  await shot(ann, 'table-teams-host');

  // Bot 2 trades places with Bot 1: it plays with Ann (item 2.3).
  await tableSeat(ann, 2).getByRole('button', { name: tr('lobby.teams.move_label', { name: bot(2) }) }).click();
  await expect(team(ann, 0)).toContainText(bot(2));
  await expect(team(ann, 1)).toContainText(bot(1));
  await expect(team(ann, 1)).toContainText(bot(3));
  await expect(ann.getByRole('status')).toHaveText('');
  await shot(ann, 'table-teams-swapped');

  await ann.getByRole('button', { name: tr('lobby.seats.ready'), exact: true }).click();
  await expect(ann.getByRole('main', { name: new RegExp(`^${trRe('game.turn').source}`) })).toBeVisible();
  await throwFirstRoll([ann]);
  // A B A B plays lobby seats 0, 2, 1, 3: Ann, Bot 1, Bot 2, Bot 3;
  // teams [0,1,0,1], so Bot 2 is Ann's teammate (ADR 040, items 3.4
  // and 3.5).
  const got = await played(ann);
  expect(got.seats).toHaveLength(4);
  expect(got.teams).toEqual([0, 1, 0, 1]);
  expect(got.seats.map((s) => s.bot_n ?? 0)).toEqual([0, 1, 2, 3]);
});

// A guest sees the mode in the game list and the teams at the table,
// with no buttons (ADR 040, item 2.3: the host only). A A B B keeps
// the guest's lobby seat as its game seat: in A B A B it moves, and the
// app does not learn it yet (19.254).
test('a guest sees the 2 vs 2 mode and the teams, with no swap buttons', async ({ browser }) => {
  test.setTimeout(60_000);
  const pages = await startGame(browser, ['Ann', 'Bo'], {
    setup: async (host) => {
      await host.getByLabel(tr('host.mode')).selectOption('aabb');
      await expect(host.getByLabel(tr('host.players'))).toHaveValue('4');
    },
    listed: async (row) => {
      await expect(row).toContainText(tr('lobby.options.teams_aabb'));
    },
    seated: async (bo) => {
      await expect(team(bo, 0)).toContainText('Ann');
      await expect(team(bo, 0)).toContainText(`Bo ${tr('lobby.seats.you')}`);
      await expect(team(bo, 1).locator('li[data-seat]')).toHaveCount(2);
      await expect(bo.getByText(tr('lobby.options.teams_aabb'))).toBeVisible();
      await expect(bo.getByRole('list', { name: tr('lobby.seats.seats') }).getByRole('button')).toHaveCount(0);
      await shot(bo, 'table-teams-guest');
    },
    bots: ['standard', 'standard'],
  });
  // A A B B plays lobby seats 0, 1, 2, 3: teams [0,0,1,1] (items 3.3,
  // 3.5). Bo, lobby seat 1, is Ann's teammate.
  for (const page of pages) {
    const got = await played(page);
    expect(got.teams).toEqual([0, 0, 1, 1]);
    expect(got.seats.map((s) => s.bot_n ?? 0)).toEqual([0, 0, 1, 2]);
    expect(got.seats[1]?.name).toBe('Bo');
  }
});
