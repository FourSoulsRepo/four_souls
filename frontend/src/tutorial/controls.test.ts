import { describe, expect, it } from 'vitest';
import { IntentKind, PromptKind, Purpose } from '../actions';
import { StackKind } from '../stack';
import type { Seen } from './checks';
import { controlsSteps } from './controls';
import { advance, canNext, next, start, type Run } from './guide';
import { setLanguage } from '../i18n';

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

  // Script 10: the ring goes around the "Loot N" badge too (30.9).
  it('the left step rings the turn actions and the loot badge', () => {
    expect(controlsSteps.find((s) => s.id === 'left')?.ring).toEqual(['loot-left']);
  });

  // Script 12: the monsters, the shop, the decks: one step each, in the
  // order of the board's text (30.9).
  it('the board is three steps, one place each', () => {
    const ids = controlsSteps.map((s) => s.id);
    const from = ids.indexOf('monsters');
    expect(ids.slice(from, from + 3)).toEqual(['monsters', 'shop', 'decks']);
    expect(controlsSteps.slice(from, from + 3).map((s) => s.target)).toEqual(['monsters', 'shop', 'decks']);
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
    expect(idOf(advance(at('soul-zoom'), seen({ ...free, souls: 1, looked: ['little_horn'] })))).toBe('end-turn');
  });
});

describe("controls tutorial steps: the end of the turn and an answer on Judas's (30.7)", () => {
  const priority = { kind: PromptKind.priority, purpose: 0, key: '' };
  // Judas is seat 1; his turn is turn 2 (Script 3.1: Isaac goes first).
  const theirs = { prompt: priority, turn: 2, active: 1, allowed: [IntentKind.pass, IntentKind.activate] };
  const bomb = { kind: StackKind.loot, controller: 1, attack: false, thrown: false, card: 'bomb' };
  const tap = { kind: StackKind.ability, controller: 0, attack: false, thrown: false, card: 'isaac' };
  const bean = { kind: StackKind.loot, controller: 0, attack: false, thrown: false, card: 'butter_bean' };

  // Script 24: End turn ends when Judas's turn 2 begins (R-TURN-06).
  it('the end-turn step waits for turn 2', () => {
    expect(idOf(advance(at('end-turn'), seen({ prompt: priority, turn: 1, allowed: [IntentKind.endTurn] })))).toBe('end-turn');
    expect(idOf(advance(at('end-turn'), seen({ ...theirs, waiting: 1 })))).toBe('their-turn');
  });

  // Script 25 – 26: his turn start asks Isaac for Passes; Bomb! (Script
  // 4) waiting for Isaac's answer ends it.
  it('the their-turn step waits for Bomb! and Isaac asked', () => {
    expect(idOf(advance(at('their-turn'), seen(theirs)))).toBe('their-turn');
    expect(idOf(advance(at('their-turn'), seen({ ...theirs, stack: [bomb], waiting: 1 })))).toBe('their-turn');
    expect(idOf(advance(at('their-turn'), seen({ ...theirs, stack: [bomb] })))).toBe('bomb');
    expect(controlsSteps.find((s) => s.id === 'pass-wait')?.done).toBeUndefined();
  });

  // Script 28: Isaac's ↷ on the stack ends the tap; it resolved, and a
  // loot play is allowed ("Play an additional loot card this turn", card
  // text), lets the hold step's Next work. The server passes for Isaac
  // there (N-05), so the step holds for the player to read (30.9).
  it('the tap steps wait for the ↷, then hold until a loot play', () => {
    expect(idOf(advance(at('tap'), seen({ ...theirs, stack: [bomb] })))).toBe('tap');
    expect(idOf(advance(at('tap'), seen({ ...theirs, stack: [bomb, tap] })))).toBe('tap-resolve');
    const waiting = advance(at('tap-resolve'), seen({ ...theirs, stack: [bomb, tap] }));
    expect([idOf(waiting), canNext(waiting)]).toEqual(['tap-resolve', false]);
    expect(canNext(advance(at('tap-resolve'), seen({ ...theirs, stack: [bomb] })))).toBe(false);
    const resolved = advance(at('tap-resolve'), seen({ ...theirs, stack: [bomb], allowed: [IntentKind.pass, IntentKind.playLoot] }));
    expect([idOf(resolved), canNext(resolved)]).toEqual(['tap-resolve', true]);
    expect(idOf(next(resolved) ?? resolved)).toBe('bean');
  });

  // Script 29 – 30: Butter Bean! on the stack; then it and Bomb! gone:
  // it cancels Bomb! (card text). The cancel step holds as tap-resolve.
  it('the bean and cancel steps wait for Butter Bean!, then hold until both are gone', () => {
    expect(idOf(advance(at('bean'), seen({ ...theirs, stack: [bomb] })))).toBe('bean');
    expect(idOf(advance(at('bean'), seen({ ...theirs, stack: [bomb, bean] })))).toBe('cancel');
    expect(canNext(advance(at('cancel'), seen({ ...theirs, stack: [bomb, bean] })))).toBe(false);
    expect(canNext(advance(at('cancel'), seen({ ...theirs, stack: [bomb] })))).toBe(false);
    const gone = advance(at('cancel'), seen({ ...theirs, waiting: 1 }));
    expect([idOf(gone), canNext(gone)]).toEqual(['cancel', true]);
    expect(idOf(next(gone) ?? gone)).toBe('cancelled');
  });

  // 30.9: a step the app or the bot ends alone holds; every other action
  // step waits for the player's own control (keys or a cut-out to click).
  it('only tap-resolve and cancel hold', () => {
    expect(controlsSteps.filter((s) => s.hold).map((s) => s.id)).toEqual(['tap-resolve', 'cancel']);
    for (const id of ['tap-resolve', 'cancel']) {
      const step = controlsSteps.find((s) => s.id === id);
      expect(step?.keys ?? []).toEqual([]);
    }
  });

  // The play steps on Judas's turn keep Pass from letting Bomb! resolve.
  it('the tap and bean steps let no Pass through', () => {
    for (const id of ['tap', 'bean']) {
      const step = controlsSteps.find((s) => s.id === id);
      expect(step?.keys ?? []).not.toContain(' ');
      expect(step?.also ?? []).not.toContain('pass');
    }
    expect(controlsSteps.find((s) => s.id === 'bean')?.block).toContain('pass');
  });

  // Script 32: the list ends with the closing text step.
  it('ends with the closing text step', () => {
    expect(controlsSteps.at(-1)?.id).toBe('done');
    expect(controlsSteps.at(-1)?.done).toBeUndefined();
  });
});

// Owner, 2026-12-22: a Russian line holds Russian only, with every
// control it names filled in. Allowed Latin: the game's name, the
// hotkey letters in brackets, and "D6", The D6's Russian card name
// (pkg/card_db/data/b2.json).
describe('controls tutorial in Russian', () => {
  it('shows no English in any step', () => {
    setLanguage('ru');
    try {
      for (const step of controlsSteps) {
        const text = step.text().replaceAll('Four Souls', '').replaceAll('D6', '').replaceAll(/\([A-Z]\)/g, '');
        expect(text, step.id).not.toMatch(/[A-Za-z]/);
      }
    } finally {
      setLanguage('en');
    }
  });
});
