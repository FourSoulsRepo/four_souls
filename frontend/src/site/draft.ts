// The situation constructor's draft (ADR 038, 7): one object with the
// answers of every wizard step, kept in the route's <data>. Changing an
// earlier answer never clears a later one; the payload is built from
// the draft and leaves out what the current answers make void.
//
// Every field is optional, and readDraft keeps only the fields it
// knows, so a later step can add fields without breaking old links.
import { decodePayload, encodePayload } from './link';

// steps are the wizard's steps, in order (ADR 038, 8).
export const steps = ['players', 'characters', 'stage', 'cards', 'table', 'stack', 'goal', 'review'] as const;
export type StepId = (typeof steps)[number];

export function isStep(s: string): s is StepId {
  return (steps as readonly string[]).includes(s);
}

// Player counts the constructor offers (ADR 038, 8.1).
export const minPlayers = 2;
export const maxPlayers = 4;

// constructorSets are the card sets the constructor offers (26, rule 7).
export const constructorSets = ['b2'];

// zones are a seat's lists of cards (26.7): items in play, the hand and
// souls, as the payload's items, hand and souls.
export const zones = ['items', 'hand', 'souls'] as const;
export type Zone = (typeof zones)[number];

// characterCard names a seat's character in deactivated and counters;
// playerCard the player itself in counters (wiki Situation-payload).
export const characterCard = 'character';
export const playerCard = 'player';

// maxAmount is the highest cents, damage or counters the step offers;
// the rules set none.
export const maxAmount = 99;

// CounterDraft is counters on one of a seat's cards, as an entry of the
// payload's counters (wiki Situation-payload, Counters): card is an item
// or soul ref, characterCard or playerCard; name is empty for plain
// counters; count is 1 or more.
export interface CounterDraft {
  card: string;
  name?: string;
  count: number;
}

// SeatDraft holds what the user entered for one seat. items and eternal
// are as in the payload (wiki Situation-payload): a character's starting
// item comes in both (26.5), and the user may remove it. The Players'
// cards step (26.7) adds the rest of the payload's fields.
export interface SeatDraft {
  character?: string;
  items?: string[];
  eternal?: string[];
  hand?: string[];
  souls?: string[];
  cents?: number;
  damage?: number;
  dead?: boolean;
  deactivated?: string[];
  counters?: CounterDraft[];
}

// phases are the turn's windows setup.phase names (wiki
// Situation-payload, Windows); action is the default.
export const phases = ['start', 'loot', 'action', 'end'] as const;
export type Phase = (typeof phases)[number];

// declarations are what setup.declared names; none is no declaration.
export const declarations = ['attack', 'purchase'] as const;
export type Declared = (typeof declarations)[number];

// counts are the Stage step's counts left, by their draft names; each
// is 1 a turn unless set (wiki Situation-payload, setup.active).
export const counts = ['lootPlays', 'attacks', 'purchases'] as const;
export type CountId = (typeof counts)[number];
export const defaultCount = 1;
// maxCount is the highest count the step offers; the rules set none.
export const maxCount = 9;

// slots are the Table step's lists of cards in play that no player
// controls (26.8): the monster slots, the shop slots and the active
// bonus souls, as the payload's monsters, shop and bonus_souls.
export const slots = ['monsters', 'shop', 'bonusSouls'] as const;
export type SlotId = (typeof slots)[number];

// maxSlots is how many cards a slot list takes: as many as a game
// starts with (R-SETUP-04: 2 monster slots; R-SETUP-03: 2 shop slots;
// R-SETUP-06: 3 active bonus souls).
export function maxSlots(slot: SlotId): number {
  switch (slot) {
    case 'monsters':
    case 'shop':
      return 2;
    case 'bonusSouls':
      return 3;
  }
}

// deckNames are the decks setup.decks may top (wiki Situation-payload):
// the constructor's sets have no room deck (b2 has no rooms).
export const deckNames = ['treasure', 'loot', 'monster'] as const;
export type DeckName = (typeof deckNames)[number];

// Decks are the cards on top of each deck, top first.
export type Decks = Partial<Record<DeckName, string[]>>;

// minRoll and maxRoll bound a die's result (R-DICE-01).
export const minRoll = 1;
export const maxRoll = 6;

// Draft holds every answer. seats keeps every seat ever filled, also
// those beyond the player count, so going back to more players brings
// them back. The Stage step (26.6): active, phase, declared and the
// counts; each left out means the payload's default. The Table step
// (26.8): the slots, damage on monsters by ref (monsterDamage, as the
// payload's monster_damage), counters on table cards (tableCounters, as
// the payload's counters), deck tops and dice rolls.
export interface Draft {
  players?: number;
  seats?: SeatDraft[];
  active?: number;
  phase?: Phase;
  declared?: Declared;
  lootPlays?: number;
  attacks?: number;
  purchases?: number;
  monsters?: string[];
  shop?: string[];
  bonusSouls?: string[];
  monsterDamage?: Record<string, number>;
  tableCounters?: CounterDraft[];
  decks?: Decks;
  rolls?: number[];
}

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

// Payload is the situation payload (wiki Situation-payload) the draft
// makes so far.
export interface Payload {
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
  };
}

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
  return draft;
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

// seatOf is seat i of the draft, empty when never filled.
export function seatOf(d: Draft, i: number): SeatDraft {
  return d.seats?.at(i) ?? {};
}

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

// takenCharacters maps each character the seats within the count have
// to its seat, but seat i's own: a character sits at one seat only.
export function takenCharacters(d: Draft, i: number): Map<string, number> {
  const taken = new Map<string, number>();
  for (let j = 0; j < (d.players ?? 0); j++) {
    const c = seatOf(d, j).character;
    if (j !== i && c && !taken.has(c)) {
      taken.set(c, j);
    }
  }
  return taken;
}

// twiceAt says whether seat i's character also sits at an earlier seat
// within the count; seats beyond it may keep one that a raised count
// then shows twice.
export function twiceAt(d: Draft, i: number): boolean {
  const c = seatOf(d, i).character;
  return c !== undefined && Array.from({ length: i }, (_, j) => seatOf(d, j).character).includes(c);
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
  return payload;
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

// onTable says whether a card ref names a card that can hold counters
// no player controls: a monster in a slot or an active bonus soul (wiki
// Situation-payload, setup.counters). A shop item holds none there.
export function onTable(d: Draft, card: string): boolean {
  return (d.monsters ?? []).includes(card) || (d.bonusSouls ?? []).includes(card);
}

// slotOf is one of the Table step's slot lists.
export function slotOf(d: Draft, slot: SlotId): string[] {
  switch (slot) {
    case 'monsters':
      return d.monsters ?? [];
    case 'shop':
      return d.shop ?? [];
    case 'bonusSouls':
      return d.bonusSouls ?? [];
  }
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

// maxMonsterDamage is the most damage a card in a monster slot may have:
// setup.monster_damage must leave it at least 1 HP (wiki
// Situation-payload). hp is its max HP as the engine counts it
// (fourSouls.monsterHP), or its printed HP when the engine gives none.
export function maxMonsterDamage(hp: number): number {
  return Math.max(hp - 1, 0);
}

// monsterDamageOf is the damage the draft has on the monster ref.
export function monsterDamageOf(d: Draft, ref: string): number {
  return Object.entries(d.monsterDamage ?? {}).find(([r]) => r === ref)?.[1] ?? 0;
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

// deckOf is the cards on top of a deck, top first.
export function deckOf(d: Draft, deck: DeckName): string[] {
  switch (deck) {
    case 'treasure':
      return d.decks?.treasure ?? [];
    case 'loot':
      return d.decks?.loot ?? [];
    case 'monster':
      return d.decks?.monster ?? [];
  }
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

// tableCards lists every card the Table step puts out: the slots and
// the deck tops.
export function tableCards(d: Draft): string[] {
  return [...slots.flatMap((s) => slotOf(d, s)), ...deckNames.flatMap((name) => deckOf(d, name))];
}

// payloadCounter is a counter entry as the payload has it: a name only
// when it has more than spaces.
function payloadCounter(c: CounterDraft): CounterDraft {
  const name = c.name?.trim();
  return name ? { card: c.card, name, count: c.count } : { card: c.card, count: c.count };
}

// onSeat says whether a card ref names something of the seat that can
// hold counters: the character, the player, an item or a soul.
export function onSeat(seat: SeatDraft, card: string): boolean {
  return card === characterCard || card === playerCard || (seat.items ?? []).includes(card) || (seat.souls ?? []).includes(card);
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

// zoneOf is one of a seat's zones.
export function zoneOf(seat: SeatDraft, z: Zone): string[] {
  switch (z) {
    case 'items':
      return seat.items ?? [];
    case 'hand':
      return seat.hand ?? [];
    case 'souls':
      return seat.souls ?? [];
  }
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

// maxDamage is the most damage a seat may have: a living player at 0 HP
// dies (R-DEATH-01), so one below its HP; a dead player keeps its
// damage until the turn ends (R-DEATH-18), so up to its HP. hp is the
// player's max HP as the engine counts it, with the HP from cards in
// play (fourSouls.hp, 26.13), or the character's printed HP when the
// engine gives none.
export function maxDamage(hp: number, dead: boolean): number {
  return Math.max(dead ? hp : hp - 1, 0);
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

// CopiesOf gives a card's copies in its set (cards() copies).
export type CopiesOf = (ref: string) => number;

// seatCards lists the cards the seats within the count hold: items,
// hand and souls.
export function seatCards(d: Draft): string[] {
  return Array.from({ length: d.players ?? 0 }, (_, i) => zones.flatMap((z) => zoneOf(seatOf(d, i), z))).flat();
}

// cardCounts counts the physical cards the draft puts out: those the
// seats within the count hold (26.7) and those on the table (26.8). A
// physical card is in one place only.
export function cardCounts(d: Draft): Map<string, number> {
  const n = new Map<string, number>();
  for (const ref of [...seatCards(d), ...tableCards(d)]) {
    n.set(ref, (n.get(ref) ?? 0) + 1);
  }
  return n;
}

// overCopies lists the cards the draft puts out more often than the set
// has copies; a raised player count can bring that back.
export function overCopies(d: Draft, copiesOf: CopiesOf): string[] {
  return [...cardCounts(d)].filter(([ref, n]) => n > copiesOf(ref)).map(([ref]) => ref);
}

// holderOf is the first seat within the count that holds a card, if any.
export function holderOf(d: Draft, ref: string): number | undefined {
  for (let i = 0; i < (d.players ?? 0); i++) {
    const seat = seatOf(d, i);
    if (zones.some((z) => zoneOf(seat, z).includes(ref))) {
      return i;
    }
  }
  return undefined;
}

// phaseOf is the draft's window; none is the action phase.
export function phaseOf(d: Draft): Phase {
  return d.phase ?? 'action';
}

// declaredOf is the draft's declaration when the window allows one:
// only in the action phase (R-ATK-01, R-SHOP-01), with one of its kind
// left (R-TURN-07, R-SHOP-05); else the draft keeps it, the payload not.
export function declaredOf(d: Draft): Declared | undefined {
  return phaseOf(d) === 'action' && d.declared && canDeclare(d, d.declared) ? d.declared : undefined;
}

// hasCounts says whether the window has counts left: the action phase
// gives them (R-TURN-05, R-TURN-07), so start and loot have none.
export function hasCounts(d: Draft): boolean {
  const phase = phaseOf(d);
  return phase === 'action' || phase === 'end';
}

// countOf is a count left; none set is one a turn.
export function countOf(d: Draft, c: CountId): number {
  switch (c) {
    case 'lootPlays':
      return d.lootPlays ?? defaultCount;
    case 'attacks':
      return d.attacks ?? defaultCount;
    case 'purchases':
      return d.purchases ?? defaultCount;
  }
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

// declarationCount is the count a declaration uses up.
function declarationCount(x: Declared): CountId {
  return x === 'attack' ? 'attacks' : 'purchases';
}

// minCount is the lowest a count may be: a declaration needs one of its
// kind left (R-TURN-07, R-SHOP-05). Bonus ones from cards are not
// counted here.
export function minCount(d: Draft, c: CountId): number {
  const declared = declaredOf(d);
  return declared && declarationCount(declared) === c ? 1 : 0;
}

// canDeclare says whether the draft has one left of what a declaration
// uses up.
export function canDeclare(d: Draft, x: Declared): boolean {
  return countOf(d, declarationCount(x)) >= 1;
}

// activeBeyondCount says whether the active seat the draft keeps is
// beyond the player count: the payload leaves it out, and Stage needs
// an answer (ADR 038, 7).
export function activeBeyondCount(d: Draft): boolean {
  return d.active !== undefined && d.players !== undefined && d.active >= d.players;
}

// stepDone says whether a step's answers are complete. copiesOf, when
// the cards are loaded, lets Players' cards check the copies.
export function stepDone(step: StepId, d: Draft, copiesOf?: CopiesOf): boolean {
  switch (step) {
    case 'players':
      return d.players !== undefined;
    case 'characters':
      // Each seat within the count has a character, no character twice.
      return d.players !== undefined && Array.from({ length: d.players }, (_, i) => seatOf(d, i).character !== undefined && !twiceAt(d, i)).every(Boolean);
    case 'stage':
      // Every answer has a default (seat 1 active, the open action
      // phase); only an active seat beyond the count needs one.
      return stepDone('characters', d) && !activeBeyondCount(d);
    case 'cards':
      // Every answer has a default (no cards, alive); only a card in
      // more places than its copies needs one.
      return stepDone('characters', d) && !stepProblem('cards', d, copiesOf);
    case 'table':
      // Every answer has a default (nothing on the table); only a card
      // in more places than its copies needs one.
      return stepDone('characters', d) && !stepProblem('table', d, copiesOf);
    default:
      // Later steps are not built yet (26.9).
      return false;
  }
}

// stepProblem says whether a step shows an answer it needs (ADR 038,
// 9.5): Stage's active seat beyond the player count; a card in more
// places than its copies, when copiesOf is given, on each step that
// puts it out: Players' cards for the seats', Table for the table's.
export function stepProblem(step: StepId, d: Draft, copiesOf?: CopiesOf): boolean {
  switch (step) {
    case 'stage':
      return activeBeyondCount(d);
    case 'cards':
      return overOn(seatCards(d), d, copiesOf);
    case 'table':
      return overOn(tableCards(d), d, copiesOf);
    default:
      return false;
  }
}

// overOn says whether one of cards is put out more often than its
// copies; false while copiesOf is not known.
function overOn(cards: string[], d: Draft, copiesOf: CopiesOf | undefined): boolean {
  return copiesOf !== undefined && overCopies(d, copiesOf).some((ref) => cards.includes(ref));
}

// stepNeeds lists the steps that must be done before a step opens
// (ADR 038, 9.4): Characters needs Players; later steps need Characters.
export function stepNeeds(step: StepId): StepId[] {
  switch (step) {
    case 'players':
      return [];
    case 'characters':
      return ['players'];
    default:
      return ['players', 'characters'];
  }
}

// stepOpen says whether the user may go to a step.
export function stepOpen(step: StepId, d: Draft): boolean {
  return stepNeeds(step).every((s) => stepDone(s, d));
}
