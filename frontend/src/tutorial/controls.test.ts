import { describe, expect, it } from 'vitest';
import { IntentKind, PromptKind } from '../actions';
import type { Seen } from './checks';
import { controlsSteps } from './controls';
import { advance, start, type Run } from './guide';

// seen is the tutorial player's (seat 0) snapshot with the given parts.
function seen(parts: Partial<Seen>): Seen {
  return {
    step: 1,
    waiting: 0,
    you: 0,
    ready: true,
    turn: 0,
    active: 0,
    over: false,
    prompt: { kind: PromptKind.throw, purpose: 0, key: '' },
    allowed: [],
    stack: [],
    target: 0,
    cents: 3,
    souls: 0,
    ...parts,
  };
}

// at is a run of the controls list on step id.
function at(id: string): Run {
  const run = start(controlsSteps);
  const index = controlsSteps.findIndex((s) => s.id === id);
  if (!run || index < 0) {
    throw new Error(`no step ${id}`);
  }
  return { ...run, index };
}

const idOf = (run: Run) => controlsSteps[run.index]?.id;

describe('controls tutorial steps (30.5)', () => {
  // Script 4: the first-player roll ends when turn 1 begins (R-SETUP-11).
  it('the throw step waits for turn 1', () => {
    expect(idOf(advance(at('throw'), seen({ turn: 0, allowed: [IntentKind.throw] })))).toBe('throw');
    expect(idOf(advance(at('throw'), seen({ turn: 1, prompt: { kind: PromptKind.priority, purpose: 0, key: '' }, allowed: [IntentKind.pass] })))).toBe(
      'turn-start',
    );
  });

  // Script 5: the start and loot steps ask for a Pass; only the open
  // action phase, where End turn is allowed (R-TURN-09), ends the step.
  it('the turn-start step waits for the action phase', () => {
    const priority = { kind: PromptKind.priority, purpose: 0, key: '' };
    expect(idOf(advance(at('turn-start'), seen({ turn: 1, prompt: priority, allowed: [IntentKind.pass, IntentKind.activate] })))).toBe('turn-start');
    expect(idOf(advance(at('turn-start'), seen({ turn: 1, prompt: priority, allowed: [IntentKind.endTurn, IntentKind.playLoot] })))).toBe('stats');
  });

  // The tour is text only after the turn start: Next ends each step.
  it('every step after the turn start is a text step', () => {
    const after = controlsSteps.slice(controlsSteps.findIndex((s) => s.id === 'turn-start') + 1);
    expect(after.length).toBeGreaterThan(0);
    expect(after.filter((s) => s.done)).toEqual([]);
  });
});
