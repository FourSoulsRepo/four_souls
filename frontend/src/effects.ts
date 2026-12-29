// Which effects an update's events play (7.6, V-08), before its view
// shows. An effect only changes what is drawn; the game state is the
// server's.
import { kindOf, pileOf, type CardInfo, type Kind } from './cards';
import { monsterRows } from './challenge';
import { firstPlayerText, tieText } from './dice';
import { drawPace } from './feel';
import { say, t } from './i18n';
import { Role, type GameEvent, type GameView, type Update } from './protocol';
import type { Sound } from './sounds';
import { playerOf } from './table';
import { deckZone, discardZone, handZone, keptZone, minionsZone, objectZone, playedZone, playerZone, presentZone, rowSlotZone, stackPanelZone, stackSourceZone } from './zones';

// An effect names the places it plays at by zone (data-zone on the
// table), most precise first; the first one on screen is used.
export type Effect =
  // fly: middle starts the card large in the middle, where the reveal
  // before it held it (15.73). leaves is the source of the stack item
  // the card leaves; it hides until the next view (19.41). lifts is the
  // table card it flies off; it hides until the next view (19.73).
  // sound plays as the card leaves (18.7).
  // start: a starting item, at the start-of-game screen's pace (20.22).
  // object: the card's object where it lands, so two copies, or one card
  // that moved, are two cards to the claims (19.191); the same on draw,
  // reveal and place.
  | { kind: 'fly'; from: string[]; to: string[]; card?: string; back: Kind; middle?: boolean; leaves?: number; lifts?: number; sound?: Sound; start?: boolean; object?: number }
  | { kind: 'popup'; at: string[]; text: string; tone: 'good' | 'bad' }
  // draw: a looted card (20.7). own: the viewer's, shown at the show
  // spot on its way to the hand; else back only, deck to hand, but a
  // card taken from the loot discard is public: face up. pace is
  // its time factor, by its place among the player's draws (drawPace).
  | { kind: 'draw'; from: string[]; to: string[]; card?: string; own: boolean; pace: number; object?: number }
  // dice: thrown for a fresh roll or a reroll (15.62); a changed roll
  // spins in with its old value, a shot comes from the card that
  // changes it, and it turns to the new one (15.76). dice: every die of
  // a roll of several dice, thrown together (19.39).
  | { kind: 'dice'; value: number; label: string; player: number; thrown?: boolean; old?: number; source?: string[]; dice?: number[] }
  // banner: long stays twice as long, for the start of the game (15.43).
  // won: the game's end; it always plays (20.12).
  | { kind: 'banner'; text: string; long?: boolean; won?: boolean }
  // turn: a new turn's banner (20.8). own: the viewer's turn; it plays
  // the turn-start sound. charges: the objects its recharge readies,
  // lit as the banner shows, before the view is drawn.
  | { kind: 'turn'; text: string; own: boolean; charges?: number[] }
  // reveal: the card grows out of its deck to the middle; it holds
  // there when the next effect moves it, else shrinks back (15.73).
  | { kind: 'reveal'; card: string; deck: string[]; hold?: boolean; object?: number }
  // played: another player's loot card rises from their hand, shows
  // large and goes on the stack (15.31, H-10, 15.74). It outlives its
  // effect: playback goes on 1 s after it shows (20.9, playedEnds).
  // object: the played card's object, so two copies are two cards (19.136).
  | { kind: 'played'; card: string; who: string; from: string[]; to: string[]; object?: number }
  // place: a card flies into a slot and stays there until the view is
  // shown, so later effects play over it (19.3).
  | { kind: 'place'; from: string[]; to: string[]; card: string; back: Kind; middle?: boolean; object?: number }
  // lunge: the attacker's card hits the target and returns (15.3, V-12).
  // lethal: the hit kills; the table shakes (20.3).
  | { kind: 'lunge'; from: string[]; to: string[]; amount: number; lethal?: boolean }
  // hits: other damage flies from its source and bursts on every
  // damaged card at once (15.37, T-15, T-24).
  | { kind: 'hits'; hits: Hit[] }
  // steal: cents leave the victim as a coin that flies to the thief
  // (15.75).
  | { kind: 'steal'; from: string[]; to: string[]; amount: number }
  // give: cents given, by a card or an accepted offer (ADR 041): coins
  // fly from the giver's coins to the receiver's.
  | { kind: 'give'; from: string[]; to: string[]; amount: number }
  // deaths: a big skull on each dying card before it leaves (T-26).
  // player: a player died among them; the table shakes (20.3). sound
  // plays with the skulls when a player died (18.8), only on the
  // update's first such effect (20.14).
  | { kind: 'deaths'; at: string[][]; player?: boolean; sound?: Sound }
  // leave: cards that leave the game fade where they lie (37.9), a
  // destroyed one no pile takes too, and stay gone until the view is drawn.
  | { kind: 'leave'; at: string[][] }
  // sound: a sound with no flight, held for a beat (18.14).
  | { kind: 'sound'; sound: Sound }
  // tuck: looked-at cards a choice left on a deck: each drops on top or
  // slides under it, face up when the viewer saw it, and a tag on the
  // deck says where (19.147). No cards: the chooser's window flew them
  // already (ChoiceBack); only the tag shows.
  | { kind: 'tuck'; deck: Kind; cards: { card?: string; bottom: boolean }[]; tag: string };

export interface Hit {
  from: string[];
  to: string[];
  amount: number;
  // lethal: the hit kills; the table shakes (20.3).
  lethal?: boolean;
}

const noPlayer = -1;

// Death is where a dead card died: its zone, and its object there. player
// is whose item it was: a view drawn since has its place no more (37.30).
export interface Death {
  zone: string;
  object: number;
  player?: number;
}

// objectOf is an effect's object field, when the event names one.
function objectOf(object: number | undefined): { object?: number } {
  return object === undefined ? {} : { object };
}

// seenBefore tells if the update on screen showed the card large
// already (19.4): the card a deck attack drew, waiting for its slot,
// or the same object revealed. A card that moved since, under a new
// object, or another copy is a new showing (19.191).
export function seenBefore(shown: Pick<Update, 'events' | 'view'> | null | undefined, card: string, object: number | undefined): boolean {
  if (!shown) {
    return false;
  }
  if (shown.view.revealed?.card === card) {
    return true;
  }
  return (shown.events ?? []).some((e) => e.kind === 'card_revealed' && e.card === card && (object === undefined || e.object === undefined || e.object === object));
}

// flyFrom flies a dead card from where it died, once (19.73).
function flyFrom(death: Death, to: string[], card: string | undefined, back: Kind, object?: number): Extract<Effect, { kind: 'fly' }> {
  const from = [death.zone, ...(death.player === undefined ? [] : playerZones(death.player))];
  return { kind: 'fly', from, to, card, back, lifts: death.object, ...objectOf(object) };
}

interface Context {
  card: (ref: string) => CardInfo | undefined;
  name: (player: number) => string;
  // character is a player's character object, if known.
  character: (player: number) => number | undefined;
  // slot is the zone of the slot an object is the top card of, if any.
  slot: (object: number) => string | undefined;
  // before is slot, in the view on screen before this update (19.73).
  before: (object: number) => string | undefined;
  // shopBefore is the shop slot a card tops in that view, if any (18.9).
  shopBefore: (card: string) => Death | undefined;
  // curseBefore is the monster or minion slot a curse tops in that view,
  // if any (37.22).
  curseBefore: (card: string) => Death | undefined;
  // bonusBefore is the bonus soul card on the board in that view, if any (18.13).
  bonusBefore: (card: string) => Death | undefined;
  // diedAt keeps where each dead card died, by its held object, across
  // updates: reward rolls may come before its discard or soul (19.73).
  diedAt: Map<number, Death>;
  // seen tells if the update before revealed the card (19.4); object
  // is the card's object now (seenBefore, 19.191).
  seen: (card: string, object: number | undefined) => boolean;
  // roll is the value of a roll on the stack shown now, if any (15.76).
  roll: (stack: number) => number | undefined;
  // hpAfter is a damaged target's HP in this update's view, if shown (20.3).
  hpAfter: (e: GameEvent) => number | undefined;
  // charged is a player's character and items charged in this update's
  // view (20.8).
  charged: (player: number) => number[];
  // you is the viewer's seat; -1 for none.
  you: number;
  // looking tells if the prompt shown now is the viewer's look at that
  // deck, in a window that flies its cards back (19.147).
  looking: (deck: Kind) => boolean;
}

function playerZones(p: number): string[] {
  return [playerZone(p)];
}

function handZones(p: number): string[] {
  return [handZone(p), playerZone(p)];
}

// targetZones: an object, else a player.
function targetZones(e: GameEvent): string[] {
  return e.object ? [objectZone(e.object), ...playerZones(e.player)] : playerZones(e.player);
}

// hitZones: the damaged object, else the player's character card.
function hitZones(e: GameEvent, ctx: Context): string[] {
  if (e.object) {
    return [objectZone(e.object)];
  }
  const c = ctx.character(e.player);
  return c === undefined ? playerZones(e.player) : [objectZone(c), ...playerZones(e.player)];
}

// damageFrom is where damage outside a fight flies from (15.37, 15.77):
// its source card, the large played card or its stack row, then the
// player who dealt it (by, plus 1): their character, else their area.
function damageFrom(e: GameEvent, ctx: Context): string[] {
  const out: string[] = [];
  if (e.source) {
    out.push(objectZone(e.source), playedZone(e.source), stackSourceZone(e.source));
  }
  if (e.by) {
    const p = e.by - 1;
    const c = ctx.character(p);
    if (c !== undefined) {
      out.push(objectZone(c));
    }
    out.push(...playerZones(p));
  }
  return out;
}

// kills tells if a damage event kills its target (20.3): the target
// has no HP left in the update's view, or dies in the same update.
function kills(e: GameEvent, events: GameEvent[], ctx: Context): boolean {
  if (ctx.hpAfter(e) === 0) {
    return true;
  }
  return events.some(
    (d) =>
      d.kind === 'died' &&
      ((e.object !== undefined && d.prev === e.object) || (e.player >= 0 && !d.prev && d.player === e.player && (!e.object || e.object === ctx.character(e.player)))),
  );
}

// hpOf is a damaged target's HP in a view: a player's, by the player or
// their character, else a monster's on top of its slot (20.3).
export function hpOf(view: GameView, e: GameEvent): number | undefined {
  const p = view.players.find((x) => (e.object ? x.character.id === e.object : x.id === e.player));
  if (p) {
    return p.hp;
  }
  return monsterRows(view).find((s) => e.object !== undefined && s.top?.id === e.object)?.top?.stats?.hp;
}

// chargedIn is a player's character and items charged in a view: what
// their turn's recharge readies (20.8).
export function chargedIn(view: GameView, player: number): number[] {
  const p = playerOf(view, player);
  if (!p) {
    return [];
  }
  return [p.character, ...(p.in_play ?? [])].filter((c) => (c.role === Role.character || c.role === Role.item) && c.charged).map((c) => c.id);
}

// shopSlot is the shop slot whose top card is card, and its object.
export function shopSlot(view: GameView, card: string): Death | undefined {
  const i = (view.shop ?? []).findIndex((s) => s.top?.card === card);
  const top = view.shop?.at(i)?.top;
  return i >= 0 && top ? { zone: rowSlotZone('shop', i), object: top.id } : undefined;
}

// curseSlot is the monster or minion slot whose top card is the curse,
// and its object.
export function curseSlot(view: GameView, card: string): Death | undefined {
  const top = monsterRows(view).find((s) => s.top?.card === card)?.top;
  const zone = top && slotZone(view, top.id);
  return zone ? { zone, object: top.id } : undefined;
}

// bonusSlot is the bonus soul card on the board for card, and its object.
export function bonusSlot(view: GameView, card: string): Death | undefined {
  const b = (view.bonus_souls ?? []).find((c) => c.card === card);
  return b ? { zone: objectZone(b.id), object: b.id } : undefined;
}

// slotZone is the zone of the monster, shop, room, final boss or minion
// slot whose top card is object, as the board names it.
export function slotZone(view: GameView, object: number): string | undefined {
  for (const [name, slots] of [
    ['monster', view.monsters],
    ['shop', view.shop],
    ['room', view.rooms],
    ['boss', view.bosses],
    ['minion', view.minions],
  ] as const) {
    const i = (slots ?? []).findIndex((s) => s.top?.id === object);
    if (i >= 0) {
      return rowSlotZone(name, i);
    }
  }
  return undefined;
}

// plays marks an event kind that plays an effect in effectKinds.
const plays = 'effect';

// effectKinds says what each engine event kind plays (FR-68): plays, an
// effect, or why none. An event of a kind that plays may still play none,
// e.g. a card that is in no deck. A kind missing here fails
// effects.test.ts, so no event goes unseen by accident.
export const effectKinds: Record<string, string> = {
  abilities_gained: 'The card stays where it is; the history tells it.',
  activated: 'Its item comes to the stack panel (`row-move`).',
  attack_declared: 'Its row comes to the stack panel (`row-move`).',
  attack_ended: 'The strikes and the deaths showed how it ended.',
  attack_roll_repeated: "A trigger cause; the trigger's own events play.",
  attack_start: "A trigger moment; the triggers' own events play.",
  attack_target: 'The stack panel names the target; the strike shows it.',
  boosted: 'The card shows its new numbers, or an icon (`source-icon`).',
  cancelled: 'Its row leaves the stack panel (`row-move`); its card has its own event.',
  card_revealed: plays,
  challenge_lost: plays,
  challenge_timer: 'The timer on the board shows it.',
  challenge_won: plays,
  character_dealt: plays,
  counters: 'The card shows its counters.',
  cursed: plays,
  damage_pending: 'A stack item; the damage plays when it lands.',
  damaged: plays,
  deactivated: 'The cards show it with the view.',
  death_pending: 'A stack item; the death plays when it resolves.',
  deck_bottom: plays,
  deck_order: 'Out of sight; the deck looks the same.',
  destroyed: plays,
  dice_rolled: plays,
  died: plays,
  discarded: plays,
  end_of_turn: 'A trigger window; nothing changes.',
  entered_play: 'The gain or the buy brings the card; a trinket pops in (`card-pop`).',
  expanded: 'The board shows the new slot with the view.',
  extra_turn: 'The turn has its banner when it starts.',
  first_player: plays,
  first_roll_tied: plays,
  fizzled: 'Its row leaves the stack panel (`row-move`).',
  flipped: 'The view turns the card (`card-flip`).',
  forgone: "The present's counters pop up (present_counters).",
  gained_cents: plays,
  gained_item: 'A trinket is the loot card just played: it pops in (`card-pop`, 18.9).',
  gained_soul: plays,
  gained_treasure: plays,
  game_started: 'The table opens.',
  game_won: plays,
  gave_card: 'Not yet: a card from hand to hand (owner, step 37, question 15).',
  gave_cents: plays,
  gift_declined: plays,
  gift_offered: 'The offer is a question to the receiver.',
  healed: plays,
  looked_at: 'The looker gets a window; the others a history row.',
  loot_done: 'Each looted card was drawn.',
  loot_played: plays,
  looted: plays,
  lost_cents: plays,
  minion_arrived: 'Its card_revealed brings the card.',
  moved_to_deck: 'Not yet: a card back into its deck (owner, step 37, question 15).',
  object_died: 'Its card flies when it is discarded, or gained as a soul.',
  paid: 'The counter counts down (`count-flip`).',
  passed_priority: 'A pass changes nothing on the table.',
  penalty_paid: 'Each loss has its own event.',
  phase: 'The turn badge shows the step.',
  player_counters: "The player's area shows them.",
  present_counters: plays,
  present_destroyed: plays,
  present_given: plays,
  presents_flipped: 'Each present given has its own flight.',
  prevented: plays,
  purchase_declared: 'Its row comes to the stack panel (`row-move`).',
  purchase_failed: 'Nothing moves; the history says why.',
  purchased: plays,
  random_pick: 'What the pick does has its own events.',
  recharged: "The turn's banner readies the cards; other cards show it with the view.",
  replaced: 'The results that replace the event have their own events.',
  rewards_changed: 'The card stays where it is; the history tells it.',
  rewards_gained: 'Each reward has its own event.',
  roll_changed: plays,
  roll_repeated: "A trigger cause; the trigger's own events play.",
  roll_resolved: 'The die showed it when it was thrown or changed.',
  roll_would_resolve: "A trigger moment; the triggers' own events play.",
  shielded: 'The card or the player shows an icon (`source-icon`).',
  shuffled: 'Out of sight; the deck looks the same.',
  stack_added: 'Its row comes to the stack panel (`row-move`).',
  stack_resolved: 'Its row leaves the stack panel (`row-move`); what it did has its own events.',
  start_of_turn: 'A trigger window; nothing changes.',
  stole: plays,
  top_choice: plays,
  turn_ended: 'The next turn has its banner.',
  turn_ended_early: 'The next turn has its banner.',
  turn_skipped: 'The next turn has its banner.',
  turn_started: plays,
};

// effectsFor turns one update's events into effects. Events without an
// effect still change the table when the view is shown.
// eslint-disable-next-line complexity -- one long switch over the event kinds
export function effectsFor(events: GameEvent[], ctx: Context): Effect[] {
  const out: Effect[] = [];
  // rolls: values the update's own events gave rolls on the stack.
  const rolls = new Map<number, number>();
  const rollOf = (stack: number | undefined) => (stack ? (rolls.get(stack) ?? ctx.roll(stack)) : undefined);
  // draws counts each player's looted cards so far, for their pace.
  const draws = new Map<number, number>();
  for (const e of events) {
    const amount = e.amount ?? 0;
    switch (e.kind) {
      case 'looted': {
        // Each looted card is drawn, from the deck or the discard, with
        // its sound (18.7, 20.7). The viewer sees their own card on its
        // way; another player's shows its back only, unless it comes
        // from the discard, which everyone has seen (owner, 20.16).
        const n = draws.get(e.player) ?? 0;
        draws.set(e.player, n + 1);
        const own = ctx.you >= 0 && e.player === ctx.you;
        const discard = e.text === 'from the discard';
        out.push({
          kind: 'draw',
          from: [discard ? discardZone('loot') : deckZone('loot')],
          to: handZones(e.player),
          ...((own || discard) && e.card ? { card: e.card } : {}),
          own,
          pace: drawPace(n),
          ...(own ? objectOf(e.object) : {}),
        });
        break;
      }
      case 'discarded': {
        // A loot card leaves the stack from its large card under the
        // stack, else its stack row (15.74).
        if (e.text === 'stack' && e.prev) {
          const from = [playedZone(e.prev), stackSourceZone(e.prev), objectZone(e.prev), deckZone('loot')];
          out.push({ kind: 'fly', from, to: [discardZone('loot')], card: e.card, back: 'loot', leaves: e.prev, ...objectOf(e.object) });
          break;
        }
        if (e.text === 'outside the game') {
          // One that died goes from the slot it died in (19.73).
          leaves(out, { ...e, prev: ctx.diedAt.get(e.prev ?? 0)?.object ?? e.prev });
          ctx.diedAt.delete(e.prev ?? 0);
          break;
        }
        toPile(out, e, ctx);
        break;
      }
      case 'character_dealt':
        // The Clicker's old character leaves the game too.
        if (e.text === 'replaced') {
          leaves(out, e);
        }
        break;
      case 'cursed': {
        // A curse flies to the player who gains it (R-ABIL-20): a passed
        // one from its old holder (by, plus 1), another from the slot it
        // topped on screen, which shows empty meanwhile, else from the
        // monster deck.
        const slot = e.by ? undefined : ctx.curseBefore(e.card ?? '');
        const from = e.by ? [objectZone(e.object ?? 0), ...playerZones(e.by - 1)] : [slot?.zone ?? deckZone('monster')];
        out.push({ kind: 'fly', from, to: playerZones(e.player), card: e.card, back: 'monster', ...(slot ? { lifts: slot.object } : {}), ...objectOf(e.object) });
        break;
      }
      case 'destroyed':
        // An attackable item that died is destroyed at once, but goes to
        // its pile only after its rewards, with a discarded of its own: it
        // flies once, then (37.30).
        if (e.prev && e.object && events.some((d) => d.kind === 'object_died' && d.object === e.object)) {
          ctx.diedAt.set(e.object, { zone: objectZone(e.prev), object: e.prev, player: e.player });
          break;
        }
        // Any other goes to its pile now (R-MECH-23; owner, 2026-12-28).
        toPile(out, e, ctx);
        break;
      case 'object_died':
        diesAt(e, ctx);
        break;
      case 'dice_rolled':
        if (e.stack_id) {
          rolls.set(e.stack_id, amount);
        }
        out.push({
          kind: 'dice',
          value: amount,
          label: e.text === 'reroll' ? t('dice.reroll') : say(e.label, { card: (ref) => ctx.card(ref)?.name ?? ref, player: ctx.name }),
          player: e.player,
          thrown: true,
          ...(e.dice && e.dice.length > 1 ? { dice: e.dice } : {}),
        });
        break;
      case 'roll_changed': {
        // "Ann's roll: 3 → 4", from the card that changed it (15.76).
        const old = rollOf(e.stack_id);
        const label =
          old === undefined
            ? t('effect.roll', { player: ctx.name(e.player), n: amount })
            : t('effect.roll_changed', { player: ctx.name(e.player), old, n: amount });
        const source = e.source ? [objectZone(e.source), stackSourceZone(e.source)] : undefined;
        if (e.stack_id) {
          rolls.set(e.stack_id, amount);
        }
        out.push({
          kind: 'dice',
          value: amount,
          label,
          player: e.player,
          ...(old === undefined ? {} : { old }),
          ...(source ? { source } : {}),
        });
        break;
      }
      case 'gained_cents':
        out.push({ kind: 'popup', at: playerZones(e.player), text: `+${String(amount)}¢`, tone: 'good' });
        break;
      case 'lost_cents':
        // Go sends what they really lost: nothing if they had none (R-MECH-42).
        if (amount > 0) {
          out.push({ kind: 'popup', at: playerZones(e.player), text: `−${String(amount)}¢`, tone: 'bad' });
        }
        break;
      case 'healed':
        out.push({ kind: 'popup', at: targetZones(e), text: t('effect.healed', { n: amount }), tone: 'good' });
        break;
      case 'damaged': {
        // Damage shows when it lands. Attack damage: its source lunges
        // at the target. Other damage flies from its source (damageFrom).
        // A lethal hit shakes the table (20.3).
        const lethal = kills(e, events, ctx) ? { lethal: true } : {};
        if (e.text === 'combat' && e.source) {
          out.push({ kind: 'lunge', from: [objectZone(e.source)], to: hitZones(e, ctx), amount, ...lethal });
          break;
        }
        const hit = { from: damageFrom(e, ctx), to: hitZones(e, ctx), amount, ...lethal };
        const last = out.at(-1);
        if (last?.kind === 'hits') {
          last.hits.push(hit);
        } else {
          out.push({ kind: 'hits', hits: [hit] });
        }
        break;
      }
      case 'died': {
        diesAt(e, ctx);
        const at = e.prev ? [objectZone(e.prev)] : hitZones(e, ctx);
        let last = out.at(-1);
        if (last?.kind === 'deaths') {
          last.at.push(at);
        } else {
          last = { kind: 'deaths', at: [at] };
          out.push(last);
        }
        // A player's died comes only once the death resolved, so nothing
        // can undo it; a monster's death is silent (18.8).
        if (e.player >= 0) {
          last.player = true;
          last.sound = 'playerDied';
        }
        break;
      }
      case 'gained_soul': {
        // A dead monster flies from its slot to the player; another card
        // from its place, if drawn. Each makes the soul sound (19.73).
        if (e.prev) {
          const kind = kindOf(ctx.card(e.card ?? '')) ?? 'monster';
          const death = ctx.diedAt.get(e.prev) ?? { zone: objectZone(e.prev), object: e.prev };
          ctx.diedAt.delete(e.prev);
          out.push({ ...flyFrom(death, playerZones(e.player), e.card, kind, e.object), sound: 'soulGain' });
          break;
        }
        // A bonus soul flies from its card on the board, if it was drawn
        // there, with the soul sound (18.13).
        if (e.text === 'bonus soul') {
          const death = ctx.bonusBefore(e.card ?? '');
          if (death) {
            out.push({ ...flyFrom(death, playerZones(e.player), e.card, 'soul', e.object), sound: 'soulGain' });
          }
          break;
        }
        // An item becomes a soul where it lies (Q-60: Lost Soul, The
        // Bone, The Chest): no flight, the soul sound (18.14). Records
        // before 0.7.0 have no such text: there the Lost Soul's type.
        if (e.text === 'became' || ctx.card(e.card ?? '')?.type === 'Lost Soul Card') {
          out.push({ kind: 'sound', sound: 'soulGain' });
        }
        break;
      }
      case 'gained_treasure':
        // A starting item flies to its player from the chooser's picked
        // card, else from the treasure deck, silent (20.22).
        if (e.text === 'starting item') {
          // The Clicker's comes from outside the game with the character it
          // starts with: from no deck, so it pops in with the view (R-ZONE-15).
          if (events.some((x) => x.kind === 'character_dealt' && x.text === 'replaced' && x.player === e.player)) {
            break;
          }
          out.push({ kind: 'fly', from: [keptZone(e.player), deckZone('treasure')], to: playerZones(e.player), card: e.card, back: 'treasure', start: true, ...objectOf(e.object) });
          break;
        }
        // A treasure drawn from its deck flies to the player with its
        // sound, one per item; a stolen item does not (18.9).
        if (e.text !== 'stolen') {
          out.push({ kind: 'fly', from: [deckZone('treasure')], to: playerZones(e.player), card: e.card, back: 'treasure', sound: 'treasureGain', ...objectOf(e.object) });
        }
        break;
      case 'purchased': {
        // A shop item flies from the slot it topped on screen, which
        // shows empty meanwhile. The deck top flew as gained_treasure.
        const slot = e.text === 'treasure deck' || !e.card ? undefined : ctx.shopBefore(e.card);
        if (slot) {
          out.push({ kind: 'fly', from: [slot.zone], to: playerZones(e.player), card: e.card, back: 'treasure', lifts: slot.object, sound: 'treasureGain', ...objectOf(e.object) });
        }
        break;
      }
      case 'prevented':
        out.push({ kind: 'popup', at: targetZones(e), text: t('effect.prevented'), tone: 'good' });
        break;
      case 'stole': {
        // The text names the player robbed (15.75).
        const victim = Number(e.text ?? '');
        if (e.text && Number.isInteger(victim) && victim >= 0) {
          out.push({ kind: 'steal', from: playerZones(victim), to: playerZones(e.player), amount });
        } else {
          out.push({ kind: 'popup', at: playerZones(e.player), text: t('effect.stolen', { n: amount }), tone: 'good' });
        }
        break;
      }
      case 'gave_cents': {
        // By is the receiver plus 1 (ADR 041).
        const to = (e.by ?? 0) - 1;
        if (to >= 0 && amount > 0) {
          out.push({ kind: 'give', from: playerZones(e.player), to: playerZones(to), amount });
        }
        break;
      }
      case 'gift_declined':
        // The answer, on the receiver who declined (ADR 041, item 7.5).
        out.push({ kind: 'popup', at: playerZones((e.by ?? 0) - 1), text: t('effect.declined'), tone: 'bad' });
        break;
      case 'card_revealed': {
        // An uncovered card (prev: its covered object) was in its slot
        // already, face up: no show, no flight; it pops in place (19.72).
        if (!e.card || e.prev) {
          break;
        }
        // A deck attack reveals its card, then puts it in a slot in the
        // next update: it shows large once (19.4).
        const kind = kindOf(ctx.card(e.card));
        if (!kind) {
          break; // in no deck, so it comes from none
        }
        // A card from outside the game (R-ZONE-13) comes from no deck: from
        // the card it was under (Friendly Ball), else from nowhere: it fades
        // in and out large in the middle, then pops in its slot with the
        // view (The Harbingers, 37.26).
        const from = e.text !== 'outside the game' ? [deckZone(kind)] : e.source ? [objectZone(e.source)] : [];
        if (!ctx.seen(e.card, e.object)) {
          out.push({ kind: 'reveal', card: e.card, deck: from, ...objectOf(e.object) });
        }
        // A card put into a slot, e.g. a deck attack's monster, is there
        // before the attack roll that follows it.
        // A challenge's new minion slot is not drawn yet: the minion
        // row's place takes it (14.25).
        const slot = e.object ? ctx.slot(e.object) : undefined;
        if (slot && from.length > 0) {
          out.push({ kind: 'place', from, to: slot.startsWith('minion-') ? [slot, minionsZone] : [slot], card: e.card, back: kind, ...objectOf(e.object) });
        }
        break;
      }
      // A present's counters change on its card (R-KRAMPUS-05).
      case 'present_counters':
        out.push({
          kind: 'popup',
          at: [presentZone(e.text ?? '')],
          text: amount < 0 ? t('effect.counters_lost', { n: -amount }) : t('effect.counters_gained', { n: amount }),
          tone: amount < 0 ? 'bad' : 'good',
        });
        break;
      // A destroyed present goes to the treasure discard face up
      // (R-KRAMPUS-08); a given one to its player (R-KRAMPUS-10).
      case 'present_destroyed':
        out.push({ kind: 'fly', from: [presentZone(e.text ?? '')], to: [discardZone('treasure')], ...(e.card ? { card: e.card } : {}), back: 'treasure', ...objectOf(e.object) });
        break;
      case 'present_given':
        out.push({ kind: 'fly', from: [presentZone(e.text ?? '')], to: playerZones(e.player), ...(e.card ? { card: e.card } : {}), back: 'treasure', sound: 'treasureGain', ...objectOf(e.object) });
        break;
      case 'challenge_won':
        out.push({ kind: 'banner', text: t('effect.challenge_won'), won: true });
        break;
      case 'challenge_lost':
        out.push({ kind: 'banner', text: t('effect.challenge_lost'), won: true });
        break;
      case 'loot_played':
        // The player's own play needs no reminder (15.31, 20.9). A
        // viewer without a seat (you −1: a spectator, a replay) sees
        // every play.
        if (e.card && e.player !== ctx.you) {
          out.push({
            kind: 'played',
            card: e.card,
            who: ctx.name(e.player),
            from: handZones(e.player),
            to: [stackPanelZone],
            ...objectOf(e.object),
          });
        }
        break;
      case 'turn_started': {
        // The turn's banner; its recharge readies the player's cards as
        // it shows (20.8, ADR 027 "Turn start"). The draw and the rest
        // follow in the events' order.
        const recharges = events.some((r) => r.kind === 'recharged' && r.player === e.player && !r.object);
        const charges = recharges ? ctx.charged(e.player) : [];
        out.push({
          kind: 'turn',
          text: t('effect.turn', { player: ctx.name(e.player) }),
          own: ctx.you >= 0 && e.player === ctx.you,
          ...(charges.length > 0 ? { charges } : {}),
        });
        break;
      }
      case 'game_won':
        out.push({ kind: 'banner', text: t('effect.wins', { player: ctx.name(e.player) }), won: true });
        break;
      // After the first-player dice: a tie, or who goes first (15.43).
      case 'first_roll_tied':
        out.push({ kind: 'banner', text: tieText(e, ctx.you, ctx.name), long: true });
        break;
      case 'top_choice': {
        // "loot deck top" or "loot deck bottom" (19.90).
        const [deck = '', , where] = (e.text ?? '').split(' ');
        const bottom = where === 'bottom';
        const card = e.card ? { card: e.card } : {};
        out.push({ kind: 'tuck', deck: deck as Kind, cards: [{ ...card, bottom }], tag: bottom ? t('effect.tuck_bottom') : t('effect.tuck_top') });
        break;
      }
      case 'deck_bottom': {
        // "loot deck": cards a look left go under it, faces hidden.
        const deck = (e.text ?? '').split(' ')[0] as Kind;
        const n = Math.max(1, amount);
        const cards = ctx.looking(deck) ? [] : Array.from({ length: n }, () => ({ bottom: true }));
        out.push({ kind: 'tuck', deck, cards, tag: n > 1 ? t('effect.tuck_bottom_n', { n }) : t('effect.tuck_bottom') });
        break;
      }
      case 'first_player':
        out.push({ kind: 'banner', text: firstPlayerText(e, ctx.you, ctx.name, (ref) => ctx.card(ref)?.name ?? ref), long: true });
        break;
    }
  }
  holdReveals(out);
  marksFirst(out);
  oneDeathSound(out);
  return out;
}

// diesAt keeps the slot a monster or a room died in, for its flight to the
// discard or a soul: its card left the slot under a new ID (19.73).
function diesAt(e: GameEvent, ctx: Context): void {
  const zone = e.prev ? ctx.before(e.prev) : undefined;
  if (zone && e.prev && e.object) {
    ctx.diedAt.set(e.object, { zone, object: e.prev });
  }
}

// toPile flies a discarded or destroyed card to the discard pile that
// takes it; one that no pile takes leaves the game. Its place shows it no
// more meanwhile. A dead card flies from where it died (19.73).
function toPile(effects: Effect[], e: GameEvent, ctx: Context): void {
  const pile = e.card ? pileOf(ctx.card(e.card)) : 'loot';
  const death = ctx.diedAt.get(e.prev ?? 0);
  ctx.diedAt.delete(e.prev ?? 0);
  if (!pile) {
    if (e.prev) {
      leaves(effects, death ? { ...e, prev: death.object } : e);
    }
    return; // one from a hand had no place on the table to fade in
  }
  if (death) {
    effects.push(flyFrom(death, [discardZone(pile)], e.card, pile, e.object));
    return;
  }
  // With no place of its own on the table before, it was in a hand.
  const from = [objectZone(e.prev ?? e.object ?? 0)];
  if (e.player !== noPlayer) {
    from.push(...(e.prev ? playerZones(e.player) : handZones(e.player)));
  }
  from.push(deckZone(pile));
  effects.push({ kind: 'fly', from, to: [discardZone(pile)], card: e.card, back: pile, ...(e.prev ? { lifts: e.prev } : {}), ...objectOf(e.object) });
}

// leaves fades the card an event took out of the game (R-ZONE-13), with
// the ones right before it. An event names no object 0, so none is 0.
function leaves(effects: Effect[], e: GameEvent): void {
  const at = [objectZone(e.prev ?? 0)];
  const last = effects.at(-1);
  if (last?.kind === 'leave') {
    last.at.push(at);
  } else {
    effects.push({ kind: 'leave', at: [at] });
  }
}

// oneDeathSound keeps the death sound on the first deaths of an update
// only (20.14, ADR 027 principle 8): players who die together make one
// sound, even when other effects come between their skulls.
function oneDeathSound(effects: Effect[]): void {
  let heard = false;
  for (const e of effects) {
    if (e.kind !== 'deaths' || !e.sound) {
      continue;
    }
    if (heard) {
      delete e.sound;
    }
    heard = true;
  }
}

// playedEnds tells if an effect sends the big played card of card away
// at once (20.9): another big card, anything else in the middle of the
// window, or a move of that card itself, as it leaves the stack.
export function playedEnds(e: Effect, card: string): boolean {
  switch (e.kind) {
    case 'played':
    case 'reveal':
    case 'dice':
    case 'banner':
    case 'turn':
      return true;
    case 'draw':
      return e.own;
    case 'fly':
    case 'place':
      return e.card === card;
    case 'popup':
    case 'lunge':
    case 'hits':
    case 'steal':
    case 'give':
    case 'deaths':
    case 'leave':
    case 'sound':
    case 'tuck':
      return false;
  }
}

// marksFirst lets a loot card that leaves the stack wait for the damage
// its own effect dealt in the same update, and the deaths after it: the
// shots fly from the card, then the card flies to its discard (15.51,
// 15.52).
function marksFirst(effects: Effect[]): void {
  for (let i = effects.length - 1; i >= 0; i--) {
    const e = effects.at(i);
    if (e?.kind !== 'fly' || e.leaves === undefined) {
      continue;
    }
    const from = playedZone(e.leaves);
    let last = effects.findLastIndex((x, j) => j > i && x.kind === 'hits' && x.hits.some((h) => h.from.includes(from)));
    if (last < 0) {
      continue;
    }
    while (effects.at(last + 1)?.kind === 'deaths') {
      last++;
    }
    effects.splice(last, 0, ...effects.splice(i, 1));
  }
}

// holdReveals joins a reveal to a move of its card right after it: the
// reveal holds the card large in the middle, and the move starts there
// (15.73). The card is seen on one path, from its deck to its place.
function holdReveals(effects: Effect[]): void {
  effects.forEach((e, i) => {
    const next = effects.at(i + 1);
    if (e.kind === 'reveal' && (next?.kind === 'fly' || next?.kind === 'place') && next.card === e.card) {
      e.hold = true;
      next.middle = true;
    }
  });
}
