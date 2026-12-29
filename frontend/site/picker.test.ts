import { describe, expect, it } from 'vitest';
import contract from '../src/contract.json';
import type { SiteCard } from './engine';
import { bonusSoulType, deckFits, fitTypes, pickable, pickerTypes, printedHP, slotFits, soulTypes, trinketType, zoneTypes } from './picker';
import { must } from '../src/testing';

// kinds are the types' kinds, as Go sends them.
const kinds = new Map(Object.entries({ ...contract.card_kinds, 'Loot Card': 'loot' }));

function card(ref: string, set: string, type: string, name: string, more: Partial<SiteCard> = {}): SiteCard {
  return { ref, set, type, kind: kinds.get(type) ?? '', name, names: { en: name }, effects: [], footnotes: [], stats: [], rewards: [], image: '', ...more };
}

const cards: SiteCard[] = [
  card('maggy', 'b2', 'Character Card', 'Maggy', { names: { en: 'Maggy', ru: 'Магдалина' } }),
  card('isaac', 'b2', 'Character Card', 'Isaac'),
  card('the_d6', 'b2', 'Eternal Treasure Card', 'The D6'),
  card('a_penny', 'b2', 'Loot Card', 'A Penny!'),
  card('the_keeper', 'g2', 'Character Card', 'The Keeper'),
  card('back_face', 'b2', 'Character Card', 'Back', { front: 'isaac' }),
];

describe('card picker filter (ADR 038, 10)', () => {
  it('offers the constructor sets and the step types only, front faces only, by name', () => {
    expect(pickable(cards, ['Character Card'], {}, 'en').map((c) => c.ref)).toEqual(['isaac', 'maggy']);
  });

  it('the type filter keeps one type', () => {
    const types = ['Character Card', 'Eternal Treasure Card', 'Loot Card'];
    expect(pickable(cards, types, {}, 'en')).toHaveLength(4);
    expect(pickable(cards, types, { type: 'Loot Card' }, 'en').map((c) => c.ref)).toEqual(['a_penny']);
    expect(pickerTypes(cards, ['Room Card', ...types])).toEqual(types);
  });

  it('the search matches part of the name, any case, in the shown language or English', () => {
    expect(pickable(cards, ['Character Card'], { query: ' SAA ' }, 'en').map((c) => c.ref)).toEqual(['isaac']);
    expect(pickable(cards, ['Character Card'], { query: 'магд' }, 'ru').map((c) => c.name)).toEqual(['Магдалина']);
    expect(pickable(cards, ['Character Card'], { query: 'maggy' }, 'ru').map((c) => c.ref)).toEqual(['maggy']);
    expect(pickable(cards, ['Character Card'], { query: 'nobody' }, 'en')).toEqual([]);
  });
});

describe("players' cards zones (26.7)", () => {
  const zoneCards: SiteCard[] = [
    card('boomerang', 'b2', 'Active Treasure Card', 'Boomerang'),
    card('the_d6', 'b2', 'Eternal Treasure Card', 'The D6'),
    card('a_penny', 'b2', '1 Cent Card', 'A Penny!'),
    card('lost_soul', 'b2', 'Lost Soul Card', 'Lost Soul'),
    card('monstro', 'b2', 'Boss Card', 'Monstro'),
    card('isaac', 'b2', 'Character Card', 'Isaac', { stats: [{ name: 'HP', value: '2' }, { name: 'ATK', value: '1' }] }),
    card('gold_treasure', 'g2', 'Passive Treasure Card', 'Not offered'),
    card('bloody_penny', 'b2', trinketType, 'Bloody Penny'),
  ];

  it('items take treasure cards and trinkets (26.13), the hand loot cards, of the constructor sets', () => {
    expect(zoneTypes(zoneCards, 'items')).toEqual(['Active Treasure Card', 'Eternal Treasure Card', trinketType]);
    expect(zoneTypes(zoneCards, 'hand')).toEqual(['1 Cent Card', 'Lost Soul Card', trinketType]);
  });

  it('souls take the cards with a soul icon of their own (R-CARD-18)', () => {
    expect(zoneTypes(zoneCards, 'souls')).toBe(soulTypes);
    expect(pickable(zoneCards, soulTypes, {}, 'en').map((c) => c.ref)).toEqual(['lost_soul', 'monstro']);
  });

  it("a character's HP is its HP stat", () => {
    expect(printedHP(must(zoneCards[5]))).toBe(2);
    expect(printedHP(must(zoneCards[0]))).toBeUndefined();
  });
});

// The Table step's lists (26.8). Decks as cards() gives them (the
// engine's): a starting item is in no deck (R-SETUP-07); a monster and
// an event share the monster deck, and only a monster has a stat block
// (R-CARD-09).
describe('table lists (26.8)', () => {
  const hp = (n: string) => ({ stats: [{ name: 'HP', value: n }] });
  const tableCards: SiteCard[] = [
    card('fly', 'b2', 'Basic Monster Card', 'Fly', { deck: 'monster', ...hp('1') }),
    card('monstro', 'b2', 'Boss Card', 'Monstro', { deck: 'monster', ...hp('4') }),
    card('chest', 'b2', 'Good Event Card', 'Chest', { deck: 'monster' }),
    card('boomerang', 'b2', 'Active Treasure Card', 'Boomerang', { deck: 'treasure' }),
    card('the_d6', 'b2', 'Eternal Treasure Card', 'The D6'),
    card('a_penny', 'b2', '1 Cent Card', 'A Penny!', { deck: 'loot' }),
    card('soul_of_greed', 'b2', bonusSoulType, 'Soul of Greed'),
    card('g2_fly', 'g2', 'Basic Monster Card', 'Not offered', { deck: 'monster', ...hp('1') }),
  ];
  const refs = (fits: ReturnType<typeof deckFits>) => pickable(tableCards, fitTypes(tableCards, fits), {}, 'en', fits).map((c) => c.ref);

  it('a monster slot takes monsters, not events', () => {
    expect(refs(slotFits('monsters'))).toEqual(['fly', 'monstro']);
    expect(fitTypes(tableCards, slotFits('monsters'))).toEqual(['Basic Monster Card', 'Boss Card']);
  });

  it('a shop slot takes treasure deck cards, not a starting item', () => {
    expect(refs(slotFits('shop'))).toEqual(['boomerang']);
  });

  it('the bonus souls take bonus souls', () => {
    expect(refs(slotFits('bonusSouls'))).toEqual(['soul_of_greed']);
  });

  it("a deck's top takes that deck's cards, events too", () => {
    expect(refs(deckFits('monster'))).toEqual(['chest', 'fly', 'monstro']);
    expect(refs(deckFits('treasure'))).toEqual(['boomerang']);
    expect(refs(deckFits('loot'))).toEqual(['a_penny']);
    expect(pickerTypes(tableCards, ['Good Event Card', 'Boss Card'], deckFits('loot'))).toEqual([]);
  });

  it("a monster's HP is its HP stat", () => {
    expect(printedHP(must(tableCards[1]))).toBe(4);
    expect(printedHP(must(tableCards[2]))).toBeUndefined();
  });
});
