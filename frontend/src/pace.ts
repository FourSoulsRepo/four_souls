// How fast effects play, and which are dropped when updates pile up
// (ST-05, 20.12).
import type { Effect } from './effects';
import { feel } from './feel';
import { speedScale } from './motionPref';

export type Speed = 'normal' | 'fast' | 'slow' | 'off';

// scaleFor is how long effects take, as a factor of their normal time;
// 0 skips them. A long queue or a big burst plays faster, so the table
// catches up with the game (feel.catchUp). Which effects still play is
// catchUp's call.
export function scaleFor(speed: Speed, pending: number, effects: number): number {
  const base = speedScale(speed);
  const { shorten, burst, short } = feel.catchUp;
  if (pending >= shorten || effects >= burst) {
    return base * short;
  }
  return base;
}

// Weight is how much an effect matters to a lagging client (20.12,
// ADR 027 principle 7): minor ones go first, key ones always play.
export type Weight = 'minor' | 'normal' | 'key';

const ranks: Record<Weight, number> = { minor: 0, normal: 1, key: 2 };

// weightOf is an effect's own weight. Key: a player's death, a soul,
// the game's end, the viewer's turn start. Minor: popups, stolen
// or given cents, another player's draw, a flight with no sound, a card
// that leaves the game.
// eslint-disable-next-line complexity -- one flat switch over the effect kinds
export function weightOf(e: Effect): Weight {
  switch (e.kind) {
    case 'deaths':
      return e.player ? 'key' : 'normal';
    case 'fly':
      if (e.sound === 'soulGain') {
        return 'key';
      }
      return e.sound || e.middle ? 'normal' : 'minor';
    case 'sound':
      return e.sound === 'soulGain' ? 'key' : 'minor';
    case 'banner':
      return e.won ? 'key' : 'normal';
    case 'turn':
      return e.own ? 'key' : 'normal';
    case 'draw':
      return e.own ? 'normal' : 'minor';
    case 'popup':
    case 'steal':
    case 'give':
    case 'leave':
      return 'minor';
    case 'tuck':
      return e.cards.length > 0 ? 'normal' : 'minor';
    case 'dice':
    case 'reveal':
    case 'played':
    case 'place':
    case 'lunge':
    case 'hits':
      return 'normal';
  }
}

// Planned is an effect that plays, at its time factor.
export interface Planned {
  effect: Effect;
  scale: number;
}

// catchUp is what plays of one update's effects, with pending updates
// still waiting (20.12, feel.catchUp): a long queue drops minor effects
// first, then shortens the rest, then keeps only key ones, short. Key
// effects always play unless the speed is "off". A reveal that holds
// its card for the move after it weighs as much as that move.
export function catchUp(effects: Effect[], speed: Speed, pending: number): Planned[] {
  const scale = scaleFor(speed, pending, effects.length);
  if (scale === 0) {
    return [];
  }
  const { dropMinor, dropNormal } = feel.catchUp;
  const least = pending >= dropNormal ? ranks.key : pending >= dropMinor ? ranks.normal : ranks.minor;
  return effects
    .filter((e, i) => {
      const next = effects.at(i + 1);
      const held = e.kind === 'reveal' && e.hold && next ? ranks[weightOf(next)] : 0;
      return Math.max(ranks[weightOf(e)], held) >= least;
    })
    .map((effect) => ({ effect, scale }));
}
