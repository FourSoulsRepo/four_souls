import { describe, expect, it } from 'vitest';
import { addCard, addDeckCard, addSlotCard } from './edit';
import { canDeclare, cardCounts, holderOf, minCount, overCopies, takenCharacters, type Draft } from './model';
import { buildPayload } from './payload';
import { stepDone, stepOpen, stepProblem } from './steps';
import { four, withD6 } from './testDrafts';

describe('characters and their starting items (26.5)', () => {
  it('a character sits at one seat: the others within the count take it', () => {
    expect([...takenCharacters(four, 0)]).toEqual([
      ['maggy', 1],
      ['cain', 2],
      ['judas', 3],
    ]);
    // Seat 4 is beyond the count of 3: its character is free.
    expect([...takenCharacters({ ...four, players: 3 }, 0).keys()]).toEqual(['maggy', 'cain']);
  });
});

// The Stage step (26.6). Defaults and limits from the wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md: setup.active (the open action phase with one loot
// play, attack and purchase), its Windows table and its notes.
describe('stage: the active player and the window (26.6)', () => {
  it('a declaration needs one of its kind left (R-TURN-07, R-SHOP-05)', () => {
    expect(canDeclare({}, 'attack')).toBe(true);
    expect(canDeclare({ attacks: 0 }, 'attack')).toBe(false);
    expect(canDeclare({ attacks: 0 }, 'purchase')).toBe(true);
    expect(buildPayload({ players: 2, declared: 'attack', attacks: 0 }).setup).toEqual({ players: [{}, {}], attacks: 0 });
    expect(minCount({ declared: 'attack' }, 'attacks')).toBe(1);
    expect(minCount({ declared: 'attack' }, 'purchases')).toBe(0);
    expect(minCount({ declared: 'purchase', phase: 'end' }, 'purchases')).toBe(0);
  });
});

// The Players' cards step (26.7). Field names and shapes from the wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md: Fields (setup.players[]) and Counters.
describe("players' cards (26.7)", () => {
  const two = withD6;

  it('a card is in one place only, unless the set has more copies; seats beyond the count do not count', () => {
    // b2.json copies: A Penny! 6, The D6 1.
    const copiesOf = (ref: string) => (ref === 'a_penny' ? 6 : 1);
    let d: Draft = { ...two, players: 3, seats: [...(two.seats ?? []), { character: 'cain', items: ['the_d6'] }] };
    d = addCard(addCard(d, 1, 'hand', 'a_penny'), 0, 'hand', 'a_penny');
    expect([...cardCounts(d)]).toEqual([
      ['the_d6', 2],
      ['a_penny', 2],
    ]);
    expect(overCopies(d, copiesOf)).toEqual(['the_d6']);
    expect(holderOf(d, 'the_d6')).toBe(0);
    expect(holderOf(d, 'a_penny')).toBe(0);
    expect(holderOf(d, 'bomb')).toBeUndefined();
    expect(stepProblem('cards', d, copiesOf)).toBe(true);
    expect(stepDone('cards', d, copiesOf)).toBe(false);
    // Without the card data the step can't tell.
    expect(stepProblem('cards', d)).toBe(false);
    // 2 players: seat 3 is beyond the count.
    const two2 = { ...d, players: 2 };
    expect(overCopies(two2, copiesOf)).toEqual([]);
    expect(stepDone('cards', two2, copiesOf)).toBe(true);
    // Later steps need only Characters (ADR 038, 9.4).
    expect(stepOpen('table', d)).toBe(true);
  });
});

// The Table step (26.8): the cards no player controls. Field names and
// forms from the wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md Fields; slot counts from the
// rules: 2 monster slots (R-SETUP-04), 2 shop slots (R-SETUP-03), 3
// active bonus souls (R-SETUP-06).
describe('table (26.8)', () => {
  const two = withD6;

  it('copies count the seats and the table together; each step marks its own cards', () => {
    // b2.json copies: The D6 1, Bomb 4, Fly 1.
    const copiesOf = (ref: string) => (ref === 'bomb' ? 4 : 1);
    let d = addDeckCard(two, 'treasure', 'the_d6');
    expect([...cardCounts(d)]).toEqual([['the_d6', 2]]);
    expect(overCopies(d, copiesOf)).toEqual(['the_d6']);
    expect(stepProblem('table', d, copiesOf)).toBe(true);
    expect(stepProblem('cards', d, copiesOf)).toBe(true);
    expect(stepDone('table', d, copiesOf)).toBe(false);
    // A card only the table has twice marks the Table step alone.
    d = addSlotCard(addDeckCard(two, 'monster', 'fly'), 'monsters', 'fly');
    expect(stepProblem('table', d, copiesOf)).toBe(true);
    expect(stepProblem('cards', d, copiesOf)).toBe(false);
    expect(holderOf(d, 'fly')).toBeUndefined();
    d = addDeckCard(addDeckCard(two, 'loot', 'bomb'), 'loot', 'bomb');
    expect(stepDone('table', d, copiesOf)).toBe(true);
    // Without the card data the step can't tell.
    expect(stepDone('table', addDeckCard(two, 'treasure', 'the_d6'))).toBe(true);
    // Later steps still need only Characters (ADR 038, 9.4).
    expect(stepOpen('stack', addDeckCard(two, 'treasure', 'the_d6'))).toBe(true);
  });
});
