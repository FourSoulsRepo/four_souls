// The maths the sampled motions share (37.14): a drawn card (draw.ts), a
// dealt one (choice.ts) and one that goes back to its deck (tuck.ts). A
// pose is sampled at a time, so one clock drives all its parts.
import { cubicBezier } from 'motion/react';
import { bezier } from './feel';

export interface Point {
  x: number;
  y: number;
}

// centerOf is the middle of a box.
export function centerOf(r: { left: number; top: number; width: number; height: number }): Point {
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

// ease is a CSS curve (feel.ts, curves) as a function from 0 to 1.
export function ease(css: string): (t: number) => number {
  return cubicBezier(...bezier(css));
}

// part is how far t is through a part that starts at `at` and lasts
// `time`, from 0 to 1.
export function part(t: number, at: number, time: number): number {
  return time <= 0 ? 1 : Math.min(1, Math.max(0, (t - at) / time));
}

// mix is the value u of the way from a to b.
export function mix(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

// liftArc is the point u of the way from a to b on a curve that first
// rises toward a point lift px above a, as a card leaves its deck.
export function liftArc(a: Point, b: Point, u: number, lift: number): Point {
  const v = 1 - u;
  return { x: v * v * a.x + 2 * v * u * a.x + u * u * b.x, y: v * v * a.y + 2 * v * u * (a.y - lift) + u * u * b.y };
}

// sample is a motion of `time` seconds as keyframes, one per frame at
// fps, both ends included: at gets the time and its part of the whole.
export function sample<T>(time: number, fps: number, at: (t: number, offset: number) => T): T[] {
  const n = Math.max(2, Math.ceil(time * fps));
  return Array.from({ length: n + 1 }, (_, i) => at((time * i) / n, i / n));
}
