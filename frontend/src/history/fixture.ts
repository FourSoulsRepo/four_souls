// The table the history's unit tests read; app code never imports it.
import { PromptKind } from '../actions';
import type { GameEvent, GameView } from '../protocol';
import { entriesFor as entries } from './lines';

export const n = { player: (p: number) => ['Ann', 'Bo', 'Cy'].at(p) ?? '?', card: (ref: string) => ref.toUpperCase() };

const player = (id: number, card: string) => ({
  id,
  character: { id: 100 + id, card, charged: true },
  hp: 2,
  atk: 1,
  cents: 3,
  souls: 0,
  in_play: null,
  hand_size: 3,
  loot_plays: 0,
  attacks: 0,
  purchases: 0,
});

export const view: GameView = {
  players: [player(0, 'isaac'), player(1, 'cain'), player(2, 'eve')],
  shop: null,
  monsters: [{ top: { id: 9, card: 'gaper', charged: true } }],
  deck_sizes: [1, 1, 1, 0],
  discards: [null, null, null, null],
  discard_sizes: [0, 0, 0, 0],
  stack: null,
  turn: { active: 1, number: 1, step: 4, loot_plays: 0, attacks: 0, purchases: 0 },
  waiting: { kind: PromptKind.priority, player: 1 },
};

// entriesFor is the history's, with the table above.
export const entriesFor = (events: GameEvent[], turn: number, you: number, names: typeof n, key: number) => entries(events, turn, you, names, key, view);
