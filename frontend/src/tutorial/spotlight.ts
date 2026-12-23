// The spotlight's geometry (ADR 043, Decision 5): the holes cut out of
// the dim, as one clip path, and where the text bubble stands. Pure:
// the Guide component measures the elements and draws.

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// pad is the room around a cut-out element, in px at 100 %.
export const pad = 6;

// union is the box around every rect; null for none.
export function union(rects: readonly Rect[]): Rect | null {
  const first = rects.at(0);
  if (!first) {
    return null;
  }
  let [l, t, r, b] = [first.x, first.y, first.x + first.w, first.y + first.h];
  for (const x of rects.slice(1)) {
    l = Math.min(l, x.x);
    t = Math.min(t, x.y);
    r = Math.max(r, x.x + x.w);
    b = Math.max(b, x.y + x.h);
  }
  return { x: l, y: t, w: r - l, h: b - t };
}

// grow is r with room m on every side.
export function grow(r: Rect, m: number): Rect {
  return { x: r.x - m, y: r.y - m, w: r.w + 2 * m, h: r.h + 2 * m };
}

// area is how much of a and b overlap, in px².
function area(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function overlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

// merge joins overlapping holes into their box until none overlap: with
// the even-odd rule two overlapping holes would fill each other again.
export function merge(holes: readonly Rect[]): Rect[] {
  let out = holes.filter((h) => h.w > 0 && h.h > 0);
  for (let joined = true; joined; ) {
    joined = false;
    for (let i = 0; i < out.length && !joined; i++) {
      for (let j = i + 1; j < out.length && !joined; j++) {
        const [a, b] = [out.at(i), out.at(j)];
        if (a && b && overlap(a, b)) {
          const box = union([a, b]);
          out = [...out.filter((_, k) => k !== i && k !== j), ...(box ? [box] : [])];
          joined = true;
        }
      }
    }
  }
  return out;
}

const n = (v: number) => String(Math.round(v * 10) / 10);

// clipPath is the CSS clip-path of a w×h layer with the holes cut out
// (even-odd rule, rounded corners of radius r). No holes: the whole layer.
export function clipPath(w: number, h: number, holes: readonly Rect[], r = 8): string {
  const outer = `M0 0H${n(w)}V${n(h)}H0Z`;
  const cut = holes.map((b) => {
    const k = Math.max(0, Math.min(r, b.w / 2, b.h / 2));
    const [x, y, x2, y2] = [b.x, b.y, b.x + b.w, b.y + b.h];
    return (
      `M${n(x + k)} ${n(y)}H${n(x2 - k)}A${n(k)} ${n(k)} 0 0 1 ${n(x2)} ${n(y + k)}` +
      `V${n(y2 - k)}A${n(k)} ${n(k)} 0 0 1 ${n(x2 - k)} ${n(y2)}` +
      `H${n(x + k)}A${n(k)} ${n(k)} 0 0 1 ${n(x)} ${n(y2 - k)}` +
      `V${n(y + k)}A${n(k)} ${n(k)} 0 0 1 ${n(x + k)} ${n(y)}Z`
    );
  });
  return `path(evenodd, '${[outer, ...cut].join('')}')`;
}

// Side is where the bubble stands next to its target.
export type Side = 'above' | 'below' | 'right' | 'left' | 'middle';

// bubbleAt places a bubble of size b next to the target in a view of
// size v, gap px away: above it, else below, right, left; centred on
// the target along that side and kept inside the view by margin. The
// first side that covers none of avoid (the step's other holes, 30.5)
// wins; when each covers one, the side with room that covers the least.
// No target, or no side with room: the middle of the view. The sides
// stand around the target and every hole it touches: a hole merged with
// it (Isaac and his menu, 30.7) is not covered by a side next to it.
export function bubbleAt(
  aim: Rect | null,
  b: { w: number; h: number },
  v: { w: number; h: number },
  avoid: readonly Rect[] = [],
  gap = 14,
  margin = 8,
): { x: number; y: number; side: Side } {
  const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(x, Math.max(lo, hi)));
  const middle = { x: (v.w - b.w) / 2, y: (v.h - b.h) / 2, side: 'middle' as const };
  if (!aim) {
    return middle;
  }
  const target = union([aim, ...avoid.filter((a) => overlap(a, aim))]) ?? aim;
  const cx = clamp(target.x + target.w / 2 - b.w / 2, margin, v.w - b.w - margin);
  const cy = clamp(target.y + target.h / 2 - b.h / 2, margin, v.h - b.h - margin);
  const sides: { x: number; y: number; side: Side; room: boolean }[] = [
    { x: cx, y: target.y - gap - b.h, side: 'above', room: target.y - gap - b.h >= margin },
    { x: cx, y: target.y + target.h + gap, side: 'below', room: target.y + target.h + gap + b.h <= v.h - margin },
    { x: target.x + target.w + gap, y: cy, side: 'right', room: target.x + target.w + gap + b.w <= v.w - margin },
    { x: target.x - gap - b.w, y: cy, side: 'left', room: target.x - gap - b.w >= margin },
  ];
  const fits = sides.filter((s) => s.room);
  const clear = fits.find((s) => !avoid.some((a) => overlap(a, { x: s.x, y: s.y, w: b.w, h: b.h })));
  const covered = (s: { x: number; y: number }) =>
    avoid.reduce((n, a) => n + area(a, { x: s.x, y: s.y, w: b.w, h: b.h }), 0);
  const pick = clear ?? fits.toSorted((p, q) => covered(p) - covered(q)).at(0);
  return pick ? { x: pick.x, y: pick.y, side: pick.side } : middle;
}
