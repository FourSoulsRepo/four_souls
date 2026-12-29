// The situation constructor's draft (ADR 038, 7): one object with the
// answers of every wizard step, kept in the route's <data>. Changing an
// earlier answer never clears a later one; the payload is built from
// the draft and leaves out what the current answers make void.
//
// Its files: model.ts, what a draft holds and says; edit.ts, its
// changes; link.ts, its <data>; payload.ts, the payload it makes;
// steps.ts, the wizard's steps and what each needs.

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
// playerCard the player itself in counters (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md).
export const characterCard = 'character';
export const playerCard = 'player';

// maxAmount is the highest cents, damage or counters the step offers;
// the rules set none.
export const maxAmount = 99;

// CounterDraft is counters on one of a seat's cards, as an entry of the
// payload's counters (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, Counters): card is an item
// or soul ref, characterCard or playerCard; name is empty for plain
// counters; count is 1 or more.
export interface CounterDraft {
  card: string;
  name?: string;
  count: number;
}

// SeatDraft holds what the user entered for one seat. items and eternal
// are as in the payload (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md): a character's starting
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
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, Windows); action is the default.
export const phases = ['start', 'loot', 'action', 'end'] as const;
export type Phase = (typeof phases)[number];

// declarations are what setup.declared names; none is no declaration.
export const declarations = ['attack', 'purchase'] as const;
export type Declared = (typeof declarations)[number];

// counts are the Stage step's counts left, by their draft names; each
// is 1 a turn unless set (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, setup.active).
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

// deckNames are the decks setup.decks may top (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md):
// the constructor's sets have no room deck (b2 has no rooms).
export const deckNames = ['treasure', 'loot', 'monster'] as const;
export type DeckName = (typeof deckNames)[number];

// Decks are the cards on top of each deck, top first.
export type Decks = Partial<Record<DeckName, string[]>>;

// minRoll and maxRoll bound a die's result (R-DICE-01).
export const minRoll = 1;
export const maxRoll = 6;

// stackKinds are the kinds of a stack item (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md,
// Stacked items): a dice roll (the payload's item with no kind), a loot
// card, an activated ability, a triggered ability, an attack roll.
export const stackKinds = ['roll', 'play', 'activate', 'trigger', 'attack_roll'] as const;
export type StackKind = (typeof stackKinds)[number];

// StackDraft is one item on the stack (26.9). owner is a seat; roll the
// die of a dice roll or an attack roll; card the loot card, the card
// whose ability it is, or the attacked monster; ability an index into
// the card's abilities (cards() abilities); choices the option labels
// chosen as it went on the stack.
export interface StackDraft {
  kind: StackKind;
  owner?: number;
  roll?: number;
  card?: string;
  ability?: number;
  choices?: string[];
}

// actionKinds are what the goal's action may be (wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, action.kind).
export const actionKinds = ['play', 'activate', 'attack', 'purchase', 'end_turn', 'pass'] as const;
export type ActionKind = (typeof actionKinds)[number];

// afterFields are the expect.after checks the Goal step offers: a few
// common ones (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, Checks); dead is a yes or no.
export const afterFields = ['cents', 'damage', 'hand', 'souls', 'dead'] as const;
export type AfterField = (typeof afterFields)[number];

// AfterDraft is one check of a player after the action: value is the
// number, or 1 for dead and 0 for alive.
export interface AfterDraft {
  player: number;
  field: AfterField;
  value: number;
}

// GoalDraft is the question ending (26.9, ADR 038 item 11.1): the
// title, the action and an optional expect. player left out is the
// seat that holds priority. expect says whether the payload has an
// expect; allowed (true unless set), rule and after are its values,
// kept while expect is off.
export interface GoalDraft {
  title?: string;
  kind?: ActionKind;
  player?: number;
  card?: string;
  ability?: number;
  choices?: string[];
  expect?: boolean;
  allowed?: boolean;
  rule?: string;
  after?: AfterDraft[];
}

// Draft holds every answer. seats keeps every seat ever filled, also
// those beyond the player count, so going back to more players brings
// them back. The Stage step (26.6): active, phase, declared and the
// counts; each left out means the payload's default. The Table step
// (26.8): the slots, damage on monsters by ref (monsterDamage, as the
// payload's monster_damage), counters on table cards (tableCounters, as
// the payload's counters), deck tops and dice rolls. The Stack step
// (26.9): the stack, bottom first, and who holds priority; the Goal
// step the goal.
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
  stack?: StackDraft[];
  priority?: number;
  goal?: GoalDraft;
}

// seatOf is seat i of the draft, empty when never filled.
export function seatOf(d: Draft, i: number): SeatDraft {
  return d.seats?.at(i) ?? {};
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

// onTable says whether a card ref names a card that can hold counters
// no player controls: a monster in a slot or an active bonus soul (wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, setup.counters). A shop item holds none there.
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

// maxMonsterDamage is the most damage a card in a monster slot may have:
// setup.monster_damage must leave it at least 1 HP (wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md). hp is its max HP as the engine counts it
// (fourSouls.monsterHP), or its printed HP when the engine gives none.
export function maxMonsterDamage(hp: number): number {
  return Math.max(hp - 1, 0);
}

// monsterDamageOf is the damage the draft has on the monster ref.
export function monsterDamageOf(d: Draft, ref: string): number {
  return Object.entries(d.monsterDamage ?? {}).find(([r]) => r === ref)?.[1] ?? 0;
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

// tableCards lists every card the Table step puts out: the slots and
// the deck tops.
export function tableCards(d: Draft): string[] {
  return [...slots.flatMap((s) => slotOf(d, s)), ...deckNames.flatMap((name) => deckOf(d, name))];
}

// onSeat says whether a card ref names something of the seat that can
// hold counters: the character, the player, an item or a soul.
export function onSeat(seat: SeatDraft, card: string): boolean {
  return card === characterCard || card === playerCard || (seat.items ?? []).includes(card) || (seat.souls ?? []).includes(card);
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

// maxDamage is the most damage a seat may have: a living player at 0 HP
// dies (R-DEATH-01), so one below its HP; a dead player keeps its
// damage until the turn ends (R-DEATH-18), so up to its HP. hp is the
// player's max HP as the engine counts it, with the HP from cards in
// play (fourSouls.hp, 26.13), or the character's printed HP when the
// engine gives none.
export function maxDamage(hp: number, dead: boolean): number {
  return Math.max(dead ? hp : hp - 1, 0);
}

// CopiesOf gives a card's copies in its set (cards() copies).
export type CopiesOf = (ref: string) => number;

// seatCards lists the cards the seats within the count hold: items,
// hand and souls.
export function seatCards(d: Draft): string[] {
  return Array.from({ length: d.players ?? 0 }, (_, i) => zones.flatMap((z) => zoneOf(seatOf(d, i), z))).flat();
}

// cardCounts counts the physical cards the draft puts out: those the
// seats within the count hold (26.7), those on the table (26.8) and the
// loot cards on the stack (26.9). A physical card is in one place only.
export function cardCounts(d: Draft): Map<string, number> {
  const n = new Map<string, number>();
  for (const ref of [...seatCards(d), ...tableCards(d), ...stackCards(d)]) {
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

// activeSeat is the active player as the payload has it: the draft's,
// or seat 1 when none is set or it is beyond the count.
export function activeSeat(d: Draft): number {
  return activeBeyondCount(d) ? 0 : (d.active ?? 0);
}

// inPlayOf lists seat i's cards in play whose abilities the player may
// use: the character, the items and the souls, each once.
export function inPlayOf(d: Draft, i: number): string[] {
  const seat = seatOf(d, i);
  return [...new Set([...(seat.character ? [seat.character] : []), ...(seat.items ?? []), ...(seat.souls ?? [])])];
}

// stackOf is the stack, bottom first.
export function stackOf(d: Draft): StackDraft[] {
  return d.stack ?? [];
}

// stackCards lists the loot cards on the stack: physical cards, counted
// with the seats' and the table's.
export function stackCards(d: Draft): string[] {
  return stackOf(d).flatMap((item) => (item.kind === 'play' && item.card ? [item.card] : []));
}

// goalOf is the goal; empty when never set.
export function goalOf(d: Draft): GoalDraft {
  return d.goal ?? {};
}
