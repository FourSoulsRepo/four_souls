import { describe, expect, it } from 'vitest';
import {
  addCard,
  addCounter,
  addDeckCard,
  addRoll,
  addSlotCard,
  addStackItem,
  addTableCounter,
  fitDamage,
  fitMonsterDamage,
  moveDeckCard,
  moveStackItem,
  removeCard,
  removeCounter,
  removeDeckCard,
  removeItem,
  removeRoll,
  removeStackItem,
  removeTableCounter,
  setCharacter,
  setCounter,
  setDamage,
  setDead,
  setMonsterDamage,
  setRoll,
  setStackItem,
  setTableCounter,
} from './edit';
import { cardCounts, maxDamage, maxMonsterDamage, type Draft } from './model';
import { buildPayload } from './payload';
import { withD6, withLuckyFoot } from './testDrafts';

// Starting items as card_db relates them (b2.json "related"): Isaac's is
// The D6, Maggy's Yum Heart, Cain's Sleight of Hand. Eden's card text
// has her choose one in the game, so she has none here.
const starting = new Map([
  ['isaac', 'the_d6'],
  ['maggy', 'yum_heart'],
  ['cain', 'sleight_of_hand'],
]);
const startingItemOf = (ref: string) => starting.get(ref);

describe('characters and their starting items (26.5)', () => {
  it('a character brings its starting item as an eternal item', () => {
    const d = setCharacter({ players: 2 }, 1, 'maggy', startingItemOf);
    expect(d.seats).toEqual([{}, { character: 'maggy', items: ['yum_heart'], eternal: ['yum_heart'] }]);
    expect(buildPayload(d).setup.players).toEqual([{}, { character: 'maggy', items: ['yum_heart'], eternal: ['yum_heart'] }]);
  });

  it('a character with no fixed starting item brings none', () => {
    expect(setCharacter({ players: 2 }, 0, 'eden', startingItemOf).seats).toEqual([{ character: 'eden' }]);
  });

  it('another character takes the old starting item out and keeps other items', () => {
    const d: Draft = { players: 2, seats: [{ character: 'isaac', items: ['the_d6', 'razor'], eternal: ['the_d6'] }] };
    expect(setCharacter(d, 0, 'cain', startingItemOf).seats?.[0]).toEqual({ character: 'cain', items: ['sleight_of_hand', 'razor'], eternal: ['sleight_of_hand'] });
    expect(setCharacter(d, 0, 'eden', startingItemOf).seats?.[0]).toEqual({ character: 'eden', items: ['razor'] });
    expect(setCharacter(d, 0, 'isaac', startingItemOf)).toBe(d);
  });

  it('a removed starting item stays out of the payload', () => {
    const d = removeItem(setCharacter({ players: 2 }, 0, 'isaac', startingItemOf), 0, 'the_d6');
    expect(d.seats?.[0]).toEqual({ character: 'isaac' });
    expect(buildPayload(d).setup.players?.[0]).toEqual({ character: 'isaac' });
  });
});

// The Players' cards step (26.7). Field names and shapes from the wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md: Fields (setup.players[]) and Counters.
describe("players' cards (26.7)", () => {
  const two = withD6;

  it('removing the last copy of an eternal item takes it out of eternal; one of two leaves it', () => {
    expect(removeCard(two, 0, 'items', 0).seats?.[0]).toEqual({ character: 'isaac' });
    const both = addCard(two, 0, 'items', 'the_d6');
    expect(removeCard(both, 0, 'items', 0).seats?.[0]).toEqual({ character: 'isaac', items: ['the_d6'], eternal: ['the_d6'] });
    // Removing in the hand takes the one at that place.
    const hand = addCard(addCard(two, 1, 'hand', 'bomb'), 1, 'hand', 'a_penny');
    expect(removeCard(hand, 1, 'hand', 0).seats?.[1]).toEqual({ character: 'maggy', hand: ['a_penny'] });
    expect(removeCard(hand, 1, 'hand', 5)).toBe(hand);
  });

  it('counters: on the character, an item, a soul or the player; a plain one has no name', () => {
    let d = addCounter(two, 0, { card: 'character', count: 1 });
    d = setCounter(d, 0, 0, { card: 'the_d6', name: '  ', count: 4 });
    expect(buildPayload(d).setup.players?.[0].counters).toEqual([{ card: 'the_d6', count: 4 }]);
    d = addCounter(d, 0, { card: 'monstro', count: 1 });
    expect(buildPayload(d).setup.players?.[0].counters).toEqual([{ card: 'the_d6', count: 4 }]);
    d = addCard(d, 0, 'souls', 'monstro');
    expect(buildPayload(d).setup.players?.[0].counters).toEqual([
      { card: 'the_d6', count: 4 },
      { card: 'monstro', count: 1 },
    ]);
    expect(removeCounter(d, 0, 0).seats?.[0].counters).toEqual([{ card: 'monstro', count: 1 }]);
  });

  it('damage: below the HP alive (R-DEATH-01), up to it dead (R-DEATH-18)', () => {
    expect(maxDamage(2, false)).toBe(1);
    expect(maxDamage(2, true)).toBe(2);
    expect(maxDamage(0, false)).toBe(0);
    // Alive again: the damage that would kill goes down to HP - 1.
    const dead = setDamage(setDead(two, 1, true, 2), 1, 2);
    expect(setDead(dead, 1, false, 2).seats?.[1]).toEqual({ character: 'maggy', damage: 1 });
  });

  it('damage fits a lower HP: an HP item removed (26.13)', () => {
    // Maggy with 3 HP (an item gave 1) and 2 damage; the item goes: HP 2.
    const hurt = setDamage(two, 1, 2);
    expect(fitDamage(hurt, 1, 3)).toBe(hurt);
    expect(fitDamage(hurt, 1, 2).seats?.[1]).toEqual({ character: 'maggy', damage: 1 });
    // A dead player keeps up to the HP (R-DEATH-18).
    const dead = setDead(hurt, 1, true, 3);
    expect(fitDamage(dead, 1, 2)).toBe(dead);
    expect(fitDamage(dead, 1, 1).seats?.[1]).toEqual({ character: 'maggy', damage: 1, dead: true });
  });
});

// The Table step (26.8): the cards no player controls. Field names and
// forms from the wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md Fields; slot counts from the
// rules: 2 monster slots (R-SETUP-04), 2 shop slots (R-SETUP-03), 3
// active bonus souls (R-SETUP-06).
describe('table (26.8)', () => {
  const two = withD6;

  it('a slot list takes as many cards as a game starts with', () => {
    let d = addSlotCard(addSlotCard(two, 'monsters', 'fly'), 'monsters', 'dip');
    expect(addSlotCard(d, 'monsters', 'pooter')).toBe(d);
    d = addSlotCard(addSlotCard(addSlotCard(two, 'bonusSouls', 'a'), 'bonusSouls', 'b'), 'bonusSouls', 'c');
    expect(addSlotCard(d, 'bonusSouls', 'd').bonusSouls).toEqual(['a', 'b', 'c']);
    expect(addSlotCard(addSlotCard(addSlotCard(two, 'shop', 'a'), 'shop', 'b'), 'shop', 'c').shop).toEqual(['a', 'b']);
  });

  it('counters change and go', () => {
    let d = addTableCounter(addSlotCard(two, 'monsters', 'fly'), { card: 'fly', count: 1 });
    d = setTableCounter(d, 0, { card: 'fly', count: 4 });
    expect(buildPayload(d).setup.counters).toEqual([{ card: 'fly', count: 4 }]);
    expect(removeTableCounter(d, 0).tableCounters).toBeUndefined();
  });

  it('monster damage leaves at least 1 HP (engine wiki Situation payload, monster_damage)', () => {
    expect(maxMonsterDamage(3)).toBe(2);
    expect(maxMonsterDamage(1)).toBe(0);
    expect(setMonsterDamage({ monsterDamage: { fly: 1 } }, 'fly', 0)).toEqual({});
    const d = setMonsterDamage(addSlotCard(two, 'monsters', 'big_spider'), 'big_spider', 2);
    expect(fitMonsterDamage(d, () => 3)).toBe(d);
    expect(fitMonsterDamage(d, () => 2).monsterDamage).toEqual({ big_spider: 1 });
    // An HP the engine did not give keeps the damage.
    expect(fitMonsterDamage(d, () => undefined)).toBe(d);
  });

  it('deck tops: top first, moved up and down, removed', () => {
    let d = addDeckCard(addDeckCard(addDeckCard(two, 'treasure', 'a'), 'treasure', 'b'), 'treasure', 'c');
    expect(d.decks).toEqual({ treasure: ['a', 'b', 'c'] });
    d = moveDeckCard(d, 'treasure', 2, -1);
    expect(d.decks?.treasure).toEqual(['a', 'c', 'b']);
    d = moveDeckCard(d, 'treasure', 0, 1);
    expect(d.decks?.treasure).toEqual(['c', 'a', 'b']);
    expect(moveDeckCard(d, 'treasure', 0, -1)).toBe(d);
    expect(moveDeckCard(d, 'treasure', 2, 1)).toBe(d);
    d = removeDeckCard(removeDeckCard(removeDeckCard(d, 'treasure', 1), 'treasure', 0), 'treasure', 0);
    expect(d.decks).toBeUndefined();
    expect(buildPayload(d).setup.decks).toBeUndefined();
  });

  it('rolls: in order, each 1 to 6 (R-DICE-01)', () => {
    let d = addRoll(addRoll(two, 1), 1);
    d = setRoll(d, 1, 6);
    expect(buildPayload(d).setup.rolls).toEqual([1, 6]);
    d = removeRoll(d, 0);
    expect(d.rolls).toEqual([6]);
    expect(removeRoll(d, 0).rolls).toBeUndefined();
  });
});

describe('stack, priority and goal in the draft (26.9)', () => {
  const two = withLuckyFoot;

  it('adds, moves and removes items; an empty stack leaves the draft', () => {
    let d = addStackItem({ ...two, active: 1 }, 'roll');
    d = addStackItem(d, 'play');
    expect(d.stack).toEqual([
      { kind: 'roll', owner: 1, roll: 1 },
      { kind: 'play', owner: 1 },
    ]);
    d = setStackItem(d, 1, { kind: 'play', owner: 0, card: 'a_penny' });
    d = moveStackItem(d, 0, 1);
    expect(d.stack?.map((x) => x.kind)).toEqual(['play', 'roll']);
    expect(moveStackItem(d, 1, 1)).toBe(d);
    expect(cardCounts(d).get('a_penny')).toBe(1);
    d = removeStackItem(removeStackItem(d, 0), 0);
    expect(d.stack).toBeUndefined();
  });
});
