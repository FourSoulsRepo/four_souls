// Windows and keys (37.4, FR-18, FR-21, FR-22, FR-25, FR-53): an open
// window owns the keyboard. Which windows block the table:
// "Windows and the keyboard" in docs/wiki/Layers.md. The hotkeys are F-15's.
import type { Browser, Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { startGame } from './game';
import { tr } from './locale';
import { play } from './menu';
import { appURL } from './server';
import { shot } from './shot';
import { Ask, endTurnButton, endTurnQuestion, Intent, Purpose } from './turn';

const fast = () => `${appURL()}&anim=off`;

test.setTimeout(120_000);

interface CardView {
  id: number;
  card: string;
  abilities?: string[];
}
interface Player {
  character: CardView;
  hand?: CardView[];
  in_play?: CardView[];
}
interface Game {
  step: number;
  view: Record<string, unknown> & { players: Player[]; turn: { active: number } };
  allowed: object[];
  [key: string]: unknown;
}
interface State {
  game: Game;
  lobby: { table: { you: number } };
  act: (intent: { kind: number }) => void;
  select: (id: number) => void;
  setHand: (id: number | null) => void;
  askClose: () => void;
  startGuide: (steps: unknown[]) => void;
  guideCheck: () => void;
}
interface W {
  fourSouls: { store: { getState: () => State; setState: (s: object) => void } };
  acts: number[];
  base: Game;
}

// host starts a game and gives the host's page: its menu has every entry.
async function host(browser: Browser, names: string[]): Promise<Page> {
  const [page] = await startGame(browser, names, { url: fast() });
  if (!page) {
    throw new Error('no pages');
  }
  return page;
}

// Change is what a window needs in the update, by name: the page builds
// it there, as it needs the player's own seat and cards.
type Change = 'choice' | 'discard' | 'order' | 'mode' | 'menu' | 'abilities' | 'give' | 'pause' | 'over' | 'vote' | '';

// live gives the page a turn in which every table hotkey has something
// to do (pass, attack, buy, end turn), with change on top. It closes
// what was open, and records the intents the page sends instead of
// sending them.
async function live(page: Page, change: Change = '', state: object = {}): Promise<void> {
  await page.evaluate(
    ({ change, state, Intent, Ask, Purpose }) => {
      const w = window as unknown as W;
      const { store } = w.fourSouls;
      const s = store.getState();
      w.base ??= structuredClone(s.game);
      w.acts = [];
      const you = s.lobby.table.you;
      const game = structuredClone(w.base);
      game.step = s.game.step + 1;
      game.events = [];
      const own = (kind: number, more: object = {}) => ({ player: you, kind, ...more });
      game.allowed = [own(Intent.pass), own(Intent.endTurn), own(Intent.attack), own(Intent.purchase)];
      game.view.waiting = { kind: Ask.priority, player: you };
      game.view.turn.active = you;
      const me = game.view.players[you];
      if (!me) {
        throw new Error('no own seat');
      }
      const hand = me.hand ?? [];
      switch (change) {
        case 'choice':
          game.view.waiting = { kind: Ask.choose, player: you, purpose: Purpose.answer, text: { key: 'card.sack_of_pennies.recharge_sack_of_pennies' }, options: [{ key: 'ask.yes' }, { key: 'ask.no' }] };
          game.allowed.push(own(Intent.choose, { choice: 0 }), own(Intent.choose, { choice: 1 }));
          break;
        case 'discard':
          game.view.waiting = { kind: Ask.discard, player: you, count: 1 };
          game.allowed.push(own(Intent.discard, { objects: hand.map((c) => c.id) }));
          break;
        case 'order':
          game.view.waiting = { kind: Ask.order, player: you };
          game.view.ordering = [{ id: 901, card: 'a_penny' }, { id: 902, card: 'bomb' }];
          game.allowed.push(own(Intent.order, { objects: [901, 902] }));
          break;
        case 'mode':
          game.view.waiting = { kind: Ask.choose, player: you, purpose: Purpose.mode, text: { key: 'ask.mode' }, options: [{ key: 'ask.yes' }, { key: 'ask.no' }] };
          game.view.subject = { id: 903, card: 'bomb' };
          game.view.modes = [{ text: 'Mode one', option: 0 }, { text: 'Mode two', option: 1 }];
          game.allowed.push(own(Intent.choose, { choice: 0 }), own(Intent.choose, { choice: 1 }));
          break;
        case 'menu':
        case 'abilities':
          me.in_play = [...(me.in_play ?? []), { id: 9001, card: 'the_bone', abilities: ['Remove 1 counter from this: Add +1 to a dice roll.', 'Remove 2 counters from this: Deal 1 damage to a monster or player.'] }];
          game.allowed.push(own(Intent.activate, { objects: [9001], choice: 0 }));
          if (change === 'abilities') {
            game.allowed.push(own(Intent.activate, { objects: [9001], choice: 1 }));
          }
          break;
        case 'give':
          game.allowed.push(own(Intent.give, { choice: 1 - you, amount: 3 }));
          break;
        case 'pause':
          game.pause = { away: [1 - you], votes: [] };
          break;
        case 'over':
          game.view.over = true;
          game.view.winners = [you];
          break;
        case 'vote':
          game.rollback_mode = 'soft';
          game.rollback_vote = { step: 1, seat: 1 - you, author: 1 - you, undo: 1, voters: [you], votes: [], need: 1 };
          break;
        case '':
          break;
      }
      // A lost connection for a moment closes the game menu.
      store.setState({ connected: false });
      store.setState({ looking: [], selected: null, notice: null, closeAsk: false, sent: null, act: (i: { kind: number }) => void w.acts.push(i.kind) });
      return new Promise<void>((done) => {
        requestAnimationFrame(() => {
          store.setState({ connected: true, game, ...state });
          requestAnimationFrame(() => {
            done();
          });
        });
      });
    },
    { change, state, Intent, Ask, Purpose },
  );
}

const acts = (page: Page) => page.evaluate(() => (window as unknown as W).acts);

// inside: the focused element is l or in it.
const inside = (l: Locator) => l.evaluate((el) => el.contains(document.activeElement));

interface Case {
  name: string;
  change?: Change;
  state?: object;
  open?: (page: Page) => Promise<void>;
  dialog: (page: Page) => Locator;
}

const named = (key: Parameters<typeof tr>[0], values?: Record<string, string | number>) => (page: Page) => page.getByRole('dialog', { name: tr(key, values), exact: true });

async function openMenu(page: Page, item?: Parameters<typeof tr>[0]): Promise<void> {
  await page.getByRole('button', { name: tr('game_menu.button') }).click();
  if (item) {
    await page.getByRole('button', { name: tr(item) }).click();
  }
}

const bone = async (page: Page) => {
  await page.evaluate(() => {
    (window as unknown as W).fourSouls.store.getState().select(9001);
  });
};

// Every window that blocks the table (Layers.md).
const windows: Case[] = [
  { name: 'close question', state: { closeAsk: true }, dialog: named('app.close_ask.title') },
  { name: 'game menu', open: (p) => openMenu(p), dialog: named('game_menu.label') },
  { name: 'game settings', open: (p) => openMenu(p, 'game_menu.settings'), dialog: named('settings.title') },
  { name: 'end game question', open: (p) => openMenu(p, 'game_menu.end'), dialog: named('game_menu.label') },
  { name: 'connection lost', state: { connected: false }, dialog: named('lost.title') },
  { name: 'server notice', state: { notice: { kind: 'game_gone' } }, dialog: (p) => p.getByRole('dialog') },
  { name: 'pause', change: 'pause', dialog: named('pause.label') },
  { name: 'game over', change: 'over', dialog: named('over.title') },
  { name: 'action menu', change: 'menu', open: bone, dialog: (p) => p.getByRole('menu') },
  { name: 'ability dialog', change: 'abilities', open: bone, dialog: (p) => p.getByRole('dialog') },
  {
    name: 'give',
    change: 'give',
    open: async (p) => {
      await p.getByRole('button', { name: tr('give.button') }).click();
    },
    dialog: named('give.title'),
  },
  { name: 'look', state: { looking: [{ id: 904, card: 'bomb' }] }, dialog: named('look.title') },
  { name: 'choice', change: 'choice', dialog: (p) => p.getByRole('dialog') },
  { name: 'discard', change: 'discard', dialog: named('discard.label') },
  { name: 'order', change: 'order', dialog: (p) => p.getByRole('dialog') },
  { name: 'mode', change: 'mode', dialog: (p) => p.getByRole('dialog') },
];

async function show(page: Page, c: Case): Promise<Locator> {
  await live(page, c.change, c.state);
  await c.open?.(page);
  const dialog = c.dialog(page);
  await expect(dialog, c.name).toBeVisible();
  return dialog;
}

test('no table hotkey works under an open window (FR-18)', async ({ browser }) => {
  const page = await host(browser, ['Kaa', 'Kbb']);

  // With no window, each key acts (F-15); End turn asks first (V-46).
  await live(page);
  for (const key of [' ', 'a', 'b', 'e']) {
    await page.keyboard.press(key);
  }
  expect(await acts(page)).toEqual([Intent.pass, Intent.attack, Intent.purchase]);
  await expect(endTurnQuestion(page)).toBeVisible();

  for (const c of windows) {
    await test.step(c.name, async () => {
      const dialog = await show(page, c);
      await shot(page, `window-${c.name.replaceAll(' ', '-')}`);
      for (const at of ['as it opens', 'with the focus lost']) {
        for (const key of [' ', 'a', 'b', 'e']) {
          await page.keyboard.press(key);
        }
        expect.soft(await acts(page), `${c.name}, ${at}: sent`).toEqual([]);
        await expect.soft(endTurnQuestion(page), `${c.name}, ${at}: End turn asks`).toHaveCount(0);
        await expect.soft(dialog, `${c.name}, ${at}: still open`).toBeVisible();
        await page.evaluate(() => {
          (document.activeElement as HTMLElement | null)?.blur();
        });
      }
    });
  }
});

test('a window takes the focus, keeps Tab inside, and says it is modal (FR-21, FR-53)', async ({ browser }) => {
  const page = await host(browser, ['Kcc', 'Kdd']);
  for (const c of windows) {
    await test.step(c.name, async () => {
      const dialog = await show(page, c);
      expect.soft(await inside(dialog), `${c.name}: focus as it opens`).toBe(true);
      if (c.name !== 'action menu') {
        await expect.soft(dialog, c.name).toHaveAttribute('aria-modal', 'true');
      }
      for (const key of ['Tab', 'Shift+Tab']) {
        for (let i = 0; i < 12; i++) {
          await page.keyboard.press(key);
          if (!(await inside(dialog))) {
            expect.soft(`${key} ${String(i + 1)}`, `${c.name}: the focus left`).toBe('');
            break;
          }
        }
      }
      // Tab reaches a button, in WebKit too.
      expect.soft(await page.evaluate(() => document.activeElement?.matches('button, input, select')), `${c.name}: Tab finds a control`).toBe(true);
    });
  }
});

test('the focus goes back where it was when a window closes (FR-53)', async ({ browser }) => {
  const page = await host(browser, ['Kee', 'Kff']);
  await live(page, 'give');
  const give = page.getByRole('button', { name: tr('give.button') });
  await give.focus();
  await page.keyboard.press('Enter');
  await expect(named('give.title')(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(give).toBeFocused();

  const menu = page.getByRole('button', { name: tr('game_menu.button') });
  await menu.focus();
  await page.keyboard.press('Enter');
  await expect(named('game_menu.label')(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
});

test('Esc belongs to the top window only, wherever the focus is', async ({ browser }) => {
  const page = await host(browser, ['Kgg', 'Khh']);
  await live(page, 'menu');
  await bone(page);
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await page.evaluate(() => {
    (window as unknown as W).fourSouls.store.setState({ notice: { kind: 'game_gone' } });
  });
  const notice = page.getByRole('dialog');
  await expect(notice).toBeVisible();
  await notice.getByRole('heading').click();
  await page.keyboard.press('Escape');
  await expect(notice).toHaveCount(0);
  await expect(menu).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  expect(await acts(page)).toEqual([]);

  // Esc stays the app in the close question, over the game menu.
  await openMenu(page);
  await page.evaluate(() => {
    (window as unknown as W).fourSouls.store.getState().askClose();
  });
  await expect(named('app.close_ask.title')(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(named('app.close_ask.title')(page)).toHaveCount(0);
  await expect(named('game_menu.label')(page)).toBeVisible();
});

test('Esc on a menu screen under a notice closes the notice, not the screen', async ({ page }) => {
  await page.goto('/?fake&nosplash');
  await page.getByRole('button', { name: tr('menu.settings') }).click();
  const heading = page.getByRole('heading', { name: tr('settings.title') });
  await expect(heading).toBeVisible();
  await page.evaluate(() => {
    (window as unknown as W).fourSouls.store.setState({ notice: { kind: 'game_gone' } });
  });
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(heading).toBeVisible();
});

test('the End turn question answers E and Esc after a click on its text (FR-22)', async ({ browser }) => {
  const page = await host(browser, ['Kii', 'Kjj']);
  await live(page);
  const question = endTurnQuestion(page);
  await endTurnButton(page).click();
  await shot(page, 'window-end-turn-question');
  await question.getByRole('heading').click();
  for (const key of [' ', 'a', 'b']) {
    await page.keyboard.press(key);
  }
  expect(await acts(page)).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(question).toHaveCount(0);
  await endTurnButton(page).click();
  await question.getByRole('heading').click();
  // E confirms (V-46).
  await page.keyboard.press('e');
  await expect(question).toHaveCount(0);
  expect(await acts(page)).toEqual([Intent.endTurn]);
});

test('"View board" and the rollback vote leave the table its keys', async ({ browser }) => {
  const page = await host(browser, ['Kkk', 'Kll']);
  // F-20: behind "View board" the table answers as before.
  for (const change of ['choice', 'mode'] as const) {
    await live(page, change);
    await page.getByRole('button', { name: tr('choice.view_board') }).click();
    await expect(page.getByRole('group', { name: tr('choice.viewing') })).toBeVisible();
    await page.keyboard.press('a');
    expect(await acts(page), change).toEqual([Intent.attack]);
  }
  // A vote holds the game (ADR 020, item 5.8), so nothing is sent; but
  // it takes no focus, and Esc still puts a held hand card back.
  await live(page, 'vote');
  const vote = named('rollback.label')(page);
  await expect(vote).toBeVisible();
  await shot(page, 'window-rollback-vote');
  expect(await inside(vote)).toBe(false);
  await expect(vote).not.toHaveAttribute('aria-modal', 'true');
  for (const key of [' ', 'a', 'b', 'e']) {
    await page.keyboard.press(key);
  }
  expect(await acts(page)).toEqual([]);
});

test('Enter presses Next in the tutorial, also in a text step after an action (FR-25)', async ({ browser }) => {
  const page = await host(browser, ['Kmm', 'Knn']);
  await live(page);
  await page.evaluate(() => {
    const { store } = (window as unknown as W).fourSouls;
    store.getState().startGuide([
      { id: 'one', text: () => 'one', target: 'coins' },
      { id: 'wait', text: () => 'wait', target: 'coins', hold: true, done: () => (window as unknown as { ready?: boolean }).ready === true },
      { id: 'two', text: () => 'two', target: 'coins' },
      { id: 'act', text: () => 'act', target: 'end-turn', keys: ['e'], done: () => false },
      { id: 'end', text: () => 'end' },
    ]);
  });
  const at = (id: string) => expect(page.locator('.tutorial')).toHaveAttribute('data-step', id);
  await at('one');
  await page.keyboard.press('Enter');
  await at('wait');
  // A hold step's Next is off until the app is done.
  await page.keyboard.press('Enter');
  await at('wait');
  await page.evaluate(() => {
    (window as unknown as { ready?: boolean }).ready = true;
    (window as unknown as W).fourSouls.store.getState().guideCheck();
  });
  await expect(page.getByRole('button', { name: tr('tutorial.next') })).toBeEnabled();
  await page.keyboard.press('Enter');
  await at('two');
  await page.keyboard.press('Enter');
  await at('act');
  // An action step has no Next.
  await page.keyboard.press('Enter');
  await at('act');
  // The question it opens owns the keys; E and Enter there are its own.
  await page.keyboard.press('e');
  await expect(endTurnQuestion(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(endTurnQuestion(page)).toHaveCount(0);
  await at('act');
  expect(await acts(page)).toEqual([]);
});

test('the first step of the real tutorial moves on by Enter (FR-25)', async ({ page }) => {
  await page.goto(fast());
  await play(page);
  await page.getByRole('button', { name: tr('menu.learn'), exact: true }).click();
  await page.getByRole('button', { name: tr('learn.start_label', { name: tr('learn.controls') }) }).click();
  await expect(page.locator('.tutorial')).toHaveAttribute('data-step', 'welcome');
  await page.keyboard.press('Enter');
  await expect(page.locator('.tutorial')).not.toHaveAttribute('data-step', 'welcome');
});
