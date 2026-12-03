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

// SeatDraft holds what the user entered for one seat. items and eternal
// are as in the payload (wiki Situation-payload): a character's starting
// item comes in both (26.5), and the user may remove it.
export interface SeatDraft {
  character?: string;
  items?: string[];
  eternal?: string[];
}

// Draft holds every answer. seats keeps every seat ever filled, also
// those beyond the player count, so going back to more players brings
// them back.
export interface Draft {
  players?: number;
  seats?: SeatDraft[];
}

export interface PayloadPlayer {
  character?: string;
  items?: string[];
  eternal?: string[];
}

// Payload is the situation payload (wiki Situation-payload) the draft
// makes so far.
export interface Payload {
  sets: string[];
  setup: { players?: PayloadPlayer[] };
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
  return seat;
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
  return draft;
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
// are left out, and so is an eternal card the seat does not have.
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
      const eternal = seat.eternal?.filter((r) => seat.items?.includes(r));
      if (eternal?.length) {
        p.eternal = eternal;
      }
      return p;
    });
  }
  return payload;
}

// stepDone says whether a step's answers are complete.
export function stepDone(step: StepId, d: Draft): boolean {
  switch (step) {
    case 'players':
      return d.players !== undefined;
    case 'characters':
      // Each seat within the count has a character, no character twice.
      return d.players !== undefined && Array.from({ length: d.players }, (_, i) => seatOf(d, i).character !== undefined && !twiceAt(d, i)).every(Boolean);
    default:
      // Later steps are not built yet (26.6 – 26.9).
      return false;
  }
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
