// A server restart in the middle of a game (N-20, 8.24): the app
// reconnects by itself and the game goes on. These tests start and stop
// their own server, apart from the shared test servers.
import { spawn, execFileSync, type ChildProcess } from 'node:child_process';
import { connect } from 'node:net';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { restartPorts } from './ports';
import { appURL } from './server';
import { shot } from './shot';
import { activePage, Ask, asked, click, Intent, markGame, may, Purpose, throwButton, turnAction, until, untilAttackRoll, untilResynced } from './turn';
import { lineRe, tr } from './locale';

const root = join(import.meta.dirname, '..', '..');

// restartServer is this project's own server: built once, then started
// and stopped by the tests on the same folders.
class RestartServer {
  readonly port: number;
  private readonly dir: string;
  private readonly bin: string;
  private proc: ChildProcess | null = null;

  constructor(project: string) {
    this.port = restartPorts[project] ?? 4795;
    this.dir = join(root, '.cache', 'e2e', `restart-${project}`);
    this.bin = join(this.dir, 'server');
  }

  build(): void {
    rmSync(this.dir, { recursive: true, force: true });
    execFileSync('go', ['build', '-o', this.bin, './pkg/server/cmd/server'], { cwd: root, stdio: 'inherit' });
  }

  async start(): Promise<void> {
    const args = ['-test_seeds', '-addr', '127.0.0.1', '-port', String(this.port), '-records', join(this.dir, 'records'), '-saves', join(this.dir, 'saves')];
    // The card data for records: the server never looks in the working
    // folder (GR-85).
    const env = { ...process.env, FOUR_SOULS_CARDS: join(root, 'pkg', 'card_db') };
    this.proc = spawn(this.bin, args, { cwd: root, env, stdio: 'ignore' });
    for (let i = 0; i < 100; i++) {
      if (await listening(this.port)) {
        return;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('the restart server did not start');
  }

  // dropLive drops the live steps from the kept Godmode games' restart
  // files, as if the new engine replayed them otherwise (ADR 020, item
  // 10). Games of earlier tests are kept too; they have no live steps.
  // The files are edited as text: a state holds integers past 2^53.
  dropLive(): void {
    const folder = join(this.dir, 'saves', 'restart');
    let dropped = 0;
    for (const name of readdirSync(folder).filter((f) => f.endsWith('.fsrestart'))) {
      const path = join(folder, name);
      const text = readFileSync(path, 'utf8');
      const at = text.lastIndexOf(',"live":[');
      if (at >= 0) {
        writeFileSync(path, `${text.slice(0, at)}}`);
        dropped++;
      }
    }
    if (dropped === 0) {
      throw new Error('no kept game has live steps');
    }
  }

  // stop sends SIGTERM, as systemd and Docker do, and waits for the exit.
  async stop(): Promise<void> {
    const p = this.proc;
    this.proc = null;
    if (!p || p.exitCode !== null) {
      return;
    }
    const exited = new Promise((r) => p.once('exit', r));
    p.kill('SIGTERM');
    await exited;
  }
}

function listening(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const s = connect(port, '127.0.0.1');
    s.once('connect', () => {
      s.destroy();
      resolve(true);
    });
    s.once('error', () => {
      resolve(false);
    });
  });
}

// step is the update step the page shows.
function step(page: Page): Promise<number> {
  return page.evaluate(() => {
    interface S {
      game: { step: number } | null;
    }
    return (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState().game?.step ?? -1;
  });
}

let server: RestartServer;
// pages are this test's; they close with it, or they would keep
// reconnecting to the stopped server for the rest of the run.
let pages: Page[] = [];

test.describe.configure({ mode: 'serial' });

test.beforeAll(() => {
  server = new RestartServer(test.info().project.name);
  server.build();
});

test.afterEach(async () => {
  for (const page of pages) {
    await page.context().close();
  }
  pages = [];
  await server.stop();
});

test('a server restart mid-game: the game goes on, no dialog', async ({ browser }) => {
  await server.start();
  pages = await startGame(browser, ['Amy', 'Ben'], { port: server.port, url: `${appURL(server.port)}&anim=off` });
  const [amy, ben] = pages;
  if (!amy || !ben) {
    throw new Error('no pages');
  }
  const before = await step(amy);

  await server.stop();
  const badge = amy.getByRole('status', { name: tr('lost.reconnecting_label') });
  await expect(badge).toContainText(tr('lost.restarting'));
  await shot(amy, 'reconnecting');

  await server.start();
  for (const page of [amy, ben]) {
    await expect(page.getByRole('status', { name: tr('lost.reconnecting_label') })).toHaveCount(0, { timeout: 15000 });
    await expect(page.getByRole('dialog', { name: tr('pause.label') })).toHaveCount(0);
  }
  await expect(amy.locator('.player-bottom')).toHaveAccessibleName(tr('table.own_name', { player: 'Amy' }));
  await expect(ben.locator('.player-bottom')).toHaveAccessibleName(tr('table.own_name', { player: 'Ben' }));
  expect(await step(amy)).toBe(before);
  await expect(amy.getByRole('dialog', { name: tr('lost.title') })).toHaveCount(0);
  await expect(ben.getByRole('dialog', { name: tr('lost.title') })).toHaveCount(0);
});

test('a server that stays down: the badge becomes the dialog; Reconnect takes the seat back', async ({ browser }) => {
  await server.start();
  pages = await startGame(browser, ['Cy', 'Dot'], { port: server.port, url: `${appURL(server.port)}&anim=off` });
  const [cy, dot] = pages;
  if (!cy || !dot) {
    throw new Error('no pages');
  }
  for (const page of [cy, dot]) {
    await page.evaluate(() => {
      (window as unknown as { fourSouls: { lostDialogAfter: (ms: number) => void } }).fourSouls.lostDialogAfter(1500);
    });
  }
  await server.stop();
  const lost = cy.getByRole('dialog', { name: tr('lost.title') });
  await expect(lost).toBeVisible();
  await shot(cy, 'connection-lost');

  await server.start();
  await lost.getByRole('button', { name: tr('lost.reconnect') }).click();
  await expect(lost).toHaveCount(0);
  await expect(cy.locator('.player-bottom')).toHaveAccessibleName(tr('table.own_name', { player: 'Cy' }));
  await expect(dot.locator('.player-bottom')).toHaveAccessibleName(tr('table.own_name', { player: 'Dot' }), { timeout: 15000 });
});

test('server notices: a newer engine, a lost game', async ({ browser }) => {
  await server.start();
  pages = await startGame(browser, ['Eve', 'Fin'], { port: server.port, url: `${appURL(server.port)}&anim=off` });
  const [eve] = pages;
  if (!eve) {
    throw new Error('no pages');
  }
  const receive = (kind: string) =>
    eve.evaluate((k) => {
      interface S {
        receive: (env: unknown) => void;
      }
      (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState().receive({ type: 'notice', data: { kind: k, game: 'g1' } });
    }, kind);

  await receive('engine_updated');
  const engine = eve.getByRole('dialog', { name: tr('notice.engine_updated.title') });
  await expect(engine).toContainText(tr('notice.engine_updated.text'));
  await shot(eve, 'notice-engine');
  await engine.getByRole('button', { name: tr('look.ok') }).click();
  await expect(engine).toHaveCount(0);
  await expect(eve.locator('.player-bottom')).toBeVisible();

  await receive('game_lost');
  const sorry = eve.getByRole('dialog', { name: tr('notice.game_lost.title') });
  await expect(sorry).toContainText(tr('notice.game_lost.text'));
  await shot(eve, 'notice-lost');
  await sorry.getByRole('button', { name: tr('look.ok') }).click();
  await expect(eve.getByRole('heading', { name: tr('lobby.games.title'), exact: true })).toBeVisible();
});

// rollbackOverRestart plays a Godmode game to an attack's throw, then
// restarts the server; edit runs while it is down; bans go to the host.
// It returns the active page with its History open.
async function rollbackOverRestart(browser: Browser, names: string[], edit?: () => void, bans: string[] = []): Promise<Page> {
  await server.start();
  pages = await startGame(browser, names, { port: server.port, url: `${appURL(server.port)}&anim=off`, options: { rollback: 'god' }, bans });
  const active = await activePage(pages, click);
  await until(active, may(Intent.attack));
  await click(active, turnAction(active, 'Attack'));
  await untilAttackRoll(pages, click, active);
  for (const page of pages) {
    await markGame(page);
  }
  await server.stop();
  edit?.();
  await server.start();
  for (const page of pages) {
    await untilResynced(page);
    await expect(page.getByRole('status', { name: tr('lost.reconnecting_label') })).toHaveCount(0);
  }
  await active.getByRole('button', { name: tr('history.title'), exact: true }).click();
  return active;
}

test('Godmode: a rollback reaches past a server restart (17.5)', async ({ browser }) => {
  // Pride: its trigger's discard resolves before the first throw
  // (R-ATK-25), so the latest move is the discard, not the target pick
  // the first Undo names (19.164).
  const active = await rollbackOverRestart(browser, ['Gus', 'Hex'], undefined, ['pride']);
  const history = active.getByRole('complementary', { name: tr('history.title'), exact: true });
  await expect(history.getByText(tr('history.restarted'))).toHaveCount(0);
  // Two presses: the target pick, then the declaration (17.7).
  const undo = history.getByRole('button', { name: tr('history.undo.undo'), exact: true });
  await expect(undo).toHaveAttribute('title', new RegExp(`^${lineRe(tr('history.undo.title', { move: tr('history.attack.you') })).source}$`));
  await undo.click();
  await expect(throwButton(active)).toHaveCount(0);
  await expect(undo).toHaveAttribute('title', tr('history.undo.title', { move: tr('history.attack_declared.you') }));
  // The target prompt is back, picked on the table (18.11).
  await until(active, asked(Ask.choose, Purpose.attackTarget));
  await expect(active.locator('.prompt-title')).toHaveText(tr('choice.title.attack'));
  await shot(active, 'attack-pick-table');
  await undo.click();
  await until(active, may(Intent.attack));
  await expect(turnAction(active, 'Attack')).toBeEnabled();
});

test('Godmode: a history that does not replay ends at the restart (17.5)', async ({ browser }) => {
  const active = await rollbackOverRestart(browser, ['Ida', 'Jo'], () => {
    server.dropLive();
  });
  const history = active.getByRole('complementary', { name: tr('history.title'), exact: true });
  await expect(history.getByRole('listitem').filter({ hasText: tr('history.restarted') })).toBeVisible();
  const undo = history.getByRole('button', { name: tr('history.undo.undo'), exact: true });
  await expect(undo).toHaveAttribute('aria-disabled', 'true');
  await expect(undo).toHaveAttribute('title', tr('history.undo.restarted'));
  await shot(active, 'rollback-restart-cut');
});
