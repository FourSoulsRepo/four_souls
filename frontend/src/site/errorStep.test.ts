import { describe, expect, it } from 'vitest';
import { errorStep } from './errorStep';

// The messages are the engine's own (pkg/rules_engine situation*.go,
// setup.go), so a reworded error shows up here.
describe('errorStep (ADR 038, 12.2)', () => {
  it.each([
    ['situation: stack item 2: owner 1 controls no "lucky_foot", and no room slot holds it', 'stack'],
    ['situation: stack item 1: "bomb" is not an option of ["fly"]', 'stack'],
    ['situation: priority 1: in the open action phase with an empty stack only the active player 0 holds priority, and they can\'t pass (R-TURN-09)', 'stack'],
    ['situation: declared attack: stack item 1 is an attack roll, but the target is chosen only after the declaration\'s window (R-ATK-02)', 'stack'],
    ['situation: "bomb" is not in player 0\'s hand', 'goal'],
    ['situation: player 1 controls no "no", and no room slot holds it', 'goal'],
    ['situation: needs an action or steps', 'goal'],
    ['situation: a choice is needed, options [fly ask.deck.monster]', 'goal'],
    ['situation: "2" is not an option of [1 2 3]', 'goal'],
    ['situation: an order of 2 cards is needed, 1 choices left', 'goal'],
    ['situation: events: unknown kind "hurt"', 'goal'],
    ['situation: phase start: loot_plays, attacks and purchases come with the action phase (R-TURN-05, R-TURN-07); leave them out', 'stage'],
    ['situation: declared attack needs one left (R-TURN-07), and attacks is 0', 'stage'],
    ['situation: needs players and a valid active player', 'stage'],
    ['situation: monster_damage: "fly" has 1 HP; damage 1 is not 0 to 0', 'table'],
    ['situation: decks treasure: "bomb" is no card of the treasure deck', 'table'],
    ['situation: rolls: roll 1 is 7, not 1 to 6', 'table'],
    ['situation: counters: "fly" is in no slot and no bonus soul, options []', 'table'],
    ['situation: player 0 deactivated: "jawbone" is not in play, options [character]', 'cards'],
    ['situation: player 1 counters: "the_d6" count 0 is below 1', 'cards'],
    ['setup: "the_d6" is not a character that is dealt', 'characters'],
    ['setup: 1 players; the game is for 2 to 4 (GS-09)', 'players'],
  ])('%s → %s', (message, step) => {
    expect(errorStep(message)).toBe(step);
  });

  it('an error that names no field has no step', () => {
    expect(errorStep('situation: unknown card "nope"')).toBeUndefined();
    expect(errorStep('internal error: boom')).toBeUndefined();
  });
});
