import { describe, expect, it } from 'vitest';
import type { SiteCard } from './engine';
import { pickable, pickerTypes } from './picker';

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
