// The wizard's steps, what each needs and when it is done (ADR 038, 8
// and 9).
import { activeBeyondCount, overCopies, seatCards, seatOf, stackCards, stackOf, tableCards, twiceAt, type CopiesOf, type Draft } from './model';
import { goalGap, priorityVoid, stackGap } from './payload';

// steps are the wizard's steps, in order (ADR 038, 8).
export const steps = ['players', 'characters', 'stage', 'cards', 'table', 'stack', 'goal', 'review'] as const;
export type StepId = (typeof steps)[number];

export function isStep(s: string): s is StepId {
  return (steps as readonly string[]).includes(s);
}

// stepDone says whether a step's answers are complete. copiesOf, when
// the cards are loaded, lets Players' cards check the copies.
export function stepDone(step: StepId, d: Draft, copiesOf?: CopiesOf, hps?: readonly number[]): boolean {
  switch (step) {
    case 'players':
      return d.players !== undefined;
    case 'characters':
      // Each seat within the count has a character, no character twice.
      return d.players !== undefined && Array.from({ length: d.players }, (_, i) => seatOf(d, i).character !== undefined && !twiceAt(d, i)).every(Boolean);
    case 'stage':
      // Every answer has a default (seat 1 active, the open action
      // phase); only an active seat beyond the count needs one.
      return stepDone('characters', d) && !activeBeyondCount(d);
    case 'cards':
      // Every answer has a default (no cards, alive); only a card in
      // more places than its copies needs one.
      return stepDone('characters', d) && !stepProblem('cards', d, copiesOf, hps);
    case 'table':
      // Every answer has a default (nothing on the table); only a card
      // in more places than its copies needs one.
      return stepDone('characters', d) && !stepProblem('table', d, copiesOf);
    case 'stack':
      // An empty stack is an answer; an item it can't use needs one.
      return stepDone('characters', d) && !stepProblem('stack', d, copiesOf);
    case 'goal':
      // The action needs a kind, and a card for play and activate.
      return stepDone('characters', d) && !stepProblem('goal', d);
    case 'review':
      return stepDone('characters', d);
  }
}

// stepProblem says whether a step shows an answer it needs (ADR 038,
// 9.5): Stage's active seat beyond the player count; a card in more
// places than its copies, when copiesOf is given, on each step that
// puts it out: Players' cards for the seats', Table for the table's,
// Stack for the stack's. Players' cards also when a living seat's
// damage is at or above its HP, when hps (fourSouls.hp) is given; Stack
// when an item or the priority seat can't be used (stackGap,
// priorityVoid); Goal when the action is not complete (goalGap).
export function stepProblem(step: StepId, d: Draft, copiesOf?: CopiesOf, hps?: readonly number[]): boolean {
  switch (step) {
    case 'stage':
      return activeBeyondCount(d);
    case 'cards':
      return overOn(seatCards(d), d, copiesOf) || damageOver(d, hps).length > 0;
    case 'table':
      return overOn(tableCards(d), d, copiesOf);
    case 'stack':
      return stackOf(d).some((item) => stackGap(d, item) !== undefined) || priorityVoid(d) || overOn(stackCards(d), d, copiesOf);
    case 'goal':
      return goalGap(d) !== undefined;
    default:
      return false;
  }
}

// damageOver lists the seats within the count that are alive with
// damage at or above their HP (26.9 task 6): a living player at 0 HP
// dies (R-DEATH-01). hps is each seat's max HP as the engine counts it
// (fourSouls.hp); none when the engine gave none.
export function damageOver(d: Draft, hps: readonly number[] | undefined): number[] {
  if (!hps) {
    return [];
  }
  return Array.from({ length: d.players ?? 0 }, (_, i) => i).filter((i) => {
    const seat = seatOf(d, i);
    const hp = hps.at(i);
    return !seat.dead && hp !== undefined && (seat.damage ?? 0) >= hp;
  });
}

// overOn says whether one of cards is put out more often than its
// copies; false while copiesOf is not known.
function overOn(cards: string[], d: Draft, copiesOf: CopiesOf | undefined): boolean {
  return copiesOf !== undefined && overCopies(d, copiesOf).some((ref) => cards.includes(ref));
}

// stepNeeds lists the steps that must be done before a step opens
// (ADR 038, 9.4): Characters needs Players; later steps need Characters.
export function stepNeeds(step: StepId): StepId[] {
  switch (step) {
    case 'players':
      return [];
    case 'characters':
      return ['players'];
    default:
      return ['players', 'characters'];
  }
}

// stepOpen says whether the user may go to a step.
export function stepOpen(step: StepId, d: Draft): boolean {
  return stepNeeds(step).every((s) => stepDone(s, d));
}
