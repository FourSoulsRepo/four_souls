// Store checks for tutorial steps (ADR 043, Decision 5). A step that
// asks for an action ends when its check holds on the store, as the
// named e2e waits do (e2e/tests/turn.ts, 22.8): the state, never a
// button or a text. Pure: the store builds the Seen.
import { IntentKind, PromptKind } from '../actions';
import type { Update } from '../protocol';
import { StackKind } from '../stack';
import { playerOf } from '../table';

// Seen is one snapshot of the game for the checks; the same fields as
// seen() in e2e/tests/turn.ts.
export interface Seen {
  step: number;
  // waiting: whom the game waits for; -1 before the game.
  waiting: number;
  // you: this player's game seat.
  you: number;
  // ready: the latest state, nothing sent for this step, no vote open.
  ready: boolean;
  turn: number;
  active: number;
  over: boolean;
  prompt: { kind: number; purpose: number; key: string };
  // allowed: the intent kinds the player may send now (none unless ready).
  allowed: number[];
  stack: SeenItem[];
  // target: the attack's target object; 0 for none.
  target: number;
  // cents and souls: this player's.
  cents: number;
  souls: number;
  // inPlay: the card refs this player has in play: items, souls.
  inPlay: string[];
  // damage: the damage on each monster in a slot, by card ref.
  damage: Map<string, number>;
  // zoom: the card ref shown large (hover, the zoom); '' for none.
  zoom: string;
  // looked: the card refs whose zoom opened in the guide's step.
  looked: string[];
  // why: the own cards the server said why they can't be used, by
  // card ref (a click on one asks, 15.29).
  why: string[];
}

export interface SeenItem {
  kind: number;
  controller: number;
  attack: boolean;
  thrown: boolean;
  card: string;
}

// Where is what the store adds to the update: the seat and the send
// state (store.behind, store.sent); the zoomed card (store.zoom), the
// cards shown large in this step (store.guideLooked) and the objects
// whose reasons came (store.explained).
export interface Where {
  you: number;
  behind: boolean;
  sent: number | null;
  zoom?: string;
  looked?: string[];
  explained?: number[];
}

// seenOf reads the snapshot from the update on screen.
// eslint-disable-next-line complexity -- a flat snapshot; the conditions are defaults of missing fields
export function seenOf(g: Update | null, w: Where): Seen {
  const ready = g !== null && !w.behind && w.sent !== g.step && !(g.rollback_vote && !g.view.over);
  const me = g ? playerOf(g.view, w.you) : undefined;
  return {
    step: g?.step ?? -1,
    waiting: g?.view.waiting.player ?? -1,
    you: w.you,
    ready,
    turn: g?.view.turn.number ?? 0,
    active: g?.view.turn.active ?? -1,
    over: g?.view.over ?? false,
    prompt: { kind: g?.view.waiting.kind ?? 0, purpose: g?.view.waiting.purpose ?? 0, key: g?.view.waiting.text?.key ?? '' },
    allowed: ready ? (g.allowed ?? []).map((a) => a.kind) : [],
    stack: (g?.view.stack ?? []).map((it) => ({
      kind: it.kind,
      controller: it.controller,
      attack: it.attack === true,
      thrown: !!it.roll,
      card: it.card ?? '',
    })),
    target: g?.view.attack?.target ?? 0,
    cents: me?.cents ?? 0,
    souls: me?.souls ?? 0,
    inPlay: (me?.in_play ?? []).map((c) => c.card),
    damage: new Map((g?.view.monsters ?? []).flatMap((slot) => (slot.top ? [[slot.top.card, slot.top.damage ?? 0] as const] : []))),
    zoom: w.zoom ?? '',
    looked: w.looked ?? [],
    why: (me?.hand ?? []).filter((c) => w.explained?.includes(c.id)).map((c) => c.card),
  };
}

// A Check is a step's end condition on the seen state.
export type Check = (s: Seen) => boolean;

// may: the player may send an intent of this kind now.
export function may(kind: number): Check {
  return (s) => s.ready && s.allowed.includes(kind);
}

// asked: the game waits for this player on a prompt of this kind, and
// of this purpose when given.
export function asked(kind: number, purpose?: number): Check {
  return (s) => s.ready && s.waiting === s.you && s.prompt.kind === kind && (purpose === undefined || s.prompt.purpose === purpose);
}

// stackHolds: the stack holds n items.
export function stackHolds(n: number): Check {
  return (s) => s.stack.length === n;
}

// onStack: an item of this card is on the stack.
export function onStack(card: string): Check {
  return (s) => s.stack.some((it) => it.card === card);
}

// turnFree: the stack is empty and the player may end the turn.
export const turnFree: Check = (s) => s.stack.length === 0 && may(IntentKind.endTurn)(s);

// turnAtLeast: the game reached turn n.
export function turnAtLeast(n: number): Check {
  return (s) => s.turn >= n;
}

// yourTurn: the player is the active player.
export const yourTurn: Check = (s) => s.turn > 0 && s.active === s.you;

// centsAtLeast and soulsAtLeast: the player has that many.
export function centsAtLeast(n: number): Check {
  return (s) => s.cents >= n;
}

export function soulsAtLeast(n: number): Check {
  return (s) => s.souls >= n;
}

// owns: the player has this card in play, e.g. a bought item.
export function owns(card: string): Check {
  return (s) => s.inPlay.includes(card);
}

// damaged: the monster of this card has at least n damage on it.
export function damaged(card: string, n: number): Check {
  return (s) => (s.damage.get(card) ?? 0) >= n;
}

// zoomSeen: this card showed large in this step and its zoom closed
// again: the player hovered it, read it and moved off (30.6). A step
// that ended on the zoom itself would cover the card with the next
// step's dim and close the zoom at once.
export function zoomSeen(card: string): Check {
  return (s) => s.looked.includes(card) && s.zoom !== card;
}

// toldWhy: the reason this own card can't be used came, after a click.
export function toldWhy(card: string): Check {
  return (s) => s.why.includes(card);
}

// attackRoll: the player must throw an attack roll: the throw is the
// attack roll's, it is on the stack not yet thrown, and the attack has
// its target. As attackRoll in e2e/tests/turn.ts (18.10).
export const attackRoll: Check = (s) =>
  asked(PromptKind.throw)(s) &&
  may(IntentKind.throw)(s) &&
  s.prompt.key === 'event.attack_roll' &&
  s.stack.some((it) => it.kind === StackKind.roll && it.attack && !it.thrown) &&
  s.target !== 0;

// all holds when every check does.
export function all(...checks: Check[]): Check {
  return (s) => checks.every((c) => c(s));
}
