import { describe, expect, it } from 'vitest';
import { labelSuggestions, playerLabel } from './buildUtil';
import { withLuckyFoot } from './draft/testDrafts';

describe('option labels (26.9)', () => {
  const two = withLuckyFoot;

  it('suggests the labels of players, rolls and cards', () => {
    expect(playerLabel(two, 1)).toBe('player 2 (maggy)');
    const labels = labelSuggestions({ ...two, stack: [{ kind: 'roll', roll: 2 }], monsters: ['fly'] });
    expect(labels).toEqual(expect.arrayContaining(['player 1 (isaac)', 'player 2 (maggy)', 'ask.roll_of 2', 'lucky_foot', 'bomb', 'fly']));
  });
});
