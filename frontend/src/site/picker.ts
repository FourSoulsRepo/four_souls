// The card picker's filter (ADR 038, 10): cards of the constructor's
// sets only, of the types a step offers, matched by a name search. The
// component (CardPicker.tsx) only draws what this gives.
import { inLanguage, kindOf } from '../cards';
import { constructorSets, type Zone } from './draft';
import type { SiteCard } from './engine';

export interface PickerFilter {
  // type keeps one card type; none keeps every type the step offers.
  type?: string;
  // query is part of the card's name, in the shown language or English.
  query?: string;
}

// offered are the cards a step may pick: the constructor's sets, the
// step's types, front faces only (a back face is no card of its own to
// deal, ADR 023).
function offered(cards: readonly SiteCard[], types: readonly string[]): SiteCard[] {
  return cards.filter((c) => constructorSets.includes(c.set) && types.includes(c.type) && !c.front);
}

// pickerTypes are the step's types that have a card to pick, in the
// step's order.
export function pickerTypes(cards: readonly SiteCard[], types: readonly string[]): string[] {
  const have = new Set(offered(cards, types).map((c) => c.type));
  return types.filter((t) => have.has(t));
}

// pickable is what the picker shows: the offered cards that match the
// filter, by their shown name.
export function pickable(cards: readonly SiteCard[], types: readonly string[], filter: PickerFilter, lang: string): SiteCard[] {
  const query = (filter.query ?? '').trim().toLocaleLowerCase(lang);
  return offered(cards, types)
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

// characterHP is a character's printed HP (its HP stat); undefined when
// it has none.
export function characterHP(card: SiteCard): number | undefined {
  const hp = Number.parseInt(card.stats.find((s) => s.name === 'HP')?.value ?? '', 10);
  return Number.isInteger(hp) ? hp : undefined;
}
