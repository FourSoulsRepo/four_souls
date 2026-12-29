// The table the effects' unit tests read; app code never imports it.
import type { CardInfo } from './cards';
import type { Death } from './effects';
import type { GameEvent } from './protocol';

// card is a card as Go sends it: Cain, a character; any other a loot card.
const card = (ref: string): CardInfo => ({
  ref,
  set: 'b2',
  ...(ref === 'cain' ? { type: 'Character Card', kind: 'character', name: 'Cain' } : { type: '1 Cent Card', kind: 'loot', name: ref }),
  effects: [],
  footnotes: [],
  stats: [],
  rewards: [],
  image: '',
});

export const ctx = {
  card: (ref: string): CardInfo | undefined => card(ref),
  name: (p: number) => ['Ann', 'Bo'].at(p) ?? '?',
  character: (p: number) => (p === 1 ? 31 : undefined),
  slot: (id: number) => (id === 50 ? 'monster-slot-1' : undefined),
  before: (): string | undefined => undefined,
  shopBefore: (): Death | undefined => undefined,
  curseBefore: (): Death | undefined => undefined,
  bonusBefore: (): Death | undefined => undefined,
  diedAt: new Map<number, Death>(),
  seen: (card: string) => card === 'pin',
  roll: (stack: number) => (stack === 7 ? 2 : undefined),
  hpAfter: (e: GameEvent): number | undefined => (e.object === 42 ? 0 : undefined),
  charged: (p: number) => (p === 1 ? [31, 32] : []),
  you: 0,
  looking: (): boolean => false,
};
