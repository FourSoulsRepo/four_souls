// The table the effects' unit tests read; app code never imports it.
import type { CardInfo } from './cards';
import type { Death } from './effects';
import type { GameEvent } from './protocol';

export const ctx = {
  card: (ref: string): CardInfo | undefined =>
    ref === 'cain'
      ? { ref, set: 'b2', type: 'Character Card', name: 'Cain', effects: [], footnotes: [], stats: [], rewards: [], image: '' }
      : undefined,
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
