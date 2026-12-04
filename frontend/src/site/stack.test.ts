import { describe, expect, it } from 'vitest';
import { labelSuggestions, playerLabel } from './buildUtil';
import {
  actorOf,
  addStackItem,
  buildPayload,
  cardCounts,
  damageOver,
  decodeDraft,
  encodeDraft,
  goalGap,
  moveStackItem,
  priorityHolder,
  prioritySeats,
  priorityVoid,
  readDraft,
  removeStackItem,
  setGoal,
  setStackItem,
  stackGap,
  stepDone,
  stepProblem,
  tablePayloadOnly,
  type Draft,
} from './draft';

// The b2 test file the e2e test rebuilds by clicks (26.9, done-when 3.2).
const luckyFootBombFile = import.meta.glob<unknown>('../../../pkg/rules_engine/cards/b2/testdata/situations/interactions/lucky-foot-bomb.json', { import: 'default', eager: true });

const two: Draft = {
  players: 2,
  seats: [
    { character: 'isaac', items: ['lucky_foot'], deactivated: ['lucky_foot'] },
    { character: 'maggy', hand: ['bomb'] },
  ],
};

// The draft that makes that file's setup and action.
const luckyFootBomb: Draft = {
  ...two,
  seats: [two.seats?.[0] ?? {}, { character: 'maggy' }],
  active: 0,
  stack: [
    { kind: 'roll', owner: 0, roll: 2 },
    { kind: 'play', owner: 0, card: 'bomb', choices: ['player 2 (maggy)'] },
    { kind: 'activate', owner: 0, card: 'lucky_foot', ability: 0, choices: ['ask.roll_of 2'] },
  ],
  goal: { kind: 'pass', choices: ['2'] },
};

describe('stack, priority and goal in the draft (26.9)', () => {
  it('round-trips the new fields; a link without them decodes as before', async () => {
    expect(await decodeDraft(await encodeDraft(luckyFootBomb))).toEqual(luckyFootBomb);
    expect(readDraft({ ...two, stack: [{ kind: 'nope' }, 'x', { kind: 'roll', roll: 9 }], priority: 7, goal: { kind: 'jump', after: [{ player: 0, field: 'hp', value: 1 }] } })).toEqual({
      ...two,
      stack: [{ kind: 'roll' }],
      goal: { after: [] },
    });
    expect(readDraft(two)).toEqual(two);
  });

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

  it("a living seat's damage at or above its HP marks Players' cards (26.9 task 6)", () => {
    const d: Draft = { ...two, seats: [{ character: 'isaac', damage: 3 }, { character: 'maggy', damage: 2, dead: true }] };
    expect(damageOver(d, [2, 2])).toEqual([0]);
    expect(damageOver(d, [4, 2])).toEqual([]);
    expect(damageOver(d, undefined)).toEqual([]);
    expect(stepProblem('cards', d, undefined, [2, 2])).toBe(true);
    expect(stepProblem('cards', d, undefined, [4, 2])).toBe(false);
    expect(stepProblem('cards', d)).toBe(false);
  });

  it('suggests the labels of players, rolls and cards', () => {
    expect(playerLabel(two, 1)).toBe('player 2 (maggy)');
    const labels = labelSuggestions({ ...two, stack: [{ kind: 'roll', roll: 2 }], monsters: ['fly'] });
    expect(labels).toEqual(expect.arrayContaining(['player 1 (isaac)', 'player 2 (maggy)', 'ask.roll_of 2', 'lucky_foot', 'bomb', 'fly']));
  });
});
