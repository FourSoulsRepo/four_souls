import { describe, expect, it } from 'vitest';
import {
  addCard,
  addCounter,
  addDeckCard,
  addRoll,
  addSlotCard,
  addTableCounter,
  buildPayload,
  canDeclare,
  cardCounts,
  decodeDraft,
  encodeDraft,
  fitDamage,
  fitMonsterDamage,
  holderOf,
  maxDamage,
  maxMonsterDamage,
  minCount,
  moveDeckCard,
  overCopies,
  readDraft,
  removeCard,
  removeCounter,
  removeDeckCard,
  removeItem,
  removeRoll,
  removeSlotCard,
  removeTableCounter,
  setCents,
  setCharacter,
  setCounter,
  setDamage,
  setDead,
  setDeactivated,
  setMonsterDamage,
  setRoll,
  setTableCounter,
  stepDone,
  stepNeeds,
  stepOpen,
  stepProblem,
  steps,
  takenCharacters,
  twiceAt,
  type Draft,
} from './draft';
import { encodePayload } from './link';

const four: Draft = {
  players: 4,
  seats: [{ character: 'isaac' }, { character: 'maggy' }, { character: 'cain' }, { character: 'judas' }],
};

describe('wizard draft (ADR 038, 7)', () => {
  it('decode gives back what encode got', async () => {
    const data = await encodeDraft(four);
    expect(data).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(await decodeDraft(data)).toEqual(four);
  });

  it('an empty draft is no data, and no data is an empty draft', async () => {
    expect(await encodeDraft({})).toBe('');
    expect(await decodeDraft('')).toEqual({});
  });

  it('a cut link fails to decode', async () => {
    const data = await encodeDraft(four);
    await expect(decodeDraft(data.slice(0, data.length / 2))).rejects.toThrow();
  });

  it('keeps known fields only: a later field or a wrong value is left out', async () => {
    const later = JSON.stringify({ players: 3, stage: { active: 1 }, seats: [{ character: 'isaac', pile: ['bomb'] }, 'x', { character: 5 }] });
    expect(await decodeDraft(await encodePayload(later))).toEqual({ players: 3, seats: [{ character: 'isaac' }, {}, {}] });
    expect(readDraft({ players: 5 })).toEqual({});
    expect(readDraft({ players: 1 })).toEqual({});
    expect(readDraft({ players: 2.5 })).toEqual({});
    expect(readDraft(null)).toEqual({});
    expect(readDraft({ seats: [{}, {}, {}, {}, { character: 'eve' }] }).seats).toHaveLength(4);
  });
});

describe('payload from the draft (ADR 038, 7)', () => {
  it('has the constructor sets and no players before the count is set', () => {
    expect(buildPayload({})).toEqual({ sets: ['b2'], setup: {} });
  });

  it('has one player per seat of the count', () => {
    expect(buildPayload({ players: 2 })).toEqual({ sets: ['b2'], setup: { players: [{}, {}] } });
    expect(buildPayload(four).setup.players).toEqual([{ character: 'isaac' }, { character: 'maggy' }, { character: 'cain' }, { character: 'judas' }]);
  });

  it('3 players leave seat 4 out of the payload, but in the draft', () => {
    const three = { ...four, players: 3 };
    expect(buildPayload(three).setup.players).toEqual([{ character: 'isaac' }, { character: 'maggy' }, { character: 'cain' }]);
    expect(three.seats?.[3]).toEqual({ character: 'judas' });
    expect(buildPayload({ ...three, players: 4 }).setup.players?.[3]).toEqual({ character: 'judas' });
  });
});

describe('step needs (ADR 038, 9)', () => {
  it('lists all eight steps in order', () => {
    expect(steps).toEqual(['players', 'characters', 'stage', 'cards', 'table', 'stack', 'goal', 'review']);
  });

  it('Characters needs Players; every later step needs Characters', () => {
    expect(stepNeeds('players')).toEqual([]);
    expect(stepNeeds('characters')).toEqual(['players']);
    for (const s of steps.slice(2)) {
      expect(stepNeeds(s), s).toContain('characters');
    }
  });

  it('an empty draft opens Players only', () => {
    expect(steps.filter((s) => stepOpen(s, {}))).toEqual(['players']);
  });

  it('a player count opens Characters', () => {
    expect(stepDone('players', { players: 3 })).toBe(true);
    expect(steps.filter((s) => stepOpen(s, { players: 3 }))).toEqual(['players', 'characters']);
  });

  it('a character on every seat of the count opens the rest', () => {
    const partial: Draft = { players: 3, seats: [{ character: 'isaac' }, { character: 'maggy' }] };
    expect(stepDone('characters', partial)).toBe(false);
    expect(stepOpen('stage', partial)).toBe(false);
    // Seat 4 is beyond the count: it needs no character.
    expect(stepDone('characters', { ...four, players: 2, seats: [{ character: 'isaac' }, { character: 'maggy' }, {}, {}] })).toBe(true);
    expect(steps.every((s) => stepOpen(s, four))).toBe(true);
  });
});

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
  it('an old link without items still decodes as it was', async () => {
    const old = await encodePayload(JSON.stringify({ players: 2, seats: [{ character: 'isaac' }, { character: 'maggy' }] }));
    expect(await decodeDraft(old)).toEqual({ players: 2, seats: [{ character: 'isaac' }, { character: 'maggy' }] });
  });

  it('items and eternal round-trip; non-strings are left out', async () => {
    const d: Draft = { players: 2, seats: [{ character: 'isaac', items: ['the_d6'], eternal: ['the_d6'] }, {}] };
    expect(await decodeDraft(await encodeDraft(d))).toEqual(d);
    expect(readDraft({ seats: [{ items: ['a', 3, ''], eternal: 'x' }] })).toEqual({ seats: [{ items: ['a'] }] });
  });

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

  it('an eternal card the seat does not have is left out of the payload', () => {
    const d: Draft = { players: 2, seats: [{ character: 'isaac', items: ['razor'], eternal: ['the_d6'] }] };
    expect(buildPayload(d).setup.players?.[0]).toEqual({ character: 'isaac', items: ['razor'] });
  });

  it('a character sits at one seat: the others within the count take it', () => {
    expect([...takenCharacters(four, 0)]).toEqual([
      ['maggy', 1],
      ['cain', 2],
      ['judas', 3],
    ]);
    // Seat 4 is beyond the count of 3: its character is free.
    expect([...takenCharacters({ ...four, players: 3 }, 0).keys()]).toEqual(['maggy', 'cain']);
  });

  it('a character twice within the count leaves Characters undone', () => {
    const d: Draft = { players: 3, seats: [{ character: 'isaac' }, { character: 'maggy' }, { character: 'cain' }, { character: 'isaac' }] };
    expect(stepDone('characters', d)).toBe(true);
    const all = { ...d, players: 4 };
    expect(twiceAt(all, 3)).toBe(true);
    expect(twiceAt(all, 0)).toBe(false);
    expect(stepDone('characters', all)).toBe(false);
    expect(stepOpen('stage', all)).toBe(false);
  });
});

// The Stage step (26.6). Defaults and limits from the wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md: setup.active (the open action phase with one loot
// play, attack and purchase), its Windows table and its notes.
describe('stage: the active player and the window (26.6)', () => {
  it('an old link without stage fields decodes as before, and the payload has the defaults', async () => {
    const old = await encodePayload(JSON.stringify({ players: 2, seats: [{ character: 'isaac' }, { character: 'maggy' }] }));
    const d = await decodeDraft(old);
    expect(d).toEqual({ players: 2, seats: [{ character: 'isaac' }, { character: 'maggy' }] });
    expect(buildPayload(d).setup).toEqual({ players: [{ character: 'isaac' }, { character: 'maggy' }] });
    // Every Stage answer has a default: done with the characters.
    expect(stepDone('stage', d)).toBe(true);
  });

  it('stage fields round-trip; wrong values are left out', async () => {
    const d: Draft = { ...four, active: 2, phase: 'end', declared: 'purchase', lootPlays: 0, attacks: 2, purchases: 3 };
    expect(await decodeDraft(await encodeDraft(d))).toEqual(d);
    expect(readDraft({ active: 4, phase: 'combat', declared: 'loot', lootPlays: -1, attacks: 1.5, purchases: 10 })).toEqual({});
    expect(readDraft({ active: '1', attacks: '2' })).toEqual({});
  });

  it('each window makes the Windows table row', () => {
    const base: Draft = { players: 2, seats: [{ character: 'isaac' }, { character: 'maggy' }] };
    const setup = (d: Draft) => {
      const rest = buildPayload({ ...base, ...d }).setup;
      delete rest.players;
      return rest;
    };
    expect(setup({ phase: 'start' })).toEqual({ phase: 'start' });
    expect(setup({ phase: 'loot' })).toEqual({ phase: 'loot' });
    // "phase": "action" or none: the default is left out.
    expect(setup({ phase: 'action' })).toEqual({});
    expect(setup({ phase: 'end' })).toEqual({ phase: 'end' });
    expect(setup({ declared: 'attack' })).toEqual({ declared: 'attack' });
    expect(setup({ phase: 'action', declared: 'purchase' })).toEqual({ declared: 'purchase' });
  });

  it('declared only in the action phase (R-ATK-01, R-SHOP-01); the draft keeps it', () => {
    const d: Draft = { players: 2, phase: 'loot', declared: 'attack' };
    expect(buildPayload(d).setup.declared).toBeUndefined();
    expect(buildPayload({ ...d, phase: 'end' }).setup.declared).toBeUndefined();
    expect(buildPayload({ ...d, phase: 'action' }).setup.declared).toBe('attack');
  });

  it('a declaration needs one of its kind left (R-TURN-07, R-SHOP-05)', () => {
    expect(canDeclare({}, 'attack')).toBe(true);
    expect(canDeclare({ attacks: 0 }, 'attack')).toBe(false);
    expect(canDeclare({ attacks: 0 }, 'purchase')).toBe(true);
    expect(buildPayload({ players: 2, declared: 'attack', attacks: 0 }).setup).toEqual({ players: [{}, {}], attacks: 0 });
    expect(minCount({ declared: 'attack' }, 'attacks')).toBe(1);
    expect(minCount({ declared: 'attack' }, 'purchases')).toBe(0);
    expect(minCount({ declared: 'purchase', phase: 'end' }, 'purchases')).toBe(0);
  });

  it('counts: a kept default (1) is left out; start and loot have none (R-TURN-05, R-TURN-07)', () => {
    const d: Draft = { players: 2, lootPlays: 1, attacks: 0, purchases: 2 };
    expect(buildPayload(d).setup).toEqual({ players: [{}, {}], attacks: 0, purchases: 2 });
    expect(buildPayload({ ...d, phase: 'end' }).setup).toEqual({ players: [{}, {}], phase: 'end', attacks: 0, purchases: 2 });
    expect(buildPayload({ ...d, phase: 'start' }).setup).toEqual({ players: [{}, {}], phase: 'start' });
    expect(buildPayload({ ...d, phase: 'loot' }).setup).toEqual({ players: [{}, {}], phase: 'loot' });
  });

  it('an active seat beyond the count stays in the draft, not in the payload, and needs an answer', () => {
    const d: Draft = { ...four, active: 3 };
    expect(buildPayload(d).setup.active).toBe(3);
    const three = { ...d, players: 3 };
    expect(three.active).toBe(3);
    expect(buildPayload(three).setup.active).toBeUndefined();
    expect(stepDone('stage', three)).toBe(false);
    expect(stepProblem('stage', three)).toBe(true);
    // Later steps still need only Characters (ADR 038, 9.4).
    expect(stepOpen('cards', three)).toBe(true);
    expect(stepProblem('stage', d)).toBe(false);
    expect(stepProblem('characters', three)).toBe(false);
  });

  it('a chosen seat 1 is in the payload', () => {
    expect(buildPayload({ players: 2, active: 0 }).setup.active).toBe(0);
  });
});

// The Players' cards step (26.7). Field names and shapes from the wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md: Fields (setup.players[]) and Counters.
describe("players' cards (26.7)", () => {
  const two: Draft = { players: 2, seats: [{ character: 'isaac', items: ['the_d6'], eternal: ['the_d6'] }, { character: 'maggy' }] };

  it('an old link without the new fields decodes as before', async () => {
    const old = await encodePayload(JSON.stringify(two));
    expect(await decodeDraft(old)).toEqual(two);
    expect(buildPayload(two).setup.players).toEqual([{ character: 'isaac', items: ['the_d6'], eternal: ['the_d6'] }, { character: 'maggy' }]);
  });

  it('the new fields round-trip; wrong values are left out', async () => {
    const d: Draft = {
      players: 2,
      seats: [
        {
          character: 'isaac',
          items: ['the_d6', 'boomerang'],
          eternal: ['the_d6'],
          hand: ['a_penny', 'a_penny'],
          souls: ['monstro'],
          cents: 7,
          damage: 1,
          dead: true,
          deactivated: ['character', 'boomerang'],
          counters: [{ card: 'the_d6', count: 2 }, { card: 'player', name: 'fear', count: 1 }],
        },
      ],
    };
    expect(await decodeDraft(await encodeDraft(d))).toEqual(d);
    expect(
      readDraft({
        seats: [{ hand: 'x', souls: [1, 'gurdy'], cents: -1, damage: 1.5, dead: 'yes', deactivated: [''], counters: [{ card: 'x', count: 0 }, { card: '', count: 1 }, { card: 'y', name: 3, count: 2 }, 'z'] }],
      }),
    ).toEqual({ seats: [{ souls: ['gurdy'], deactivated: [], counters: [{ card: 'y', count: 2 }] }] });
    expect(readDraft({ seats: [{ cents: 100, damage: 100, dead: false }] })).toEqual({ seats: [{}] });
  });

  it('each field goes into the payload as the wiki Fields name it; defaults are left out', () => {
    let d = addCard(two, 0, 'items', 'boomerang');
    d = addCard(d, 0, 'hand', 'a_penny');
    d = addCard(d, 0, 'hand', 'a_penny');
    d = addCard(d, 0, 'souls', 'monstro');
    d = setCents(d, 0, 3);
    d = setDamage(d, 0, 1);
    d = setDeactivated(d, 0, 'boomerang', true);
    d = setDeactivated(d, 0, 'character', true);
    d = addCounter(d, 0, { card: 'the_d6', count: 2 });
    d = addCounter(d, 0, { card: 'player', name: ' gold ', count: 1 });
    d = setDead(d, 1, true, 2);
    d = setDamage(d, 1, 2);
    expect(buildPayload(d).setup.players).toEqual([
      {
        character: 'isaac',
        items: ['the_d6', 'boomerang'],
        hand: ['a_penny', 'a_penny'],
        souls: ['monstro'],
        cents: 3,
        damage: 1,
        deactivated: ['boomerang', 'character'],
        counters: [
          { card: 'the_d6', count: 2 },
          { card: 'player', name: 'gold', count: 1 },
        ],
        eternal: ['the_d6'],
      },
      { character: 'maggy', damage: 2, dead: true },
    ]);
    // Back to the defaults: nothing is left in the payload or the draft.
    d = setCents(setDamage(setDead(d, 1, false, 2), 1, 0), 0, 0);
    expect(buildPayload(d).setup.players?.[1]).toEqual({ character: 'maggy' });
    expect(d.seats?.[1]).toEqual({ character: 'maggy' });
  });

  it('a removed item drops its deactivated mark and counters from the payload; the draft keeps them', () => {
    let d = addCard(two, 0, 'items', 'boomerang');
    d = setDeactivated(d, 0, 'boomerang', true);
    d = addCounter(d, 0, { card: 'boomerang', count: 3 });
    d = removeCard(d, 0, 'items', 1);
    expect(d.seats?.[0]).toMatchObject({ items: ['the_d6'], deactivated: ['boomerang'], counters: [{ card: 'boomerang', count: 3 }] });
    expect(buildPayload(d).setup.players?.[0]).toEqual({ character: 'isaac', items: ['the_d6'], eternal: ['the_d6'] });
    // Putting it back brings them back.
    expect(buildPayload(addCard(d, 0, 'items', 'boomerang')).setup.players?.[0]).toMatchObject({ deactivated: ['boomerang'], counters: [{ card: 'boomerang', count: 3 }] });
  });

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

  it('a deactivated card the seat lacks is left out; the character always counts', () => {
    const d = setDeactivated(setDeactivated(two, 1, 'boomerang', true), 1, 'character', true);
    expect(buildPayload(d).setup.players?.[1]).toEqual({ character: 'maggy', deactivated: ['character'] });
    expect(setDeactivated(d, 1, 'character', false).seats?.[1]).toEqual({ character: 'maggy', deactivated: ['boomerang'] });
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
  const two: Draft = { players: 2, seats: [{ character: 'isaac', items: ['the_d6'], eternal: ['the_d6'] }, { character: 'maggy' }] };

  it('an old link without the table fields decodes as before; the payload has none', async () => {
    const old = await encodePayload(JSON.stringify(two));
    expect(await decodeDraft(old)).toEqual(two);
    expect(Object.keys(buildPayload(two).setup)).toEqual(['players']);
  });

  it('the table fields round-trip; wrong values are left out', async () => {
    const d: Draft = {
      ...two,
      monsters: ['fly', 'big_spider'],
      shop: ['boomerang'],
      bonusSouls: ['soul_of_greed'],
      monsterDamage: { big_spider: 2 },
      tableCounters: [{ card: 'fly', name: 'level', count: 1 }],
      decks: { monster: ['chest', 'monstro'], loot: ['bomb'] },
      rolls: [6, 1],
    };
    expect(await decodeDraft(await encodeDraft(d))).toEqual(d);
    expect(
      readDraft({
        monsters: ['a', 'b', 'c', 1],
        shop: 'x',
        bonusSouls: ['', 'soul_of_greed'],
        monsterDamage: { fly: 0, gaper: 1.5, big_spider: 2, '': 1, dip: 'x' },
        tableCounters: [{ card: 'fly', count: 0 }, { card: 'fly', count: 3 }],
        decks: { treasure: ['boomerang', 2], room: ['red_champions'], loot: 'bomb' },
        rolls: [0, 1, 6, 7, 2.5, '3'],
      }),
    ).toEqual({
      monsters: ['a', 'b'],
      bonusSouls: ['soul_of_greed'],
      monsterDamage: { big_spider: 2 },
      tableCounters: [{ card: 'fly', count: 3 }],
      decks: { treasure: ['boomerang'] },
      rolls: [1, 6],
    });
  });

  it('each field goes into the payload as the wiki Fields name it', () => {
    let d = addSlotCard(two, 'monsters', 'fly');
    d = addSlotCard(d, 'monsters', 'big_spider');
    d = addSlotCard(d, 'shop', 'boomerang');
    d = addSlotCard(d, 'bonusSouls', 'soul_of_greed');
    d = setMonsterDamage(d, 'big_spider', 2);
    d = addTableCounter(d, { card: 'soul_of_greed', count: 5 });
    d = addTableCounter(d, { card: 'fly', name: ' level ', count: 1 });
    d = addDeckCard(addDeckCard(d, 'loot', 'bomb'), 'loot', 'a_penny');
    d = addDeckCard(d, 'monster', 'chest');
    d = addRoll(addRoll(d, 6), 1);
    const setup = buildPayload(d).setup;
    delete setup.players;
    expect(setup).toEqual({
      monsters: ['fly', 'big_spider'],
      shop: ['boomerang'],
      bonus_souls: ['soul_of_greed'],
      monster_damage: { big_spider: 2 },
      counters: [
        { card: 'soul_of_greed', count: 5 },
        { card: 'fly', name: 'level', count: 1 },
      ],
      decks: { loot: ['bomb', 'a_penny'], monster: ['chest'] },
      rolls: [6, 1],
    });
  });

  it('a slot list takes as many cards as a game starts with', () => {
    let d = addSlotCard(addSlotCard(two, 'monsters', 'fly'), 'monsters', 'dip');
    expect(addSlotCard(d, 'monsters', 'pooter')).toBe(d);
    d = addSlotCard(addSlotCard(addSlotCard(two, 'bonusSouls', 'a'), 'bonusSouls', 'b'), 'bonusSouls', 'c');
    expect(addSlotCard(d, 'bonusSouls', 'd').bonusSouls).toEqual(['a', 'b', 'c']);
    expect(addSlotCard(addSlotCard(addSlotCard(two, 'shop', 'a'), 'shop', 'b'), 'shop', 'c').shop).toEqual(['a', 'b']);
  });

  it('a removed monster drops its damage and counters from the payload; the draft keeps them', () => {
    let d = addSlotCard(addSlotCard(two, 'monsters', 'fly'), 'monsters', 'big_spider');
    d = setMonsterDamage(d, 'big_spider', 1);
    d = addTableCounter(d, { card: 'big_spider', count: 2 });
    d = removeSlotCard(d, 'monsters', 1);
    expect(d.monsters).toEqual(['fly']);
    expect(buildPayload(d).setup.monster_damage).toBeUndefined();
    expect(buildPayload(d).setup.counters).toBeUndefined();
    expect(d.monsterDamage).toEqual({ big_spider: 1 });
    expect(d.tableCounters).toEqual([{ card: 'big_spider', count: 2 }]);
    // Back in a slot, they come back.
    expect(buildPayload(addSlotCard(d, 'monsters', 'big_spider')).setup.monster_damage).toEqual({ big_spider: 1 });
    // The last card out leaves no empty list.
    expect(removeSlotCard(d, 'monsters', 0).monsters).toBeUndefined();
  });

  it('a shop item holds no counters (engine wiki Situation payload, setup.counters)', () => {
    const d = addTableCounter(addSlotCard(two, 'shop', 'boomerang'), { card: 'boomerang', count: 1 });
    expect(buildPayload(d).setup.counters).toBeUndefined();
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
