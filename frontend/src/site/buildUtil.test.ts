import { describe, expect, it } from 'vitest';
import { cardLookup, labelSuggestions, playerLabel } from './buildUtil';
import { withLuckyFoot } from './draft/testDrafts';
import type { SiteCard } from './engine';

describe('option labels (26.9)', () => {
  const two = withLuckyFoot;

  it('suggests the labels of players, rolls and cards', () => {
    expect(playerLabel(two, 1)).toBe('player 2 (maggy)');
    const labels = labelSuggestions({ ...two, stack: [{ kind: 'roll', roll: 2 }], monsters: ['fly'] });
    expect(labels).toEqual(expect.arrayContaining(['player 1 (isaac)', 'player 2 (maggy)', 'ask.roll_of 2', 'lucky_foot', 'bomb', 'fly']));
  });
});

describe('card lookup (FR-106)', () => {
  it('gives a card, its name and its copies; an unknown ref is its own name, with one copy', () => {
    // b2.json: Bomb! has 4 copies. A card with no copies has 1 (website.Card).
    const bomb = { ref: 'bomb', name: 'Bomb!', copies: 4 } as SiteCard;
    const { byRef, nameOf, copiesOf } = cardLookup([bomb, { ref: 'x', name: 'X' } as SiteCard]);
    expect(byRef.get('bomb')).toBe(bomb);
    expect([nameOf('bomb'), nameOf('gone')]).toEqual(['Bomb!', 'gone']);
    expect([copiesOf('bomb'), copiesOf('x'), copiesOf('gone')]).toEqual([4, 1, 1]);
  });
});
