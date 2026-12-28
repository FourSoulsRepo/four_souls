import { describe, expect, it } from 'vitest';
import type { Seen } from './checks';
import { stackHolds, turnAtLeast } from './checks';
import { advance, asksAction, canNext, current, ids, keyAllowed, next, problems, ringIds, skip, start, type Step } from './guide';
import { testGuide } from './testGuide';
import { tutorials } from './tutorials';

const text = () => 'text';

// seen is a snapshot with only what the test steps read.
function seen(turn: number, stack = 0): Seen {
  return {
    step: 1,
    waiting: 0,
    you: 0,
    ready: true,
    turn,
    active: 0,
    over: false,
    prompt: { kind: 1, purpose: 0, key: '' },
    allowed: [],
    stack: Array.from({ length: stack }, () => ({ kind: 0, controller: 0, attack: false, thrown: false, card: 'a_dime' })),
    target: 0,
    cents: 0,
    souls: 0,
    inPlay: [],
    damage: new Map(),
    zoom: '',
    looked: [],
    why: [],
  };
}

const steps: [Step, Step, Step, Step] = [
  { id: 'hello', text },
  { id: 'play', text, target: 'hand', also: ['board'], done: stackHolds(1) },
  { id: 'end', text, target: 'end-turn', keys: ['e'], done: turnAtLeast(2) },
  { id: 'bye', text },
];

describe('guide runner', () => {
  it('starts at the first step; an empty list runs nothing', () => {
    const run = start(steps);
    expect(run && current(run).id).toBe('hello');
    expect(start([])).toBeNull();
  });

  it('a text step waits for Next, whatever the store shows', () => {
    const run = start(steps);
    if (!run) {
      throw new Error('no run');
    }
    expect(advance(run, seen(5, 1))).toBe(run);
    expect(current(next(run) ?? run).id).toBe('play');
  });

  it('an action step ends on its state only, and Next does not move it', () => {
    const run = { steps, index: 1 };
    expect(next(run)).toBe(run);
    expect(advance(run, seen(1, 0))).toBe(run);
    expect(advance(run, seen(1, 2))).toBe(run);
    const played = advance(run, seen(1, 1));
    expect(current(played).id).toBe('end');
    // The next step's state has not come yet: it stays.
    expect(advance(played, seen(1, 1))).toBe(played);
    expect(current(advance(played, seen(2, 0))).id).toBe('bye');
  });

  it('passes action steps whose states all hold, and stops at a text step', () => {
    expect(current(advance({ steps, index: 1 }, { ...seen(2), stack: seen(1, 1).stack })).id).toBe('bye');
  });

  it('Next after the last step ends the guide; Skip goes to the last', () => {
    expect(next({ steps, index: 3 })).toBeNull();
    expect(current(skip({ steps, index: 1 })).id).toBe('bye');
  });

  it('cuts out the target and its extra elements', () => {
    expect(ids(steps[1])).toEqual(['hand', 'board']);
    expect(ids(steps[0])).toEqual([]);
  });

  it("lets through only an action step's own keys, and Escape", () => {
    const end = steps[2];
    expect(keyAllowed(end, 'E')).toBe(true);
    expect(keyAllowed(end, 'Escape')).toBe(true);
    expect(keyAllowed(end, ' ')).toBe(false);
    expect(keyAllowed(steps[0], 'Escape')).toBe(false);
  });

  it('finds a repeated id and a last step that asks for an action', () => {
    expect(problems(steps)).toEqual([]);
    expect(problems([])).toEqual(['no steps']);
    expect(problems([steps[0], steps[0], steps[2]])).toEqual(['step hello twice', 'last step end asks for an action']);
  });

  // 30.9: a hold step ends by itself (the app passes for the player);
  // it waits for Next, which works once its state has held.
  const held: [Step, Step, Step] = [
    { id: 'tap', text, target: 'character', done: stackHolds(1) },
    { id: 'resolve', text, target: 'stack', hold: true, done: stackHolds(0) },
    { id: 'bye', text },
  ];

  it('a hold step stays; its Next works once its state held', () => {
    const run = { steps: held, index: 1 };
    expect(asksAction(held[1])).toBe(false);
    expect(canNext(run)).toBe(false);
    expect(next(run)).toBe(run);
    const done = advance(run, seen(1, 0));
    expect([current(done).id, canNext(done)]).toEqual(['resolve', true]);
    // It stays held when the state changes again.
    expect(advance(done, seen(1, 1))).toBe(done);
    const after = next(done);
    expect(after && [current(after).id, canNext(after)]).toEqual(['bye', true]);
  });

  it('an action step whose state holds stops at the hold step after it', () => {
    const run = advance({ steps: held, index: 0 }, seen(1, 1));
    expect([current(run).id, canNext(run)]).toEqual(['resolve', false]);
  });

  it('a hold step takes no hotkey; a last hold step is a problem', () => {
    expect(keyAllowed({ ...held[1], keys: [' '] }, ' ')).toBe(false);
    expect(problems([held[0], held[1]])).toEqual(['last step resolve holds']);
  });

  it('cuts out and rings the ring ids with the target', () => {
    const left: Step = { id: 'left', text, target: 'turn-actions', ring: ['loot-left'] };
    expect(ids(left)).toEqual(['turn-actions', 'loot-left']);
    expect(ringIds(left)).toEqual(['turn-actions', 'loot-left']);
    expect(ringIds(steps[1])).toEqual(['hand']);
    expect(ringIds(steps[0])).toEqual([]);
  });

  it('every built-in list is sound', () => {
    expect(problems(testGuide)).toEqual([]);
    for (const tut of tutorials) {
      expect(problems(tut.steps), tut.id).toEqual([]);
    }
  });
});
