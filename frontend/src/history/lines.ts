// The match history (7.9, V-03, V-51): a line for every play, under turn
// lines: who did what. Built from the events this viewer got, so it shows
// only what the viewer may see (hidden cards stay hidden).
import { firstPlayerText, tieText } from '../dice';
import { say, t } from '../i18n';
import type { GameEvent, GameView, StackItem } from '../protocol';
import { attackedPlayer, findCard, StackKind, stackLine, type Names } from '../stack';
import { rollChanges } from '../stats';
import type { Entry, Outcome } from './entry';
import { playerOf } from '../table';

// told marks an event kind that gives a history line in historyKinds.
const told = 'line';

// historyKinds says what the history does with each engine event kind
// (15.88): told gives a line; any other text is why it gives none. A kind
// missing here fails history.test.ts, so no play goes untold.
export const historyKinds: Record<string, string> = {
  activated: 'Its stack item resolves as a line, or is cancelled.',
  abilities_gained: told,
  attack_declared: told,
  attack_ended: 'The rolls, the damage and the kill tell how it ended.',
  attack_roll_repeated: 'A trigger cause; the trigger resolves as a line.',
  attack_start: 'A trigger moment; attack_target has the line, its triggers resolve as lines.',
  attack_target: told,
  boosted: told,
  cancelled: told,
  card_revealed: 'The table shows it; an attack on it names it.',
  challenge_lost: told,
  challenge_timer: told,
  challenge_won: told,
  character_dealt: 'Setup: the pick screen shows the characters.',
  counters: told,
  cursed: told,
  damage_pending: 'A stack item; it resolves as a line.',
  damaged: 'The damage stack item resolves as a line.',
  deactivated: 'The causing card resolves as a line; the table shows the cards.',
  death_pending: 'A stack item; it resolves as a line.',
  deck_bottom: 'The board shows the cards go under the deck; the look has its line.',
  deck_order: 'A reorder out of sight (a shuffle is shuffled); the deck looks the same.',
  destroyed: told,
  dice_rolled: told,
  died: told,
  discarded: told,
  end_of_turn: 'A trigger window, not a play.',
  entered_play: 'The gain, the buy or the play names the card.',
  expanded: told,
  extra_turn: told,
  first_player: told,
  forgone: told,
  first_roll_tied: told,
  fizzled: told,
  flipped: told,
  gained_cents: told,
  gained_item: told,
  gained_soul: told,
  gained_treasure: told,
  game_started: 'The first turn line follows.',
  game_won: told,
  gave_card: told,
  gave_cents: told,
  gift_declined: told,
  gift_offered: told,
  healed: 'Healing at the end of a turn is for everyone; HP shows on the card.',
  looked_at: told,
  loot_done: 'Each looted card has its line.',
  loot_played: 'The loot card resolves as a line, or is cancelled.',
  looted: told,
  lost_cents: told,
  minion_arrived: told,
  moved_to_deck: 'Cards put back into a deck are mostly hidden.',
  object_died: told,
  paid: 'The buy or the ability names what was paid for.',
  passed_priority: 'Passing is no play.',
  penalty_paid: told,
  phase: 'The turn badge shows the step.',
  player_counters: told,
  present_counters: told,
  present_destroyed: told,
  present_given: told,
  presents_flipped: told,
  prevented: told,
  purchase_declared: told,
  purchase_failed: told,
  purchased: told,
  random_pick: 'Its card resolves as a line, with the results after it.',
  recharged: 'The table shows charged cards.',
  replaced: 'The results that replace the event have their lines.',
  rewards_changed: told,
  rewards_gained: told,
  roll_changed: "The roll's line shows the change.",
  roll_repeated: 'A trigger cause; the trigger resolves as a line.',
  roll_resolved: "It changes the roll's line; no new line.",
  roll_would_resolve: 'The roll resolves as a line.',
  shielded: 'The shielding card resolves as a line; a prevent has its line.',
  shuffled: told,
  stack_added: 'The stack panel shows it; it resolves as a line.',
  stack_resolved: told,
  start_of_turn: 'A trigger window, not a play.',
  stole: told,
  top_choice: told,
  turn_ended: 'The next turn line follows.',
  turn_ended_early: told,
  turn_skipped: told,
  turn_started: told,
};

// presentName names a Krampus present by its kind (R-KRAMPUS-05).
function presentName(kind: string | undefined): string {
  switch (kind) {
    case 'loot':
      return t('history.present.loot');
    case 'treasure':
      return t('history.present.treasure');
    case 'soul':
      return t('history.present.soul');
    default:
      return t('history.present.cents');
  }
}

// shuffleText says which deck was shuffled (19.178); text is "<deck> deck".
function shuffleText(text: string): string {
  switch (text) {
    case 'treasure deck':
      return t('history.shuffled.treasure');
    case 'monster deck':
      return t('history.shuffled.monster');
    case 'room deck':
      return t('history.shuffled.room');
    default:
      return t('history.shuffled.loot');
  }
}

// topChoiceText is another player's top_choice line: it names the deck
// and where its top card went, never the card (19.90).
function topChoiceText(text: string, player: string): string {
  switch (text) {
    case 'treasure deck top':
      return t('history.top_kept.treasure', { player });
    case 'treasure deck bottom':
      return t('history.top_bottom.treasure', { player });
    case 'monster deck top':
      return t('history.top_kept.monster', { player });
    case 'monster deck bottom':
      return t('history.top_bottom.monster', { player });
    case 'room deck top':
      return t('history.top_kept.room', { player });
    case 'room deck bottom':
      return t('history.top_bottom.room', { player });
    case 'loot deck bottom':
      return t('history.top_bottom.loot', { player });
    default:
      return t('history.top_kept.loot', { player });
  }
}

// entriesFor turns one update's events into history entries; key is the
// first entry's key.
// view is the table after them: a stack item's words may name its cards
// from it, as on the strip (19.52).
// eslint-disable-next-line complexity -- one long switch over the event kinds
export function entriesFor(events: GameEvent[], turn: number, you: number, n: Names, key: number, view: GameView): Entry[] {
  const out: Entry[] = [];
  let turnNo = turn;
  // mine: the event is the viewer's own; its line says "You".
  const mine = (p: number) => p === you;
  // current is this update's last headline: the lines after it are
  // what it did, for the popout (15.90).
  let current: Entry | undefined;
  const add = (icon: string, text: string, card?: string, item?: StackItem, headline?: boolean) => {
    const entry: Entry = { key: key + out.length, turn: turnNo, icon, text, ...(card ? { card } : {}), ...(item ? { item } : {}), ...(headline ? { headline } : {}) };
    out.push(entry);
    if (headline) current = entry;
    return entry;
  };
  // gave adds a result to the current headline.
  const gave = (o: Outcome) => {
    if (current) current.outcome = [...(current.outcome ?? []), o];
  };
  // character is a player's character card.
  const character = (p: number) => playerOf(view, p)?.character.card;
  // targetOf is the card a stack item aims at, a player's character
  // for a player.
  const targetOf = (it: StackItem): Outcome | undefined => {
    const ref = it.target.is_player ? character(it.target.player) : (it.target_card ?? findCard(view, it.target.object ?? 0));
    if (it.target.is_player) return { text: n.player(it.target.player), ...(ref ? { card: ref } : {}) };
    // An attack on a player aims at their character (R-ATK-20, 14.14).
    const victim = attackedPlayer(it, view);
    if (victim !== undefined) return { text: n.player(victim), ...(ref ? { card: ref } : {}) };
    return ref ? { text: n.card(ref), card: ref } : undefined;
  };
  // A bought item also comes as a gain; the buy line names it alone.
  const bought = new Set(events.filter((e) => e.kind === 'purchased').map((e) => e.object));
  // named: objects a line names already; a second event about one (a
  // gained treasure is also a gained item; a dead item is destroyed)
  // gives no second line.
  const named = new Set<number>();
  const first = (o?: number) => {
    if (o === undefined) return true;
    if (named.has(o)) return false;
    named.add(o);
    return true;
  };
  // roll is the last resolved roll's entry, its die, and its line with
  // another number in the die's place, for its result.
  let roll: { entry: Entry; die: number; line: (rolled?: string) => string } | undefined;
  // setup: the game's first update; its deck shuffles are no plays.
  const setup = events.some((e) => e.kind === 'character_dealt' && e.text !== 'replaced');
  for (const e of events) {
    const card = e.card ? n.card(e.card) : '';
    const player = n.player(e.player);
    switch (e.kind) {
      case 'turn_started':
        turnNo = e.amount ?? turnNo;
        current = undefined;
        add('▶', t('history.turn', { n: turnNo, player: mine(e.player) ? t('history.you') : player }));
        break;
      case 'stack_resolved': {
        // A card's item names the card and its ability's words; any
        // other item (a roll, damage, a death) says what it did in the
        // strip's words (19.52). The words come from the server.
        const words = say(e.label, n, e.card);
        const label = words ? ` — ${words}` : '';
        const it = e.item;
        // line says it, with rolled in the die's place, if given.
        const line = (rolled?: string) => {
          if (!card && it) {
            return stackLine(it, view, n, rolled);
          }
          const shown = rolled ?? (e.amount ? String(e.amount) : '');
          return `${card || t('history.roll')}${label}${shown ? ` ${t('history.rolled', { roll: shown })}` : ''}`;
        };
        const entry = add('✦', line(), e.card, e.item, true);
        if (it && it.controller >= 0) entry.owner = it.controller;
        if (it?.attack) entry.attack = true;
        roll = e.amount ? { entry, die: e.amount, line } : undefined;
        // The popout: a card's item points at its target; damage at the
        // card it hit, with the number (15.90).
        const aim = it ? targetOf(it) : undefined;
        if (it && card && aim) {
          entry.from = e.card;
          entry.outcome = [aim];
        } else if (it?.kind === StackKind.damage && aim) {
          // The dealer: the damage's card, else its player (stackCard
          // would fall back to the target).
          const from = it.source_card ?? findCard(view, it.source) ?? character(it.controller);
          if (from) entry.from = from;
          entry.outcome = [{ ...aim, mark: 'damage', amount: it.amount ?? 0 }];
        } else if (it?.kind === StackKind.roll && it.attack && aim) {
          // An attack roll: the attacker large, then the monster (20.21).
          const attacker = character(it.controller);
          if (attacker) entry.from = attacker;
          entry.outcome = [aim];
        }
        break;
      }
      case 'roll_resolved':
        // Roll changes ("the next attack roll has -2") make the result
        // differ from the die; show both, and the result on the strip.
        if (roll && e.amount && e.amount !== roll.die) {
          const { entry, die } = roll;
          // The changes the roll counted, by name (15.94).
          const changes = rollChanges(e.sources, (ref) => (ref ? n.card(ref) : t('stats.hidden_card')));
          entry.text = roll.line(`${String(die)} → ${String(e.amount)}${changes ? ` (${changes})` : ''}`);
          if (entry.item) {
            entry.item = { ...entry.item, roll: e.amount };
          }
        }
        roll = undefined;
        break;
      case 'looted':
        // A private loot comes without its card to everyone but its player.
        if (card) {
          add('+', mine(e.player) ? t('history.loot.you', { card }) : t('history.loot.other', { player, card }), e.card);
        } else {
          add('+', mine(e.player) ? t('history.loot_hidden.you') : t('history.loot_hidden.other', { player }), e.card);
        }
        gave(e.card ? { text: card, card: e.card } : { text: t('history.a_loot_card') });
        break;
      case 'gave_card': {
        // A hand card changed hands (V-14): text is the giver. Only the
        // two hands get the card; the others see that one moved.
        const from = n.player(Number(e.text));
        if (mine(e.player)) {
          add('⇄', card ? t('history.got_card.you', { card, from }) : t('history.got_hidden.you', { from }), e.card);
        } else if (mine(Number(e.text))) {
          add('⇄', card ? t('history.got_card.yours', { player, card }) : t('history.got_hidden.yours', { player }), e.card);
        } else {
          add('⇄', t('history.got_hidden.other', { player, from }));
        }
        break;
      }
      case 'looked_at':
        // Only the looker gets the card (V-07).
        if (card) {
          add('◉', t('history.look.you', { card }), e.card);
        } else {
          add('◉', mine(e.player) ? t('history.look_hidden.you') : t('history.look_hidden.other', { player }), e.card);
        }
        break;
      case 'shuffled':
        // Every shuffle but the setup's: the deck is named (19.178).
        if (!setup) add('⇅', shuffleText(e.text ?? ''));
        break;
      case 'top_choice': {
        // A looked-at top card stays or goes to the bottom: everyone
        // learns which, only the chooser the card (19.90).
        if (card) {
          add('◉', e.text?.endsWith(' bottom') ? t('history.top_bottom.you', { card }) : t('history.top_kept.you', { card }), e.card);
        } else {
          add('◉', topChoiceText(e.text ?? '', player));
        }
        break;
      }
      case 'rewards_gained':
        add('★', mine(e.player) ? t('history.rewards.you', { card }) : t('history.rewards.other', { player, card }), e.card);
        break;
      case 'cursed':
        add('✝', mine(e.player) ? t('history.cursed.you', { card }) : t('history.cursed.other', { player, card }), e.card);
        break;
      case 'game_won':
        add('♛', mine(e.player) ? t('history.won.you') : t('history.won.other', { player }));
        break;
      // A co-op challenge (ADR 028): the timer at a round's end, and its end.
      case 'challenge_timer':
        add('⌛', t('history.challenge_timer', { n: e.amount ?? 0 }));
        break;
      case 'challenge_won':
        add('♛', t('history.challenge_won'));
        break;
      case 'challenge_lost':
        add('✗', t('history.challenge_lost', { reason: say(e.label, n) }));
        break;
      // How the Krampus Stole Christmas (R-KRAMPUS, 14.22). Counters a
      // forgo adds have the forgone line.
      case 'present_counters':
        if ((e.amount ?? 0) < 0) {
          add('🎁', t('history.present_counters', { present: presentName(e.text), n: -(e.amount ?? 0) }));
        }
        break;
      // Trick or Treat (R-TRICK, 14.32): fear on players, trick counters
      // off the boss, and what the attack-start rolls did. Other counters
      // and boosts show on their cards only (15.23).
      case 'player_counters': {
        const k = Math.abs(e.amount ?? 0);
        if (e.text === 'fear' && (e.amount ?? 0) > 0) {
          add('👻', mine(e.player) ? t('history.fear_gained.you', { n: k }) : t('history.fear_gained.other', { player, n: k }));
        } else if (e.text === 'fear') {
          add('👻', mine(e.player) ? t('history.fear_lost.you', { n: k }) : t('history.fear_lost.other', { player, n: k }));
        }
        break;
      }
      case 'counters':
        if (e.text === 'trick' && (e.amount ?? 0) < 0) {
          add('🎃', t('history.trick_counters', { card, n: -(e.amount ?? 0) }), e.card);
        }
        break;
      case 'boosted':
        if (e.text === 'damage taken') {
          const k = e.amount ?? 0;
          add('🎃', mine(e.player) ? t('history.damage_taken.you', { n: k }) : t('history.damage_taken.other', { player, n: k }));
        }
        break;
      case 'rewards_changed': {
        const k = e.amount ?? 0;
        switch (e.text) {
          case 'set cents':
            add('🎃', t('history.rewards_changed.set', { card, n: k }), e.card);
            break;
          case 'add loot':
            add('🎃', t('history.rewards_changed.loot', { card, n: k }), e.card);
            break;
          case 'add treasure':
            add('🎃', t('history.rewards_changed.treasure', { card, n: k }), e.card);
            break;
          default:
            add('🎃', t('history.rewards_changed.cents', { card, n: k }), e.card);
        }
        break;
      }
      case 'abilities_gained':
        // text is the card whose abilities the monster gained.
        add('🎃', t('history.abilities_gained', { card, gained: n.card(e.text ?? '') }), e.card);
        break;
      case 'present_destroyed':
        add('🎁', t('history.present_destroyed', { present: presentName(e.text), card }), e.card);
        break;
      case 'presents_flipped':
        add('🎁', t('history.presents_flipped'));
        break;
      case 'present_given':
        add(
          '🎁',
          mine(e.player)
            ? t('history.present_given.you', { present: presentName(e.text), card })
            : t('history.present_given.other', { player, present: presentName(e.text), card }),
          e.card,
        );
        break;
      case 'forgone':
        add(
          '🎁',
          mine(e.player)
            ? t('history.forgone.you', { present: presentName(e.text), n: e.amount ?? 0 })
            : t('history.forgone.other', { player, present: presentName(e.text), n: e.amount ?? 0 }),
        );
        break;
      case 'minion_arrived':
        add('☠', t('history.minion_arrived', { card }), e.card);
        break;
      case 'attack_declared':
        add('⚔', mine(e.player) ? t('history.attack_declared.you') : t('history.attack_declared.other', { player }));
        break;
      case 'attack_target': {
        // Not a headline: the attack roll's tile names the monster (15.89).
        const target = card || t('stack.a_card');
        add('⚔', mine(e.player) ? t('history.attack.you', { card: target }) : t('history.attack.other', { player, card: target }), e.card);
        break;
      }
      case 'purchase_declared':
        add('¢', mine(e.player) ? t('history.purchase_declared.you') : t('history.purchase_declared.other', { player }));
        break;
      case 'purchased':
        first(e.object);
        {
          const deck = e.text === 'treasure deck';
          const text = mine(e.player)
            ? deck
              ? t('history.buy_deck.you', { card })
              : t('history.buy.you', { card })
            : deck
              ? t('history.buy_deck.other', { player, card })
              : t('history.buy.other', { player, card });
          const entry = add('¢', text, e.card, undefined, true);
          entry.badge = 'buy';
          entry.owner = e.player;
          const buyer = character(e.player);
          if (buyer && e.card) {
            entry.from = buyer;
            entry.outcome = [{ text: card, card: e.card }];
          }
        }
        break;
      case 'purchase_failed': {
        const price = e.amount ?? 0;
        add('✗', mine(e.player) ? t('history.cant_buy.you', { n: price }) : t('history.cant_buy.other', { player, n: price }));
        break;
      }
      case 'gained_treasure':
      case 'gained_item':
        if (bought.has(e.object) || !first(e.object)) break;
        if (e.text === 'starting item') {
          add('+', mine(e.player) ? t('history.starts_with.you', { card }) : t('history.starts_with.other', { player, card }), e.card);
        } else if (e.text === 'stolen') {
          add('⇄', mine(e.player) ? t('history.steal_item.you', { card }) : t('history.steal_item.other', { player, card }), e.card);
        } else {
          add('+', mine(e.player) ? t('history.gain.you', { card }) : t('history.gain.other', { player, card }), e.card);
        }
        if (e.card) gave({ text: card, card: e.card });
        break;
      case 'died':
      case 'object_died': {
        first(e.object);
        const by = (e.by ?? 0) - 1;
        const killer = n.player(by);
        let text: string;
        if (e.player >= 0) {
          if (by >= 0 && by !== e.player) {
            text = mine(by) ? t('history.kill.you', { target: player }) : mine(e.player) ? t('history.kill.yours', { player: killer }) : t('history.kill.other', { player: killer, target: player });
          } else {
            text = mine(e.player) ? t('history.die.you') : t('history.die.other', { player });
          }
        } else if (e.kind === 'object_died') {
          text = by >= 0 ? (mine(by) ? t('history.destroy.you', { card }) : t('history.destroy.other', { player: killer, card })) : t('history.destroyed', { card });
        } else {
          text = by >= 0 ? (mine(by) ? t('history.kill.you', { target: card }) : t('history.kill.other', { player: killer, target: card })) : t('history.dies', { card });
        }
        // Every death resolves a death stack item first: its entry
        // becomes the kill, with the dead card, so the strip and the
        // History name it once (15.89).
        let death = out.findLast((d) => d.item?.kind === StackKind.death && dies(d.item, e));
        if (death) {
          death.icon = '☠';
          death.text = text;
          if (e.card) death.card = e.card;
          current = death;
        } else {
          death = add('☠', text, e.card, undefined, true);
        }
        death.badge = 'kill';
        if (by >= 0) {
          death.owner = by;
        } else {
          delete death.owner;
        }
        // The popout: the killer, then the dead card with its skull; the
        // rewards follow (15.90). Without a killer the dead card is large.
        const killerCard = by >= 0 ? character(by) : undefined;
        if (killerCard && e.card) {
          death.from = killerCard;
          death.outcome = [{ text: e.player >= 0 ? player : card, card: e.card, mark: 'death' }];
        }
        break;
      }
      case 'destroyed':
        if (e.prev !== undefined && named.has(e.prev)) break;
        if (first(e.object)) add('✗', t('history.destroyed', { card }), e.card);
        break;
      case 'gained_soul': {
        const bonus = e.text === 'bonus soul';
        // An item that becomes a soul is no gained soul (Q-60).
        const text =
          e.text === 'became'
            ? t('history.becomes_soul', { card })
            : mine(e.player)
              ? bonus
                ? t('history.bonus_soul.you', { card })
                : t('history.soul.you', { card })
              : bonus
                ? t('history.bonus_soul.other', { player, card })
                : t('history.soul.other', { player, card });
        add('♥', text, e.card);
        if (e.card) gave({ text: card, card: e.card });
        break;
      }
      case 'gained_cents': {
        const cents = e.amount ?? 0;
        add('¢', mine(e.player) ? t('history.cents.you', { n: cents }) : t('history.cents.other', { player, n: cents }));
        gave({ text: `+${String(cents)}¢`, mark: 'cents', amount: cents });
        break;
      }
      case 'lost_cents': {
        const cents = e.amount ?? 0;
        add('¢', mine(e.player) ? t('history.lose_cents.you', { n: cents }) : t('history.lose_cents.other', { player, n: cents }));
        gave({ text: `−${String(cents)}¢`, mark: 'cents', amount: -cents });
        break;
      }
      case 'stole': {
        const cents = e.amount ?? 0;
        const victim = Number(e.text);
        const text = mine(e.player)
          ? t('history.steal.you', { n: cents, target: n.player(victim) })
          : mine(victim)
            ? t('history.steal.yours', { player, n: cents })
            : t('history.steal.other', { player, n: cents, target: n.player(victim) });
        add('⇄', text);
        gave({ text: `+${String(cents)}¢`, mark: 'cents', amount: cents });
        break;
      }
      case 'gave_cents': {
        const cents = e.amount ?? 0;
        const to = (e.by ?? 0) - 1;
        const text = mine(e.player)
          ? t('history.give.you', { n: cents, target: n.player(to) })
          : mine(to)
            ? t('history.give.yours', { player, n: cents })
            : t('history.give.other', { player, n: cents, target: n.player(to) });
        add('⇄', text);
        break;
      }
      case 'gift_offered': {
        // An offer of ¢ (ADR 041); an accept is its gave_cents line.
        const cents = e.amount ?? 0;
        const to = (e.by ?? 0) - 1;
        const text = mine(e.player)
          ? t('history.gift_offer.you', { n: cents, target: n.player(to) })
          : mine(to)
            ? t('history.gift_offer.yours', { player, n: cents })
            : t('history.gift_offer.other', { player, n: cents, target: n.player(to) });
        add('⇄', text);
        break;
      }
      case 'gift_declined': {
        const cents = e.amount ?? 0;
        const to = (e.by ?? 0) - 1;
        const text = mine(to)
          ? t('history.gift_decline.you', { player, n: cents })
          : mine(e.player)
            ? t('history.gift_decline.yours', { n: cents, target: n.player(to) })
            : t('history.gift_decline.other', { player, n: cents, target: n.player(to) });
        add('✗', text);
        break;
      }
      case 'discarded':
        // A discard from a hand or a dead player's curses; a stack card's
        // discard is its resolved line (15.74), and so is a card's that
        // leaves the game: nobody discards it.
        if (e.player >= 0 && !e.text) add('↓', mine(e.player) ? t('history.discard.you', { card }) : t('history.discard.other', { player, card }), e.card);
        break;
      case 'cancelled':
        // Without a card, the text names it; it comes from the server.
        add('✗', t('history.cancelled', { card: card || say(e.label, n, e.card) || t('history.an_ability') }), e.card);
        break;
      case 'fizzled':
        add('✗', t('history.fizzled', { card: card || t('history.an_ability') }), e.card);
        break;
      case 'prevented':
        if (!e.text) {
          add('⊘', e.player < 0 ? t('history.prevented') : mine(e.player) ? t('history.prevented_to.you') : t('history.prevented_to.other', { player }));
        } else if (e.text === 'death' && e.player >= 0) {
          add('⊘', mine(e.player) ? t('history.death_prevented.you') : t('history.death_prevented.other', { player }));
        }
        break;
      case 'penalty_paid':
        add('☠', mine(e.player) ? t('history.penalty.you') : t('history.penalty.other', { player }));
        break;
      case 'turn_skipped':
        add('▶', mine(e.player) ? t('history.skipped.you') : t('history.skipped.other', { player }));
        break;
      case 'extra_turn':
        add('▶', mine(e.player) ? t('history.extra_turn.you') : t('history.extra_turn.other', { player }));
        break;
      case 'turn_ended_early':
        add('▶', mine(e.player) ? t('history.ended_early.you') : t('history.ended_early.other', { player }));
        break;
      case 'expanded': {
        // text is the kind of slot; the engine sends "shop" or "monster".
        const slots = e.amount ?? 1;
        add(
          '+',
          e.text === 'shop'
            ? t('history.expanded.shop', { n: slots })
            : e.text === 'monster'
              ? t('history.expanded.monster', { n: slots })
              : t('history.expanded.other', { n: slots, kind: e.text ?? '' }),
        );
        break;
      }
      case 'flipped':
        add('⇅', t('history.flipped', { card: card || t('history.a_card') }), e.card);
        break;
      // The first-player roll keeps every die, ties too (15.43).
      case 'dice_rolled':
        if (e.text === firstRollCode) {
          const rolled = e.amount ?? 0;
          add('⚄', mine(e.player) ? t('history.first_roll.you', { n: rolled }) : t('history.first_roll.other', { player, n: rolled }));
        }
        break;
      case 'first_roll_tied':
        add('⚄', tieText(e, you, n.player));
        break;
      case 'first_player':
        add('①', firstPlayerText(e, you, n.player, n.card), e.card);
        break;
    }
  }
  return out;
}

// dies says whether a death stack item is the one a death event ends:
// the same player, or the object that moved away as it died.
function dies(it: StackItem, e: GameEvent): boolean {
  return it.target.is_player ? e.player >= 0 && it.target.player === e.player : e.player < 0 && it.target.object === e.prev;
}
// firstRollCode marks the first-player roll's dice (dice_rolled text).
export const firstRollCode = 'first';

// stepName names a turn step, in Go's order (rules_engine/turn.go).
export function stepName(step: number): string {
  switch (step) {
    case 0:
      return t('turn_badge.step.recharge');
    case 1:
      return t('turn_badge.step.start');
    case 2:
    case 3:
      return t('turn_badge.step.loot');
    case 4:
      return t('turn_badge.step.action');
    case 5:
      return t('turn_badge.step.end');
    case 6:
      return t('turn_badge.step.hand_size');
    case 7:
      return t('turn_badge.step.cleanup');
    case 8:
      return t('turn_badge.step.room'); // before the cleanup (R-TURN-12)
    default:
      return '';
  }
}
