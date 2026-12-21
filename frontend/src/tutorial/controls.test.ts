import { describe, expect, it } from 'vitest';
import { IntentKind, PromptKind, Purpose } from '../actions';
import { StackKind } from '../stack';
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
    inPlay: [],
    damage: new Map(),
    zoom: '',
    looked: [],
    why: [],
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

  // The tour is text only after the turn start, up to the zoom (30.6).
  it('every tour step after the turn start is a text step', () => {
    const from = controlsSteps.findIndex((s) => s.id === 'turn-start') + 1;
    const tour = controlsSteps.slice(from, controlsSteps.findIndex((s) => s.id === 'zoom'));
    expect(tour.length).toBeGreaterThan(0);
    expect(tour.filter((s) => s.done)).toEqual([]);
  });
});

describe("controls tutorial steps: the player's turn (30.6)", () => {
  const free = { prompt: { kind: PromptKind.priority, purpose: 0, key: '' }, turn: 1, allowed: [IntentKind.endTurn, IntentKind.purchase, IntentKind.attack] };
  const priority = { prompt: { kind: PromptKind.priority, purpose: 0, key: '' }, turn: 1, allowed: [IntentKind.pass] };
  const pick = (purpose: number) => ({ prompt: { kind: PromptKind.choose, purpose, key: '' }, turn: 1, allowed: [IntentKind.choose] });
  // An attack roll waits for its throw: on the stack, not thrown (18.10).
  const roll = {
    prompt: { kind: PromptKind.throw, purpose: 0, key: 'event.attack_roll' },
    turn: 1,
    allowed: [IntentKind.throw],
    stack: [{ kind: StackKind.roll, controller: 0, attack: true, thrown: false, card: '' }],
    target: 7,
  };

  // Script 14: the zoom of Little Horn, not of another card, shown and
  // closed again (a hover step, 30.6).
  it('the zoom step waits for Little Horn large, then closed', () => {
    expect(idOf(advance(at('zoom'), seen({ ...free, looked: ['pooter'] })))).toBe('zoom');
    expect(idOf(advance(at('zoom'), seen({ ...free, zoom: 'little_horn', looked: ['little_horn'] })))).toBe('zoom');
    expect(idOf(advance(at('zoom'), seen({ ...free, looked: ['little_horn'] })))).toBe('play');
  });

  // Script 15 – 16: A Dime!! on the stack, then resolved: "Gain 10¢"
  // (card text), 3 + 10 = 13, back in the open action phase.
  it('the play and resolve steps wait for A Dime!! and 13¢', () => {
    const dime = [{ kind: StackKind.loot, controller: 0, attack: false, thrown: false, card: 'a_dime' }];
    expect(idOf(advance(at('play'), seen(free)))).toBe('play');
    expect(idOf(advance(at('play'), seen({ ...priority, stack: dime })))).toBe('resolve');
    expect(idOf(advance(at('resolve'), seen({ ...priority, stack: dime })))).toBe('resolve');
    expect(idOf(advance(at('resolve'), seen({ ...free, cents: 3 })))).toBe('resolve');
    expect(idOf(advance(at('resolve'), seen({ ...free, cents: 13 })))).toBe('refused');
  });

  // Script 17: the reason for 2 Cents! came (15.29); then a text step.
  it('the refused step waits for the reason of 2 Cents!', () => {
    expect(idOf(advance(at('refused'), seen({ ...free, why: ['a_penny'] })))).toBe('refused');
    expect(idOf(advance(at('refused'), seen({ ...free, why: ['two_cents'] })))).toBe('why');
    expect(controlsSteps.find((s) => s.id === 'why')?.done).toBeUndefined();
  });

  // Script 18: priority passes after the Buy (R-SHOP-02), then the pick;
  // Breakfast in play ends it.
  it('the buy and pick steps wait for the pick, then Breakfast', () => {
    expect(idOf(advance(at('buy'), seen(priority)))).toBe('buy');
    expect(idOf(advance(at('buy'), seen(pick(Purpose.purchase))))).toBe('pick');
    expect(idOf(advance(at('pick'), seen(pick(Purpose.purchase))))).toBe('pick');
    expect(idOf(advance(at('pick'), seen({ ...free, inPlay: ['the_d6', 'breakfast'] })))).toBe('bought');
  });

  // Script 19: priority passes after the Attack (R-ATK-02), then the
  // target; the attack roll waiting ends the aim.
  it('the attack and aim steps wait for the target, then the attack roll', () => {
    expect(idOf(advance(at('attack'), seen(pick(Purpose.purchase))))).toBe('attack');
    expect(idOf(advance(at('attack'), seen(pick(Purpose.attackTarget))))).toBe('aim');
    expect(idOf(advance(at('aim'), seen(pick(Purpose.attackTarget))))).toBe('aim');
    expect(idOf(advance(at('aim'), seen(roll)))).toBe('roll');
  });

  // Script 20 – 21: a hit puts 1 damage on Little Horn (2 HP) before the
  // next roll; the second kills it: a soul (R-DEATH-06).
  it('the roll and kill steps wait for the damage, then the soul', () => {
    expect(idOf(advance(at('roll'), seen(roll)))).toBe('roll');
    expect(idOf(advance(at('roll'), seen({ ...roll, damage: new Map([['little_horn', 1]]) })))).toBe('kill');
    expect(idOf(advance(at('kill'), seen({ ...roll, damage: new Map([['little_horn', 1]]) })))).toBe('kill');
    expect(idOf(advance(at('kill'), seen({ ...free, souls: 1 })))).toBe('soul');
  });

  // Script 23: the filled crystal's zoom is Little Horn.
  it('the soul zoom step waits for Little Horn large, then closed', () => {
    expect(idOf(advance(at('soul-zoom'), seen({ ...free, souls: 1 })))).toBe('soul-zoom');
    expect(idOf(advance(at('soul-zoom'), seen({ ...free, souls: 1, zoom: 'little_horn', looked: ['little_horn'] })))).toBe('soul-zoom');
    expect(idOf(advance(at('soul-zoom'), seen({ ...free, souls: 1, looked: ['little_horn'] })))).toBe('done');
  });
});
