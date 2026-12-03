// The card picker's filter (ADR 038, 10): cards of the constructor's
// sets only, of the types a step offers, matched by a name search. The
// component (CardPicker.tsx) only draws what this gives.
import { inLanguage } from '../cards';
import { constructorSets } from './draft';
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
