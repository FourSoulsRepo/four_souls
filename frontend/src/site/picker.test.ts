import { describe, expect, it } from 'vitest';
import type { SiteCard } from './engine';
import { characterHP, pickable, pickerTypes, soulTypes, trinketType, zoneTypes } from './picker';

function card(ref: string, set: string, type: string, name: string, more: Partial<SiteCard> = {}): SiteCard {
  return { ref, set, type, name, names: { en: name }, effects: [], footnotes: [], stats: [], rewards: [], image: '', ...more };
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
    expect(characterHP(zoneCards[5])).toBe(2);
    expect(characterHP(zoneCards[0])).toBeUndefined();
  });
});
