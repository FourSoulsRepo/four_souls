// The draft's <data> in the address, written and read. A link is
// untrusted: every field is optional, and readDraft keeps only the
// fields it knows, so a later step can add fields without breaking old
// links.
import { decodePayload, encodePayload } from '../link';
import {
  actionKinds,
  afterFields,
  deckNames,
  declarations,
  maxAmount,
  maxCount,
  maxPlayers,
  maxRoll,
  maxSlots,
  minPlayers,
  minRoll,
  phases,
  stackKinds,
  type CounterDraft,
  type Draft,
  type GoalDraft,
  type SeatDraft,
  type StackDraft,
} from './model';

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

// readRefs keeps the card refs of a list: non-empty strings only.
function readRefs(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) {
    return undefined;
  }
  return v.filter((r): r is string => typeof r === 'string' && r !== '');
}

function readSeat(v: unknown): SeatDraft {
  const seat: SeatDraft = {};
  if (!isObject(v)) {
    return seat;
  }
  if (typeof v.character === 'string' && v.character !== '') {
    seat.character = v.character;
  }
  const items = readRefs(v.items);
  if (items) {
    seat.items = items;
  }
  const eternal = readRefs(v.eternal);
  if (eternal) {
    seat.eternal = eternal;
  }
  const hand = readRefs(v.hand);
  if (hand) {
    seat.hand = hand;
  }
  const souls = readRefs(v.souls);
  if (souls) {
    seat.souls = souls;
  }
  if (isCount(v.cents, 0, maxAmount)) {
    seat.cents = v.cents;
  }
  if (isCount(v.damage, 0, maxAmount)) {
    seat.damage = v.damage;
  }
  if (v.dead === true) {
    seat.dead = true;
  }
  const deactivated = readRefs(v.deactivated);
  if (deactivated) {
    seat.deactivated = deactivated;
  }
  if (Array.isArray(v.counters)) {
    seat.counters = v.counters.flatMap((c) => {
      const counter = readCounter(c);
      return counter ? [counter] : [];
    });
  }
  return seat;
}

// readCounter keeps a counter entry with a card and a count of 1 or
// more; a name that is no string is left out.
function readCounter(v: unknown): CounterDraft | undefined {
  if (!isObject(v) || typeof v.card !== 'string' || v.card === '' || !isCount(v.count, 1, maxAmount)) {
    return undefined;
  }
  const c: CounterDraft = { card: v.card, count: v.count };
  if (typeof v.name === 'string' && v.name !== '') {
    c.name = v.name;
  }
  return c;
}

// readDraft takes the known fields of decoded JSON; unknown fields and
// values of the wrong type are left out.
// eslint-disable-next-line complexity -- a flat list of the draft's fields, each checked by itself
export function readDraft(v: unknown): Draft {
  const draft: Draft = {};
  if (!isObject(v)) {
    return draft;
  }
  const n = v.players;
  if (typeof n === 'number' && Number.isInteger(n) && n >= minPlayers && n <= maxPlayers) {
    draft.players = n;
  }
  if (Array.isArray(v.seats)) {
    draft.seats = v.seats.slice(0, maxPlayers).map(readSeat);
  }
  if (isCount(v.active, 0, maxPlayers - 1)) {
    draft.active = v.active;
  }
  const phase = phases.find((p) => p === v.phase);
  if (phase) {
    draft.phase = phase;
  }
  const declared = declarations.find((x) => x === v.declared);
  if (declared) {
    draft.declared = declared;
  }
  if (isCount(v.lootPlays, 0, maxCount)) {
    draft.lootPlays = v.lootPlays;
  }
  if (isCount(v.attacks, 0, maxCount)) {
    draft.attacks = v.attacks;
  }
  if (isCount(v.purchases, 0, maxCount)) {
    draft.purchases = v.purchases;
  }
  const monsters = readRefs(v.monsters)?.slice(0, maxSlots('monsters'));
  if (monsters) {
    draft.monsters = monsters;
  }
  const shop = readRefs(v.shop)?.slice(0, maxSlots('shop'));
  if (shop) {
    draft.shop = shop;
  }
  const bonusSouls = readRefs(v.bonusSouls)?.slice(0, maxSlots('bonusSouls'));
  if (bonusSouls) {
    draft.bonusSouls = bonusSouls;
  }
  if (isObject(v.monsterDamage)) {
    const damage = Object.entries(v.monsterDamage).filter((e): e is [string, number] => e[0] !== '' && isCount(e[1], 1, maxAmount));
    draft.monsterDamage = Object.fromEntries(damage);
  }
  if (Array.isArray(v.tableCounters)) {
    draft.tableCounters = v.tableCounters.flatMap((c) => {
      const counter = readCounter(c);
      return counter ? [counter] : [];
    });
  }
  if (isObject(v.decks)) {
    const read = new Map(Object.entries(v.decks));
    draft.decks = Object.fromEntries(
      deckNames.flatMap((name) => {
        const refs = readRefs(read.get(name));
        return refs ? [[name, refs] as const] : [];
      }),
    );
  }
  if (Array.isArray(v.rolls)) {
    draft.rolls = v.rolls.filter((r) => isCount(r, minRoll, maxRoll));
  }
  if (Array.isArray(v.stack)) {
    draft.stack = v.stack.flatMap((x) => {
      const item = readStackItem(x);
      return item ? [item] : [];
    });
  }
  if (isCount(v.priority, 0, maxPlayers - 1)) {
    draft.priority = v.priority;
  }
  if (isObject(v.goal)) {
    draft.goal = readGoal(v.goal);
  }
  return draft;
}

// readChoices keeps the strings of a list of option labels.
function readChoices(v: unknown): string[] | undefined {
  return Array.isArray(v) ? v.filter((c): c is string => typeof c === 'string') : undefined;
}

// maxAbility is the highest ability index a draft keeps; no card has
// that many.
const maxAbility = 99;

// readStackItem keeps a stack item of a known kind and its fields of
// the right types.
function readStackItem(v: unknown): StackDraft | undefined {
  if (!isObject(v)) {
    return undefined;
  }
  const kind = stackKinds.find((k) => k === v.kind);
  if (!kind) {
    return undefined;
  }
  const item: StackDraft = { kind };
  if (isCount(v.owner, 0, maxPlayers - 1)) {
    item.owner = v.owner;
  }
  if (isCount(v.roll, minRoll, maxRoll)) {
    item.roll = v.roll;
  }
  if (typeof v.card === 'string' && v.card !== '') {
    item.card = v.card;
  }
  if (isCount(v.ability, 0, maxAbility)) {
    item.ability = v.ability;
  }
  const choices = readChoices(v.choices);
  if (choices) {
    item.choices = choices;
  }
  return item;
}

// readGoal keeps the goal's fields of the right types.
function readGoal(v: Record<string, unknown>): GoalDraft {
  const goal: GoalDraft = {};
  if (typeof v.title === 'string') {
    goal.title = v.title;
  }
  const kind = actionKinds.find((k) => k === v.kind);
  if (kind) {
    goal.kind = kind;
  }
  if (isCount(v.player, 0, maxPlayers - 1)) {
    goal.player = v.player;
  }
  if (typeof v.card === 'string' && v.card !== '') {
    goal.card = v.card;
  }
  if (isCount(v.ability, 0, maxAbility)) {
    goal.ability = v.ability;
  }
  const choices = readChoices(v.choices);
  if (choices) {
    goal.choices = choices;
  }
  if (typeof v.expect === 'boolean') {
    goal.expect = v.expect;
  }
  if (typeof v.allowed === 'boolean') {
    goal.allowed = v.allowed;
  }
  if (typeof v.rule === 'string') {
    goal.rule = v.rule;
  }
  if (Array.isArray(v.after)) {
    goal.after = v.after.flatMap((a) => {
      if (!isObject(a) || !isCount(a.player, 0, maxPlayers - 1) || !isCount(a.value, 0, maxAmount)) {
        return [];
      }
      const field = afterFields.find((f) => f === a.field);
      return field ? [{ player: a.player, field, value: a.value }] : [];
    });
  }
  return goal;
}

function isCount(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
}

// encodeDraft is the route's <data>: '' for an empty draft, else as a
// check link (ADR 026, 7).
export async function encodeDraft(d: Draft): Promise<string> {
  const json = JSON.stringify(d);
  return json === '{}' ? '' : encodePayload(json);
}

// decodeDraft reverses encodeDraft; it throws when the data is cut or
// broken.
export async function decodeDraft(data: string): Promise<Draft> {
  if (data === '') {
    return {};
  }
  return readDraft(JSON.parse(await decodePayload(data)));
}
