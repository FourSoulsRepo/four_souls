// Helpers the constructor's steps share (ADR 038): reading a number
// field, the notes of cards with no copy left, the engine's HP, card
// names, and option labels.
import { inLanguage } from '../src/cards';
import { language, t } from '../src/i18n';
import { cardCounts, holderOf, seatCards, seatOf, stackCards, stackOf, tableCards, type CopiesOf, type Draft } from './draft/model';
import { monsterHPs, seatHPs, type Loaded, type SiteCard } from './engine';

// whole reads a number field: a whole number from min to max, else
// undefined.
export function whole(value: string, min: number, max: number): number | undefined {
  const n = Number(value);
  return value !== '' && Number.isInteger(n) ? Math.min(Math.max(n, min), max) : undefined;
}

// takenNotes notes the cards with no copy left (26.7, 26.8, 26.9): the
// player who has a single copy, or that it is on the stack or the
// table; or that every copy is in use. The count covers the seats, the
// table and the stack alike.
export function takenNotes(draft: Draft, copiesOf: CopiesOf): Map<string, string> {
  const taken = new Map<string, string>();
  for (const [ref, k] of cardCounts(draft)) {
    if (k < copiesOf(ref)) {
      continue;
    }
    const at = holderOf(draft, ref);
    if (copiesOf(ref) > 1) {
      taken.set(ref, t('site.build.picker.no_copy'));
    } else if (at === undefined && stackCards(draft).includes(ref)) {
      taken.set(ref, t('site.build.picker.on_stack'));
    } else {
      taken.set(ref, at === undefined ? t('site.build.picker.on_table') : t('site.build.picker.taken', { n: at + 1 }));
    }
  }
  return taken;
}

// countHP asks the engine for each seat's max HP (fourSouls.hp) of a
// payload: hp, or the error that keeps the printed HP.
export function countHP(loaded: Loaded, payload: string): { hp?: number[]; error?: string } {
  try {
    return { hp: seatHPs(loaded.engine, payload) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

// countMonsterHP asks the engine for each monster slot card's max HP
// (fourSouls.monsterHP) of a payload: hp, or the error that keeps the
// printed HP.
export function countMonsterHP(loaded: Loaded, payload: string): { hp?: number[]; error?: string } {
  try {
    return { hp: monsterHPs(loaded.engine, payload) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

// CardLookup finds a card by its ref: the card, its name in the shown
// language (an unknown card's is its ref) and its copies in its set.
export interface CardLookup {
  byRef: Map<string, SiteCard>;
  nameOf: (ref: string) => string;
  copiesOf: CopiesOf;
}

export function cardLookup(cards: readonly SiteCard[]): CardLookup {
  const byRef = new Map(cards.map((c) => [c.ref, c]));
  return {
    byRef,
    nameOf: (ref) => {
      const card = byRef.get(ref);
      return card ? inLanguage(card, language()).name : ref;
    },
    copiesOf: (ref) => byRef.get(ref)?.copies ?? 1,
  };
}

// seatOption names a seat in a list of the page: its number and character.
export function seatOption(d: Draft, seat: number, nameOf: CardLookup['nameOf']): string {
  return t('site.build.cards.seat_option', { n: seat + 1, character: nameOf(seatOf(d, seat).character ?? '') });
}

// playerLabel is a seat's option label: "player 2 (maggy)" (wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, action.choices).
export function playerLabel(d: Draft, seat: number): string {
  return `player ${String(seat + 1)} (${seatOf(d, seat).character ?? ''})`;
}

// labelSuggestions are option labels a choice often takes: each player,
// each card the draft puts out, and each dice roll on the stack. They
// only help typing; the page never predicts a prompt.
export function labelSuggestions(d: Draft): string[] {
  const players = Array.from({ length: d.players ?? 0 }, (_, i) => playerLabel(d, i));
  const characters = Array.from({ length: d.players ?? 0 }, (_, i) => seatOf(d, i).character ?? '').filter((c) => c !== '');
  const rolls = stackOf(d).flatMap((item) => (item.kind === 'roll' || item.kind === 'attack_roll' ? [`ask.roll_of ${String(item.roll ?? 1)}`] : []));
  return [...new Set([...players, ...rolls, ...characters, ...seatCards(d), ...tableCards(d), ...stackCards(d)])];
}
