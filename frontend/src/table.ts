// Where each player sits on screen (V-02), and what lies at a seat.
// Pure, so it is tested without a browser.

import { Role, type CardView, type GameView, type PlayerView } from './protocol';
import type { Shape } from './uiScale';

export type Position = 'bottom' | 'left' | 'top' | 'right';

export interface Placed {
  position: Position;
  player: number;
}

// seatPositions puts the viewer at the bottom and the others in turn
// order, clockwise: left, top, right. Two players face each other;
// three leave the top free.
export function seatPositions(players: number, you: number): Placed[] {
  const order: Position[][] = [
    [],
    ['bottom'],
    ['bottom', 'top'],
    ['bottom', 'left', 'right'],
    ['bottom', 'left', 'top', 'right'],
  ];
  const positions = order.at(players) ?? [];
  return positions.map((position, i) => ({ position, player: (you + i) % players }));
}

// playerOf is the player at a seat; none for nobody (-1).
export function playerOf(view: GameView, id: number): PlayerView | undefined {
  return view.players.find((p) => p.id === id);
}

// shapeOf is what takes room on this game's table (uiScale.ts).
export function shapeOf(view: GameView): Shape {
  return { players: view.players.length, rooms: (view.rooms ?? []).length > 0, challenge: !!view.challenge };
}

// Each seat's own color: names on the stack (S-03) and the dot by a
// player's name. Red is left for targets.
const playerColors = ['#5ab0ff', '#5fd47a', '#c48cff', '#ff9a3c'];

// playerColor is a player's color; a game item (no player) has none.
export function playerColor(player: number): string | undefined {
  return player < 0 ? undefined : playerColors[player % playerColors.length];
}

// The win target when a view has none: an older server or record (R-WIN-01).
const defaultWinSouls = 4;

// soulSlots are a player's soul crystals (V-30): one slot per soul the
// game needs, the gained ones filled first. Souls past the target, at
// the end of a game, add filled slots.
export function soulSlots(souls: number, winSouls = 0): boolean[] {
  const target = winSouls > 0 ? winSouls : defaultWinSouls;
  return Array.from({ length: Math.max(target, souls) }, (_, i) => i < souls);
}

// noCopies is one list for every card that copies nothing, so a card is
// not drawn for a new one (37.19).
const noCopies: string[] = [];

// copiesOf lists the cards whose abilities c uses by copying them, in
// the order gained; each gets a copy mark (19.106, 19.157).
export function copiesOf(c: CardView): string[] {
  return c.copy ? [c.copy, ...(c.more_copies ?? [])] : noCopies;
}

// isSoul: a card in play that is one of its owner's souls; it shows
// as crystals, not in the items row (V-43).
export function isSoul(c: CardView): boolean {
  return c.role === Role.soul;
}

// isCurse: a curse a player carries; it sits apart from the items, at
// the far left of the player (V-42).
export function isCurse(c: CardView): boolean {
  return c.role === Role.curse;
}

// soulCards are the cards behind a player's filled crystals, bottom up
// (V-43): the character's own soul value first, then each soul card,
// once per soul it is worth. A view without the worth counts one; a
// soul worth 0 has no filled crystal (zeroSouls, 19.269).
export function soulCards(player: PlayerView): CardView[] {
  const cards: CardView[] = [];
  const add = (c: CardView, n: number) => {
    for (let i = 0; i < n; i++) {
      cards.push(c);
    }
  };
  add(player.character, player.character.souls ?? 0);
  for (const c of (player.in_play ?? []).filter(isSoul)) {
    if (!c.zero_souls) {
      add(c, Math.max(c.souls ?? 1, 1));
    }
  }
  return cards;
}

// zeroSouls are a player's souls worth 0, e.g. a copier that became a
// soul (19.256). Each is one more crystal, grey and empty: it can be
// picked but never counts toward the win (owner, 19.269).
export function zeroSouls(player: PlayerView): CardView[] {
  return (player.in_play ?? []).filter((c) => isSoul(c) && c.zero_souls === true);
}
