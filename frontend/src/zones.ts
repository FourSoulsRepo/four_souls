// Zones: the names of the places cards and effects are at, on the page
// as data-zone. Every name is built, read back and found here (37.14).
// Pure, except the find functions, which read the page.
import { centerOf, type Point } from './pose';

// objectZone is a card's own place, by its object.
export function objectZone(object: number): string {
  return `obj-${String(object)}`;
}

// playerZone is a player's area. Under the pointer it stands for their
// character card instead (zonesAt, 15.33).
export function playerZone(player: number): string {
  return `player-${String(player)}`;
}

export function handZone(player: number): string {
  return `hand-${String(player)}`;
}

// stackZone is a stack item under the pointer (zonesAt). Its row has no
// such data-zone; it is found by its number (findStackRow).
export function stackZone(id: number): string {
  return `stack-${String(id)}`;
}

// stackSourceZone is the stack row of the item a card made (15.37).
export function stackSourceZone(source: number): string {
  return `stack-src-${String(source)}`;
}

// playedZone is the large played card beside the stack (15.74).
export function playedZone(source: number): string {
  return `played-${String(source)}`;
}

// keptZone is where a chooser's picked card waits for its flight to
// them after Confirm (20.22): playback flies it from there.
export function keptZone(player: number): string {
  return `choice-kept-${String(player)}`;
}

export function deckZone(kind: string): string {
  return `deck-${kind}`;
}

export function discardZone(kind: string): string {
  return `discard-${kind}`;
}

// SlotRow is a row of slots on the board.
export type SlotRow = 'monster' | 'shop' | 'room' | 'boss' | 'minion';

export function rowSlotZone(row: SlotRow, i: number): string {
  return `${row}-slot-${String(i)}`;
}

// presentZone is a challenge's present, by its kind (14.25).
export function presentZone(kind: string): string {
  return `present-${kind}`;
}

// The places there is one of.
export const stackPanelZone = 'stack';
export const minionsZone = 'minions';
export const challengeTimerZone = 'challenge-timer';

// numbered are the zones that end in a number, by their first part.
const numbered = {
  obj: 'object',
  player: 'player',
  hand: 'hand',
  stack: 'stack',
  'stack-src': 'stackSource',
  played: 'played',
  'choice-kept': 'kept',
} as const;

const numberedName = /^([a-z-]+)-(\d+)$/;
const deckName = /^deck-(\w+)$/;

// Zone is a zone's name read back.
export type Zone = { kind: (typeof numbered)[keyof typeof numbered]; id: number } | { kind: 'deck'; deck: string };

// parseZone reads a zone's name. Slots, discards, presents and the
// single places give undefined: nothing asks what they hold.
export function parseZone(zone: string): Zone | undefined {
  const deck = deckName.exec(zone)?.[1];
  if (deck) {
    return { kind: 'deck', deck };
  }
  const [, name = '', id] = numberedName.exec(zone) ?? [];
  return Object.hasOwn(numbered, name) ? { kind: numbered[name as keyof typeof numbered], id: Number(id) } : undefined;
}

// zoneSelector finds a zone's element. A name is letters, digits and
// dashes only, so it needs no escape.
export function zoneSelector(zone: string): string {
  return `[data-zone="${zone}"]`;
}

// anyObjectSelector finds every card with a place of its own.
export const anyObjectSelector = '[data-zone^="obj-"]';

// findZone is a zone's element, if it is on screen.
export function findZone(zone: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(zoneSelector(zone));
}

// firstZone is the element of the first of the zones on screen.
export function firstZone(zones: string[]): HTMLElement | null {
  for (const z of zones) {
    const el = findZone(z);
    if (el) {
      return el;
    }
  }
  return null;
}

// findCharacter is a player's character card; findStackRow an item's
// row in the stack panel. A pointer aims at these (zonesAt).
export function findCharacter(player: number): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-player="${String(player)}"]`);
}

export function findStackRow(id: number): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-stack="${String(id)}"]`);
}

// zoneBox is the box of the first of the zones on screen. The large
// played card's zone is its caption too; its card is used (15.74).
export function zoneBox(zones: string[]): DOMRect | null {
  const el = firstZone(zones);
  const card = el && parseZone(el.dataset.zone ?? '')?.kind === 'played' ? el.querySelector('.card') : null;
  return (card ?? el)?.getBoundingClientRect() ?? null;
}

// zoneCenter is the centre of that box.
export function zoneCenter(zones: string[]): Point | null {
  const r = zoneBox(zones);
  return r && centerOf(r);
}
