// The controls tutorial on its real game (30.5 – 30.7, ADR 043): Learn
// to play starts it on the tutorial server; the table tour, the start of
// the game, the player's turn and the answer on Judas's turn run to the
// last step, each action by the control its step asks for; Finish goes
// back to the menu and stops the server. The steps follow "Script
// (30.1)" in docs/roadmap/30-controls-tutorial.md.
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { tr } from './locale';
import { play } from './menu';
import { appURL } from './server';
import { realAssets, shot } from './shot';
import { Ask, asked, type Check, endTurnQuestion, holds, Intent, playLoot, Purpose, seen, turnAction, until } from './turn';

test.setTimeout(150_000);

function bubble(page: Page): Locator {
  return page.getByRole('dialog', { name: tr('tutorial.label') });
}

// bar is the corner bar with Skip tutorial and Exit (30.9).
function bar(page: Page): Locator {
  return page.getByRole('toolbar', { name: tr('tutorial.bar') });
}

// barInCorner: the bar stands in the window's top-left corner, and the
// middle of each of its buttons takes the pointer (nothing covers it).
async function barInCorner(page: Page): Promise<boolean> {
  return bar(page).evaluate((el) => {
    const r = el.getBoundingClientRect();
    const buttons = [...el.querySelectorAll('button')].map((b) => b.getBoundingClientRect());
    const onTop = buttons.every((b) => el.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)));
    return r.left < 24 && r.top < 24 && r.right < window.innerWidth / 2 && buttons.length > 0 && onTop;
  });
}

// rollHides waits until a die's effect plays on the table while the
// bubble is hidden: both at once, on the page (30.9).
async function rollHides(page: Page): Promise<void> {
  await page.waitForFunction(
    () => {
      const s = (window as unknown as { fourSouls: { store: { getState: () => { playing: { effect: { kind: string } } | null } } } }).fourSouls.store.getState();
      const b = document.querySelector('.tutorial-bubble');
      return s.playing?.effect.kind === 'dice' && b !== null && getComputedStyle(b).visibility === 'hidden';
    },
    undefined,
    { polling: 'raf', timeout: 30_000 },
  );
}

// staysHidden: from now until the step id leaves the screen, the bubble
// never shows, checked on every frame (30.9, hideAfterRoll).
async function staysHidden(page: Page, id: string): Promise<boolean> {
  return page.evaluate(
    (id) =>
      new Promise<boolean>((done) => {
        const tick = () => {
          if (document.querySelector('.tutorial')?.getAttribute('data-step') !== id) {
            done(true);
            return;
          }
          const b = document.querySelector('.tutorial-bubble');
          if (b !== null && getComputedStyle(b).visibility !== 'hidden') {
            done(false);
            return;
          }
          requestAnimationFrame(tick);
        };
        tick();
      }),
    id,
  );
}

// holdsForNext: the hold step id stays on screen after the app did its
// part (the state check), and its Next works then (30.9).
async function holdsForNext(page: Page, id: string, check: Check): Promise<void> {
  await until(page, check, 30_000);
  expect(await stepId(page)).toBe(id);
  await expect(bubble(page).getByRole('button', { name: tr('tutorial.next') })).toBeEnabled();
}

// stepId is the id of the guide's step on screen (Guide.tsx data-step).
function stepId(page: Page): Promise<string | null> {
  return page.locator('.tutorial').getAttribute('data-step');
}

// atStep waits for step id and its text, numbered n of the list.
// timeout: for a step after the game's own moves and their animations.
async function atStep(page: Page, id: string, n: number, text: string, timeout?: number): Promise<void> {
  await expect(page.locator('.tutorial')).toHaveAttribute('data-step', id, timeout === undefined ? {} : { timeout });
  await expect(bubble(page)).toContainText(tr('tutorial.step', { step: n, total }));
  await expect(bubble(page)).toContainText(text);
}

// ringOn: the ring stands around the first element of the tour id.
async function ringOn(page: Page, id: string): Promise<boolean> {
  const ring = await page.locator('.tutorial-ring').boundingBox();
  const el = await page.locator(`[data-tour="${id}"]`).first().boundingBox();
  if (!ring || !el) {
    return false;
  }
  return ring.x <= el.x && ring.y <= el.y && ring.x + ring.width >= el.x + el.width && ring.y + ring.height >= el.y + el.height;
}

// next presses Next on a text step.
async function next(page: Page): Promise<void> {
  await bubble(page).getByRole('button', { name: tr('tutorial.next') }).click();
}

// sentNothing: the page sent no intent for the shown game step.
async function sentNothing(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const s = (window as unknown as { fourSouls: { store: { getState: () => { sent: number | null; game: { step: number } | null } } } }).fourSouls.store.getState();
    return s.sent !== s.game?.step;
  });
}

// passWhile presses Pass (Space) whenever the game asks the player to
// answer, while the guide shows step id; the step ends on the store,
// however many Passes the engine asks (30.5, 30.6). Throws too, when
// throws is set: a roll's Throw is Space as well.
async function passWhile(page: Page, id: string, throws = false): Promise<void> {
  for (let i = 0; i < 300 && (await stepId(page)) === id; i++) {
    if ((await holds(page, asked(Ask.priority))) || (throws && (await holds(page, asked(Ask.throw))))) {
      await page.keyboard.press(' ');
    }
    await page.waitForTimeout(100);
  }
}

// player is the tutorial player's own view: HP, ¢, souls, hand and
// items; and the monsters with their damage, from the store.
async function player(page: Page): Promise<{ hp: number; cents: number; souls: number; hand: string[]; items: string[]; monsters: string[]; damage: number[] }> {
  return page.evaluate(() => {
    interface C {
      card: string;
      damage?: number;
    }
    interface S {
      game: {
        view: {
          players: { id: number; hp: number; cents: number; souls: number; hand?: C[]; in_play: C[] | null }[];
          monsters: { top?: C }[] | null;
        };
      };
      lobby: { seat: number | null };
    }
    const s = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState();
    const me = s.game.view.players.find((p) => p.id === (s.lobby.seat ?? 0));
    return {
      hp: me?.hp ?? 0,
      cents: me?.cents ?? 0,
      souls: me?.souls ?? 0,
      hand: (me?.hand ?? []).map((c) => c.card),
      items: (me?.in_play ?? []).map((c) => c.card),
      monsters: (s.game.view.monsters ?? []).flatMap((m) => (m.top ? [m.top.card] : [])),
      damage: (s.game.view.monsters ?? []).flatMap((m) => (m.top ? [m.top.damage ?? 0] : [])),
    };
  });
}

// The step list of frontend/src/tutorial/controls.ts: Script steps 1 – 32.
const total = 43;

// tutorialServer: the fake Host's tutorial server runs (fakeBridge.ts).
function tutorialServer(page: Page): Promise<boolean> {
  return page.evaluate(() => (window as unknown as { fakeTutorial?: boolean }).fakeTutorial === true);
}

// connected: the store's socket to a server is open.
function connected(page: Page): Promise<boolean> {
  return page.evaluate(() => (window as unknown as { fourSouls: { store: { getState: () => { connected: boolean } } } }).fourSouls.store.getState().connected);
}

test("the controls tutorial from the menu to its last step: the table, the player's turn and an answer on Judas's (30.5 – 30.7)", async ({ page }) => {
  await realAssets(page);
  // ?realcards: the real cards only, no hand-made test cards, so its
  // screenshots show Isaac's and A Dime!!'s art (the wiki picture, 30.8).
  await page.goto(`${appURL()}&realcards`);
  await play(page);
  await page.getByRole('button', { name: tr('menu.learn'), exact: true }).click();
  await page.getByRole('button', { name: tr('learn.start_label', { name: tr('learn.controls') }) }).click();

  // Script 1: what the tutorial is; Skip and Exit are in the corner bar,
  // not in the bubble (30.9).
  await atStep(page, 'welcome', 1, tr('tutorial.controls.welcome', { skip: tr('tutorial.skip'), exit: tr('tutorial.exit') }));
  await expect(bar(page).getByRole('button', { name: tr('tutorial.skip') })).toBeVisible();
  await expect(bar(page).getByRole('button', { name: tr('tutorial.exit') })).toBeVisible();
  await expect(bubble(page).getByRole('button')).toHaveText([tr('tutorial.next')]);
  expect(await barInCorner(page)).toBe(true);
  // The game waits for Isaac's first-player throw (Script 3.1); a text
  // step lets no Space through to it.
  await until(page, asked(Ask.throw));
  await page.keyboard.press(' ');
  expect(await sentNothing(page)).toBe(true);
  await next(page);

  // Script 2 – 3: the table, the deal.
  await atStep(page, 'table', 2, tr('tutorial.controls.table'));
  expect(await ringOn(page, 'board')).toBe(true);
  await shot(page, 'tutorial-table');
  await next(page);
  await atStep(page, 'deal', 3, tr('tutorial.controls.deal'));
  expect(await ringOn(page, 'character')).toBe(true);
  await next(page);

  // Script 4: Throw (Space); Judas throws by himself. Isaac 1, Judas 6:
  // the lowest goes first (R-SETUP-11, Script 3.1), so turn 1 is Isaac's.
  await atStep(page, 'throw', 4, tr('tutorial.controls.throw', { throw: tr('throw.button') }));
  expect(await ringOn(page, 'throw')).toBe(true);
  // An action step's bubble has no buttons; the bar is still there.
  await expect(bubble(page).getByRole('button')).toHaveCount(0);
  expect(await barInCorner(page)).toBe(true);
  await shot(page, 'tutorial-throw');
  await page.keyboard.press(' ');
  // The bubble hides while the die rolls (30.9).
  await rollHides(page);
  // It stays hidden until the step ends: no flash between Isaac's die
  // and Judas's (owner, 30.9).
  const hidden = staysHidden(page, 'throw');
  await shot(page, 'tutorial-throw-rolling');
  expect(await hidden).toBe(true);

  // Script 5: the turn start; Pass (Space) through it to the action
  // phase. The step ends on the store, however many passes it asks.
  // Both dice land and the turn starts first: about 5 s of animations.
  await atStep(page, 'turn-start', 5, tr('tutorial.controls.turn_start', { pass: tr('stack.pass') }), 30_000);
  // The dice are done: the bubble is back.
  await expect(bubble(page)).toBeVisible();
  const s = await seen(page);
  expect([s.turn, s.active]).toEqual([1, s.you]);
  await shot(page, 'tutorial-turn-start');
  for (let i = 0; i < 300 && (await stepId(page)) === 'turn-start'; i++) {
    if (await holds(page, asked(Ask.priority))) {
      await page.keyboard.press(' ');
    }
    await page.waitForTimeout(100);
  }

  // Script 6 – 13, one place each.
  await atStep(page, 'stats', 6, tr('tutorial.controls.stats'), 30_000);
  // 3¢ from the deal (R-SETUP-10); the loot step drew one more card
  // than the 3 dealt (R-SETUP-10, R-TURN-04).
  await expect(page.locator('[data-tour="coins"]')).toHaveAccessibleName(tr('table.cents', { n: 3 }));
  await expect(page.locator('[data-tour="hand"] .card')).toHaveCount(4);
  expect(await ringOn(page, 'character')).toBe(true);
  await next(page);
  const tour: [string, string, string][] = [
    ['coins', tr('tutorial.controls.coins'), 'coins'],
    ['souls', tr('tutorial.controls.souls'), 'souls'],
    ['hand', tr('tutorial.controls.hand'), 'hand'],
    ['items', tr('tutorial.controls.items'), 'items'],
    ['left', tr('tutorial.controls.left', { buy: tr('turn.buy'), attack: tr('turn.attack') }), 'turn-actions'],
    ['opponent', tr('tutorial.controls.opponent'), 'opponent'],
    ['monsters', tr('tutorial.controls.monsters'), 'monsters'],
    ['shop', tr('tutorial.controls.shop'), 'shop'],
    ['decks', tr('tutorial.controls.decks'), 'decks'],
    ['stack', tr('tutorial.controls.stack', { stack: tr('stack.title'), waiting: tr('stack.waiting_label') }), 'stack'],
    ['history', tr('tutorial.controls.history'), 'history'],
    ['menu', tr('tutorial.controls.menu', { menu: tr('game_menu.button') }), 'game-menu'],
  ];
  for (const [i, [id, text, target]] of tour.entries()) {
    await atStep(page, id, 7 + i, text);
    expect(await ringOn(page, target)).toBe(true);
    // The ring of what is left goes around the "Loot N" badge too (30.9).
    if (id === 'left') {
      expect(await ringOn(page, 'loot-left')).toBe(true);
    }
    expect(await barInCorner(page)).toBe(true);
    await shot(page, `tutorial-${id}`);
    await next(page);
  }

  // 30.6, the player's turn. Script 14: hover Little Horn; its zoom.
  const card = (ref: string) => page.locator(`[data-tour="card-${ref}"]`);
  const zoom = page.getByTestId('card-zoom');
  await atStep(page, 'zoom', 19, tr('tutorial.controls.zoom'));
  expect(await ringOn(page, 'card-little_horn')).toBe(true);
  await shot(page, 'tutorial-zoom');
  await card('little_horn').hover();
  await expect(zoom).toBeVisible();
  await shot(page, 'tutorial-zoom-open');
  // Moving off it closes the zoom; that ends the step (30.6).
  await page.mouse.move(1, 1);

  // Script 15: play A Dime!! by a click, then a click on the board.
  await atStep(page, 'play', 20, tr('tutorial.controls.play'));
  expect(await ringOn(page, 'card-a_dime')).toBe(true);
  // The board is lit as the drop area, but End turn and Pass on it are
  // not: a blocked spot lies over each (owner, 2026-12-22).
  for (const id of ['end-turn', 'pass']) {
    const top = await page.evaluate((tour) => {
      const r = document.querySelector(`[data-tour="${tour}"]`)?.getBoundingClientRect();
      return r ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.className : '';
    }, id);
    expect(top).toBe('tutorial-block');
  }
  await shot(page, 'tutorial-play');
  await playLoot(page, card('a_dime'), async (_, l) => {
    await l.click();
  });

  // Script 16: Pass until it resolves. "Gain 10¢" (A Dime!!'s text):
  // 3 + 10 = 13.
  await atStep(page, 'resolve', 21, tr('tutorial.controls.resolve', { pass: tr('stack.pass'), waiting: tr('stack.waiting_label') }));
  await shot(page, 'tutorial-resolve');
  await passWhile(page, 'resolve');
  await atStep(page, 'refused', 22, tr('tutorial.controls.refused'), 30_000);
  expect((await player(page)).cents).toBe(13);

  // Script 17: 2 Cents! is refused; the reason shows where it was
  // clicked. One loot play a turn (R-TURN-05): "No loot plays left".
  await card('two_cents').click();
  await expect(page.locator('.aim-why')).toHaveText(tr('refuse.no_loot_plays'));
  // The step ends only when the zoom closes, so its bubble shows clear.
  await page.mouse.move(1, 1);
  await atStep(page, 'why', 23, tr('tutorial.controls.why', { reason: tr('refuse.no_loot_plays') }));
  await expect(zoom).toBeHidden();
  await shot(page, 'tutorial-why');
  await next(page);

  // Script 18: Buy, Pass (R-SHOP-02: priority passes after the
  // declaration), pick Breakfast.
  await atStep(page, 'buy', 24, tr('tutorial.controls.buy', { buy: tr('turn.buy'), pass: tr('stack.pass') }));
  expect(await ringOn(page, 'buy')).toBe(true);
  await shot(page, 'tutorial-buy');
  await turnAction(page, 'Buy').click();
  await passWhile(page, 'buy');
  await atStep(page, 'pick', 25, tr('tutorial.controls.pick'), 30_000);
  await until(page, asked(Ask.choose, Purpose.purchase));
  await shot(page, 'tutorial-pick');
  await card('breakfast').click();
  // Breakfast costs 10¢ (R-SHOP-03): 13 - 10 = 3; "+1 HP" (card text) on
  // Isaac's 2 HP (card): 3.
  await atStep(page, 'bought', 26, tr('tutorial.controls.bought'), 30_000);
  const bought = await player(page);
  expect([bought.cents, bought.hp, bought.items.includes('breakfast')]).toEqual([3, 3, true]);
  expect(await ringOn(page, 'items')).toBe(true);
  await shot(page, 'tutorial-bought');
  await next(page);

  // Script 19: Attack, Pass (R-ATK-02), aim at Little Horn.
  await atStep(page, 'attack', 27, tr('tutorial.controls.attack', { attack: tr('turn.attack'), pass: tr('stack.pass') }));
  expect(await ringOn(page, 'attack')).toBe(true);
  await page.keyboard.press('a');
  await passWhile(page, 'attack');
  await atStep(page, 'aim', 28, tr('tutorial.controls.aim'), 30_000);
  await until(page, asked(Ask.choose, Purpose.attackTarget));
  await shot(page, 'tutorial-aim');
  await card('little_horn').click();
  // The pointer leaves the card: its zoom would cover the Throw button.
  await page.mouse.move(1, 1);

  // Script 20: Throw (Space) a 6 (Script 3.2: rolls 1, 6, 6, 6), Pass;
  // a hit (DC 6) puts Isaac's 1 ATK on Little Horn.
  await atStep(page, 'roll', 29, tr('tutorial.controls.roll', { throw: tr('throw.button'), pass: tr('stack.pass') }), 30_000);
  await page.keyboard.press(' ');
  // The attack roll's die hides the bubble too (30.9).
  await rollHides(page);
  await until(page, (s) => s.stack.some((it) => it.attack && it.thrown), 30_000);
  await shot(page, 'tutorial-roll');
  await passWhile(page, 'roll', true);

  // Script 21: throw and Pass again; Little Horn (2 HP) dies.
  await atStep(page, 'kill', 30, tr('tutorial.controls.kill', { throw: tr('throw.button'), pass: tr('stack.pass') }), 30_000);
  await until(page, asked(Ask.throw));
  const hit = await player(page);
  expect(hit.damage[hit.monsters.indexOf('little_horn')]).toBe(1);
  await shot(page, 'tutorial-kill');
  await passWhile(page, 'kill', true);

  // Script 22: its soul; its "2 loot" reward (card text): 4 - A Dime!! +
  // 2 = 5 cards; its slot refilled from the monster deck: Fly
  // (Script 2.2).
  await atStep(page, 'soul', 31, tr('tutorial.controls.soul'), 30_000);
  const after = await player(page);
  expect(after.souls).toBe(1);
  expect(after.hand).toHaveLength(5);
  expect(after.monsters.toSorted()).toEqual(['fly', 'pooter']);
  expect(await ringOn(page, 'souls')).toBe(true);
  await shot(page, 'tutorial-soul');
  await next(page);

  // Script 23: hover the filled crystal: Little Horn's soul card.
  await atStep(page, 'soul-zoom', 32, tr('tutorial.controls.soul_zoom'));
  await page.locator('[data-tour="souls"] .soul-slot.filled').first().hover();
  await expect(zoom).toBeVisible();
  await shot(page, 'tutorial-soul-zoom');
  await page.mouse.move(1, 1);

  // 30.7. Script 24: End turn (E). The ↷s of Isaac and The D6 are left,
  // so the app asks first (V-46); End turn in its window confirms.
  await atStep(page, 'end-turn', 33, tr('tutorial.controls.end_turn', { end: tr('turn.end'), pass: tr('stack.pass') }));
  expect(await ringOn(page, 'end-turn')).toBe(true);
  await shot(page, 'tutorial-end-turn');
  await page.keyboard.press('e');
  await endTurnQuestion(page).getByRole('button', { name: tr('turn.end') }).click();
  await passWhile(page, 'end-turn');

  // Script 25 – 26: Judas's turn 2 (Script 3.1: he goes second); Pass
  // through his turn start until his one move, Bomb! on Isaac (Script 4).
  await atStep(page, 'their-turn', 34, tr('tutorial.controls.their_turn', { pass: tr('stack.pass') }), 30_000);
  const theirs = await seen(page);
  expect([theirs.turn, theirs.active]).toEqual([2, 1 - theirs.you]);
  expect(await ringOn(page, 'turn')).toBe(true);
  await shot(page, 'tutorial-their-turn');
  await passWhile(page, 'their-turn');
  await atStep(page, 'bomb', 35, tr('tutorial.controls.bomb', { waiting: tr('stack.waiting_label') }), 30_000);
  const bombed = await seen(page);
  expect(bombed.stack.map((it) => it.card)).toEqual(['bomb']);
  // "Waiting for" names the viewer as You (stack.waiting).
  await expect(page.getByRole('complementary', { name: tr('stack.title') })).toContainText(tr('stack.waiting', { players: tr('stack.you') }));
  await shot(page, 'tutorial-bomb');
  // The large card goes into the stack panel by itself (20.9); the next
  // steps point under it.
  await expect(page.getByTestId('played-pop')).toBeHidden();
  await shot(page, 'tutorial-bomb-landed');
  await next(page);

  // Script 31: Pass, or Wait for my turn; it shows only on another's turn.
  await atStep(page, 'pass-wait', 36, tr('tutorial.controls.pass_wait', { pass: tr('stack.pass'), wait: tr('actions.wait') }));
  expect(await ringOn(page, 'wait-turn')).toBe(true);
  await shot(page, 'tutorial-pass-wait');
  await next(page);

  // Script 27: no loot play on his turn (R-TURN-05): Butter Bean! is not
  // allowed yet.
  await atStep(page, 'no-loot', 37, tr('tutorial.controls.no_loot'));
  expect((await seen(page)).allowed).not.toContain(Intent.playLoot);
  await shot(page, 'tutorial-no-loot');
  await next(page);

  // Script 28: click Isaac; his ↷ goes on the stack; it resolves: "Play
  // an additional loot card this turn" (card text).
  await atStep(page, 'tap', 38, tr('tutorial.controls.tap', { use: tr('actions.use') }));
  await shot(page, 'tutorial-tap');
  await page.locator('[data-tour="character"]').click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await page.mouse.move(1, 1);
  await shot(page, 'tutorial-tap-menu');
  await menu.getByRole('menuitem', { name: tr('actions.use'), exact: true }).click();
  await page.mouse.move(1, 1);
  // Isaac can do nothing else while his ↷ waits: the server passes for
  // him (N-05), Judas passes, and it resolves with no key pressed. The
  // step holds until Next (30.9): Bomb! alone again, a loot play allowed.
  await atStep(page, 'tap-resolve', 39, tr('tutorial.controls.tap_resolve', { pass: tr('stack.pass'), next: tr('tutorial.next') }), 30_000);
  await shot(page, 'tutorial-tap-resolve');
  await holdsForNext(page, 'tap-resolve', (s) => s.stack.length === 1 && s.stack[0]?.card === 'bomb' && s.ready && s.allowed.includes(Intent.playLoot));
  await next(page);

  // Script 29: Butter Bean! aimed at Bomb! on the stack.
  await atStep(page, 'bean', 40, tr('tutorial.controls.bean'), 30_000);
  const free = await seen(page);
  expect(free.stack.map((it) => it.card)).toEqual(['bomb']);
  expect(free.allowed).toContain(Intent.playLoot);
  // A ↷ costs deactivating its card (R-ABIL-10): Isaac is spent now.
  expect(await page.evaluate(() => {
    interface S {
      game: { view: { players: { id: number; character: { charged?: boolean } }[] } };
      lobby: { seat: number | null };
    }
    const s = (window as unknown as { fourSouls: { store: { getState: () => S } } }).fourSouls.store.getState();
    return s.game.view.players.find((p) => p.id === (s.lobby.seat ?? 0))?.character.charged ?? true;
  })).toBe(false);
  await shot(page, 'tutorial-bean');
  await card('butter_bean').click();
  const bomb = page.locator('.stack-row.hl-aim');
  await expect(bomb).toHaveCount(1);
  await bomb.hover();
  await shot(page, 'tutorial-bean-aim');
  await bomb.click();
  await page.mouse.move(1, 1);

  // Script 30: Butter Bean! cancels Bomb! (card text), so its 1 damage
  // never comes: Isaac keeps Breakfast's 3 HP (30.6).
  // As tap-resolve: the server passes for Isaac, Judas passes; the step
  // holds until Next once Butter Bean! and Bomb! are gone (30.9).
  await atStep(page, 'cancel', 41, tr('tutorial.controls.cancel', { pass: tr('stack.pass'), next: tr('tutorial.next') }), 30_000);
  await shot(page, 'tutorial-cancel');
  await holdsForNext(page, 'cancel', (s) => !s.stack.some((it) => it.card === 'bomb' || it.card === 'butter_bean'));
  await next(page);
  await atStep(page, 'cancelled', 42, tr('tutorial.controls.cancelled'), 30_000);
  expect((await player(page)).hp).toBe(3);
  await shot(page, 'tutorial-cancelled');
  await next(page);

  // Script 32: the last step; Finish leaves for the menu, and the
  // tutorial server stops (30.4).
  await atStep(page, 'done', total, tr('tutorial.controls.done', { finish: tr('tutorial.finish'), play: tr('menu.play'), learn: tr('menu.learn') }));
  await expect(bar(page).getByRole('button', { name: tr('tutorial.skip') })).toHaveCount(0);
  await expect(bar(page).getByRole('button', { name: tr('tutorial.exit') })).toBeVisible();
  await shot(page, 'tutorial-done');
  await bubble(page).getByRole('button', { name: tr('tutorial.finish') }).click();
  await expect(page.getByRole('button', { name: tr('menu.play'), exact: true })).toBeVisible();
  await expect(bubble(page)).toBeHidden();
  await expect.poll(() => tutorialServer(page)).toBe(false);
  expect(await connected(page)).toBe(false);
});
