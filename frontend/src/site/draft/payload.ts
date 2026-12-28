// The situation payload the draft makes (wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md),
// and why an answer is left out of it.
import {
  activeBeyondCount,
  activeSeat,
  characterCard,
  constructorSets,
  deckNames,
  deckOf,
  declaredOf,
  defaultCount,
  goalOf,
  hasCounts,
  inPlayOf,
  minRoll,
  monsterDamageOf,
  onSeat,
  onTable,
  phaseOf,
  seatOf,
  stackOf,
  type ActionKind,
  type AfterDraft,
  type CounterDraft,
  type Decks,
  type Declared,
  type Draft,
  type Phase,
  type StackDraft,
  type StackKind,
} from './model';

export interface PayloadPlayer {
  character?: string;
  items?: string[];
  hand?: string[];
  souls?: string[];
  cents?: number;
  damage?: number;
  dead?: boolean;
  deactivated?: string[];
  counters?: CounterDraft[];
  eternal?: string[];
}

// PayloadStackItem is a setup.stack item (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md,
// Stacked items).
export interface PayloadStackItem {
  kind?: Exclude<StackKind, 'roll'>;
  dice_roll?: number;
  owner: number;
  card?: string;
  ability?: number;
  choices?: string[];
}

// PayloadAction is the payload's action.
export interface PayloadAction {
  player: number;
  kind: ActionKind;
  card?: string;
  ability?: number;
  choices?: string[];
}

// PayloadAfter is one player's expect.after entry.
export interface PayloadAfter {
  player: number;
  cents?: number;
  damage?: number;
  hand?: number;
  souls?: number;
  dead?: boolean;
}

// PayloadExpect is the payload's expect, as small as the Goal step
// makes it.
export interface PayloadExpect {
  allowed: boolean;
  rule?: string;
  after?: PayloadAfter[];
}

// Payload is the situation payload (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md) the draft
// makes so far.
export interface Payload {
  title?: string;
  sets: string[];
  setup: {
    players?: PayloadPlayer[];
    active?: number;
    phase?: Phase;
    declared?: Declared;
    loot_plays?: number;
    attacks?: number;
    purchases?: number;
    monsters?: string[];
    shop?: string[];
    bonus_souls?: string[];
    monster_damage?: Record<string, number>;
    counters?: CounterDraft[];
    decks?: Decks;
    rolls?: number[];
    stack?: PayloadStackItem[];
    priority?: number;
  };
  action?: PayloadAction;
  expect?: PayloadExpect;
}

// buildPayload makes the payload of the current answers: only the seats
// within the player count; the others stay in the draft. Empty lists
// and defaults (0 cents, no damage, alive) are left out, and so are an
// eternal or deactivated card and counters on a card the seat does not
// have; the draft keeps them.
export function buildPayload(d: Draft): Payload {
  const payload: Payload = { sets: [...constructorSets], setup: {} };
  if (d.players !== undefined) {
    payload.setup.players = Array.from({ length: d.players }, (_, i) => {
      const seat = seatOf(d, i);
      const p: PayloadPlayer = {};
      if (seat.character) {
        p.character = seat.character;
      }
      if (seat.items?.length) {
        p.items = [...seat.items];
      }
      if (seat.hand?.length) {
        p.hand = [...seat.hand];
      }
      if (seat.souls?.length) {
        p.souls = [...seat.souls];
      }
      if (seat.cents) {
        p.cents = seat.cents;
      }
      if (seat.damage) {
        p.damage = seat.damage;
      }
      if (seat.dead) {
        p.dead = true;
      }
      const deactivated = [...new Set(seat.deactivated?.filter((r) => r === characterCard || seat.items?.includes(r)))];
      if (deactivated.length) {
        p.deactivated = deactivated;
      }
      const counters = seat.counters?.filter((c) => onSeat(seat, c.card)).map(payloadCounter);
      if (counters?.length) {
        p.counters = counters;
      }
      const eternal = seat.eternal?.filter((r) => seat.items?.includes(r));
      if (eternal?.length) {
        p.eternal = eternal;
      }
      return p;
    });
  }
  if (d.active !== undefined && !activeBeyondCount(d)) {
    payload.setup.active = d.active;
  }
  const phase = phaseOf(d);
  if (phase !== 'action') {
    payload.setup.phase = phase;
  }
  const declared = declaredOf(d);
  if (declared) {
    payload.setup.declared = declared;
  }
  if (hasCounts(d)) {
    // A kept default is left out.
    const set = (n: number | undefined) => (n !== undefined && n !== defaultCount ? n : undefined);
    const lootPlays = set(d.lootPlays);
    const attacks = set(d.attacks);
    const purchases = set(d.purchases);
    if (lootPlays !== undefined) {
      payload.setup.loot_plays = lootPlays;
    }
    if (attacks !== undefined) {
      payload.setup.attacks = attacks;
    }
    if (purchases !== undefined) {
      payload.setup.purchases = purchases;
    }
  }
  tablePayload(d, payload.setup);
  const stack = stackPayload(d);
  if (stack.length) {
    payload.setup.stack = stack;
  }
  const priority = priorityOf(d);
  if (priority !== undefined) {
    payload.setup.priority = priority;
  }
  return withGoal(d, payload);
}

// tablePayload adds the Table step's fields (26.8): the slots, damage
// on a monster in a slot, counters on a card in a slot or a bonus soul,
// deck tops and rolls. Empty lists and no damage are left out, and so
// are damage and counters on a card no longer on the table; the draft
// keeps them.
function tablePayload(d: Draft, setup: Payload['setup']) {
  if (d.monsters?.length) {
    setup.monsters = [...d.monsters];
  }
  if (d.shop?.length) {
    setup.shop = [...d.shop];
  }
  if (d.bonusSouls?.length) {
    setup.bonus_souls = [...d.bonusSouls];
  }
  const damage = [...new Set(d.monsters)].flatMap((ref) => {
    const n = monsterDamageOf(d, ref);
    return n > 0 ? [[ref, n] as const] : [];
  });
  if (damage.length) {
    setup.monster_damage = Object.fromEntries(damage);
  }
  const counters = d.tableCounters?.filter((c) => onTable(d, c.card)).map(payloadCounter);
  if (counters?.length) {
    setup.counters = counters;
  }
  const decks = deckNames.flatMap((name) => {
    const refs = deckOf(d, name);
    return refs.length ? [[name, [...refs]] as const] : [];
  });
  if (decks.length) {
    setup.decks = Object.fromEntries(decks);
  }
  if (d.rolls?.length) {
    setup.rolls = [...d.rolls];
  }
}

// payloadCounter is a counter entry as the payload has it: a name only
// when it has more than spaces.
function payloadCounter(c: CounterDraft): CounterDraft {
  const name = c.name?.trim();
  return name ? { card: c.card, name, count: c.count } : { card: c.card, count: c.count };
}

// stackOwner is the seat that owns an item: an attack roll's is the
// active player (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, Stacked items).
export function stackOwner(d: Draft, item: StackDraft): number {
  return item.kind === 'attack_roll' ? activeSeat(d) : (item.owner ?? activeSeat(d));
}

// StackGap says why an item is left out of the payload: its owner is
// beyond the player count, its card is not picked, or the card is no
// longer where the item needs it.
export type StackGap = 'owner' | 'card' | 'gone';

// stackCardsOf lists the cards an item of a kind may name for its
// owner (26.9): an activation a card the owner has in play; a trigger
// one of those, or a monster in a slot when the owner is the active
// player (its "you", R-CARD-36); an attack roll a monster in a slot. A
// loot card comes from the picker, so it has no such list.
export function stackCardsOf(d: Draft, kind: StackKind, owner: number): string[] {
  const monsters = [...new Set(d.monsters)];
  switch (kind) {
    case 'activate':
      return inPlayOf(d, owner);
    case 'trigger':
      return owner === activeSeat(d) ? [...inPlayOf(d, owner), ...monsters.filter((m) => !inPlayOf(d, owner).includes(m))] : inPlayOf(d, owner);
    case 'attack_roll':
      return monsters;
    default:
      return [];
  }
}

// stackGap says why an item can't go into the payload, or undefined
// when it can.
export function stackGap(d: Draft, item: StackDraft): StackGap | undefined {
  const owner = stackOwner(d, item);
  if (owner >= (d.players ?? 0)) {
    return 'owner';
  }
  if (item.kind === 'roll') {
    return undefined;
  }
  if (!item.card) {
    return 'card';
  }
  if (item.kind !== 'play' && !stackCardsOf(d, item.kind, owner).includes(item.card)) {
    return 'gone';
  }
  return undefined;
}

// cleanChoices are the option labels without spaces around them; empty
// ones are left out.
export function cleanChoices(list: readonly string[] | undefined): string[] {
  return (list ?? []).map((c) => c.trim()).filter((c) => c !== '');
}

// stackPayload is setup.stack: the items that can go in, bottom first,
// as the wiki's Stacked items table has them. An ability index of 0 and
// no choices are left out.
function stackPayload(d: Draft): PayloadStackItem[] {
  return stackOf(d).flatMap((item): PayloadStackItem[] => {
    if (stackGap(d, item) !== undefined) {
      return [];
    }
    const owner = stackOwner(d, item);
    const roll = item.roll ?? minRoll;
    const card = item.card ?? '';
    const choices = cleanChoices(item.choices);
    switch (item.kind) {
      case 'roll':
        return [{ dice_roll: roll, owner }];
      case 'attack_roll':
        return [{ kind: 'attack_roll', dice_roll: roll, card, owner }];
      case 'trigger':
        return [{ kind: 'trigger', card, ...(item.ability ? { ability: item.ability } : {}), owner }];
      case 'play':
      case 'activate':
        return [
          {
            kind: item.kind,
            card,
            ...(item.kind === 'activate' && item.ability ? { ability: item.ability } : {}),
            owner,
            ...(choices.length ? { choices } : {}),
          },
        ];
    }
  });
}

// prioritySeats are the seats that may hold priority as the situation
// starts (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, Priority): in the open action phase
// with an empty stack only the active player, who can't pass there
// (R-TURN-09); in any other window every seat.
export function prioritySeats(d: Draft): number[] {
  const seats = Array.from({ length: d.players ?? 0 }, (_, i) => i);
  const open = phaseOf(d) === 'action' && !declaredOf(d) && stackPayload(d).length === 0;
  return open ? seats.filter((i) => i === activeSeat(d)) : seats;
}

// priorityVoid says whether the draft's priority seat can't hold
// priority now: the payload leaves it out, and Stack needs an answer.
export function priorityVoid(d: Draft): boolean {
  return d.priority !== undefined && !prioritySeats(d).includes(d.priority);
}

// priorityOf is setup.priority: the draft's seat when it may hold
// priority, else none.
export function priorityOf(d: Draft): number | undefined {
  return priorityVoid(d) ? undefined : d.priority;
}

// priorityHolder is the seat that holds priority as the situation
// starts: setup.priority, else the top stacked item's owner, else the
// active player (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, Priority).
export function priorityHolder(d: Draft): number {
  return priorityOf(d) ?? stackPayload(d).at(-1)?.owner ?? activeSeat(d);
}

// actorOf is the seat that acts: the goal's player, else the seat that
// holds priority.
export function actorOf(d: Draft): number {
  const p = goalOf(d).player;
  return p !== undefined && p < (d.players ?? 0) ? p : priorityHolder(d);
}

// needsCard says whether an action kind names a card.
export function needsCard(kind: ActionKind | undefined): boolean {
  return kind === 'play' || kind === 'activate';
}

// actionCards lists the cards an action may name for a seat: a card in
// hand for play; a card in play for activate (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md,
// action.kind).
export function actionCards(d: Draft, kind: ActionKind | undefined, seat: number): string[] {
  switch (kind) {
    case 'play':
      return [...new Set(seatOf(d, seat).hand)];
    case 'activate':
      return inPlayOf(d, seat);
    default:
      return [];
  }
}

// GoalGap says why the action is not in the payload: no kind, a player
// beyond the count, or no card where it needs one.
export type GoalGap = 'kind' | 'player' | 'card';

// goalGap says why the goal's action can't go into the payload, or
// undefined when it can.
export function goalGap(d: Draft): GoalGap | undefined {
  const g = goalOf(d);
  if (!g.kind) {
    return 'kind';
  }
  if (g.player !== undefined && g.player >= (d.players ?? 0)) {
    return 'player';
  }
  if (needsCard(g.kind) && (!g.card || !actionCards(d, g.kind, actorOf(d)).includes(g.card))) {
    return 'card';
  }
  return undefined;
}

// afterPayload is expect.after: one entry per player within the count,
// in seat order, with each of its checks.
function afterPayload(d: Draft, after: readonly AfterDraft[]): PayloadAfter[] {
  const out: PayloadAfter[] = [];
  for (let i = 0; i < (d.players ?? 0); i++) {
    const checks = after.filter((a) => a.player === i);
    if (checks.length === 0) {
      continue;
    }
    const entry: PayloadAfter = { player: i };
    for (const c of checks) {
      if (c.field === 'dead') {
        entry.dead = c.value === 1;
      } else {
        entry[c.field] = c.value;
      }
    }
    out.push(entry);
  }
  return out;
}

// withGoal is the payload with the goal (26.9): the title first, the
// action when it is complete, and expect when the user asks for one. An
// empty title, an ability index of 0, no choices and a rule of an
// allowed move are left out.
function withGoal(d: Draft, payload: Payload): Payload {
  const g = goalOf(d);
  const title = g.title?.trim();
  const out: Payload = { ...(title ? { title } : {}), ...payload };
  if (g.kind && goalGap(d) === undefined) {
    const action: PayloadAction = { player: actorOf(d), kind: g.kind };
    if (needsCard(g.kind) && g.card) {
      action.card = g.card;
    }
    if (g.kind === 'activate' && g.ability) {
      action.ability = g.ability;
    }
    const choices = cleanChoices(g.choices);
    if (choices.length) {
      action.choices = choices;
    }
    out.action = action;
  }
  if (g.expect) {
    const allowed = g.allowed ?? true;
    const expect: PayloadExpect = { allowed };
    const rule = g.rule?.trim();
    if (!allowed && rule) {
      expect.rule = rule;
    }
    const after = afterPayload(d, g.after ?? []);
    if (after.length) {
      expect.after = after;
    }
    out.expect = expect;
  }
  return out;
}

// tablePayloadOnly is the payload of the table alone: no stack,
// priority, title, action or expect. fourSouls.hp and monsterHP read
// only the table, so a stack item or an action not yet complete never
// keeps them from counting the HP.
export function tablePayloadOnly(d: Draft): Payload {
  const p = buildPayload(d);
  const setup = { ...p.setup };
  delete setup.stack;
  delete setup.priority;
  return { sets: p.sets, setup };
}
