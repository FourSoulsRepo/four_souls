// The controls tutorial's steps (ADR 043, "Script (30.1)" in
// docs/roadmap/30-controls-tutorial.md). 30.5: the table tour and the
// start of the game, Script steps 1 – 13; 30.6: the player's turn,
// Script 14 – 23; 30.7: the end of the turn and an answer on Judas's
// turn, Script 24 – 32. Texts name the table action, then the control;
// a control's name comes from its own key, so it reads as on screen.
import { IntentKind, PromptKind, Purpose } from '../actions';
import { t } from '../i18n';
import { all, asked, attackRoll, centsAtLeast, damaged, may, onStack, owns, soulsAtLeast, stackHolds, toldWhy, turnAtLeast, turnFree, zoomSeen } from './checks';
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
    // No flash of the bubble between the two dice (owner, 30.9).
    hideAfterRoll: true,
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
  // Script 10: what is left this turn. The ring goes around the "Loot
  // N" badge too: as an also id it had a hole but no ring (30.9).
  {
    id: 'left',
    text: () => t('tutorial.controls.left', { buy: t('turn.buy'), attack: t('turn.attack') }),
    target: 'turn-actions',
    ring: ['loot-left'],
  },
  // Script 11: Judas's area.
  { id: 'opponent', text: () => t('tutorial.controls.opponent'), target: 'opponent' },
  // Script 12: monsters, shop, decks and discards. One step each, so
  // the ring and the text name the same place (30.9).
  { id: 'monsters', text: () => t('tutorial.controls.monsters'), target: 'monsters' },
  { id: 'shop', text: () => t('tutorial.controls.shop'), target: 'shop' },
  { id: 'decks', text: () => t('tutorial.controls.decks'), target: 'decks' },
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
  // Script 24: End turn (E). While plays are left (Isaac's ↷, The D6)
  // the app asks first; its window takes its own clicks. The declared
  // end and the end step may ask for a Pass (30.3). Judas's turn 2 ends it.
  {
    id: 'end-turn',
    text: () => t('tutorial.controls.end_turn', { end: t('turn.end'), pass: pass() }),
    target: 'end-turn',
    also: ['pass'],
    keys: ['e', ' '],
    done: turnAtLeast(2),
  },
  // Script 25 – 26: Judas's turn start, done by the app; it asks Isaac
  // for Passes on the way (as 30.5), so this is an action step. It ends
  // when Bomb! (Script 4) waits on the stack for Isaac's answer.
  {
    id: 'their-turn',
    text: () => t('tutorial.controls.their_turn', { pass: pass() }),
    target: 'turn',
    also: ['pass', 'stack'],
    keys: [' '],
    done: all(onStack('bomb'), asked(PromptKind.priority)),
  },
  { id: 'bomb', text: () => t('tutorial.controls.bomb', { waiting: t('stack.waiting_label') }), target: 'stack', also: ['played'] },
  // Script 31, moved here: Wait for my turn shows only on another's
  // turn before it ends (waitTurn, N-16). After Bomb! is cancelled
  // Judas ends his turn at once, and the button is gone.
  {
    id: 'pass-wait',
    text: () => t('tutorial.controls.pass_wait', { pass: pass(), wait: t('actions.wait') }),
    target: 'wait-turn',
    also: ['pass'],
  },
  // Script 27: no loot play on Judas's turn (R-TURN-05); Isaac's ↷
  // "Play an additional loot card this turn" (card text) gives one.
  { id: 'no-loot', text: () => t('tutorial.controls.no_loot'), target: 'character', also: ['card-butter_bean'] },
  // Script 28: click Isaac, then Use in his action menu; his ↷ goes on
  // the stack. The menu is cut out once it opens. No Pass yet: it would
  // let Bomb! resolve.
  {
    id: 'tap',
    text: () => t('tutorial.controls.tap', { use: t('actions.use') }),
    target: 'character',
    also: ['action-menu'],
    done: onStack('isaac'),
  },
  // It resolves: Bomb! alone on the stack again, and a loot play is
  // allowed now. Isaac can do nothing else while his ↷ waits, so the
  // server passes for him (N-05); Judas passes. The step holds: its Next
  // works once that is done (30.9).
  {
    id: 'tap-resolve',
    text: () => t('tutorial.controls.tap_resolve', { pass: pass(), next: t('tutorial.next') }),
    target: 'stack',
    also: ['character'],
    hold: true,
    done: all(stackHolds(1), onStack('bomb'), may(IntentKind.playLoot)),
  },
  // Script 29: play Butter Bean!, aim at Bomb! on the stack. Pass on
  // the lit stack panel stays dimmed: it would let Bomb! resolve.
  {
    id: 'bean',
    text: () => t('tutorial.controls.bean'),
    target: 'card-butter_bean',
    also: ['stack'],
    block: ['pass'],
    done: onStack('butter_bean'),
  },
  // Script 30: Butter Bean! resolves and cancels Bomb! (card text):
  // neither is on the stack any more. As tap-resolve, the server passes
  // for Isaac (N-05) and Judas passes: the step holds (30.9).
  {
    id: 'cancel',
    text: () => t('tutorial.controls.cancel', { pass: pass(), next: t('tutorial.next') }),
    target: 'stack',
    hold: true,
    done: (s) => !onStack('bomb')(s) && !onStack('butter_bean')(s),
  },
  // Bomb! did nothing: Isaac's HP stays at Breakfast's 3.
  { id: 'cancelled', text: () => t('tutorial.controls.cancelled'), target: 'character', also: ['history'] },
  // Script 32: the last step; Skip tutorial comes here too.
  {
    id: 'done',
    text: () => t('tutorial.controls.done', { finish: t('tutorial.finish'), play: t('menu.play'), learn: t('menu.learn') }),
  },
];
