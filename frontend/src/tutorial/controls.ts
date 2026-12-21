// The controls tutorial's steps (ADR 043, "Script (30.1)" in
// docs/roadmap/30-controls-tutorial.md). 30.5: the table tour and the
// start of the game, Script steps 1 – 13; the turn comes in 30.6 – 30.7,
// before the last step. Texts name the table action, then the control;
// a control's name comes from its own key, so it reads as on screen.
import { t } from '../i18n';
import { turnAtLeast, turnFree } from './checks';
import type { Step } from './guide';

const pass = () => t('stack.pass');

export const controlsSteps: readonly Step[] = [
  // Script 1: what the tutorial is; Skip and Exit.
  { id: 'welcome', text: () => t('tutorial.controls.welcome', { skip: t('tutorial.skip'), exit: t('tutorial.exit') }) },
  // Script 2: the table at a glance.
  { id: 'table', text: () => t('tutorial.controls.table'), target: 'board', also: ['opponent'] },
  // Script 3: the app dealt the characters and starting items.
  { id: 'deal', text: () => t('tutorial.controls.deal'), target: 'character', also: ['items'] },
  // Script 4: the first-player roll; Judas throws by himself. His die
  // shows on the same place; the stack panel lists both rolls.
  {
    id: 'throw',
    text: () => t('tutorial.controls.throw', { throw: t('throw.button') }),
    target: 'throw',
    also: ['stack'],
    keys: [' '],
    done: turnAtLeast(1),
  },
  // Script 5: the turn start. The start and loot steps each wait for a
  // Pass (30.5: the engine asks the active player first), so the step
  // ends in the open action phase.
  {
    id: 'turn-start',
    text: () => t('tutorial.controls.turn_start', { pass: pass() }),
    target: 'pass',
    also: ['stack', 'turn'],
    keys: [' '],
    done: turnFree,
  },
  // Script 6 – 9: HP and ATK, ¢, souls, hand and items.
  { id: 'stats', text: () => t('tutorial.controls.stats'), target: 'character' },
  { id: 'coins', text: () => t('tutorial.controls.coins'), target: 'coins' },
  { id: 'souls', text: () => t('tutorial.controls.souls'), target: 'souls' },
  { id: 'hand', text: () => t('tutorial.controls.hand'), target: 'hand' },
  { id: 'items', text: () => t('tutorial.controls.items'), target: 'items' },
  // Script 10: what is left this turn.
  {
    id: 'left',
    text: () => t('tutorial.controls.left', { buy: t('turn.buy'), attack: t('turn.attack') }),
    target: 'turn-actions',
    also: ['loot-left'],
  },
  // Script 11: Judas's area.
  { id: 'opponent', text: () => t('tutorial.controls.opponent'), target: 'opponent' },
  // Script 12: shop, monsters, decks and discards.
  { id: 'board', text: () => t('tutorial.controls.board'), target: 'shop', also: ['monsters', 'decks'] },
  // Script 13: stack panel, history strip, game menu.
  {
    id: 'stack',
    text: () => t('tutorial.controls.stack', { stack: t('stack.title'), waiting: t('stack.waiting_label') }),
    target: 'stack',
  },
  { id: 'history', text: () => t('tutorial.controls.history'), target: 'history' },
  { id: 'menu', text: () => t('tutorial.controls.menu', { menu: t('game_menu.button') }), target: 'game-menu' },
  // Script 32: the last step; Skip tutorial comes here too.
  { id: 'done', text: () => t('tutorial.controls.done', { play: t('menu.play'), learn: t('menu.learn') }) },
];
