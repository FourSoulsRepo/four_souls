import { describe, expect, it } from 'vitest';
import { twiceAt, type Draft } from './model';
import { buildPayload } from './payload';
import { damageOver, stepDone, stepNeeds, stepOpen, stepProblem, steps } from './steps';
import { four, withLuckyFoot } from './testDrafts';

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

describe('characters and their starting items (26.5)', () => {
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
});

describe('stack, priority and goal in the draft (26.9)', () => {
  const two = withLuckyFoot;

  it("a living seat's damage at or above its HP marks Players' cards (26.9 task 6)", () => {
    const d: Draft = { ...two, seats: [{ character: 'isaac', damage: 3 }, { character: 'maggy', damage: 2, dead: true }] };
    expect(damageOver(d, [2, 2])).toEqual([0]);
    expect(damageOver(d, [4, 2])).toEqual([]);
    expect(damageOver(d, undefined)).toEqual([]);
    expect(stepProblem('cards', d, undefined, [2, 2])).toBe(true);
    expect(stepProblem('cards', d, undefined, [4, 2])).toBe(false);
    expect(stepProblem('cards', d)).toBe(false);
  });
});
