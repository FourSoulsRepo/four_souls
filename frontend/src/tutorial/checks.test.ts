import { describe, expect, it } from 'vitest';
import { IntentKind, PromptKind, Purpose } from '../actions';
import type { PlayerView, Update } from '../protocol';
import { StackKind } from '../stack';
import { all, asked, attackRoll, centsAtLeast, damaged, may, onStack, owns, seenOf, soulsAtLeast, stackHolds, toldWhy, turnAtLeast, turnFree, yourTurn, zoomSeen } from './checks';

// game is an update for seat 0 with the given view parts and intents.
function game(view: Partial<Update['view']>, allowed: number[] = []): Update {
  return {
    step: 5,
    events: [],
    allowed: allowed.map((kind) => ({ player: 0, kind })),
    seats: null,
    view: {
      players: [{ id: 0, cents: 3, souls: 1 } as PlayerView],
      shop: null,
      monsters: null,
      deck_sizes: [0, 0, 0, 0],
      discards: [null, null, null, null],
      discard_sizes: [0, 0, 0, 0],
      stack: null,
      turn: { active: 0, number: 1, step: 4, loot_plays: 1, attacks: 1, purchases: 1 },
      waiting: { kind: PromptKind.priority, player: 0 },
      ...view,
    },
  };
}

const here = { you: 0, behind: false, sent: null };

describe('seenOf', () => {
  it('reads the step, turn, prompt, stack and the own counts', () => {
    const s = seenOf(game({ stack: [{ id: 1, kind: 0, controller: 1, source: 9, card: 'bomb' } as never] }, [IntentKind.pass]), here);
    expect(s).toMatchObject({ step: 5, turn: 1, active: 0, ready: true, allowed: [IntentKind.pass], cents: 3, souls: 1 });
    expect(s.stack).toEqual([{ kind: 0, controller: 1, attack: false, thrown: false, card: 'bomb' }]);
  });

  // As the e2e waits: a page behind, or one that sent for this step,
  // may do nothing yet (turn.ts, seen).
  it('is not ready behind, after a send for this step, or before the game', () => {
    expect(seenOf(game({}, [IntentKind.pass]), { ...here, behind: true }).allowed).toEqual([]);
    expect(seenOf(game({}, [IntentKind.pass]), { ...here, sent: 5 }).ready).toBe(false);
    expect(seenOf(null, here)).toMatchObject({ ready: false, step: -1, turn: 0 });
  });
});

describe('checks', () => {
  it('may holds only for an allowed intent of a ready page', () => {
    expect(may(IntentKind.endTurn)(seenOf(game({}, [IntentKind.endTurn]), here))).toBe(true);
    expect(may(IntentKind.endTurn)(seenOf(game({}, [IntentKind.pass]), here))).toBe(false);
    expect(may(IntentKind.endTurn)(seenOf(game({}, [IntentKind.endTurn]), { ...here, behind: true }))).toBe(false);
  });

  it('asked holds for the own prompt of that kind and purpose', () => {
    const pick = game({ waiting: { kind: PromptKind.choose, player: 0, purpose: Purpose.purchase } });
    expect(asked(PromptKind.choose, Purpose.purchase)(seenOf(pick, here))).toBe(true);
    expect(asked(PromptKind.choose, Purpose.attackTarget)(seenOf(pick, here))).toBe(false);
    expect(asked(PromptKind.choose)(seenOf(pick, { ...here, you: 1 }))).toBe(false);
  });

  it('reads the stack, the turn and the counts', () => {
    const s = seenOf(game({ stack: [{ id: 1, kind: 0, controller: 0, source: 9, card: 'a_dime' } as never] }, [IntentKind.endTurn]), here);
    expect(stackHolds(1)(s)).toBe(true);
    expect(onStack('a_dime')(s)).toBe(true);
    expect(onStack('bomb')(s)).toBe(false);
    expect(turnFree(s)).toBe(false);
    expect(turnFree(seenOf(game({}, [IntentKind.endTurn]), here))).toBe(true);
    expect(turnAtLeast(2)(s)).toBe(false);
    expect(yourTurn(s)).toBe(true);
    expect(centsAtLeast(3)(s) && !centsAtLeast(4)(s)).toBe(true);
    expect(soulsAtLeast(1)(s) && !soulsAtLeast(2)(s)).toBe(true);
    expect(all(yourTurn, stackHolds(1))(s)).toBe(true);
    expect(all(yourTurn, stackHolds(0))(s)).toBe(false);
  });
});

// 30.6: what the player's turn steps read.
describe('turn checks (30.6)', () => {
  const me = {
    id: 0,
    cents: 3,
    souls: 0,
    in_play: [{ id: 4, card: 'the_d6', charged: true }],
    hand: [
      { id: 11, card: 'two_cents', charged: true },
      { id: 12, card: 'a_penny', charged: true },
    ],
  } as PlayerView;
  const monsters = [{ top: { id: 7, card: 'little_horn', charged: true, damage: 1 } }, { top: { id: 8, card: 'pooter', charged: true } }, {}];

  it('reads items, monster damage, the zoom and the reasons', () => {
    const s = seenOf(game({ players: [me], monsters }), { ...here, zoom: 'little_horn', explained: [11] });
    expect(s).toMatchObject({ inPlay: ['the_d6'], zoom: 'little_horn', why: ['two_cents'] });
    expect([...s.damage]).toEqual([
      ['little_horn', 1],
      ['pooter', 0],
    ]);
    expect(owns('the_d6')(s) && !owns('breakfast')(s)).toBe(true);
    expect(damaged('little_horn', 1)(s) && !damaged('little_horn', 2)(s) && !damaged('pooter', 1)(s)).toBe(true);
    expect(toldWhy('two_cents')(s) && !toldWhy('a_penny')(s)).toBe(true);
    // No zoom and no reasons: the defaults.
    expect(seenOf(game({ players: [me] }), here)).toMatchObject({ zoom: '', looked: [], why: [], damage: new Map() });
  });

  // A hover step ends once the card showed large and its zoom closed.
  it('zoomSeen holds after the zoom closed', () => {
    const open = seenOf(game({ players: [me] }), { ...here, zoom: 'little_horn', looked: ['little_horn'] });
    const closed = seenOf(game({ players: [me] }), { ...here, looked: ['little_horn'] });
    expect(zoomSeen('little_horn')(open)).toBe(false);
    expect(zoomSeen('little_horn')(closed)).toBe(true);
    expect(zoomSeen('pooter')(closed)).toBe(false);
  });

  // As the e2e attackRoll (18.10): the attack roll waits, unthrown, with
  // a target.
  it('attackRoll holds for an unthrown attack roll with a target', () => {
    const roll = { id: 2, kind: StackKind.roll, controller: 0, source: 9, attack: true } as never;
    const waiting = { kind: PromptKind.throw, player: 0, text: { key: 'event.attack_roll' } } as Update['view']['waiting'];
    const view = (more: Partial<Update['view']>) => seenOf(game({ waiting, stack: [roll], attack: { target: 7 }, ...more }, [IntentKind.throw]), here);
    expect(attackRoll(view({}))).toBe(true);
    expect(attackRoll(view({ attack: { target: 0 } }))).toBe(false);
    expect(attackRoll(view({ stack: [{ ...(roll as object), roll: 6 } as never] }))).toBe(false);
    expect(attackRoll(view({ waiting: { ...waiting, text: { key: 'event.other' } } }))).toBe(false);
  });
});
