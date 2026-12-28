// A turn on the page with one window open, for every window that blocks
// the table (Layers.md): windows.spec.ts checks its keys, buttons.spec.ts
// its buttons.
import type { Browser, Locator, Page } from '@playwright/test';
import type { Intent as SentIntent, Update } from '../../frontend/src/protocol';
import { expect } from './fixtures';
import { startGame } from './game';
import { tr } from './locale';
import { appURL } from './server';
import { Ask, Intent, Purpose } from './turn';

export const fast = () => `${appURL()}&anim=off`;

interface W {
  acts: number[];
  base: Update;
}

// host starts a game and gives the host's page: its menu has every entry.
export async function host(browser: Browser, names: string[]): Promise<Page> {
  const [page] = await startGame(browser, names, { url: fast() });
  if (!page) {
    throw new Error('no pages');
  }
  return page;
}

// Change is what a window needs in the update, by name: the page builds
// it there, as it needs the player's own seat and cards.
export type Change = 'choice' | 'discard' | 'order' | 'mode' | 'menu' | 'abilities' | 'give' | 'pause' | 'over' | 'vote' | '';

// live gives the page a turn in which every table hotkey has something
// to do (pass, attack, buy, end turn), with change on top. It closes
// what was open, and records the intents the page sends instead of
// sending them.
export async function live(page: Page, change: Change = '', state: object = {}): Promise<void> {
  await page.evaluate(
    ({ change, state, Intent, Ask, Purpose }) => {
      const w = window as unknown as Window & W;
      const { store } = w.fourSouls;
      const s = window.fourSouls.atTable();
      w.base ??= structuredClone(s.game);
      w.acts = [];
      const you = s.lobby.table.you;
      const game = structuredClone(w.base);
      game.step = s.game.step + 1;
      game.events = [];
      const own = (kind: number, more: Partial<SentIntent> = {}): SentIntent => ({ player: you, kind, ...more });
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
          game.view.ordering = [{ id: 901, card: 'a_penny', charged: false }, { id: 902, card: 'bomb', charged: false }];
          game.allowed.push(own(Intent.order, { objects: [901, 902] }));
          break;
        case 'mode':
          game.view.waiting = { kind: Ask.choose, player: you, purpose: Purpose.mode, text: { key: 'ask.mode' }, options: [{ key: 'ask.yes' }, { key: 'ask.no' }] };
          game.view.subject = { id: 903, card: 'bomb', charged: false };
          game.view.modes = [{ text: 'Mode one', option: 0 }, { text: 'Mode two', option: 1 }];
          game.allowed.push(own(Intent.choose, { choice: 0 }), own(Intent.choose, { choice: 1 }));
          break;
        case 'menu':
        case 'abilities':
          me.in_play = [...(me.in_play ?? []), { id: 9001, card: 'the_bone', charged: false, abilities: ['Remove 1 counter from this: Add +1 to a dice roll.', 'Remove 2 counters from this: Deal 1 damage to a monster or player.'] }];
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
      store.setState({ looking: [], selected: null, notice: null, closeAsk: false, sent: null, act: (i) => void w.acts.push(i.kind) });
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

export const acts = (page: Page) => page.evaluate(() => (window as unknown as W).acts);

// inside: the focused element is l or in it.
export const inside = (l: Locator) => l.evaluate((el) => el.contains(document.activeElement));

export interface Case {
  name: string;
  change?: Change;
  state?: object;
  open?: (page: Page) => Promise<void>;
  dialog: (page: Page) => Locator;
}

export const named = (key: Parameters<typeof tr>[0], values?: Record<string, string | number>) => (page: Page) => page.getByRole('dialog', { name: tr(key, values), exact: true });

export async function openMenu(page: Page, item?: Parameters<typeof tr>[0]): Promise<void> {
  await page.getByRole('button', { name: tr('game_menu.button') }).click();
  if (item) {
    await page.getByRole('button', { name: tr(item) }).click();
  }
}

export const bone = async (page: Page) => {
  await page.evaluate(() => {
    window.fourSouls.store.getState().select(9001);
  });
};

// Every window that blocks the table (Layers.md).
export const windows: Case[] = [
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

export async function show(page: Page, c: Case): Promise<Locator> {
  await live(page, c.change, c.state);
  await c.open?.(page);
  const dialog = c.dialog(page);
  await expect(dialog, c.name).toBeVisible();
  return dialog;
}
