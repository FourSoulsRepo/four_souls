import { describe, expect, it } from 'vitest';
import { IntentKind, PromptKind, Purpose } from '../actions';
import type { PlayerView, Update } from '../protocol';
import { all, asked, centsAtLeast, may, onStack, seenOf, soulsAtLeast, stackHolds, turnAtLeast, turnFree, yourTurn } from './checks';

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
