// The draft's changes: each gives a new draft and leaves the old one as
// it was. A default or an empty list is left out, so the draft stays
// short.
import {
  activeSeat,
  deckNames,
  deckOf,
  goalOf,
  maxDamage,
  maxMonsterDamage,
  maxSlots,
  minRoll,
  monsterDamageOf,
  seatOf,
  slotOf,
  stackOf,
  zoneOf,
  type CounterDraft,
  type CountId,
  type DeckName,
  type Draft,
  type GoalDraft,
  type SeatDraft,
  type SlotId,
  type StackDraft,
  type StackKind,
  type Zone,
} from './model';

// withSeat is the draft with seat i replaced; seats before it that were
// never filled become empty ones.
function withSeat(d: Draft, i: number, seat: SeatDraft): Draft {
  const seats = Array.from({ length: Math.max(d.seats?.length ?? 0, i + 1) }, (_, j) => (j === i ? seat : seatOf(d, j)));
  return { ...d, seats };
}

// without is list without ref; undefined when nothing is left.
function without(list: string[] | undefined, ref: string): string[] | undefined {
  const rest = (list ?? []).filter((r) => r !== ref);
  return rest.length > 0 ? rest : undefined;
}

// withoutItem is seat without the item ref, in items and eternal both.
function withoutItem(seat: SeatDraft, ref: string): SeatDraft {
  const out: SeatDraft = { ...seat, items: without(seat.items, ref), eternal: without(seat.eternal, ref) };
  if (!out.items) {
    delete out.items;
  }
  if (!out.eternal) {
    delete out.eternal;
  }
  return out;
}

// StartingItemOf gives a character's starting item, '' or undefined for
// none (cards() startingItem).
export type StartingItemOf = (character: string) => string | undefined;

// setCharacter gives seat i a character (ADR 038, 8.2). Its starting
// item goes in as an eternal item; the one the old character brought
// goes out with it. The seat's other items stay.
export function setCharacter(d: Draft, i: number, character: string, startingItemOf: StartingItemOf): Draft {
  let seat = seatOf(d, i);
  if (seat.character === character) {
    return d;
  }
  const old = seat.character ? startingItemOf(seat.character) : undefined;
  if (old) {
    seat = withoutItem(seat, old);
  }
  seat = { ...seat, character };
  const item = startingItemOf(character);
  if (item) {
    const rest = withoutItem(seat, item);
    seat = { ...rest, items: [item, ...(rest.items ?? [])], eternal: [item, ...(rest.eternal ?? [])] };
  }
  return withSeat(d, i, seat);
}

// removeItem takes the item ref out of seat i, eternal or not.
export function removeItem(d: Draft, i: number, ref: string): Draft {
  return withSeat(d, i, withoutItem(seatOf(d, i), ref));
}

// tidyTable is the draft without the Table step's empty lists, so the
// draft stays short.
function tidyTable(d: Draft): Draft {
  const out: Draft = { ...d };
  if (!out.monsters?.length) {
    delete out.monsters;
  }
  if (!out.shop?.length) {
    delete out.shop;
  }
  if (!out.bonusSouls?.length) {
    delete out.bonusSouls;
  }
  if (!out.tableCounters?.length) {
    delete out.tableCounters;
  }
  if (!out.rolls?.length) {
    delete out.rolls;
  }
  if (out.monsterDamage && Object.keys(out.monsterDamage).length === 0) {
    delete out.monsterDamage;
  }
  if (out.decks && Object.keys(out.decks).length === 0) {
    delete out.decks;
  }
  return out;
}

// withSlot is the draft with a slot list set.
function withSlot(d: Draft, slot: SlotId, list: string[]): Draft {
  switch (slot) {
    case 'monsters':
      return tidyTable({ ...d, monsters: list });
    case 'shop':
      return tidyTable({ ...d, shop: list });
    case 'bonusSouls':
      return tidyTable({ ...d, bonusSouls: list });
  }
}

// addSlotCard puts a card into a slot list, at the end, while it has
// room (maxSlots).
export function addSlotCard(d: Draft, slot: SlotId, ref: string): Draft {
  const list = slotOf(d, slot);
  return list.length < maxSlots(slot) ? withSlot(d, slot, [...list, ref]) : d;
}

// removeSlotCard takes the card at index at out of a slot list. Its
// damage and counters stay in the draft; the payload leaves them out.
export function removeSlotCard(d: Draft, slot: SlotId, at: number): Draft {
  return withSlot(d, slot, slotOf(d, slot).filter((_, j) => j !== at));
}

// setMonsterDamage sets the damage on the monster ref; it names the
// first such card in slot order, as the payload does.
export function setMonsterDamage(d: Draft, ref: string, n: number): Draft {
  const rest = Object.entries(d.monsterDamage ?? {}).filter(([r]) => r !== ref);
  return tidyTable({ ...d, monsterDamage: Object.fromEntries(n > 0 ? [...rest, [ref, n]] : rest) });
}

// HPOf gives the max HP of the monster ref in a slot; undefined when it
// is not known.
export type HPOf = (ref: string) => number | undefined;

// fitMonsterDamage lowers the damage on each monster in a slot to
// maxMonsterDamage of its HP, as fitDamage does for players. A draft
// whose damage fits comes back as it is.
export function fitMonsterDamage(d: Draft, hpOf: HPOf): Draft {
  let out = d;
  for (const ref of new Set(d.monsters)) {
    const hp = hpOf(ref);
    if (hp !== undefined && monsterDamageOf(d, ref) > maxMonsterDamage(hp)) {
      out = setMonsterDamage(out, ref, maxMonsterDamage(hp));
    }
  }
  return out;
}

// addTableCounter, setTableCounter and removeTableCounter change the
// counter entries on table cards, as addCounter and the rest do a seat's.
export function addTableCounter(d: Draft, c: CounterDraft): Draft {
  return tidyTable({ ...d, tableCounters: [...(d.tableCounters ?? []), c] });
}

export function setTableCounter(d: Draft, at: number, c: CounterDraft): Draft {
  return tidyTable({ ...d, tableCounters: (d.tableCounters ?? []).map((x, j) => (j === at ? c : x)) });
}

export function removeTableCounter(d: Draft, at: number): Draft {
  return tidyTable({ ...d, tableCounters: (d.tableCounters ?? []).filter((_, j) => j !== at) });
}

// withDeck is the draft with a deck's top cards set; an empty deck and
// then empty decks are left out.
function withDeck(d: Draft, deck: DeckName, list: string[]): Draft {
  const decks = deckNames.flatMap((name) => {
    const refs = name === deck ? list : deckOf(d, name);
    return refs.length ? [[name, refs] as const] : [];
  });
  return tidyTable({ ...d, decks: Object.fromEntries(decks) });
}

// addDeckCard puts a card under the deck's listed top cards: the list
// is top first, so the new card is the last one named.
export function addDeckCard(d: Draft, deck: DeckName, ref: string): Draft {
  return withDeck(d, deck, [...deckOf(d, deck), ref]);
}

// removeDeckCard takes the card at index at out of a deck's top cards.
export function removeDeckCard(d: Draft, deck: DeckName, at: number): Draft {
  return withDeck(d, deck, deckOf(d, deck).filter((_, j) => j !== at));
}

// moveDeckCard swaps the card at index at with the one by places away
// (-1 is up, toward the top); a move past either end changes nothing.
export function moveDeckCard(d: Draft, deck: DeckName, at: number, by: -1 | 1): Draft {
  const list = [...deckOf(d, deck)];
  const to = at + by;
  if (at < 0 || at >= list.length || to < 0 || to >= list.length) {
    return d;
  }
  list.splice(Math.min(at, to), 2, ...list.slice(Math.min(at, to), Math.max(at, to) + 1).reverse());
  return withDeck(d, deck, list);
}

// addRoll, setRoll and removeRoll change the next dice results, in
// order.
export function addRoll(d: Draft, n: number): Draft {
  return tidyTable({ ...d, rolls: [...(d.rolls ?? []), n] });
}

export function setRoll(d: Draft, at: number, n: number): Draft {
  return tidyTable({ ...d, rolls: (d.rolls ?? []).map((r, j) => (j === at ? n : r)) });
}

export function removeRoll(d: Draft, at: number): Draft {
  return tidyTable({ ...d, rolls: (d.rolls ?? []).filter((_, j) => j !== at) });
}

// tidy is a seat without empty lists and default values, so the draft
// stays short.
function tidy(seat: SeatDraft): SeatDraft {
  const out: SeatDraft = { ...seat };
  if (!out.items?.length) {
    delete out.items;
  }
  if (!out.hand?.length) {
    delete out.hand;
  }
  if (!out.souls?.length) {
    delete out.souls;
  }
  if (!out.eternal?.length) {
    delete out.eternal;
  }
  if (!out.deactivated?.length) {
    delete out.deactivated;
  }
  if (!out.counters?.length) {
    delete out.counters;
  }
  if (!out.cents) {
    delete out.cents;
  }
  if (!out.damage) {
    delete out.damage;
  }
  if (!out.dead) {
    delete out.dead;
  }
  return out;
}

// zonePatch sets one of a seat's zones.
function zonePatch(z: Zone, list: string[]): Partial<SeatDraft> {
  switch (z) {
    case 'items':
      return { items: list };
    case 'hand':
      return { hand: list };
    case 'souls':
      return { souls: list };
  }
}

// patchSeat is the draft with seat i changed by patch.
function patchSeat(d: Draft, i: number, patch: Partial<SeatDraft>): Draft {
  return withSeat(d, i, tidy({ ...seatOf(d, i), ...patch }));
}

// addCard puts a card into one of seat i's zones, at the end.
export function addCard(d: Draft, i: number, zone: Zone, ref: string): Draft {
  return patchSeat(d, i, zonePatch(zone, [...zoneOf(seatOf(d, i), zone), ref]));
}

// removeCard takes the card at index at out of one of seat i's zones.
// An item's last copy also takes it out of eternal; its deactivated
// mark and counters stay in the draft, and the payload leaves them out.
export function removeCard(d: Draft, i: number, zone: Zone, at: number): Draft {
  const seat = seatOf(d, i);
  const list = zoneOf(seat, zone);
  const ref = list.at(at);
  if (ref === undefined) {
    return d;
  }
  const rest = list.filter((_, j) => j !== at);
  const patch = zonePatch(zone, rest);
  if (zone === 'items' && !rest.includes(ref)) {
    patch.eternal = seat.eternal?.filter((r) => r !== ref);
  }
  return patchSeat(d, i, patch);
}

// setDeactivated marks one of seat i's items, or its character, as
// deactivated or not.
export function setDeactivated(d: Draft, i: number, ref: string, on: boolean): Draft {
  const rest = (seatOf(d, i).deactivated ?? []).filter((r) => r !== ref);
  return patchSeat(d, i, { deactivated: on ? [...rest, ref] : rest });
}

// setCents sets seat i's cents.
export function setCents(d: Draft, i: number, n: number): Draft {
  return patchSeat(d, i, { cents: n });
}

// setDamage sets seat i's damage.
export function setDamage(d: Draft, i: number, n: number): Draft {
  return patchSeat(d, i, { damage: n });
}

// fitDamage lowers seat i's damage to maxDamage of hp, as setDead does:
// an item that gave HP is gone, so less damage fits (26.13). A draft
// whose damage fits comes back as it is.
export function fitDamage(d: Draft, i: number, hp: number): Draft {
  const seat = seatOf(d, i);
  const most = maxDamage(hp, seat.dead ?? false);
  return (seat.damage ?? 0) > most ? patchSeat(d, i, { damage: most }) : d;
}

// setDead marks seat i as dead or alive. A living player keeps no more
// damage than maxDamage of hp.
export function setDead(d: Draft, i: number, dead: boolean, hp: number): Draft {
  const damage = seatOf(d, i).damage ?? 0;
  return patchSeat(d, i, { dead, damage: Math.min(damage, maxDamage(hp, dead)) });
}

// addCounter adds a counter entry to seat i.
export function addCounter(d: Draft, i: number, c: CounterDraft): Draft {
  return patchSeat(d, i, { counters: [...(seatOf(d, i).counters ?? []), c] });
}

// setCounter replaces seat i's counter entry at index at.
export function setCounter(d: Draft, i: number, at: number, c: CounterDraft): Draft {
  return patchSeat(d, i, { counters: (seatOf(d, i).counters ?? []).map((x, j) => (j === at ? c : x)) });
}

// removeCounter takes seat i's counter entry at index at out.
export function removeCounter(d: Draft, i: number, at: number): Draft {
  return patchSeat(d, i, { counters: (seatOf(d, i).counters ?? []).filter((_, j) => j !== at) });
}

// withCount is the draft with a count left set.
export function withCount(d: Draft, c: CountId, n: number): Draft {
  switch (c) {
    case 'lootPlays':
      return { ...d, lootPlays: n };
    case 'attacks':
      return { ...d, attacks: n };
    case 'purchases':
      return { ...d, purchases: n };
  }
}

// withStack is the draft with the stack set; an empty one is left out.
function withStack(d: Draft, list: StackDraft[]): Draft {
  const out: Draft = { ...d, stack: list };
  if (list.length === 0) {
    delete out.stack;
  }
  return out;
}

// addStackItem puts a new item of a kind on top of the stack. Its owner
// is the active player, a die starts at 1; the card is picked after.
export function addStackItem(d: Draft, kind: StackKind): Draft {
  const item: StackDraft = { kind, owner: activeSeat(d) };
  if (kind === 'roll' || kind === 'attack_roll') {
    item.roll = minRoll;
  }
  return withStack(d, [...stackOf(d), item]);
}

// setStackItem replaces the item at index at.
export function setStackItem(d: Draft, at: number, item: StackDraft): Draft {
  return withStack(
    d,
    stackOf(d).map((x, j) => (j === at ? item : x)),
  );
}

// removeStackItem takes the item at index at off the stack.
export function removeStackItem(d: Draft, at: number): Draft {
  return withStack(
    d,
    stackOf(d).filter((_, j) => j !== at),
  );
}

// moveStackItem swaps the item at index at with the one by places away
// (1 is toward the top); a move past either end changes nothing.
export function moveStackItem(d: Draft, at: number, by: -1 | 1): Draft {
  const list = stackOf(d);
  const to = at + by;
  const a = list.at(at);
  const b = list.at(to);
  if (at < 0 || to < 0 || !a || !b) {
    return d;
  }
  return withStack(
    d,
    list.map((x, j) => (j === at ? b : j === to ? a : x)),
  );
}

// setGoal is the draft with the goal's fields in patch changed; a field
// set to undefined is left out, and an empty goal too.
export function setGoal(d: Draft, patch: Partial<GoalDraft>): Draft {
  const goal = Object.fromEntries(Object.entries({ ...goalOf(d), ...patch }).filter(([, v]) => (v as unknown) !== undefined)) as GoalDraft;
  const out: Draft = { ...d, goal };
  if (Object.keys(goal).length === 0) {
    delete out.goal;
  }
  return out;
}
