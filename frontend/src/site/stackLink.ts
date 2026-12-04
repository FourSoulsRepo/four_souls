// The step-by-step stack's link data (ADR 039, 1): a situation payload
// and the moves made on it, encoded as a check link's (ADR 026, 7). The
// engine replays every move on each call, so the link alone gives the
// same table on any machine.
import { decodePayload, encodePayload } from './link';

// moveKinds are the moves the engine takes (ADR 039, 2).
export const moveKinds = ['resolve', 'pass', 'throw', 'choose', 'play', 'activate'] as const;
export type MoveKind = (typeof moveKinds)[number];

// Move is one move: a response names its card, ability and choices; a
// choose its labels.
export interface Move {
  kind: MoveKind;
  card?: string;
  ability?: number;
  choices?: string[];
}

// StackData is what the link holds. The payload is a situation; its
// action, steps and expect are not used here.
export interface StackData {
  payload: Record<string, unknown>;
  moves: Move[];
}

// maxMoves is how many moves the engine takes (ADR 039, 2.10).
export const maxMoves = 100;

function isObject(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

// readMove keeps a move's known fields with the right types; it throws
// on a move with no known kind.
function readMove(v: unknown): Move {
  if (!isObject(v)) {
    throw new Error('a move is no object');
  }
  const kind = moveKinds.find((k) => k === v.kind);
  if (!kind) {
    throw new Error(`unknown move kind ${JSON.stringify(v.kind)}`);
  }
  const m: Move = { kind };
  if (typeof v.card === 'string' && v.card !== '') {
    m.card = v.card;
  }
  if (typeof v.ability === 'number' && Number.isInteger(v.ability) && v.ability > 0) {
    m.ability = v.ability;
  }
  if (Array.isArray(v.choices) && v.choices.length > 0 && v.choices.every((c) => typeof c === 'string')) {
    m.choices = v.choices;
  }
  return m;
}

// readStackData reads the link's JSON; it throws when it is no stack
// data: no payload object, or a move it can't read.
export function readStackData(json: string): StackData {
  const v: unknown = JSON.parse(json);
  if (!isObject(v) || !isObject(v.payload)) {
    throw new Error('no payload');
  }
  const moves = v.moves === undefined ? [] : v.moves;
  if (!Array.isArray(moves)) {
    throw new Error('moves is no list');
  }
  return { payload: v.payload, moves: moves.map(readMove) };
}

// hasSeed says whether the payload fixes its shuffles and dice.
export function hasSeed(d: StackData): boolean {
  return typeof d.payload.seed === 'number' && d.payload.seed > 0;
}

// withSeed adds seed to a payload that has none (ADR 039, 1.4), so a
// reload or a shared link deals the same decks and dice.
export function withSeed(d: StackData, seed: number): StackData {
  return hasSeed(d) ? d : { ...d, payload: { ...d.payload, seed } };
}

// newSeed is a random seed from 1 to 2^31.
export function newSeed(): number {
  return 1 + Math.floor(Math.random() * 2 ** 31);
}

// withMove adds a move at the end.
export function withMove(d: StackData, m: Move): StackData {
  return { ...d, moves: [...d.moves, m] };
}

// withoutLast drops the last move (Back).
export function withoutLast(d: StackData): StackData {
  return { ...d, moves: d.moves.slice(0, -1) };
}

// fromStart drops every move (Start over).
export function fromStart(d: StackData): StackData {
  return { ...d, moves: [] };
}

// encodeStackData is a stack link's <data>.
export async function encodeStackData(d: StackData): Promise<string> {
  return encodePayload(JSON.stringify(d));
}

// decodeStackData reads a stack link's <data>; it throws when the data
// is cut or broken.
export async function decodeStackData(data: string): Promise<StackData> {
  return readStackData(await decodePayload(data));
}

// stackDataOf is the stack data of a situation payload's text, with no
// moves; it throws when the text is no JSON object.
export function stackDataOf(payload: string): StackData {
  const v: unknown = JSON.parse(payload);
  if (!isObject(v)) {
    throw new Error('no payload');
  }
  return { payload: v, moves: [] };
}
