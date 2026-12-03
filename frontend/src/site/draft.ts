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

// SeatDraft holds what the user entered for one seat.
export interface SeatDraft {
  character?: string;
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

function readSeat(v: unknown): SeatDraft {
  const seat: SeatDraft = {};
  if (isObject(v) && typeof v.character === 'string' && v.character !== '') {
    seat.character = v.character;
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

// buildPayload makes the payload of the current answers: only the seats
// within the player count; the others stay in the draft.
export function buildPayload(d: Draft): Payload {
  const payload: Payload = { sets: [...constructorSets], setup: {} };
  if (d.players !== undefined) {
    payload.setup.players = Array.from({ length: d.players }, (_, i) => {
      const seat = seatOf(d, i);
      return seat.character ? { character: seat.character } : {};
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
      return d.players !== undefined && Array.from({ length: d.players }, (_, i) => seatOf(d, i).character).every(Boolean);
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
