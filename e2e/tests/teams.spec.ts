// 2 vs 2 on the host screen and at the table (27.5, ADR 040, UC-54):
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
import { seen, until } from './turn';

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

// Use case "Play 2 vs 2" (UC-54), steps 1 to 6.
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
// with no buttons (ADR 040, item 2.3: the host only). In A B A B the
// guest's lobby seat 1 plays as game seat 2 (item 3.4): the app learns
// it from the server and plays from it (19.254).
test('a guest sees the 2 vs 2 mode and the teams, with no swap buttons', async ({ browser }) => {
  test.setTimeout(60_000);
  // startGame throws the first-player roll on each page: Bo's page
  // throws only when it plays Bo's seat (19.254).
  const pages = await startGame(browser, ['Ann', 'Bo'], {
    setup: async (host) => {
      await host.getByLabel(tr('host.mode')).selectOption('abab');
      await expect(host.getByLabel(tr('host.players'))).toHaveValue('4');
    },
    listed: async (row) => {
      await expect(row).toContainText(tr('lobby.options.teams_abab'));
    },
    seated: async (bo) => {
      await expect(team(bo, 0)).toContainText('Ann');
      await expect(team(bo, 0)).toContainText(`Bo ${tr('lobby.seats.you')}`);
      await expect(team(bo, 1).locator('li[data-seat]')).toHaveCount(2);
      await expect(bo.getByText(tr('lobby.options.teams_abab'))).toBeVisible();
      await expect(bo.getByRole('list', { name: tr('lobby.seats.seats') }).getByRole('button')).toHaveCount(0);
      await shot(bo, 'table-teams-guest');
    },
    bots: ['standard', 'standard'],
  });
  // A B A B plays lobby seats 0, 2, 1, 3: Ann, Bot 1, Bo, Bot 2; teams
  // [0,1,0,1] (items 3.4, 3.5). Bo, lobby seat 1, is Ann's teammate.
  for (const page of pages) {
    const got = await played(page);
    expect(got.teams).toEqual([0, 1, 0, 1]);
    expect(got.seats.map((s) => s.bot_n ?? 0)).toEqual([0, 1, 0, 2]);
    expect(got.seats[2]?.name).toBe('Bo');
  }
  const bo = pages[1];
  if (!bo) {
    throw new Error('no guest page');
  }
  // Bo's page plays game seat 2: Bo's own area at the bottom, with
  // Bo's hand (19.254).
  expect((await seen(bo)).you).toBe(2);
  await expect(bo.locator('.player-bottom')).toHaveAccessibleName(tr('table.own_name', { player: 'Bo' }));
  await expect(bo.locator('.player-bottom').getByRole('group', { name: tr('table.your_hand') })).toBeVisible();
});

// end plays a game's last update on the page, as pause.spec.ts does:
// a whole game takes long. winners are the engine's, the teammate's
// win included (R-WIN-07).
async function end(page: Page, winners: number[]): Promise<void> {
  await page.evaluate((won) => {
    interface S {
      game: { step: number; events: unknown; view: { over?: boolean; winners?: number[] } };
      receive: (env: unknown) => void;
    }
    const s = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState();
    const g = structuredClone(s.game);
    g.step += 1;
    g.events = won.map((w) => ({ kind: 'game_won', player: w }));
    g.view.over = true;
    g.view.winners = won;
    s.receive({ type: 'update', data: g });
  }, winners);
}

// The table marks each player's team, and the end screen names the
// winning team (27.6, ADR 040, items 8.3 and 8.4; UC-54 steps 8 to 10).
// Host and three bots in A B A B, where no human moves (19.254).
test('the table marks the teams and the end screen names the winning team', async ({ browser }) => {
  test.setTimeout(90_000);
  const [ann] = await startGame(browser, ['Ann'], {
    setup: async (host) => {
      await host.getByLabel(tr('host.mode')).selectOption('abab');
    },
    bots: ['standard', 'hard', 'standard'],
  });
  if (!ann) {
    throw new Error('no pages');
  }
  // A B A B plays lobby seats 0, 2, 1, 3: Ann, Bot 2, Bot 1, Bot 3;
  // teams [0,1,0,1] (ADR 040, items 3.4 and 3.5).
  const got = await played(ann);
  expect(got.teams).toEqual([0, 1, 0, 1]);
  expect(got.seats.map((s) => s.bot_n ?? 0)).toEqual([0, 2, 1, 3]);
  const bot = (n: number, level: string) => tr('bot.name', { n, level: tr(`bot.level.${level}`) });
  const teamA = tr('table.team_a');
  const teamB = tr('table.team_b');
  // Ann sits at the bottom; seats go left, top, right (table.ts), so
  // her teammate, game seat 2, sits across from her.
  const mark = (where: string) => ann.locator(`.player-${where} .team-mark`);
  await expect(mark('bottom')).toHaveText(teamA);
  await expect(mark('top')).toHaveText(tr('table.team_mate', { team: teamA }));
  await expect(mark('left')).toHaveText(teamB);
  await expect(mark('right')).toHaveText(teamB);
  await expect(ann.locator('.player-top')).toHaveAccessibleName(bot(1, 'standard'));
  await shot(ann, 'game-teams');

  // Bots play at their own pace: the faked end goes in while the game
  // waits for Ann, so no bot's update comes after it.
  await until(ann, (s) => s.ready && s.waiting === s.you, 60_000);
  // Ann's team wins: she wins with Bot 1 (R-WIN-07).
  await end(ann, [0, 2]);
  const over = ann.getByRole('dialog', { name: tr('over.title') });
  await expect(over.getByRole('heading')).toHaveText(tr('over.you_win_with', { player: bot(1, 'standard') }));
  await shot(ann, 'game-over-teams');
  // Had the other team won, Ann would see its name and both players.
  await end(ann, [1, 3]);
  await expect(over.getByRole('heading')).toHaveText(tr('over.team_wins', { team: teamB, first: bot(2, 'hard'), second: bot(3, 'standard') }));
  await shot(ann, 'game-over-teams-other');
});
