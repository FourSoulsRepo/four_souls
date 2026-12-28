// The card picker's filter (ADR 038, 10): cards of the constructor's
// sets only, of the types a step offers, matched by a name search. The
// component (CardPicker.tsx) only draws what this gives.
import { inLanguage, kindOf } from '../cards';
import { constructorSets, type DeckName, type SlotId, type Zone } from './draft/model';
import type { SiteCard } from './engine';

export interface PickerFilter {
  // type keeps one card type; none keeps every type the step offers.
  type?: string;
  // query is part of the card's name, in the shown language or English.
  query?: string;
}

// Fits narrows the cards of the step's types further: e.g. only cards
// of one deck (26.8).
export type Fits = (c: SiteCard) => boolean;

// offered are the cards a step may pick: the constructor's sets, the
// step's types, front faces only (a back face is no card of its own to
// deal, ADR 023), and those that fit, when the step says.
function offered(cards: readonly SiteCard[], types: readonly string[], fits?: Fits): SiteCard[] {
  return cards.filter((c) => constructorSets.includes(c.set) && types.includes(c.type) && !c.front && (!fits || fits(c)));
}

// pickerTypes are the step's types that have a card to pick, in the
// step's order.
export function pickerTypes(cards: readonly SiteCard[], types: readonly string[], fits?: Fits): string[] {
  const have = new Set(offered(cards, types, fits).map((c) => c.type));
  return types.filter((t) => have.has(t));
}

// pickable is what the picker shows: the offered cards that match the
// filter, by their shown name.
export function pickable(cards: readonly SiteCard[], types: readonly string[], filter: PickerFilter, lang: string, fits?: Fits): SiteCard[] {
  const query = (filter.query ?? '').trim().toLocaleLowerCase(lang);
  return offered(cards, types, fits)
    .filter((c) => !filter.type || c.type === filter.type)
    .map((c) => inLanguage(c, lang))
    .filter((c) => query === '' || [c.name, c.names?.en ?? ''].some((n) => n.toLocaleLowerCase(lang).includes(query)))
    .sort((a, b) => a.name.localeCompare(b.name, lang));
}

// soulTypes are the card types the souls zone offers: the cards with a
// soul icon of their own (R-CARD-18) that a player gains as a soul:
// bosses, bonus souls, and Lost Soul, which becomes one as it enters
// play. An item that may become a soul (The Chest) is offered as an
// item.
export const soulTypes = ['Boss Card', 'Epic Boss Card', 'Bonus Soul Card', 'Lost Soul Card'];

// trinketType is the loot card type that becomes an item when it
// resolves (R-ABIL-19): the items zone offers it too (26.13).
export const trinketType = 'Trinket Card';

// zoneTypes are the card types a seat's zone offers (26.7): treasure
// cards and trinkets for items, loot cards for the hand, soulTypes for
// souls. Items and hand take the types the constructor's sets have, by
// name.
export function zoneTypes(cards: readonly SiteCard[], zone: Zone): string[] {
  if (zone === 'souls') {
    return soulTypes;
  }
  const fits = (type: string) => (zone === 'items' ? kindOf(type) === 'treasure' || type === trinketType : kindOf(type) === 'loot');
  const types = new Set(cards.filter((c) => constructorSets.includes(c.set) && fits(c.type)).map((c) => c.type));
  return [...types].sort();
}

// bonusSoulType is the card type of the bonus souls (R-SETUP-06).
export const bonusSoulType = 'Bonus Soul Card';

// slotFits says which cards a Table step slot takes (26.8): a monster
// slot a monster, a card of the monster deck with a stat block (an
// event has none and does not stay, R-CARD-09); a shop slot a card of
// the treasure deck (R-SETUP-03); the bonus souls a bonus soul. The
// deck is the engine's (cards() deck): a starting item is in none.
export function slotFits(slot: SlotId): Fits {
  switch (slot) {
    case 'monsters':
      return (c) => c.deck === 'monster' && printedHP(c) !== undefined;
    case 'shop':
      return (c) => c.deck === 'treasure';
    case 'bonusSouls':
      return (c) => c.type === bonusSoulType;
  }
}

// deckFits says which cards a deck's top takes: the cards of that deck
// (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, setup.decks; R-ZONE-04).
export function deckFits(deck: DeckName): Fits {
  return (c) => c.deck === deck;
}

// fitTypes are the card types of the constructor's sets that have a
// card that fits, sorted: the picker's types for a Table step list.
export function fitTypes(cards: readonly SiteCard[], fits: Fits): string[] {
  return [...new Set(cards.filter((c) => constructorSets.includes(c.set) && !c.front && fits(c)).map((c) => c.type))].sort();
}

// printedHP is a card's printed HP (its HP stat): a character's or a
// monster's; undefined when it has none.
export function printedHP(card: SiteCard): number | undefined {
  const hp = Number.parseInt(card.stats.find((s) => s.name === 'HP')?.value ?? '', 10);
  return Number.isInteger(hp) ? hp : undefined;
}
