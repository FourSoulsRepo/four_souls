// The controls tutorial's steps (ADR 043, "Script (30.1)" in
// docs/roadmap/30-controls-tutorial.md). 30.5: the table tour and the
// start of the game, Script steps 1 – 13; 30.6: the player's turn,
// Script 14 – 23; the end of the turn and Judas's comes in 30.7, before
// the last step. Texts name the table action, then the control;
// a control's name comes from its own key, so it reads as on screen.
import { PromptKind, Purpose } from '../actions';
import { t } from '../i18n';
import { all, asked, attackRoll, centsAtLeast, damaged, onStack, owns, soulsAtLeast, stackHolds, toldWhy, turnAtLeast, turnFree, zoomSeen } from './checks';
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
  // Script 14 (moved from 30.5): hover Little Horn for the card zoom.
  // A hover step ends when the zoom closes again: the next step's dim
  // would close it at once (30.6).
  { id: 'zoom', text: () => t('tutorial.controls.zoom'), target: 'card-little_horn', done: zoomSeen('little_horn') },
  // Script 15: play A Dime!! by click or drag. The board is cut out:
  // a held card is played anywhere on it (30.3 owner review).
  // The board is the drop area; End turn and Pass on it stay dimmed
  // (owner, 2026-12-22).
  {
    id: 'play',
    text: () => t('tutorial.controls.play'),
    target: 'card-a_dime',
    also: ['board'],
    block: ['end-turn', 'pass'],
    done: onStack('a_dime'),
  },
  // Script 16: Pass; Judas passes; A Dime!! gives 10¢: 3 + 10 = 13
  // (card text). The step ends back in the open action phase.
  {
    id: 'resolve',
    text: () => t('tutorial.controls.resolve', { pass: pass(), waiting: t('stack.waiting_label') }),
    target: 'pass',
    also: ['stack', 'coins'],
    keys: [' '],
    done: all(stackHolds(0), turnFree, centsAtLeast(13)),
  },
  // Script 17: 2 Cents! is refused (one loot play a turn, R-TURN-05).
  // A click asks why (15.29); the reason is a refuse.* line. The step
  // is an action: only a click shows the reason; the next one reads it.
  // It ends once the card's zoom closes: the zoom would cover the next
  // step's bubble (owner, 2026-12-22).
  {
    id: 'refused',
    text: () => t('tutorial.controls.refused'),
    target: 'card-two_cents',
    done: all(toldWhy('two_cents'), (s) => s.zoom !== 'two_cents'),
  },
  { id: 'why', text: () => t('tutorial.controls.why', { reason: t('refuse.no_loot_plays') }), target: 'card-two_cents' },
  // Script 18: Buy, pick Breakfast. The engine opens a window to answer
  // the Buy before the pick (R-SHOP-02): a Pass comes between.
  {
    id: 'buy',
    text: () => t('tutorial.controls.buy', { buy: t('turn.buy'), pass: pass() }),
    target: 'buy',
    also: ['pass'],
    keys: ['b', ' '],
    done: asked(PromptKind.choose, Purpose.purchase),
  },
  { id: 'pick', text: () => t('tutorial.controls.pick'), target: 'card-breakfast', done: all(turnFree, owns('breakfast')) },
  // Breakfast costs 10¢: 13 - 10 = 3; "+1 HP" (card text): Isaac 2 + 1.
  { id: 'bought', text: () => t('tutorial.controls.bought'), target: 'items', also: ['coins', 'character'] },
  // Script 19: Attack, aim at Little Horn. As the Buy, priority passes
  // after the declaration, before the target (R-ATK-02).
  {
    id: 'attack',
    text: () => t('tutorial.controls.attack', { attack: t('turn.attack'), pass: pass() }),
    target: 'attack',
    also: ['pass'],
    keys: ['a', ' '],
    done: asked(PromptKind.choose, Purpose.attackTarget),
  },
  { id: 'aim', text: () => t('tutorial.controls.aim'), target: 'card-little_horn', done: attackRoll },
  // Script 20: Throw 6 (Script 3.2), Pass until the next attack roll;
  // a hit puts 1 damage on Little Horn (Isaac's 1 ATK). The roll and
  // its damage each wait for a Pass on the stack.
  {
    id: 'roll',
    text: () => t('tutorial.controls.roll', { throw: t('throw.button'), pass: pass() }),
    target: 'stack',
    also: ['throw', 'card-little_horn'],
    keys: [' '],
    done: all(attackRoll, damaged('little_horn', 1)),
  },
  // Script 21: Throw 6 again; Little Horn (2 HP) dies. Its death and
  // rewards wait for Passes too; the step ends in the open action phase.
  {
    id: 'kill',
    text: () => t('tutorial.controls.kill', { throw: t('throw.button'), pass: pass() }),
    target: 'stack',
    also: ['throw', 'card-little_horn'],
    keys: [' '],
    done: all(turnFree, soulsAtLeast(1)),
  },
  // Script 22: the soul, its 2 loot and the slot refill came by themselves.
  { id: 'soul', text: () => t('tutorial.controls.soul'), target: 'souls', also: ['hand', 'monsters'] },
  // Script 23: hover the filled crystal: Little Horn's soul card.
  { id: 'soul-zoom', text: () => t('tutorial.controls.soul_zoom'), target: 'souls', done: zoomSeen('little_horn') },
  // Script 32: the last step; Skip tutorial comes here too.
  { id: 'done', text: () => t('tutorial.controls.done', { play: t('menu.play'), learn: t('menu.learn') }) },
];
