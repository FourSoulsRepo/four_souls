import { describe, expect, it } from 'vitest';
import { feel } from './feel';
import { answer, dragged, gapMoves, into, landsOn, release } from './hold';
import type { GameView } from './protocol';

describe('picking a hand card up (20.20)', () => {
  it('drags only past the threshold, either way', () => {
    expect(dragged(0, 0)).toBe(false);
    expect(dragged(feel.play.drag - 1, 0)).toBe(false);
    expect(dragged(0, -feel.play.drag)).toBe(true);
    expect(dragged(6, 6)).toBe(true);
  });

  it('plays a held card by a click on the board, never on a button', () => {
    expect(release(true, false)).toBe('play');
    expect(release(true, true)).toBe('back');
    expect(release(false, false)).toBe('back');
  });
});

describe('the answer to a played card (20.20)', () => {
  it('waits while the server has not answered', () => {
    expect(answer({ step: 4, now: 4, sent: 4, more: false })).toBe('wait');
  });

  it('goes home when refused', () => {
    expect(answer({ step: 4, now: 4, sent: null, more: false })).toBe('refused');
  });

  it('goes home when the card stays in the hand after the answer', () => {
    expect(answer({ step: 4, now: 5, sent: null, more: false })).toBe('home');
  });

  it('waits on while its aimed target is picked next', () => {
    expect(answer({ step: 4, now: 5, sent: null, more: true })).toBe('wait');
  });
});

describe('the hand closing its gap (20.20)', () => {
  it('moves the cards that stay from their old places', () => {
    const before = new Map([
      [1, 0],
      [2, 100],
      [3, 200],
    ]);
    const after = new Map([
      [1, 50],
      [3, 150],
    ]);
    expect(gapMoves(before, after)).toEqual([
      { id: 1, dx: -50 },
      { id: 3, dx: 50 },
    ]);
  });

  it('moves nothing when no card left', () => {
    expect(gapMoves(new Map([[1, 0]]), new Map([[1, 40], [2, 80]]))).toEqual([]);
  });
});

describe('a played card into its stack row (20.20)', () => {
  const natural = { w: 100, h: 140 };

  it('ends as tall as the row, at its middle', () => {
    const p = into({ x: 500, y: 300, w: 108, h: 151.2 }, natural, { x: 100, y: 50, w: 200, h: 28 });
    expect(p.from).toBeCloseTo(1.08);
    expect(p.to).toBeCloseTo(0.2);
    // The top left ends where the shrunk card is centred on the row.
    expect(500 + p.dx + (natural.w * p.to) / 2).toBeCloseTo(200);
    expect(300 + p.dy + (natural.h * p.to) / 2).toBeCloseTo(64);
  });

  it('shrinks in place with no row', () => {
    const p = into({ x: 0, y: 0, w: 100, h: 140 }, natural, null);
    expect(p.to).toBe(0.5);
    expect(p.dx + (natural.w * p.to) / 2).toBeCloseTo(50);
    expect(p.dy + (natural.h * p.to) / 2).toBeCloseTo(70);
  });
});

// ADR 012, Decision 1: an animation that brings a card to its place
// claims it. A stack row is not the card (Animations.md, hand-play).
describe('where a played card lands (FR-44)', () => {
  const penny = { id: 7, card: 'a_penny' };
  const view = ({ hand = [], play = [], stack = [], top = null }: { hand?: object[]; play?: object[]; stack?: object[]; top?: object | null }) =>
    ({ players: [{ id: 0, hand: [], in_play: [] }, { id: 1, hand, in_play: play }], stack, discards: [null, top, null, null] }) as unknown as GameView;
  const held = view({ hand: [penny] });

  it('lands on its own place on the table', () => {
    expect(landsOn(penny, held, view({ play: [penny] }), 1)).toEqual({ to: 'obj-7', object: 7 });
  });

  it('lands on the loot discard, under the object it has there', () => {
    expect(landsOn(penny, held, view({ top: { id: 9, card: 'a_penny' } }), 1)).toEqual({ to: 'discard-loot', object: 9 });
  });

  it('brings no card while it is on the stack, or gone elsewhere', () => {
    expect(landsOn(penny, held, view({ stack: [{ id: 3, card: 'a_penny' }], top: { id: 9, card: 'a_penny' } }), 1)).toBeNull();
    expect(landsOn(penny, held, view({ top: { id: 9, card: 'bomb' } }), 1)).toBeNull();
    expect(landsOn(penny, held, view({}), 1)).toBeNull();
  });

  it('lands once: in the first view without it in the hand', () => {
    expect(landsOn(penny, held, held, 1)).toBeNull();
    expect(landsOn(penny, view({}), view({ play: [penny] }), 1)).toBeNull();
    expect(landsOn(penny, held, view({ play: [penny] }), -1)).toBeNull();
  });
});
