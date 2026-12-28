import { describe, expect, it, vi } from 'vitest';
import { emptyLobby } from '../lobby';
import type { Death } from '../effects';
import type { GameEvent, GameView, Update } from '../protocol';
import { effectsOf, showJump, showUpdate, type Shown } from './showUpdate';

const view = (turn = 1, more: Partial<GameView> = {}): GameView => ({
  players: [],
  shop: null,
  monsters: null,
  deck_sizes: [1, 1, 1, 0],
  discards: [null, null, null, null],
  discard_sizes: [0, 0, 0, 0],
  stack: null,
  turn: { active: 0, number: turn, step: 4, loot_plays: 0, attacks: 0, purchases: 0 },
  waiting: { kind: 1, player: 0 },
  ...more,
});
const update = (step: number, events: GameEvent[] | null = null, more: Partial<Update> = {}): Update => ({
  step,
  events,
  view: view(),
  allowed: null,
  seats: [{ seat: 0, name: 'Ann', connected: true }, { seat: 1, name: 'Bo', connected: true }],
  ...more,
});
const empty: Shown = { game: null, history: [], moves: [], lastRoll: null, cards: new Map(), lobby: { ...emptyLobby, seat: 0 }, replay: null };
const failed = (e: unknown) => {
  throw e;
};
// after shows updates one after another.
const after = (...updates: Update[]) => updates.reduce<Shown>((s, u) => ({ ...s, ...showUpdate(s, u, false, failed) }), empty);
const attack: GameEvent = { kind: 'attack_declared', player: 1 };
const buy: GameEvent = { kind: 'purchase_declared', player: 1 };
const god = { rollback_mode: 'god' as const };
const rows = (s: Shown) => s.history.map((e) => [e.text, e.undone ?? false]);

describe('showUpdate', () => {
  it('adds the rows, at the first step of the update', () => {
    const s = after(update(1), update(3, [attack]), update(4, [buy]));
    expect(rows(s)).toEqual([['Bo declares an attack', false], ['Bo declares a purchase', false]]);
    expect(s.history.map((e) => e.step)).toEqual([2, 4]);
    expect(s.history[1]?.key).toBeGreaterThan(s.history[0]?.key ?? Infinity);
  });

  // 37.19: only what changed is drawn, but an update is always news.
  it('keeps the parts that did not change, never the update', () => {
    const s = after(update(1));
    const next = showUpdate(s, update(1), false, failed);
    expect(next.game).not.toBe(s.game);
    expect(next.game?.view).toBe(s.game?.view);
    expect(next.game?.seats).toBe(s.game?.seats);
  });

  it('shows whether more updates wait, and clears what effects left', () => {
    expect(showUpdate(empty, update(1), true, failed)).toMatchObject({ behind: true, jumped: false, placed: [], left: [], lifted: [], charged: [], cost: null });
    expect(showUpdate(empty, update(1), false, failed).behind).toBe(false);
  });

  // ADR 020: the undone rows grey, a row says who, the moves go (17.7).
  it('a rollback clears the screen of the undone steps', () => {
    const before = after(update(1, null, god), update(2, [attack], god), update(3, [buy, { kind: 'dice_rolled', player: 0, amount: 4 }], god));
    expect(before.lastRoll).toMatchObject({ value: 4 });
    const u = update(4, null, { ...god, rollback: { seat: 1, to: 3, undid: 1 } });
    const patch = showUpdate(before, u, false, failed);
    expect(patch).toMatchObject({ jumped: true, lastRoll: null, big: null, aiming: null, zoom: null, flight: null });
    expect(patch.moves?.map((m) => m.from)).toEqual([1, 2, 4]);
    const texts = rows({ ...before, ...patch });
    expect(texts[0]).toEqual(['Bo declares an attack', false]);
    expect(texts).toContainEqual(['Bo declares a purchase', true]);
    expect(texts.at(-1)).toEqual(['Bo rolls back 1 step', false]);
  });

  it('a game without rollbacks keeps no moves', () => {
    expect(after(update(1), update(2, [attack])).moves).toEqual([]);
  });

  it('a vote that ended adds a row, and jumps nowhere', () => {
    const s = after(update(1, [attack]));
    const patch = showUpdate(s, update(1, null, { rollback_end: { step: 1, seat: 0, why: 'cancelled' } }), false, failed);
    expect(patch.history?.at(-1)?.text).toBe('You cancelled the rollback vote');
    expect(patch.jumped).toBe(false);
  });

  // ADR 020, item 10.6.
  it('a restart that cut the history adds its row once', () => {
    const s = after(update(5, null, { rollback_cut: 5 }), update(6, null, { rollback_cut: 5 }));
    expect(s.history.map((e) => e.restarted)).toEqual([true]);
  });

  it('cards looked at stay until the next look', () => {
    const look: GameEvent = { kind: 'looked_at', player: 0, card: 'bomb', object: 7 };
    expect(showUpdate(empty, update(1, [look]), false, failed).looking).toEqual([{ id: 7, card: 'bomb' }]);
    expect(showUpdate(empty, update(1, [{ ...look, player: 1 }]), false, failed)).not.toHaveProperty('looking');
  });

  it('nobody is "you" while a record plays (10.2)', () => {
    const mine = update(1, [{ ...attack, player: 0 }]);
    expect(rows(after(mine))).toEqual([['You declare an attack', false]]);
    const replay = {} as NonNullable<Shown['replay']>;
    expect(showUpdate({ ...empty, replay }, mine, false, failed).history?.[0]?.text).toBe('Ann declares an attack');
  });

  it('an error in the words costs only them (FR-12)', () => {
    const heard = vi.fn();
    const patch = showUpdate(after(update(1, [attack])), update(2, [null as unknown as GameEvent]), false, heard);
    expect(heard).toHaveBeenCalledOnce();
    expect(patch.game?.step).toBe(2);
    expect(patch).not.toHaveProperty('history');
  });
});

// ADR 031, 4.3.
it('a jump keeps the rows up to its step', () => {
  const s = after(update(1), update(2, [attack]), update(3, [buy]));
  const patch = showJump(s, update(2));
  expect(patch.history?.map((e) => e.text)).toEqual(['Bo declares an attack']);
  expect(patch).toMatchObject({ jumped: true, behind: false, error: '', lastRoll: null, game: { step: 2 } });
});

describe('effectsOf', () => {
  const slots = (id: number) => view(1, { monsters: [{ top: { id, card: 'fly', role: 3 } }] } as unknown as Partial<GameView>);

  // 19.73: a dead monster's card flies from the slot it died in, also
  // when its discard comes in a later update.
  it('remembers where a card died, until a rollback', () => {
    const diedAt = new Map<number, Death>();
    const s = { ...empty, game: update(1, null, { view: slots(30) }) };
    const died = update(2, [{ kind: 'died', player: -1, card: 'fly', prev: 30, object: 31 }]);
    expect(effectsOf(s, died, diedAt).map((e) => e.kind)).toEqual(['deaths']);
    expect(diedAt.get(31)).toMatchObject({ object: 30 });
    expect(effectsOf(s, update(3, null, { rollback: { seat: 0, to: 1, undid: 1 } }), diedAt)).toEqual([]);
    expect(diedAt.size).toBe(0);
  });

  it('knows the viewer: an own looted card shows its face, a replay\'s does not', () => {
    const loot = update(2, [{ kind: 'looted', player: 0, card: 'bomb', object: 9 }]);
    const s = { ...empty, game: update(1) };
    expect(effectsOf(s, loot, new Map())).toMatchObject([{ kind: 'draw', own: true, card: 'bomb' }]);
    const [draw] = effectsOf({ ...s, replay: {} as NonNullable<Shown['replay']> }, loot, new Map());
    expect(draw).toMatchObject({ kind: 'draw', own: false });
    expect(draw).not.toHaveProperty('card');
  });

  // R-ABIL-20: a player gains the curse that lay in a monster slot. It
  // leaves the slot it tops on screen now (37.22).
  it('flies a curse from the monster slot it tops now', () => {
    const s = { ...empty, game: update(1, null, { view: slots(30) }) };
    const cursed = update(2, [{ kind: 'cursed', player: 1, card: 'fly', object: 31 }]);
    expect(effectsOf(s, cursed, new Map())).toMatchObject([{ kind: 'fly', from: ['monster-slot-0'], to: ['player-1'], lifts: 30 }]);
  });

  it('a changed roll turns from the value on the stack now (15.76)', () => {
    const stack = [{ id: 4, roll: 3 }] as unknown as GameView['stack'];
    const s = { ...empty, game: update(1, null, { view: view(1, { stack }) }) };
    expect(effectsOf(s, update(2, [{ kind: 'roll_changed', player: 0, amount: 5, stack_id: 4 }]), new Map())).toMatchObject([{ kind: 'dice', old: 3, value: 5 }]);
  });
});
