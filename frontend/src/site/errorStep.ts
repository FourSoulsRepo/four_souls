// errorStep maps an engine error to the wizard step its field belongs
// to (ADR 038 item 12.2), so the Review step links to it. The engine's
// errors name the payload field they are about ("situation: stack item
// 2: …", "situation: monster_damage: …"); this is the one place that
// reads them. The first pattern that matches wins.
import type { StepId } from './draft/steps';

const patterns: readonly (readonly [RegExp, StepId])[] = [
  // setup.stack and setup.priority; a declaration that clashes with an
  // attack roll on the stack names its stack item.
  [/stack item|\bpriority\b/, 'stack'],
  // The action, its choices, and the expect checks.
  [/is not in player \d+'s hand|player \d+ controls no|no such player|unknown action kind|needs an action|a choice is needed|is not an option of|cards is needed|card left to order|never settled|\bexpect\b|\bresolved\b|\bevents?\b|\bprompt\b/, 'goal'],
  // The turn's window and the active player.
  [/^situation: (phase|declared|active|loot_plays|attacks|purchases|must_attack|needs players)/, 'stage'],
  // The cards no player controls.
  [/^situation: (monster_damage|monsters|shop|bonus_souls|decks|rolls|counters|random|bosses|minions|rooms)\b/, 'table'],
  // A player's cards and numbers.
  [/^situation: player \d+/, 'cards'],
  [/character/, 'characters'],
  [/\bplayers\b/, 'players'],
];

// errorStep is the step an engine error belongs to; undefined when no
// field names one.
export function errorStep(message: string): StepId | undefined {
  return patterns.find(([re]) => re.test(message))?.[1];
}
