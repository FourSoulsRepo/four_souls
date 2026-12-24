// Whole games with every card set, played by random moves through the
// UI, for 2, 3 and 4 players (owner request, 2026-10-15), one player
// with three bots (23.12), the same in 2 vs 2 in each turn order
// (27.6), and the Krampus (14.26) and Trick or Treat
// (14.34) challenges for 2 at each difficulty. A game must end
// with a winner, or a challenge won or lost, with no server error, no page error and no console
// error or warning on any page. Each test logs how long its game took.
//
// Slow, so opt-in: FULL_GAMES=1, or `mise run e2e-games`.
// GAME_SEED repeats the deal and the moves' choices; without it the deal
// is random too (seed 0, ADR 032).
// GAME_TURNS caps a game (default 300 turns).
// GAME_SPEED sets the pages' animation speed (default fast, 19.137).
// Players in the regular games sometimes offer ¢ to each other, and a
// receiver accepts or declines at random (28.5, ADR 041); challenges
// forbid giving (R-COOP-06). Each game logs its offers and answers.
// Each page must also stay small and fast to the end: element count,
// script time per step, live sounds (growth.ts, 22.9).
import { copyFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { CDPSession, Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { setSpeed, startGame } from './game';
import { describe, measured, openMetrics, overLimits, sample, sampleEvery, type Sample } from './growth';
import { serverPort } from './server';
import { Ask, enabled, endTurnButton, endTurnQuestion, passButton, playSpot, Purpose, reachable, seen, tablePicks, throwButton, turnAction, type Seen } from './turn';
import { tr, trRe } from './locale';

const maxTurns = Number(process.env.GAME_TURNS ?? 300);
// speed: every page plays at "fast" (19.137). A page acts only when its
// playback is idle, so animation time adds to the game's time; at
// "normal" step 20's longer motions took 3 and 4 player games past the
// 1 h timeout. "fast" plays every effect, half as long: claims and the
// clash check still run on each one. "off" would skip effects and claims.
// What it drops: motion at its normal pace, which the other specs check.
// GAME_SPEED=normal plays at the normal pace.
const speed = process.env.GAME_SPEED ?? 'fast';
// bans: cards the host leaves out, as server_load's -ban default does
// (pkg/server/cmd/server_load/main.go); keep the two lists the same. Each opens an
// engine loop a random player can repeat forever, so its turn never ends:
// Blue Baby starts with Forever Alone (19.97); Smelter and Portable Slot
// Machine loop with other cards (19.109). Drop a ban when its item is fixed.
const bans = ['blue_baby', 'smelter', 'portable_slot_machine'];
// stallMs: no step for this long fails the game.
const stallMs = 60_000;

// mulberry32 is a small seeded random source, so a failing run's choices
// can be repeated with its seed.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Rnd = () => number;

function one<T>(rnd: Rnd, list: T[]): T | undefined {
  return list[Math.floor(rnd() * list.length)];
}

// fakeFont: the fake bridge names the fonts at their real paths, which
// only screenshots serve (fakeBridge.ts); elsewhere Vite answers with
// its page, and Chromium warns that the font does not decode.
const fakeFont = /^(Failed to decode downloaded font: \S+\/cardimg\/assets\/fonts\/|OTS parsing error: invalid sfntVersion)/;

const reloaded = 'page reloaded';

// watch collects what a game must never show: console errors and
// warnings, uncaught page errors, error messages from the server, and a
// socket the server closes. It runs before the page loads.
function watch(page: Page, who: string, problems: string[]): void {
  page.on('console', (m) => {
    if (fakeFont.test(m.text())) {
      return;
    }
    if (m.type() === 'error' || m.type() === 'warning') {
      problems.push(`${who}: console ${m.type()}: ${m.text()}`);
    }
  });
  page.on('pageerror', (e) => {
    problems.push(`${who}: page error: ${e.message}`);
  });
  // The first load is the app; another one drops the game, e.g. Vite
  // reloading every page when a Wails build rewrites frontend/wailsjs.
  let loads = 0;
  page.on('load', () => {
    if (++loads > 1) {
      problems.push(`${who}: ${reloaded}`);
    }
  });
  page.on('websocket', (ws) => {
    ws.on('framereceived', (f) => {
      const text = String(f.payload);
      if (!text.includes('"error"')) {
        return;
      }
      const env = JSON.parse(text) as { type: string; data?: unknown };
      if (env.type === 'error') {
        problems.push(`${who}: server error: ${JSON.stringify(env.data)}`);
      }
    });
    ws.on('close', () => {
      if (!page.isClosed()) {
        problems.push(`${who}: socket closed`);
      }
    });
  });
}

// everySet checks every card set on the host form: startGame leaves
// only the Base Game.
async function everySet(host: Page): Promise<void> {
  const sets = host.getByRole('group', { name: tr('host.sets') }).getByRole('checkbox');
  for (const set of await sets.all()) {
    if (await set.isEnabled()) {
      await set.check();
    }
  }
}

// Weights of the free moves: attacking moves a game toward its end, so
// it is the likeliest; a player mostly lets others' stack resolve.
// An offer of ¢ is rare, so gifts happen without starving the game.
const weights = { attack: 6, buy: 3, card: 2, endTurn: 1, passOwn: 1, passOther: 6, give: 0.25 };

// giveButton is the Give ¢ button by the own coins (28.4); it shows
// only while the update allows an offer.
function giveButton(page: Page): Locator {
  return page.getByRole('button', { name: tr('give.button'), exact: true });
}

// give fills the open Give ¢ dialog: a random receiver and a random
// amount up to all the giver's ¢ (ADR 041, item 4.1.2), then confirms.
async function give(page: Page, rnd: Rnd): Promise<string | null> {
  const dialog = page.getByRole('dialog', { name: tr('give.title') });
  const to = one(rnd, await dialog.getByRole('radio').all());
  if (!to) {
    return null;
  }
  await to.check();
  const amount = dialog.getByRole('spinbutton');
  const most = Number(await amount.getAttribute('max'));
  if (most < 1) {
    return null;
  }
  await amount.fill(String(1 + Math.floor(rnd() * most)));
  await dialog.locator('.give-confirm').click();
  return 'give';
}

// move makes one random move for a page that must act. It returns what
// it did, or null when nothing on the page could be pressed.
async function move(page: Page, s: Seen, rnd: Rnd): Promise<string | null> {
  const roll = throwButton(page);
  if (await enabled(roll)) {
    await roll.click();
    return 'throw';
  }
  const discard = page.getByRole('dialog', { name: tr('discard.label'), exact: true });
  if (await discard.isVisible()) {
    const done = discard.getByRole('button', { name: new RegExp(`^${trRe('discard.button').source}`) });
    for (let i = 0; i < 12 && !(await enabled(done)); i++) {
      const card = one(rnd, await discard.locator('.card.hl-act').all());
      if (!card) {
        break;
      }
      await card.click();
    }
    if (!(await enabled(done))) {
      return null;
    }
    await done.click();
    return 'discard';
  }
  const look = page.locator('.choice.look');
  if (await look.isVisible()) {
    await look.getByRole('button', { name: tr('look.ok') }).click();
    return 'look';
  }
  const order = page.locator('.choice.order');
  if (await order.isVisible()) {
    const done = order.getByRole('button', { name: tr('order.put_back') });
    for (let i = 0; i < 12 && !(await enabled(done)); i++) {
      const card = one(rnd, await order.locator('.card.hl-pick').all());
      if (!card) {
        break;
      }
      await card.click();
    }
    if (!(await enabled(done))) {
      return null;
    }
    await done.click();
    return 'order';
  }
  // A hand card picked up by a click (20.20): mostly played on the
  // board, sometimes put back.
  if ((await page.locator('.hand-card.held').count()) > 0) {
    if (rnd() < 0.8) {
      await playSpot(page).click();
    } else {
      await page.keyboard.press('Escape');
    }
    return 'held';
  }
  const menu = page.getByRole('menu');
  if (await menu.isVisible()) {
    const item = one(rnd, await menu.getByRole('menuitem').filter({ hasNotText: 'Cancel' }).all());
    await (item ?? menu.getByRole('menuitem', { name: tr('actions.cancel') })).click();
    return 'menu';
  }
  // End turn asks while plays are left (V-46): mostly yes, sometimes no.
  const question = endTurnQuestion(page);
  if (await question.isVisible()) {
    await question.getByRole('button', { name: rnd() < 0.75 ? 'End turn' : 'Keep playing' }).click();
    return 'end turn question';
  }
  // The Give ¢ dialog shares the ability dialog's look: fill it first.
  if (await page.getByRole('dialog', { name: tr('give.title') }).isVisible()) {
    return give(page, rnd);
  }
  const ability = page.locator('.ability-dialog');
  if (await ability.isVisible()) {
    const line = one(rnd, await ability.locator('.ability-line:enabled').all());
    await (line ?? ability.locator('.ability-cancel')).click();
    return 'ability';
  }
  // A start-of-game pick waits for Confirm (20.22).
  const confirm = page.locator('.choice .choice-confirm');
  if (await enabled(confirm)) {
    await confirm.click();
    return 'confirm';
  }
  const choice = page.locator('.choice:not(.look)');
  if (await choice.isVisible()) {
    const picks = [
      ...(await reachable(page.locator('.board .card.hl-pick, .player-pick'))),
      ...(await choice.locator('.choice-option button').all()),
    ];
    const pick = one(rnd, picks);
    if (!pick) {
      return null;
    }
    // An offer of ¢ is answered at random: Decline or Accept (ADR 041).
    const gift = s.prompt.kind === Ask.choose && s.prompt.purpose === Purpose.gift;
    const accept = gift && (await pick.textContent())?.trim().toLowerCase() === tr('ask.accept').toLowerCase();
    await pick.click();
    return gift ? (accept ? 'accept' : 'decline') : 'choice';
  }
  const pick = one(rnd, await reachable(tablePicks(page)));
  if (pick) {
    await pick.click();
    return 'pick';
  }
  const aim = one(rnd, await reachable(page.locator('.card.hl-aim, .stack-row.hl-aim')));
  if (aim) {
    await aim.click();
    return 'aim';
  }
  const own = s.active === s.you;
  const free: [string, number, Locator][] = [];
  const add = async (name: string, weight: number, l: Locator) => {
    if (await enabled(l)) {
      free.push([name, weight, l]);
    }
  };
  await add('attack', weights.attack, turnAction(page, 'Attack'));
  await add('buy', weights.buy, turnAction(page, 'Buy'));
  await add('end turn', weights.endTurn, endTurnButton(page));
  await add('pass', own ? weights.passOwn : weights.passOther, passButton(page));
  await add('give', weights.give, giveButton(page));
  const card = one(rnd, await reachable(page.locator('.card.hl-act')));
  if (card) {
    free.push(['card', weights.card, card]);
  }
  let r = rnd() * free.reduce((sum, [, w]) => sum + w, 0);
  for (const [name, w, l] of free) {
    r -= w;
    if (r < 0) {
      await l.click();
      return name === 'give' ? give(page, rnd) : name;
    }
  }
  return null;
}

// progressEvery: a progress line every this many turns, so a slow
// game shows whether it moves toward a winner.
const progressEvery = 10;

// souls reads each player's souls and the soul value that wins.
async function souls(page: Page): Promise<string> {
  return page.evaluate(() => {
    interface S {
      game: { view: { players: { souls: number }[]; win_souls?: number } } | null;
    }
    const v = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState().game?.view;
    return `${(v?.players ?? []).map((p) => String(p.souls)).join('/')} of ${String(v?.win_souls ?? '?')}`;
  });
}

interface Result {
  seconds: number;
  turns: number;
  steps: number;
  moves: number;
  // gifts counts the offers of ¢ and the answers players gave; a bot's
  // answer is not a page move, so it is not counted.
  gifts: { give: number; accept: number; decline: number };
}

// roundMs bounds one round of the loop: a page that stops taking input
// would block a key press or a click forever (19.12).
const roundMs = 30_000;

// bounded rejects when p takes longer than ms.
async function bounded<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`${what}: no answer in ${String(ms)} ms`));
    }, ms);
  });
  try {
    return await Promise.race([p, late]);
  } finally {
    clearTimeout(timer);
  }
}

// debuggers are each page's DevTools session, opened with the page: a
// page stuck in a script still pauses, but no longer enables one.
const debuggers = new WeakMap<Page, CDPSession>();

async function attachDebugger(page: Page): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Debugger.enable');
  await openMetrics(cdp);
  debuggers.set(page, cdp);
}

// frozenStack pauses a page that does not answer and returns where its
// script runs.
async function frozenStack(page: Page): Promise<string[]> {
  const cdp = debuggers.get(page);
  if (!cdp) {
    return ['no debugger'];
  }
  const paused = new Promise<string[]>((resolve) => {
    cdp.on('Debugger.paused', (e) => {
      resolve(e.callFrames.slice(0, 25).map((f) => `${f.functionName || '(anonymous)'} ${f.url}:${String(f.location.lineNumber + 1)}:${String((f.location.columnNumber ?? 0) + 1)}`));
    });
  });
  await bounded(cdp.send('Debugger.pause'), 10_000, 'pause');
  return bounded(paused, 10_000, 'paused');
}

// diagnose saves what each page shows when a game fails: a page that
// answers gives its store and a screenshot; one that does not, the
// script it is stuck in.
async function diagnose(pages: Page[], names: string[]): Promise<void> {
  for (const [i, page] of pages.entries()) {
    const name = names[i] ?? String(i);
    const out: Record<string, unknown> = { name };
    const alive = await bounded(page.evaluate(() => true), 3_000, 'evaluate').catch(() => false);
    out.alive = alive;
    if (alive) {
      out.store = await page
        .evaluate(() => {
          interface S {
            game: { step: number; view: { waiting: unknown; turn: unknown; stack: unknown }; allowed: unknown; aims?: unknown; events: unknown } | null;
            behind: boolean;
            sent: number | null;
            selected: unknown;
            aiming: unknown;
            error: string;
          }
          const s = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState();
          const g = s.game;
          return {
            step: g?.step,
            sent: s.sent,
            behind: s.behind,
            selected: s.selected,
            aiming: s.aiming,
            error: s.error,
            waiting: g?.view.waiting,
            turn: g?.view.turn,
            stack: g?.view.stack,
            allowed: g?.allowed,
            aims: g?.aims,
            events: g?.events,
          };
        })
        .catch((e: unknown) => String(e));
      await bounded(page.screenshot({ path: test.info().outputPath(`${name}.png`) }), 10_000, 'screenshot').catch(() => undefined);
    } else {
      out.stack = await frozenStack(page).catch((e: unknown) => [String(e)]);
    }
    const text = JSON.stringify(out, null, 2);
    await test.info().attach(`${name}.json`, { body: text, contentType: 'application/json' });
    console.log(`diagnosis ${name}: alive ${String(alive)}${alive ? '' : `\n${(out.stack as string[]).join('\n')}`}`);
  }
}

// measure reads each page whose step has moved sampleEvery steps past
// its last sample (growth.ts); last forces a reading of every page.
async function measure(pages: Page[], steps: number[], samples: Sample[][], last = false): Promise<void> {
  for (const [i, page] of pages.entries()) {
    const step = steps[i] ?? -1;
    const had = samples[i] ?? [];
    samples[i] = had;
    const prev = had[had.length - 1];
    const cdp = debuggers.get(page);
    if (!cdp || step < 0 || (prev && step <= prev.step) || (!last && prev && step < prev.step + sampleEvery)) {
      continue;
    }
    had.push(await sample(page, cdp, step));
  }
}

// play makes random moves until the game ends. It fills samples with
// each page's readings, for the long-game check (22.9).
async function play(pages: Page[], names: string[], problems: string[], rnd: Rnd, samples: Sample[][]): Promise<Result> {
  const start = Date.now();
  let moves = 0;
  const gifts = { give: 0, accept: 0, decline: 0 };
  let last = { step: -1, at: Date.now() };
  let reported = 0;
  // round looks once at every page and makes at most one move. It
  // returns the result when the game is over.
  const round = async (): Promise<Result | null> => {
    const gone = problems.filter((p) => p.endsWith(reloaded));
    if (gone.length > 0) {
      throw new Error(`the game is gone: ${gone.join(', ')}`);
    }
    const states = await Promise.all(pages.map(seen));
    const first = states[0];
    if (!first) {
      throw new Error('no pages');
    }
    await measure(pages, states.map((x) => x.step), samples, first.over);
    if (first.over) {
      return { seconds: (Date.now() - start) / 1000, turns: first.turn, steps: first.step, moves, gifts };
    }
    if (first.turn >= reported + progressEvery) {
      reported = first.turn - (first.turn % progressEvery);
      const seconds = ((Date.now() - start) / 1000).toFixed(0);
      console.log(`  ${names[0] ?? ''}: turn ${String(first.turn)}, step ${String(first.step)}, ${seconds} s, souls ${await souls(pages[0] as Page)}`);
    }
    // Nobody leaves these games, and a bot is never away (23.12): the
    // game never pauses.
    for (const [i, page] of pages.entries()) {
      if (await page.getByRole('dialog', { name: tr('pause.label') }).isVisible()) {
        throw new Error(`${names[i] ?? String(i)}: the game paused, as if a seat had left`);
      }
    }
    if (first.turn > maxTurns) {
      throw new Error(`no winner after ${String(maxTurns)} turns`);
    }
    if (first.step !== last.step) {
      last = { step: first.step, at: Date.now() };
    } else if (Date.now() - last.at > stallMs) {
      throw new Error(`the game stalled at step ${String(first.step)}: ${JSON.stringify(states)}`);
    }
    let acted = false;
    for (const [i, page] of pages.entries()) {
      const s = states[i];
      if (!s?.ready || s.waiting !== s.you) {
        continue;
      }
      // A click can miss when the state moves on under it; the next
      // round looks again.
      const did = await move(page, s, rnd).catch(() => null);
      if (did) {
        acted = true;
        moves++;
        if (did === 'give' || did === 'accept' || did === 'decline') {
          gifts[did]++;
        }
      } else {
        // An aim or a menu with nothing to press: back out of it.
        await page.keyboard.press('Escape');
      }
      break;
    }
    if (!acted) {
      await pages[0]?.waitForTimeout(50);
    }
    return null;
  };
  for (;;) {
    try {
      const r = await bounded(round(), roundMs, 'a round of moves');
      if (r) {
        return r;
      }
    } catch (e) {
      await diagnose(pages, names);
      throw e;
    }
  }
}

// keepRecord copies a failed game's match record out of the test
// server's folder, which the next run deletes (playwright.config.ts),
// into .cache/e2e-games/. The record holds the deal and every move.
function keepRecord(names: string[]): string {
  const root = join(import.meta.dirname, '..', '..', '.cache');
  const dir = join(root, 'e2e', String(serverPort()), 'records');
  const end = `_${names.join('_')}.fsrec`;
  const file = readdirSync(dir)
    .filter((f) => f.endsWith(end))
    .map((f) => join(dir, f))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  if (!file) {
    return `no record ends with ${end}`;
  }
  const kept = join(root, 'e2e-games');
  mkdirSync(kept, { recursive: true });
  const to = join(kept, file.slice(dir.length + 1));
  copyFileSync(file, to);
  return to;
}

// challenge hosts a challenge (UC-41) at the difficulty, over every
// card set: the host form keeps the sets in a challenge.
function challenge(id: string, difficulty: string): (host: Page) => Promise<void> {
  return async (host) => {
    await everySet(host);
    await host.getByLabel(tr('host.mode')).selectOption('challenge');
    await host.getByLabel(tr('host.challenge'), { exact: true }).selectOption(id);
    await host.getByLabel(tr('host.difficulty')).selectOption(difficulty);
  };
}

// Ending is how a challenge ended: won or lost, why, and the timer.
interface Ending {
  lost: boolean;
  reason: string;
  timer: number;
}

async function ending(page: Page): Promise<Ending> {
  return page.evaluate(() => {
    interface S {
      game: { view: { challenge?: { lost?: boolean; reason?: { key?: string }; timer: number } } } | null;
    }
    const c = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState().game?.view.challenge;
    return { lost: c?.lost ?? false, reason: c?.reason?.key ?? '', timer: c?.timer ?? -1 };
  });
}

// Game is one whole game: who plays, how the host sets it up, and what
// its game-over dialog must say.
interface Game {
  title: string;
  run: string;
  players: number;
  // bots are the levels of the bots that fill the seats after the
  // players (23.12); none by default.
  bots?: string[];
  setup: (host: Page) => Promise<void>;
  over: (page: Page) => Promise<string>;
}

// regularOver: a regular game ends with a winner.
async function regularOver(page: Page): Promise<string> {
  await expect(page.getByRole('dialog', { name: tr('over.title') })).toBeVisible();
  return 'over';
}

// botsOver: a game with bots ends with a winner too; a bot that won is
// named with its robot (23.12).
async function botsOver(page: Page): Promise<string> {
  const over = page.getByRole('dialog', { name: tr('over.title') });
  await expect(over).toBeVisible();
  const won = await page.evaluate(() => {
    interface S {
      game: { view: { winners?: number[] }; seats?: { seat: number; bot?: string }[] } | null;
    }
    const g = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState().game;
    return (g?.view.winners ?? []).map((w) => g?.seats?.find((s) => s.seat === w)?.bot ?? '');
  });
  if (won.some((level) => level !== '')) {
    await expect(over.getByRole('heading').getByTestId('bot-icon').first()).toBeVisible();
  }
  return `won by ${won.map((level) => level || 'the player').join(', ')}`;
}

// teamOver: a 2 vs 2 game ends with a whole team winning, or a tie
// (R-WIN-07, R-WIN-03); the end screen names the team (ADR 040, item
// 8.4).
async function teamOver(page: Page): Promise<string> {
  const over = page.getByRole('dialog', { name: tr('over.title') });
  await expect(over).toBeVisible();
  const g = await page.evaluate(() => {
    interface S {
      game: { view: { winners?: number[]; teams?: number[] }; seats?: { seat: number; name: string; bot?: string; bot_n?: number }[] } | null;
      lobby: { table: { you: number } | null };
    }
    const s = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState();
    return { winners: s.game?.view.winners ?? [], teams: s.game?.view.teams ?? [], seats: s.game?.seats ?? [], you: s.lobby.table?.you ?? 0 };
  });
  const name = (p: number) => {
    const seat = g.seats.find((x) => x.seat === p);
    return seat?.bot ? tr('bot.name', { n: seat.bot_n ?? 0, level: tr(`bot.level.${seat.bot}`) }) : (seat?.name ?? '');
  };
  expect(g.teams).toHaveLength(4);
  const won = new Set(g.winners.map((w) => g.teams[w]));
  expect(won.size).toBeGreaterThan(0);
  const heading = over.getByRole('heading');
  if (won.size > 1) {
    // R-WIN-03: winners of both teams at once; all four tie.
    expect(g.winners).toHaveLength(4);
    await expect(heading).toHaveText(tr('over.tie'));
    return 'a tie';
  }
  // R-WIN-07: the teammate wins too, so both of the team win.
  const team = g.teams[g.winners[0] ?? 0] ?? 0;
  const seats = g.teams.flatMap((x, seat) => (x === team ? [seat] : []));
  expect([...g.winners].sort((a, b) => a - b)).toEqual(seats);
  const [first = 0, second = 0] = seats;
  const text = seats.includes(g.you)
    ? tr('over.you_win_with', { player: name(first === g.you ? second : first) })
    : tr('over.team_wins', { team: tr(team === 0 ? 'table.team_a' : 'table.team_b'), first: name(first), second: name(second) });
  await expect(heading).toHaveText(text);
  return `won by ${team === 0 ? 'Team A' : 'Team B'}: ${seats.map(name).join(', ')}`;
}

// challengeOver: a challenge ends won or lost, and a loss says why
// (ADR 028 Decision 11.6, UC-42). Random play mostly loses.
async function challengeOver(page: Page): Promise<string> {
  const over = page.getByRole('dialog', { name: tr('over.title') });
  await expect(over).toBeVisible();
  const e = await ending(page);
  if (!e.lost) {
    await expect(over.getByRole('heading', { name: tr('over.challenge_won') })).toBeVisible();
    return `won, timer ${String(e.timer)}`;
  }
  await expect(over.getByRole('heading', { name: tr('over.challenge_lost') })).toBeVisible();
  expect(e.reason).not.toBe('');
  await expect(over.getByText(tr(e.reason))).toBeVisible();
  return `lost (${e.reason}), timer ${String(e.timer)}`;
}

const games: Game[] = [
  ...[2, 3, 4].map((players) => ({
    title: `${String(players)} players finish a game with every card set`,
    run: `${String(players)}r`,
    players,
    setup: everySet,
    over: regularOver,
  })),
  // One player and three bots (23.12): the bots play at their real
  // pace (ADR 033 Decision 13), a hard one among two standard.
  {
    title: '1 player and 3 bots finish a game with every card set',
    run: 'b',
    players: 1,
    bots: ['standard', 'hard', 'standard'],
    setup: everySet,
    over: botsOver,
  },
  // The same in 2 vs 2 (27.6, ADR 040), in each turn order: the player
  // and a bot against two bots.
  ...(['aabb', 'abab'] as const).map((mode) => ({
    title: `1 player and 3 bots finish a 2 vs 2 (${mode}) game with every card set`,
    run: `2${mode.slice(0, 2)}`,
    players: 1,
    bots: ['standard', 'hard', 'standard'],
    setup: async (host: Page) => {
      await everySet(host);
      await host.getByLabel(tr('host.mode')).selectOption(mode);
    },
    over: teamOver,
  })),
  // Krampus (14.26): 2 players, each difficulty, played to its end.
  ...['normal', 'hard', 'ultra'].map((difficulty) => ({
    title: `2 players finish the Krampus challenge at ${difficulty}`,
    run: `k${difficulty.slice(0, 1)}`,
    players: 2,
    setup: challenge('krampus', difficulty),
    over: challengeOver,
  })),
  // Trick or Treat (14.34): the same; the random moves answer its flip
  // question, fear pick, attack-start throws and trigger order.
  ...['normal', 'hard', 'ultra'].map((difficulty) => ({
    title: `2 players finish the Trick or Treat challenge at ${difficulty}`,
    run: `t${difficulty.slice(0, 1)}`,
    players: 2,
    setup: challenge('trick_or_treat', difficulty),
    over: challengeOver,
  })),
];

test.describe('whole random games', () => {
  test.skip(process.env.FULL_GAMES !== '1', 'slow; run with FULL_GAMES=1 (mise run e2e-games)');
  test.describe.configure({ timeout: 60 * 60_000 });

  for (const game of games) {
    const { players } = game;
    test(game.title, async ({ browser }) => {
      const seed = Number(process.env.GAME_SEED ?? Date.now() % 1_000_000);
      const label = `${game.title}, seed ${String(seed)}`;
      // The seed shows before the game, so a run that never ends still
      // names it (CLAUDE.md 5.19.3).
      console.log(`${label}: starting`);
      // A finished game stays in the lobby list, so each repeat
      // (--repeat-each) hosts under its own name.
      const run = `${game.run}${String(test.info().repeatEachIndex)}`;
      const names = ['Ann', 'Bob', 'Cid', 'Dee'].slice(0, players).map((n) => `Rnd${run}${n}`);
      const problems: string[] = [];
      let opened = 0;
      test.info().annotations.push({ type: 'seed', description: String(seed) });
      // animations: true keeps the start at its saved speed, as
      // before 22.6; GAME_SPEED takes over once the game runs.
      const pages = await startGame(browser, names, {
        animations: true,
        setup: game.setup,
        bans,
        bots: game.bots ?? [],
        // Random deals find surprises here (ADR 032, 3.).
        seed: process.env.GAME_SEED ? seed : 0,
        open: (page) => {
          // A click that never lands fails fast: the next round looks
          // again, and the stall check sees a game that stops moving.
          page.setDefaultTimeout(10_000);
          watch(page, names[opened++] ?? '?', problems);
          return attachDebugger(page);
        },
      });
      await Promise.all(pages.map((page) => setSpeed(page, speed)));
      console.log(`${label}, speed ${speed}: started`);
      let passed = false;
      try {
        const samples: Sample[][] = [];
        const r = await play(pages, names, problems, mulberry32(seed), samples);
        for (const [i, name] of names.entries()) {
          const m = measured(name, samples[i] ?? []);
          console.log(`  ${describe(m)}`);
          problems.push(...overLimits(m, label));
        }
        const ends: string[] = [];
        for (const page of pages) {
          ends.push(await game.over(page));
        }
        const line = `${label}: ${ends[0] ?? ''}; ${r.seconds.toFixed(0)} s, ${String(r.turns)} turns, ${String(r.steps)} steps, ${String(r.moves)} moves; ¢ offers ${String(r.gifts.give)}, accepted ${String(r.gifts.accept)}, declined ${String(r.gifts.decline)}`;
        console.log(line);
        test.info().annotations.push({ type: 'game', description: line });
        expect(problems).toEqual([]);
        passed = true;
      } finally {
        if (!passed) {
          const kept = keepRecord(names);
          console.log(`${label}: failed; record ${kept}`);
          // A test timeout skips the problems check; print them anyway (19.135).
          for (const p of problems) {
            console.log(`  ${p}`);
          }
          test.info().annotations.push({ type: 'record', description: kept });
        }
      }
    });
  }
});
