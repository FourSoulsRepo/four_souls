// The guide runner (ADR 043, Decision 5): a tutorial is a list of steps
// shown one at a time over the real table. Pure: the store keeps the
// run, the Guide component draws it.
import type { Check, Seen } from './checks';

// Step is one tutorial step.
export interface Step {
  // id names the step in tests and docs; unique in its list.
  id: string;
  // text gives the bubble's text: a t() call with its en.json key
  // (keys stay literals, 16.3), so a new language shows at once.
  text: () => string;
  // target is the data-tour id the bubble points at; the spotlight cuts
  // it out of the dim. None: the bubble stands in the middle.
  target?: string;
  // also are more data-tour ids cut out with it, e.g. the board a hand
  // card is played on.
  also?: string[];
  // keys are the hotkeys the step lets through, as KeyboardEvent.key in
  // lower case: ' ' (Throw, Pass), 'e' (End turn), 'b', 'a'.
  keys?: string[];
  // block are data-tour ids inside a cut-out that stay dimmed and take
  // no input, e.g. End turn on the board a card is dropped on (30.6).
  block?: string[];
  // done ends the step when it holds on the store. None: a text step,
  // which "Next" ends; its cut-out only shows, it takes no input.
  done?: Check;
}

// Run is a tutorial in progress: its steps and the one shown.
export interface Run {
  steps: readonly Step[];
  index: number;
}

// start runs a list from its first step; an empty list runs nothing.
export function start(steps: readonly Step[]): Run | null {
  return steps.length > 0 ? { steps, index: 0 } : null;
}

// current is the step shown.
export function current(run: Run): Step {
  const step = run.steps.at(run.index);
  if (!step) {
    throw new Error(`tutorial: no step ${String(run.index)}`);
  }
  return step;
}

// isLast: the step shown is the list's last.
export function isLast(run: Run): boolean {
  return run.index >= run.steps.length - 1;
}

// asksAction: the step ends on the store, not on "Next".
export function asksAction(step: Step): boolean {
  return step.done !== undefined;
}

// advance moves past every action step whose check holds on s, in
// turn; a text step waits for "Next". The last step never ends here:
// the player finishes the guide, so a list ends with a text step
// (problems). Unchanged: the same run.
export function advance(run: Run, s: Seen): Run {
  let index = run.index;
  for (;;) {
    const step = run.steps.at(index);
    if (!step?.done || index >= run.steps.length - 1 || !step.done(s)) {
      break;
    }
    index++;
  }
  return index === run.index ? run : { ...run, index };
}

// next is "Next" on a text step: the following step, or null after
// the last one (the guide is over). An action step does not move.
export function next(run: Run): Run | null {
  if (asksAction(current(run))) {
    return run;
  }
  return isLast(run) ? null : { ...run, index: run.index + 1 };
}

// skip is "Skip tutorial": straight to the last step, which says where
// the tutorial is found again.
export function skip(run: Run): Run {
  return { ...run, index: run.steps.length - 1 };
}

// ids are the data-tour ids the step cuts out: its target, then also.
export function ids(step: Step): string[] {
  return [...(step.target ? [step.target] : []), ...(step.also ?? [])];
}

// keyAllowed: a hotkey the step lets through. Escape is always let
// through on an action step: it takes back an aim or a lifted card.
export function keyAllowed(step: Step, key: string): boolean {
  const k = key.toLowerCase();
  if (!asksAction(step)) {
    return false;
  }
  return k === 'escape' || (step.keys ?? []).includes(k);
}

// problems lists what is wrong with a step list: an empty list, a
// repeated id, or a last step that asks for an action (it would never
// end). A Vitest test checks every list.
export function problems(steps: readonly Step[]): string[] {
  const out: string[] = [];
  if (steps.length === 0) {
    out.push('no steps');
  }
  const seen = new Set<string>();
  for (const s of steps) {
    if (seen.has(s.id)) {
      out.push(`step ${s.id} twice`);
    }
    seen.add(s.id);
  }
  const last = steps.at(-1);
  if (last && asksAction(last)) {
    out.push(`last step ${last.id} asks for an action`);
  }
  return out;
}
