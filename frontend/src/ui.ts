// What the table's screens keep in the store while the player looks,
// aims and plays (FR-70): the types only, so pure modules can use them.
import type { Choice } from './actions';
import type { Kind } from './cards';
import type { Outcome } from './history/entry';
import type { Effect } from './playback';
import type { CounterView, Intent, OptionView } from './protocol';
import type { LinePart } from './stack';
import type { EffectList } from './stats';
import type { Box } from './zoom';

// Zoom is the card shown large: on hover, or after a long press on touch
// (B-06). side is where it shows, away from the pointer.
export interface Zoom {
  ref: string;
  touch: boolean;
  // at is the hovered card or row; the zoom opens beside it (15.27).
  at: Box;
  // rise: a hand card's zoom rises from it instead (H-13).
  rise?: boolean;
  // grow: it grows out of the card, after a table card's wait (20.5).
  grow?: boolean;
  // why says why the player can't use the card now (15.29, F-17).
  why?: string;
  // caption goes below the card: who owns it, and the used ability's
  // words, highlighted (S-06, S-07).
  caption?: ZoomCaption;
  // outcome: what a history headline did, beside the card (15.90).
  outcome?: Outcome[];
  // swords: the outcome is an attack's, so swords stand before it, not
  // an arrow (20.21).
  swords?: boolean;
  // stats: why the card's stats are not its print, or what an effect of
  // this turn does, below the card (15.92, V-41).
  stats?: string[];
  // counters: the card's counters by kind, named below it, bottom right (18.15).
  counters?: CounterView[];
  // effects: every effect on a character's player, beside the card
  // (ADR 037 item 4, 18.32).
  effects?: ZoomEffects;
  // under: the cards under the zoomed card, beside it (19.244).
  under?: string[];
}

// ZoomEffects is a zoomed character's effect list and its title:
// "Effects on you", or another player's name.
export interface ZoomEffects extends EffectList {
  title: string;
}

export interface ZoomCaption {
  owner?: string;
  color?: string;
  ability?: string;
  // line says what a stack item without ability words did: whom an
  // attack roll was against, who dealt damage to whom (15.22).
  line?: LinePart[];
}

// Aiming is a click-started aim (15.25): the card, its play or use,
// the targets it may pick, and why anything else is wrong (15.33).
// A card already placed aims at its target prompt's options instead
// of a play or use (15.34).
export interface Aiming {
  source: number;
  intent?: Intent;
  choice?: Choice;
  targets: OptionView[];
  reason?: string;
}

// Why is a reason shown where the player clicked (15.29, F-18): a
// wrong aim, or a card or action they can't use now. n restarts its
// fade when the same reason shows again.
export interface Why {
  text: string;
  x: number;
  y: number;
  n: number;
}

// Aimed is a played card's target, kept until the target prompt.
export interface Aimed {
  step: number;
  target: OptionView;
}

// Playing is the effect on screen now; done ends it (playback.ts).
export interface Playing {
  effect: Effect;
  scale: number;
  key: number;
  done: () => void;
}

// Big is another player's card shown large (20.9): a played effect's
// card, kept after its effect ends, until it leaves or is sent away.
export interface Big {
  key: number;
  card: string;
  who: string;
  from: string[];
  to: string[];
  scale: number;
}

// Dropped is an own hand card played and held where it was let go
// (20.20): its object, its card, the step it was played at, and its box
// on screen then.
export interface Dropped {
  id: number;
  card: string;
  step: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

// Placed is a card a place effect left on its slot, at a screen point,
// until the next view is shown (19.3).
export interface Placed {
  key: number;
  card: string;
  x: number;
  y: number;
}

// Flight is a choice's cards on their way back to their deck (20.18).
export interface Flight {
  key: number;
  deck: Kind;
  scale: number;
  cards: { card: string; box: DOMRect }[];
  // under: the cards from this place on go to the bottom.
  under: number;
}

// Kept is a start-of-game pick after Confirm (20.22): the card waits
// at its place in the window, under zone, until playback flies it to
// its player from there. step is the update it was picked in.
export interface Kept {
  key: number;
  card: string;
  box: DOMRect;
  zone: string;
  step: number;
}
