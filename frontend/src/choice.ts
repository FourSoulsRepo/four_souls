// Choosing cards (20.18, ADR 027 "Choosing cards"): the row the cards
// lie in, and their motion. A look at a deck's top cards deals them
// from that deck: each rises toward a point above the deck, flies to
// its place and turns face up on the way. Other card choices grow at
// their places. After the pick the cards fly back to the deck. Times
// are in seconds at normal speed (feel.choice); a pose is sampled at a
// time, so one clock drives move, turn and size.
import { PromptKind, Purpose } from './actions';
import { deckKinds, type Kind } from './cards';
import { feel } from './feel';
import { t } from './i18n';
import { ease, liftArc, mix, part, type Point } from './pose';
import type { GameView, Prompt } from './protocol';
import type { Sound } from './sounds';
import { px } from './uiScale';

export interface Row {
  // scale is the cards' size, as a part of a full choice card.
  scale: number;
  // gap is the space between two cards, in card widths.
  gap: number;
  // wrap: more cards than one row holds; they wrap to a second row.
  wrap: boolean;
}

// choiceRow is the row of n cards (ADR 027 "Choosing cards" 2, 12.4):
// one row up to feel.choice.row cards, smaller from 5 on.
export function choiceRow(n: number): Row {
  const { sizes, row } = feel.choice;
  const step = sizes.find((s) => n <= s.upTo) ?? sizes.at(-1) ?? { scale: 1, gap: 0.25 };
  return { scale: step.scale, gap: step.gap, wrap: n > row };
}

// delays is when each of n cards leaves: the first at once, the second
// first later, each next one gap after the one before.
function delays(n: number, first: number, gap: number): number[] {
  return Array.from({ length: n }, (_, i) => (i === 0 ? 0 : first + gap * (i - 1)));
}

// dealDelays is when each of n dealt cards leaves its deck, in seconds:
// the first at once, the second feel.choice.first later, each next one
// feel.choice.gap after the one before.
export function dealDelays(n: number): number[] {
  return delays(n, feel.choice.first, feel.choice.gap);
}

// DealPose is a dealt card at one moment: its offset from its place in
// px, its scale, and its turn in degrees about its vertical axis: 180
// shows its back, 0 its face.
export interface DealPose {
  x: number;
  y: number;
  scale: number;
  turn: number;
}

// dealPose is a card dealt from a deck at offset `from` (the deck's
// centre less the card's, in px) and scale `scale`, t seconds after it
// leaves: on a curve that first rises toward feel.choice.lift px above
// the deck, to its place, expo-out, while it turns face up.
export function dealPose(t: number, from: Point, scale: number): DealPose {
  const c = feel.choice;
  const u = ease(c.dealCurve)(part(t, 0, c.deal));
  const turn = ease(c.turnCurve)(part(t, c.turnAt, c.turn));
  return {
    ...liftArc(from, { x: 0, y: 0 }, u, px(c.lift)),
    scale: mix(scale, 1, u),
    turn: 180 * (1 - turn),
  };
}

// backDelays is when each card flies back to its deck after the pick,
// in seconds, by its place in `order`: the first at once, the rest
// feel.choice.backFirst later and feel.choice.backGap apart.
export function backDelays(n: number): number[] {
  return delays(n, feel.choice.backFirst, feel.choice.backGap);
}

// Start-of-game choices (20.22, ADR 027 "Start of game"): the choice
// opens as a screen of its own; a click picks a card and Confirm sends
// it. Every player with such a choice makes it at the same time.

// confirmFirst: a pick of this purpose waits for Confirm before it is
// sent. A start-of-game pick lasts the whole game, so a misclick costs
// much (16.3). The draft pick (14.11) can use it too.
export function confirmFirst(purpose: number): boolean {
  return purpose === Purpose.startingItem;
}

// plainAnswer: a text answer drawn plain, as "View board", not red. The
// answer of an optional replacement that declines it keeps what the
// player would gain, so it must not look like the one that gives it up
// (19.303).
export function plainAnswer(purpose: number, option: number): boolean {
  return purpose === Purpose.mayReplace && option === 1;
}

// Toggle is a click on a card before Confirm: the card picked now, if
// any, and the sound the click plays.
export interface Toggle {
  picked: number | null;
  sound: Sound;
}

// pickToggle is a click on option i while picked is picked: it picks
// i, or unpicks it when it is the picked one (16.4).
export function pickToggle(picked: number | null, i: number): Toggle {
  return picked === i ? { picked: null, sound: 'choiceUnpick' } : { picked: i, sound: 'choicePick' };
}

// othersLook is how many top cards of a deck a player other than you
// looks at now (20.18); 0 when nobody else does.
export function othersLook(view: GameView, you: number, deck: Kind): number {
  const { look, player } = view.waiting;
  return look && deckKinds[look.deck ?? 0] === deck && player !== you ? (look.count ?? 0) : 0;
}

// choosers are all who may answer the prompt now: its players on
// start-of-game choices (20.22), else its player.
export function choosers(w: Prompt): number[] {
  return w.players && w.players.length > 0 ? w.players : [w.player];
}

// startChoice: the prompt is a start-of-game choice (Eden's).
export function startChoice(w: Prompt): boolean {
  return w.kind === PromptKind.choose && w.purpose === Purpose.startingItem;
}

// startWaits are the lines the others see while players make their
// start-of-game choices, one per chooser: "Bo is choosing" (16.5). A
// chooser sees their own screen instead; nothing for other prompts.
export function startWaits(view: GameView, you: number, name: (p: number) => string): string[] {
  const w = view.waiting;
  if (view.over || !startChoice(w)) {
    return [];
  }
  const who = choosers(w);
  return who.includes(you) ? [] : who.map((p) => t('start.choosing', { player: name(p) }));
}
