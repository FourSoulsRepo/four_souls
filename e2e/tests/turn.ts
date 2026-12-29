// Drives prompts through the UI the way a careful player would: throw
// a roll's die, answer choices with the first option, discard the first
// cards, pass when only responding, attack when the turn cannot end
// otherwise. Used to get through a turn in tests.
import { setTimeout as sleep } from 'node:timers/promises';
import { expect, test, type Locator, type Page } from '@playwright/test';
import type { Intent as SentIntent } from '../../frontend/src/protocol';
import { tr, trRe } from './locale';

// Engine enums the waits read, in Go's order (frontend/src/actions.ts
// and stack.ts; rules_engine).
export const Intent = { pass: 0, endTurn: 1, discard: 2, playLoot: 3, choose: 4, attack: 5, purchase: 6, activate: 7, order: 8, throw: 9, give: 10 } as const;
export const Ask = { none: 0, priority: 1, discard: 2, gameOver: 3, choose: 4, order: 5, throw: 6 } as const;
export const Purpose = {
  replacement: 0,
  attackTarget: 1,
  monsterSlot: 2,
  penaltyItem: 3,
  penaltyLoot: 4,
  purchase: 5,
  target: 6,
  triggerOrder: 7,
  mode: 8,
  answer: 9,
  startingItem: 10,
  cursed: 11,
  lowest: 12,
  recharge: 13,
  copyAbility: 14,
  die: 15,
  redirect: 16,
  order: 17,
  passCurse: 18,
  room: 19,
  mayReplace: 20,
  gift: 21,
} as const;
const Item = { loot: 0, ability: 1, trigger: 2, roll: 3, damage: 4, death: 5, penalty: 6, deathStep: 7 } as const;

// SeenItem is one stack item, as a wait needs it.
export interface SeenItem {
  kind: number;
  controller: number;
  attack: boolean;
  // thrown: a roll's die is thrown (it has its number).
  thrown: boolean;
  card: string;
}

export interface Seen {
  step: number;
  waiting: number;
  you: number;
  // ready: the page shows the latest state and may act on it: nothing
  // behind, nothing sent for this step, no rollback vote open, no
  // target aimed at with the play still to pick (15.25).
  ready: boolean;
  // playing is the key of the effect on screen; 0 for none.
  playing: number;
  turn: number;
  active: number;
  over: boolean;
  // prompt is what the game waits for: its kind (Ask), purpose (a
  // choice's), and the text's key (a roll's label).
  prompt: { kind: number; purpose: number; key: string };
  // allowed are the intent kinds (Intent) the page may send now; none
  // while it is not ready.
  allowed: number[];
  stack: SeenItem[];
  // target is the running attack's target object; 0 for none.
  target: number;
}

// seen reads the game state from the store (?fake exposes it). Named
// waits read it, not the buttons that stand for it (TS-08, 22.8).
export async function seen(page: Page): Promise<Seen> {
  return page.evaluate(() => {
    const s = window.fourSouls.store.getState();
    const g = s.game;
    const ready = g !== null && !s.behind && s.sent !== g.step && s.aimed === null && !(g.rollback_vote && !g.view.over);
    return {
      step: g?.step ?? -1,
      waiting: g?.view.waiting.player ?? -1,
      // The game seat: Random seats and A B A B move it from the
      // table's (19.254).
      you: s.lobby.seat ?? s.lobby.table?.you ?? -1,
      ready,
      playing: s.playing?.key ?? 0,
      turn: g?.view.turn.number ?? 0,
      active: g?.view.turn.active ?? -1,
      over: g?.view.over ?? false,
      prompt: { kind: g?.view.waiting.kind ?? 0, purpose: g?.view.waiting.purpose ?? 0, key: g?.view.waiting.text?.key ?? '' },
      allowed: ready ? (g?.allowed ?? []).map((a) => a.kind) : [],
      stack: (g?.view.stack ?? []).map((it) => ({
        kind: it.kind,
        controller: it.controller,
        attack: it.attack === true,
        thrown: !!it.roll,
        card: it.card ?? '',
      })),
      target: g?.view.attack?.target ?? 0,
    };
  });
}

// A Check is a named wait's condition on the seen state.
export type Check = (s: Seen) => boolean;

// may: the page may send an intent of this kind now (allowed by the
// engine, and the page ready): Attack, Buy, Pass, End turn, Throw.
export function may(kind: number): Check {
  return (s) => s.ready && s.allowed.includes(kind);
}

// asked: the game waits for the page's own player to answer a prompt
// of this kind (Ask), and of this purpose when given.
export function asked(kind: number, purpose?: number): Check {
  return (s) => s.ready && s.waiting === s.you && s.prompt.kind === kind && (purpose === undefined || s.prompt.purpose === purpose);
}

// question: the game asks the page's player this question (its text
// key), e.g. 'ask.one_on_top'.
export function question(key: string): Check {
  return (s) => asked(Ask.choose)(s) && s.prompt.key === key;
}

// stackHolds: the stack holds n items.
export function stackHolds(n: number): Check {
  return (s) => s.stack.length === n;
}

// turnFree: the stack is empty and the page's player may end the
// turn: the turn is back in its action step, nothing open.
export const turnFree: Check = (s) => s.stack.length === 0 && may(Intent.endTurn)(s);

// quiet: the stack is empty and the page may act again.
export const quiet: Check = (s) => s.ready && s.stack.length === 0;

// holds checks a condition on the page's state now, without waiting.
export async function holds(page: Page, check: Check): Promise<boolean> {
  return check(await seen(page));
}

// until waits until the page's state meets the condition. It answers
// nothing: settle does that.
export async function until(page: Page, check: Check, timeout?: number): Promise<void> {
  await expect.poll(async () => check(await seen(page)), timeout === undefined ? {} : { timeout }).toBe(true);
}

// stalled is how long nothing may move on any page, in ms, before a wait
// gives up: the config's guard for one action. A step or an effect that
// comes starts it again, so a slow game is not a stuck one.
const stalled = () => test.info().project.use.actionTimeout ?? 30_000;

// stateOf says what a page shows, for the error of a wait that failed.
async function stateOf(page: Page): Promise<unknown> {
  return {
    ...(await seen(page)),
    buttons: await page.getByRole('region', { name: tr('actions.label') }).getByRole('button').allTextContents(),
    ...(await page.evaluate(() => {
      const s = window.fourSouls.store.getState();
      const text = (sel: string) => document.querySelector(sel)?.textContent ?? null;
      return {
        behind: s.behind,
        sent: s.sent,
        error: s.error,
        status: text('.prompt-banner'),
        dialog: text('.choice'),
        stack: s.game?.view.stack,
        events: s.game?.events,
      };
    })),
  };
}

const states = async (pages: Page[]) => JSON.stringify(await Promise.all(pages.map(stateOf)));

// follow reads every page's state, again and again, until look returns
// true. It fails when no page moves for the time stall, and says what
// each page shows.
export async function follow(pages: Page[], what: string, look: (all: Seen[]) => boolean | Promise<boolean>, stall = stalled()): Promise<void> {
  let last = '';
  let moved = Date.now();
  for (;;) {
    const all = await Promise.all(pages.map(seen));
    if (await look(all)) {
      return;
    }
    const now = JSON.stringify(all.map((s) => [s.step, s.playing]));
    if (now !== last) {
      last = now;
      moved = Date.now();
    } else if (Date.now() - moved > stall) {
      throw new Error(`${what}: no page moved for ${String(stall / 1000)} s: ${await states(pages)}`);
    }
    await sleep(50);
  }
}

// together: every page shows the same step.
const together = (all: Seen[]) => all.every((s) => s.step === all[0]?.step);

// untilIdle waits until every page is ready at one step and plays no
// effect: nothing the server sent is still on its way. A test that feeds
// the pages a made-up update waits for it first, or a late real one
// replaces it (19.278, 19.279); feed does.
export async function untilIdle(pages: Page[], stall?: number): Promise<void> {
  await follow(pages, 'the pages never came to rest', (all) => together(all) && all.every((s) => s.ready && s.playing === 0), stall);
}

// drawn waits until the page has drawn what the last input or update did.
export function drawn(page: Page): Promise<void> {
  return page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => { done(); }))));
}

// outlast waits ms on the page's own clock. A timer the page set before,
// for less time, has then run, however slow the page is. So a record
// read after it shows that nothing came of that timer.
export function outlast(page: Page, ms: number): Promise<void> {
  return page.evaluate((ms) => new Promise<void>((done) => setTimeout(done, ms)), ms);
}

// watchSent notes every intent the page sends from now on, at its
// socket. What it returns reads them so far, once the page has drawn what
// the last input did. The store's sent says less: a refusal clears it.
export async function watchSent(page: Page): Promise<() => Promise<SentIntent[]>> {
  const from = await page.evaluate(() => {
    const w = window as unknown as { intents?: SentIntent[] };
    if (!w.intents) {
      const intents: SentIntent[] = [];
      w.intents = intents;
      const send = WebSocket.prototype.send;
      WebSocket.prototype.send = function (this: WebSocket, data: Parameters<WebSocket['send']>[0]) {
        const msg = JSON.parse(String(data)) as { type: string; data: { intent: SentIntent } };
        if (msg.type === 'intent') {
          intents.push(msg.data.intent);
        }
        send.call(this, data);
      };
    }
    return w.intents.length;
  });
  return async () => {
    await drawn(page);
    return page.evaluate((from) => ((window as unknown as { intents?: SentIntent[] }).intents ?? []).slice(from), from);
  };
}

// sends presses once and returns the intents the page sent for it; none
// proves that nothing was sent.
export async function sends(page: Page, press: () => Promise<unknown>): Promise<SentIntent[]> {
  const sent = await watchSent(page);
  await press();
  return sent();
}

// mustSend is sends for a press that has to send: one that sent nothing
// fails, and is never made again. A button that needs two clicks is an
// app bug (19.316).
async function mustSend(page: Page, press: () => Promise<unknown>): Promise<void> {
  if ((await sends(page, press)).length === 0) {
    throw new Error(`the press sent nothing: ${await states([page])}`);
  }
}

// act presses once, and waits until the page has sent an intent and
// draws the server's answer to it. It fails at once when nothing was
// sent, or when the server refused.
export async function act(page: Page, press: () => Promise<unknown>): Promise<void> {
  const { step } = await seen(page);
  await mustSend(page, press);
  await follow([page], 'no answer came', async ([s]) => {
    const refused = await page.evaluate(() => window.fourSouls.store.getState().error);
    if (refused !== '') {
      throw new Error(`the server refused: ${refused}: ${await states([page])}`);
    }
    return s !== undefined && s.step > step;
  });
}

// untilPick answers prompts until the page's player is asked to pick,
// for this purpose (Purpose): an attack's target, what to buy, a slot.
export async function untilPick(pages: Page[], press: Tap, page: Page, purpose: number): Promise<void> {
  await settle(pages, press, on(pages, page, asked(Ask.choose, purpose)));
}

// untilQuestion answers prompts until the game asks the page's player
// this question (its text key).
export async function untilQuestion(pages: Page[], press: Tap, page: Page, key: string): Promise<void> {
  await settle(pages, press, on(pages, page, question(key)));
}

// on is a check of one of the pages, for settle.
function on(pages: Page[], page: Page, check: Check): (all: Seen[]) => boolean {
  const i = pages.indexOf(page);
  return (all) => {
    const s = all[i];
    return s !== undefined && check(s);
  };
}

// enabled: the element is there and enabled. It reads the page once, so
// it never waits: count and then isEnabled waited for ever when the
// element went in between.
export async function enabled(l: Locator): Promise<boolean> {
  return l.evaluateAll(([el]) => el !== undefined && !el.matches(':disabled') && el.closest('[aria-disabled="true"]') === null);
}

export type Tap = (page: Page, selector: ReturnType<Page['locator']>) => Promise<void>;

export const click: Tap = async (_, l) => {
  await l.click();
};

// clickAway clicks, then leaves the cards, so no zoom covers the table.
export const clickAway: Tap = async (page, l) => {
  await l.click();
  await page.mouse.move(1, 1);
};

export const tap: Tap = async (_, l) => {
  await l.tap();
};

// reached are the places, among the targets, of those a click on the
// middle would reach now: nothing covers that point. It reads the page
// once, with no wait. A trial click waited for the target to be stable,
// two animation frames alike, and under a full run's load that often took
// longer than any short timeout: settle then skipped the monster slots
// and picked the monster deck, a move more than the test expected
// (19.197). With first it stops at the first one, and scrolls no further.
async function reached(targets: Locator, first: boolean): Promise<number[]> {
  return targets.evaluateAll((els, first) => {
    const inView = (r: DOMRect) => r.top >= 0 && r.left >= 0 && r.bottom <= window.innerHeight && r.right <= window.innerWidth;
    const out: number[] = [];
    for (const [i, el] of els.entries()) {
      if (!inView(el.getBoundingClientRect())) {
        el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      const r = el.getBoundingClientRect();
      const hit = r.width === 0 || r.height === 0 ? null : document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (hit !== null && el.contains(hit)) {
        out.push(i);
        if (first) {
          break;
        }
      }
    }
    return out;
  }, first);
}

// uncovered is the first of the targets a click would reach, if any.
async function uncovered(targets: Locator): Promise<Locator | undefined> {
  const [i] = await reached(targets, true);
  return i === undefined ? undefined : targets.nth(i);
}

// reachable are all the targets a click would reach.
export async function reachable(targets: Locator): Promise<Locator[]> {
  return (await reached(targets, false)).map((i) => targets.nth(i));
}

// Next is what a player presses next. A press sends an intent, unless
// shows waits for what it does instead: a card picked, a window closed.
interface Next {
  at: Locator;
  shows?: () => Promise<void>;
}

// nextPress is the page's next press, as a careful player makes it; none
// when there is nothing to press.
async function nextPress(page: Page): Promise<Next | undefined> {
  // A roll waits for its roller's throw (15.61).
  const roll = throwButton(page);
  if (await enabled(roll)) {
    return { at: roll };
  }
  // picks presses the cards of a dialog one after another, then its
  // button. A picked card is no longer one of them.
  const picks = async (cards: Locator, button: Locator): Promise<Next | undefined> => {
    if (await enabled(button)) {
      return { at: button };
    }
    const n = await cards.count();
    return n === 0 ? undefined : { at: cards.first(), shows: () => expect(cards).toHaveCount(n - 1) };
  };
  // exact: a question may mention "discard" too.
  const discard = page.getByRole('dialog', { name: tr('discard.label'), exact: true });
  if (await discard.isVisible()) {
    return picks(discard.locator('.card.hl-act'), discard.getByRole('button', { name: new RegExp(`^${trRe('discard.button').source}`) }));
  }
  // A "look at" dialog only shows cards; OK closes it.
  const look = page.locator('.choice.look');
  if (await look.isVisible()) {
    return { at: look.getByRole('button', { name: tr('look.ok') }), shows: () => expect(look).toHaveCount(0) };
  }
  // An order dialog (19.16): place the cards as they come, then confirm.
  const order = page.locator('.choice.order');
  if (await order.isVisible()) {
    return picks(order.locator('.card.hl-pick'), order.getByRole('button', { name: tr('order.put_back') }));
  }
  // A "choose one-" card asks its mode with the card large (15.58).
  const mode = page.locator('.choice-backdrop .ability-dialog');
  if (await mode.isVisible()) {
    return { at: mode.locator('.ability-line:enabled').first() };
  }
  // A start-of-game pick waits for Confirm (20.22).
  const confirm = page.locator('.choice .choice-confirm');
  if (await enabled(confirm)) {
    return { at: confirm };
  }
  const choice = page.locator('.choice:not(.look)');
  if (await choice.isVisible()) {
    // Prefer picking on the table, as a player would (7.7), where the
    // dialog leaves the target uncovered.
    const at = (await uncovered(page.locator('.board .card.hl-pick, .player-pick'))) ?? choice.locator('.choice-option button').first();
    return (await confirm.count()) === 0 ? { at } : { at, shows: () => expect(confirm).toBeEnabled() };
  }
  // What to attack, what to buy, and a deck attack's slot are picked
  // on the table, with no dialog (18.11). The board first: a monster,
  // as the dialog's first option was, before a player. A target prompt
  // of the player's own card aims from it, with no dialog (15.34): its
  // targets glow on the table (19.10).
  const pick =
    (await uncovered(page.locator('.board .card.hl-pick'))) ??
    (await uncovered(tablePicks(page))) ??
    (await uncovered(page.locator('.card.hl-aim, .stack-row.hl-aim')));
  if (pick) {
    return { at: pick };
  }
  const pass = passButton(page);
  if (await enabled(pass)) {
    return { at: pass };
  }
  // A card may force attacks before the turn can end (Ambush).
  const attack = turnAction(page, 'Attack');
  return !(await enabled(endTurnButton(page))) && (await enabled(attack)) ? { at: attack } : undefined;
}

// settle answers prompts until done holds. done and the answer go by the
// same state of the pages: it answers only when every page shows one
// step, and not when the asked page has moved on since done looked
// (19.7). Each press is made once: one that did nothing fails, and so
// does a second answer to one step, as the first was refused.
export async function settle(pages: Page[], press: Tap, done: (all: Seen[]) => boolean | Promise<boolean>, stall?: number): Promise<void> {
  let answered = -1;
  await follow(
    pages,
    'the game never settled',
    async (all) => {
      if (await done(all)) {
        return true;
      }
      const i = all.findIndex((s) => s.ready && s.waiting === s.you);
      const [page, was] = [pages[i], all[i]];
      if (!page || !was || !together(all)) {
        return false;
      }
      const next = await nextPress(page);
      const now = await seen(page);
      if (!next || !now.ready || now.step !== was.step) {
        return false;
      }
      if (answered === was.step) {
        throw new Error(`the server took no answer to step ${String(was.step)}: ${await states(pages)}`);
      }
      const sent = await sends(page, () => press(page, next.at));
      if (sent.length > 0) {
        answered = was.step;
      } else if (next.shows) {
        await next.shows();
      } else if ((await seen(page)).step === was.step) {
        throw new Error(`a press on ${next.at.toString()} sent nothing: ${await states(pages)}`);
      }
      return false;
    },
    stall,
  );
}

// tablePicks are the options of a choice picked on the table, with no
// dialog (18.11): what to attack, what to buy, a deck attack's slot.
export function tablePicks(page: Page): Locator {
  return page.locator('.card.hl-pick, .player-pick');
}

// attackRoll: the page's player must throw their attack roll. The
// throw is for the attack roll, the roll is on the stack not yet thrown,
// the attack has its target, and the page may throw. Another roll
// does not count: Bob's Brain rolls when the attack is declared, before
// the target (19.85). A trigger of the target (Pride) resolves before
// the first roll goes on the stack (R-ATK-25, 19.151); `settle` answers
// its prompts on the way. The check does not need the roll on top.
export const attackRoll: Check = (s) =>
  asked(Ask.throw)(s) &&
  may(Intent.throw)(s) &&
  s.prompt.key === 'event.attack_roll' &&
  s.stack.some((it) => it.kind === Item.roll && it.attack && !it.thrown) &&
  s.target !== 0;

// untilAttackRoll answers prompts after an Attack click until the
// attacker's attack roll waits for its throw (18.10). Prompts on the way
// get answered: the target, and any card the attack sets off.
export async function untilAttackRoll(pages: Page[], press: Tap, attacker: Page): Promise<void> {
  await settle(pages, press, on(pages, attacker, attackRoll));
}

// stackWaits: the page shows the latest state, where the stack holds an
// item and waits for a response to it (V-11). A resolving card's
// question does not count: it shows as a prompt line instead (19.126).
const stackWaits: Check = (s) => s.ready && s.prompt.kind === Ask.priority && s.stack.length > 0;

// untilStackWaits waits until every page shows the stack waiting for a
// response (19.126).
export async function untilStackWaits(pages: Page[]): Promise<void> {
  await expect.poll(async () => (await Promise.all(pages.map((p) => holds(p, stackWaits)))).every(Boolean)).toBe(true);
}

// markGame keeps the page's game state now, for untilResynced.
export function markGame(page: Page): Promise<void> {
  return page.evaluate(() => {
    const s = window.fourSouls.store.getState();
    (window as unknown as { gameMark: unknown }).gameMark = s.game;
  });
}

// untilResynced waits until the page has reconnected and shows the
// server's answer to the reconnect: a new game state, with nothing
// behind. Until then the page may still show the state from before the
// drop, and an intent sent on it is not answered (19.103).
export async function untilResynced(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const w = window as unknown as Window & { gameMark: unknown };
    const s = w.fourSouls.store.getState();
    return s.connected && !s.reconnecting && !s.behind && s.sent === null && s.game !== w.gameMark;
  });
}

// turnAction is an icon button by own name (15.19): "Buy" or "Attack".
export function turnAction(page: Page, name: 'Buy' | 'Attack') {
  const label = name === 'Buy' ? tr('turn.buy') : tr('turn.attack');
  return page.getByRole('toolbar', { name: tr('turn.actions') }).getByRole('button', { name: label, exact: true });
}

// throwButton is the roller's Throw button where the die lands (15.61).
export function throwButton(page: Page) {
  return page.getByRole('region', { name: tr('throw.label') }).getByRole('button', { name: trRe('throw.button') });
}

// passButton is Pass in the stack panel (15.21).
export function passButton(page: Page) {
  return page.getByRole('complementary', { name: tr('stack.title') }).getByRole('button', { name: tr('stack.pass'), exact: true });
}

// endTurnButton is the big button at the board's right edge (15.20):
// "End turn" on own turn, "Their turn" otherwise.
export function endTurnButton(page: Page, name: 'End turn' | 'Their turn' = 'End turn') {
  const label = name === 'End turn' ? tr('turn.end') : tr('turn.theirs');
  return page.getByRole('region', { name: tr('board.label') }).getByRole('button', { name: label, exact: true });
}

// endTurnQuestion asks before the turn ends while plays are left (V-46).
export function endTurnQuestion(page: Page) {
  return page.getByRole('dialog', { name: tr('turn.ask_title') });
}

// endTurn presses End turn and confirms when it asks: it asks unless it
// glows, as nothing is left to do then (H-20, V-46). Whether it glows
// comes from the store: nothing allowed but ending the turn, passing or
// giving ¢, which is no play left (ADR 041, item 4.2). The button must
// show the same before it is pressed.
export async function endTurn(page: Page, press: Tap = click) {
  const button = endTurnButton(page);
  const s = await seen(page);
  const idle = s.allowed.includes(Intent.endTurn) && s.allowed.every((k) => k === Intent.endTurn || k === Intent.pass || k === Intent.give);
  await (idle ? expect(button).toHaveClass(/\bidle\b/) : expect(button).not.toHaveClass(/\bidle\b/));
  await press(page, button);
  if (!idle) {
    await press(page, endTurnQuestion(page).getByRole('button', { name: tr('turn.end') }));
  }
}

// canEndTurn: the page may end the turn now (the engine allows it, and
// the page is ready).
export function canEndTurn(page: Page): Promise<boolean> {
  return holds(page, may(Intent.endTurn));
}

// activePage settles the game until a player may end the turn; then
// that page's End turn button shows it.
export async function activePage(pages: Page[], press: Tap): Promise<Page> {
  let active: Page | undefined;
  await settle(pages, press, (all) => {
    active = pages[all.findIndex(may(Intent.endTurn))];
    return active !== undefined;
  });
  if (!active) {
    throw new Error('no active player');
  }
  await expect(endTurnButton(active)).toBeEnabled();
  // Every page shows that state too: a test may feed them next (19.279).
  await untilIdle(pages);
  return active;
}

// otherPage is the first page that is not this one.
export function otherPage(pages: Page[], page: Page): Page {
  const other = pages.find((p) => p !== page);
  if (!other) {
    throw new Error('no other page');
  }
  return other;
}

// nameOf is the page's own player name, from the seats of its game.
export function nameOf(page: Page): Promise<string> {
  return page.evaluate(() => {
    const s = window.fourSouls.atTable();
    return s.game.seats?.find((x) => x.seat === s.lobby.table.you)?.name ?? '';
  });
}

// untilBack answers prompts until the active player may end the turn
// again, or that turn or the game is over: a card may end it (19.8).
export async function untilBack(pages: Page[], press: Tap, active: Page, turn: number): Promise<void> {
  await settle(pages, press, on(pages, active, (s) => may(Intent.endTurn)(s) || s.turn !== turn || s.over));
}

// untilTurnOrOver answers prompts until a page may end its turn, and
// returns it; none once the game is over.
export async function untilTurnOrOver(pages: Page[], press: Tap): Promise<Page | undefined> {
  let active: Page | undefined;
  await settle(pages, press, (all) => {
    active = pages[all.findIndex(may(Intent.endTurn))];
    return active !== undefined || all.some((s) => s.over);
  });
  return active;
}

export async function turnNumber(page: Page): Promise<number> {
  return (await seen(page)).turn;
}

export async function gameOver(page: Page): Promise<boolean> {
  return (await seen(page)).over;
}

// expectNextTurn answers prompts until every page shows a turn after
// this one, or the game's end.
export async function expectNextTurn(pages: Page[], press: Tap, after: number): Promise<void> {
  await settle(pages, press, (all) => all.every((s) => s.turn > after || s.over));
}

// playLoot plays a hand card the way a player would (20.20): a click
// picks it up (a tap lifts it), and a click on the board plays it; a
// card that needs a target aims instead, and the first glowing target
// is pressed (15.25): any card, a character for its player (15.33), or a
// stack item. A new state ends an aim (19.100), so the page comes to
// rest first; then each press is made once.
export async function playLoot(page: Page, card: Locator, press: Tap): Promise<void> {
  const held = page.locator('.hand-card.held');
  const target = page.locator('.card.hl-aim, .stack-row.hl-aim').first();
  await untilIdle([page]);
  await press(page, card);
  await expect(held.or(target).first()).toBeVisible();
  const at = (await held.count()) > 0 ? playSpot(page) : target;
  await mustSend(page, () => press(page, at));
}

// playSpot is where a click plays a held hand card: the board (20.20).
export function playSpot(page: Page): Locator {
  return page.getByRole('region', { name: tr('board.label') });
}

// answerPlay answers what a played loot card asks before it goes on the
// stack: its mode in a dialog, or its target, aimed at on the table
// (19.18): Dagaz protects a player, Lil Battery charges an item.
export async function answerPlay(page: Page, press: Tap): Promise<void> {
  await follow([page], 'the card never went on the stack', async ([s]) => {
    if (!s || s.stack.length > 0) {
      return s !== undefined;
    }
    const option = page.locator('.choice .choice-option button, .ability-dialog .ability-line:enabled').first();
    const at = (await option.isVisible()) ? option : await uncovered(page.locator('.card.hl-aim, .stack-row.hl-aim'));
    if (s.ready && at) {
      await act(page, () => press(page, at));
    }
    return false;
  });
}
