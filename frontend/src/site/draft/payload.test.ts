import { describe, expect, it } from 'vitest';
import {
  addCard,
  addCounter,
  addDeckCard,
  addRoll,
  addSlotCard,
  addTableCounter,
  removeCard,
  removeSlotCard,
  setCents,
  setDamage,
  setDeactivated,
  setDead,
  setGoal,
  setMonsterDamage,
} from './edit';
import type { Draft } from './model';
import { actorOf, buildPayload, goalGap, priorityHolder, prioritySeats, priorityVoid, stackGap, tablePayloadOnly } from './payload';
import { stepDone, stepProblem } from './steps';
import { four, luckyFootBomb, withD6, withLuckyFoot } from './testDrafts';

// The b2 test file the e2e test rebuilds by clicks (26.9, done-when 3.2).
const luckyFootBombFile = import.meta.glob<unknown>('../../../../.cache/engine/cards/b2/testdata/situations/interactions/lucky-foot-bomb.json', { import: 'default', eager: true });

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

describe('characters and their starting items (26.5)', () => {
  it('an eternal card the seat does not have is left out of the payload', () => {
    const d: Draft = { players: 2, seats: [{ character: 'isaac', items: ['razor'], eternal: ['the_d6'] }] };
    expect(buildPayload(d).setup.players?.[0]).toEqual({ character: 'isaac', items: ['razor'] });
  });
});

// The Stage step (26.6). Defaults and limits from the wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md: setup.active (the open action phase with one loot
// play, attack and purchase), its Windows table and its notes.
describe('stage: the active player and the window (26.6)', () => {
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

  it('counts: a kept default (1) is left out; start and loot have none (R-TURN-05, R-TURN-07)', () => {
    const d: Draft = { players: 2, lootPlays: 1, attacks: 0, purchases: 2 };
    expect(buildPayload(d).setup).toEqual({ players: [{}, {}], attacks: 0, purchases: 2 });
    expect(buildPayload({ ...d, phase: 'end' }).setup).toEqual({ players: [{}, {}], phase: 'end', attacks: 0, purchases: 2 });
    expect(buildPayload({ ...d, phase: 'start' }).setup).toEqual({ players: [{}, {}], phase: 'start' });
    expect(buildPayload({ ...d, phase: 'loot' }).setup).toEqual({ players: [{}, {}], phase: 'loot' });
  });

  it('a chosen seat 1 is in the payload', () => {
    expect(buildPayload({ players: 2, active: 0 }).setup.active).toBe(0);
  });
});

// The Players' cards step (26.7). Field names and shapes from the wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md: Fields (setup.players[]) and Counters.
describe("players' cards (26.7)", () => {
  const two = withD6;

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

  it('a deactivated card the seat lacks is left out; the character always counts', () => {
    const d = setDeactivated(setDeactivated(two, 1, 'boomerang', true), 1, 'character', true);
    expect(buildPayload(d).setup.players?.[1]).toEqual({ character: 'maggy', deactivated: ['character'] });
    expect(setDeactivated(d, 1, 'character', false).seats?.[1]).toEqual({ character: 'maggy', deactivated: ['boomerang'] });
  });
});

// The Table step (26.8): the cards no player controls. Field names and
// forms from the wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md Fields; slot counts from the
// rules: 2 monster slots (R-SETUP-04), 2 shop slots (R-SETUP-03), 3
// active bonus souls (R-SETUP-06).
describe('table (26.8)', () => {
  const two = withD6;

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
});

describe('stack, priority and goal in the draft (26.9)', () => {
  const two = withLuckyFoot;

  it('builds the stack, bottom first, as the b2 file lucky-foot-bomb has it', () => {
    const file = Object.values(luckyFootBombFile)[0] as { setup: { active?: number }; action: unknown };
    const p = buildPayload(luckyFootBomb);
    expect(p.setup).toEqual(file.setup);
    expect(p.action).toEqual(file.action);
  });

  it('writes each kind as the wiki Stacked items table has it', () => {
    const d: Draft = {
      ...two,
      monsters: ['fly'],
      stack: [
        { kind: 'trigger', owner: 0, card: 'fly', ability: 1 },
        { kind: 'attack_roll', owner: 1, roll: 6, card: 'fly' },
        { kind: 'activate', owner: 0, card: 'lucky_foot', ability: 2, choices: [' ', 'x '] },
      ],
    };
    expect(buildPayload(d).setup.stack).toEqual([
      { kind: 'trigger', card: 'fly', ability: 1, owner: 0 },
      // An attack roll's owner is the active player.
      { kind: 'attack_roll', dice_roll: 6, card: 'fly', owner: 0 },
      { kind: 'activate', card: 'lucky_foot', ability: 2, owner: 0, choices: ['x'] },
    ]);
  });

  it('leaves out an item it can not use, and Stack needs an answer', () => {
    const d: Draft = {
      ...two,
      stack: [
        { kind: 'play', owner: 0 },
        { kind: 'activate', owner: 1, card: 'lucky_foot' },
        { kind: 'roll', owner: 3, roll: 4 },
        { kind: 'attack_roll', roll: 2, card: 'fly' },
      ],
    };
    expect(d.stack?.map((item) => stackGap(d, item))).toEqual(['card', 'gone', 'owner', 'gone']);
    expect(buildPayload(d).setup.stack).toBeUndefined();
    expect(stepProblem('stack', d)).toBe(true);
    expect(stepDone('stack', d)).toBe(false);
    expect(stepProblem('stack', two)).toBe(false);
    expect(stepDone('stack', two)).toBe(true);
  });

  it('priority: the default holder, and only the active player in the open action phase (R-TURN-09)', () => {
    expect(priorityHolder(two)).toBe(0);
    expect(prioritySeats(two)).toEqual([0]);
    const late = { ...two, priority: 1 };
    expect(priorityVoid(late)).toBe(true);
    expect(buildPayload(late).setup.priority).toBeUndefined();
    expect(stepProblem('stack', late)).toBe(true);
    // A loot step, or a stack: every seat (wiki Priority).
    expect(prioritySeats({ ...two, phase: 'loot' })).toEqual([0, 1]);
    expect(buildPayload({ ...late, phase: 'loot' }).setup.priority).toBe(1);
    const stacked: Draft = { ...two, stack: [{ kind: 'roll', owner: 1, roll: 3 }] };
    expect(priorityHolder(stacked)).toBe(1);
    expect(priorityHolder({ ...stacked, priority: 0 })).toBe(0);
  });

  it('goal: the action, its card, ability and choices; the holder acts by default', () => {
    expect(goalGap(two)).toBe('kind');
    expect(stepProblem('goal', two)).toBe(true);
    let d = setGoal(two, { kind: 'activate' });
    expect(goalGap(d)).toBe('card');
    expect(buildPayload(d).action).toBeUndefined();
    d = setGoal(d, { card: 'lucky_foot', ability: 0, choices: ['ask.roll_of 2', ''] });
    expect(goalGap(d)).toBeUndefined();
    expect(buildPayload(d).action).toEqual({ player: 0, kind: 'activate', card: 'lucky_foot', choices: ['ask.roll_of 2'] });
    // Maggy has Bomb! in hand: player 2 plays it.
    d = setGoal(d, { kind: 'play', player: 1, card: 'bomb', choices: undefined });
    expect(actorOf(d)).toBe(1);
    expect(buildPayload(d).action).toEqual({ player: 1, kind: 'play', card: 'bomb' });
    expect(goalGap(setGoal(d, { card: 'a_penny' }))).toBe('card');
    expect(goalGap({ ...d, players: 2, goal: { ...d.goal, player: 3 } })).toBe('player');
    expect(buildPayload(setGoal(two, { kind: 'end_turn', card: 'bomb' })).action).toEqual({ player: 0, kind: 'end_turn' });
    expect(setGoal(setGoal(two, { kind: 'pass' }), { kind: undefined }).goal).toBeUndefined();
  });

  it('goal: the title first; expect only when asked, small', () => {
    const d = setGoal(two, {
      title: '  Does Bomb! hit?  ',
      kind: 'pass',
      expect: true,
      allowed: false,
      rule: ' R-TURN-09 ',
      after: [
        { player: 1, field: 'damage', value: 1 },
        { player: 0, field: 'dead', value: 0 },
        { player: 0, field: 'cents', value: 3 },
        { player: 3, field: 'hand', value: 2 },
      ],
    });
    const p = buildPayload(d);
    expect(Object.keys(p)[0]).toBe('title');
    expect(p.title).toBe('Does Bomb! hit?');
    expect(p.expect).toEqual({
      allowed: false,
      rule: 'R-TURN-09',
      after: [
        { player: 0, dead: false, cents: 3 },
        { player: 1, damage: 1 },
      ],
    });
    // An allowed move names no rule; expect off keeps its answers.
    expect(buildPayload(setGoal(d, { allowed: true })).expect).toEqual({ allowed: true, after: p.expect?.after });
    const off = setGoal(d, { expect: undefined });
    expect(buildPayload(off).expect).toBeUndefined();
    expect(off.goal?.rule).toBe(' R-TURN-09 ');
  });

  it('the table payload for HP leaves the stack and the goal out', () => {
    const p = tablePayloadOnly({ ...luckyFootBomb, goal: { title: 'x', kind: 'pass' }, priority: 0 });
    expect(p).toEqual({ sets: ['b2'], setup: { players: buildPayload(luckyFootBomb).setup.players, active: 0 } });
  });
});
