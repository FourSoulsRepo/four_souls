import { expect, it } from 'vitest';
import { emptyLobby } from '../lobby';
import type { Update } from '../protocol';
import type { Step } from '../tutorial/guide';
import type { Zoom } from '../ui';
import { guideRun, guideWatch, type Watched } from './guideWatch';

const text = () => 'text';
const game = (step: number, turn: number) => ({ step, view: { players: [], turn: { number: turn, active: 0 }, waiting: { kind: 1, player: 0 } }, allowed: [] }) as unknown as Update;
const zoom = (ref: string) => ({ ref }) as Zoom;
// The first step ends on turn 2, the second once the horn was looked at.
const steps: Step[] = [
  { id: 'turn', text, done: (s) => s.ready && s.turn === 2 },
  { id: 'look', text, done: (s) => s.looked.includes('horn') && s.zoom === '' },
  { id: 'last', text },
];
const at = (index: number, more: Partial<Watched> = {}): Watched => ({
  guide: { steps, index },
  guideLooked: [],
  game: game(1, 1),
  behind: false,
  sent: null,
  zoom: null,
  explained: [],
  lobby: emptyLobby,
  ...more,
});

it('without a guide nothing happens', () => {
  expect(guideWatch(at(0, { guide: null, game: game(2, 2) }), at(0))).toBeNull();
  expect(guideRun(at(0, { guide: null }))).toBeNull();
});

it('a step ends when the table shows its result, not while it waits', () => {
  const before = at(0);
  expect(guideWatch(at(0, { game: game(2, 1) }), before)).toBeNull();
  const waits = at(0, { game: game(2, 2), behind: true });
  expect(guideWatch(waits, before)).toBeNull();
  expect(guideWatch({ ...waits, behind: false }, waits)).toEqual({ guide: { steps, index: 1 } });
});

it('a change that is not about the guide asks nothing', () => {
  const s = at(0, { game: game(2, 2) });
  expect(guideWatch({ ...s }, s)).toBeNull();
});

// 30.6: only a zoom that opens in the step was asked for.
it('keeps the cards whose zoom opened in the step', () => {
  const open = at(1, { zoom: zoom('horn') });
  // It was open as the step began.
  expect(guideWatch(open, at(0, { zoom: zoom('horn') }))).toBeNull();
  const closed = at(1);
  expect(guideWatch(closed, open)).toBeNull();
  expect(guideWatch(open, closed)).toEqual({ guideLooked: ['horn'] });
  const seen = { ...open, guideLooked: ['horn'] };
  expect(guideWatch(seen, open)).toBeNull();
  expect(guideWatch({ ...seen, zoom: null }, seen)).toEqual({ guide: { steps, index: 2 } });
});

it('a new step forgets them', () => {
  const s = at(1, { guideLooked: ['pooter'] });
  expect(guideWatch(s, at(0, { guideLooked: ['pooter'] }))).toEqual({ guideLooked: [] });
});
