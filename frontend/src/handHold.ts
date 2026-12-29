// How a hand card is held (37.24, ADR 027 "Playing from the hand", UC-13
// 2e and 2j to 2q): a state and an event in, the next state and the
// commands out. Pure: useHandHold.ts makes the events and runs the
// commands, in their order, once the next state is in place.
import { answer, dragged, release } from './hold';
import type { Point } from './pose';
import type { AppState } from './store/state';

// Mode is where the card is: in the fan; dragged with the button down;
// following the pointer after a click; lifted in the fan after a tap;
// stopped at the board's edge while it aims; or played and waiting for
// the server's answer.
export type Mode = 'fan' | 'drag' | 'follow' | 'lift' | 'stopped' | 'wait';

export interface Hold {
  mode: Mode;
  // press is the pointer that is down on the card; null with none.
  press: number | null;
  // from is where the pointer would be with the card in its place.
  from: Point;
  // offset is how far from its place the card is drawn; null: there.
  offset: Point | null;
  // over: the held card is over the board, where it plays.
  over: boolean;
  // mouse: the last press was by mouse, so its click picks the card up;
  // a tap lifts it.
  mouse: boolean;
  // dragged: the click that ends the drag is still to come, and is no
  // click on the card.
  dragged: boolean;
  // step is the game's step the card waits at.
  step: number;
}

export const inFan: Hold = { mode: 'fan', press: null, from: { x: 0, y: 0 }, offset: null, over: false, mouse: true, dragged: false, step: 0 };

// Can is what the card can do now: be played on the board, aim at a
// target, or neither.
export type Can = 'play' | 'aim' | 'no';

export type HoldEvent =
  // The pointer on the card. main: the main button, or a finger. down:
  // that button is still down. board: the pointer is over the board.
  // aiming: another card aims.
  | { on: 'press'; x: number; y: number; pointer: number; mouse: boolean; main: boolean; can: Can; aiming: boolean }
  | { on: 'move'; x: number; y: number; pointer: number; down: boolean; board: boolean; can: Can }
  | { on: 'release'; x: number; y: number; pointer: number; board: boolean; can: Can; step: number }
  // The browser took the pointer away.
  | { on: 'cancel' }
  | { on: 'click'; x: number; y: number; can: Can }
  // The click that ended a drag came.
  | { on: 'swallowed' }
  // The pointer anywhere, while a click or a tap holds the card: its
  // moves, and the next click. button: on a button of the board.
  | { on: 'follow'; x: number; y: number; board: boolean }
  | { on: 'place'; board: boolean; button: boolean; can: Can; step: number }
  // A right click, or Esc.
  | { on: 'back' }
  // halt stopped the card's own motion, d away from its place.
  | { on: 'halted'; d: Point }
  // The store (heard): another card was picked up; this card's aim
  // ended, with a play sent or not; it aims; or the server may have
  // answered.
  | { on: 'other' }
  | { on: 'aimed'; sent: boolean; step: number }
  | { on: 'aims' }
  | { on: 'answer'; step: number; sent: number | null; more: boolean }
  // The card left the hand.
  | { on: 'gone' };

export type HoldCommand =
  // capture gives the pressed pointer to the element of the event.
  | { do: 'capture'; pointer: number }
  | { do: 'sound'; name: 'cardGrab' | 'playRefused' }
  | { do: 'unzoom' }
  // hold and free tell the store, and so the other players.
  | { do: 'hold' }
  | { do: 'free' }
  // halt stops the card's own motions; how far from its place they had
  // it comes back as a "halted" event.
  | { do: 'halt' }
  | { do: 'grow' }
  // The tilt and the loops: from a point, on to one, and off.
  | { do: 'feel'; x: number; y: number }
  | { do: 'tilt'; x: number; y: number }
  | { do: 'flat' }
  | { do: 'fly' }
  // drop keeps where a played card was let go, for its shrink into its
  // stack row; undrop forgets it.
  | { do: 'drop' }
  | { do: 'undrop' }
  | { do: 'aim' }
  | { do: 'unaim' }
  // play sends the play; target sends it at the target there, if any.
  | { do: 'play' }
  | { do: 'target'; x: number; y: number };

export interface Step {
  hold: Hold;
  run: HoldCommand[];
}

const stay = (hold: Hold): Step => ({ hold, run: [] });

// home puts the card back in the fan; it flies there from where it is.
function home(h: Hold, first: HoldCommand[] = []): Step {
  return {
    hold: { ...h, mode: 'fan', press: null, offset: null, over: false },
    run: [...first, { do: 'flat' }, { do: 'free' }, { do: 'fly' }],
  };
}

// wait keeps a played card where it is until the server answers.
function wait(h: Hold, step: number, first: HoldCommand[] = []): Step {
  return {
    hold: { ...h, mode: 'wait', press: null, over: false, step },
    run: [...first, { do: 'flat' }, { do: 'free' }, { do: 'drop' }],
  };
}

const isHeld = (h: Hold) => h.mode === 'drag' || h.mode === 'follow' || h.mode === 'lift';

type On<K extends HoldEvent['on']> = Extract<HoldEvent, { on: K }>;

// eslint-disable-next-line complexity -- one flat switch over the events
export function holdStep(h: Hold, e: HoldEvent): Step {
  switch (e.on) {
    case 'press':
      return press(h, e);
    case 'move':
      return move(h, e);
    case 'release':
      return letGo(h, e);
    case 'cancel':
      return h.mode === 'drag' ? home(h) : stay({ ...h, press: null });
    case 'click':
      return click(h, e);
    case 'swallowed':
      return stay({ ...h, dragged: false });
    case 'follow':
      if (h.mode !== 'follow') {
        return stay(h);
      }
      return { hold: { ...h, offset: { x: e.x - h.from.x, y: e.y - h.from.y }, over: e.board }, run: [{ do: 'tilt', x: e.x, y: e.y }] };
    case 'place':
      if (h.mode !== 'follow' && h.mode !== 'lift') {
        return stay(h);
      }
      return release(e.board, e.button) === 'play' && e.can === 'play' ? wait(h, e.step, [{ do: 'play' }]) : home(h);
    case 'back':
    case 'other':
      return isHeld(h) ? home(h) : stay(h);
    case 'halted':
      return halted(h, e.d);
    case 'aimed':
      if (e.sent) {
        return wait(h, e.step);
      }
      return h.mode === 'stopped' ? home(h) : stay(h);
    case 'aims':
      // Its target is asked on the table: the aim lifts it.
      return h.mode === 'wait' ? home(h, [{ do: 'undrop' }]) : stay(h);
    case 'answer':
      return answered(h, e);
    case 'gone':
      return isHeld(h) ? { hold: { ...h, mode: 'fan', press: null, offset: null, over: false }, run: [{ do: 'flat' }, { do: 'free' }] } : stay(h);
  }
}

// press starts a hold of a card in the fan, or lifted there. The pointer
// is captured from the press, so a fast flick, whose first move is off
// the card already, drags it, and the release is not missed (37.3).
// While another card aims, none is picked up (ADR 027, 2.9).
function press(h: Hold, e: On<'press'>): Step {
  const next = { ...h, mouse: e.mouse, dragged: false };
  if ((h.mode !== 'fan' && h.mode !== 'lift') || !e.main || e.can === 'no' || e.aiming) {
    return stay(next);
  }
  return { hold: { ...next, press: e.pointer, from: { x: e.x, y: e.y } }, run: [{ do: 'capture', pointer: e.pointer }] };
}

function move(h: Hold, e: On<'move'>): Step {
  if (h.press !== e.pointer) {
    return stay(h);
  }
  // The button is up, so the release was missed: nothing is held (37.3).
  if (!e.down) {
    return h.mode === 'drag' ? home(h) : stay({ ...h, press: null });
  }
  if (h.mode !== 'fan' && h.mode !== 'lift') {
    return drag(h, e);
  }
  if (!dragged(e.x - h.from.x, e.y - h.from.y)) {
    return stay(h);
  }
  // A lifted card is picked up already: it only starts to move.
  const up: HoldCommand[] =
    h.mode === 'lift' ? [{ do: 'halt' }, { do: 'feel', x: e.x, y: e.y }] : [...grab, { do: 'halt' }, { do: 'feel', ...h.from }, { do: 'grow' }];
  const next = drag({ ...h, mode: 'drag', dragged: true, offset: { x: 0, y: 0 } }, e);
  return { hold: next.hold, run: [{ do: 'capture', pointer: e.pointer }, ...up, ...next.run] };
}

// grab picks a card up out of the fan.
const grab: HoldCommand[] = [{ do: 'sound', name: 'cardGrab' }, { do: 'unzoom' }, { do: 'hold' }];

// drag moves a dragged card. One that needs a target stops at its last
// place off the board and aims; back below the board the drag goes on.
function drag(h: Hold, e: On<'move'>): Step {
  if (h.mode === 'drag' && e.can === 'aim' && e.board) {
    return { hold: { ...h, mode: 'stopped', over: false }, run: [{ do: 'flat' }, { do: 'free' }, { do: 'aim' }] };
  }
  if (h.mode === 'stopped' && e.board) {
    return stay(h);
  }
  const again: HoldCommand[] = h.mode === 'stopped' ? [{ do: 'unaim' }, { do: 'hold' }, { do: 'feel', x: e.x, y: e.y }] : [];
  return {
    hold: { ...h, mode: 'drag', offset: { x: e.x - h.from.x, y: e.y - h.from.y }, over: e.board },
    run: [...again, { do: 'tilt', x: e.x, y: e.y }],
  };
}

// letGo ends the press. A card let go while it aims plays at a target
// there; elsewhere the aim stays, and the next click picks.
function letGo(h: Hold, e: On<'release'>): Step {
  if (h.press !== e.pointer) {
    return stay(h);
  }
  if (h.mode === 'drag') {
    return e.board && e.can === 'play' ? wait(h, e.step, [{ do: 'play' }]) : home(h);
  }
  return { hold: { ...h, press: null }, run: h.mode === 'stopped' ? [{ do: 'target', x: e.x, y: e.y }] : [] };
}

// click picks a playable card up, or lifts it by a tap; one that needs a
// target aims from the fan (15.25).
function click(h: Hold, e: On<'click'>): Step {
  if (h.mode !== 'fan' || e.can === 'no') {
    return stay(h);
  }
  if (e.can === 'aim') {
    return { hold: h, run: [{ do: 'sound', name: 'cardGrab' }, { do: 'aim' }] };
  }
  if (!h.mouse) {
    return { hold: { ...h, mode: 'lift', press: null }, run: [...grab, { do: 'halt' }] };
  }
  return {
    hold: { ...h, mode: 'follow', press: null, from: { x: e.x, y: e.y } },
    run: [...grab, { do: 'halt' }, { do: 'feel', x: e.x, y: e.y }, { do: 'grow' }],
  };
}

// halted holds a card picked up on its way from where it was drawn.
function halted(h: Hold, d: Point): Step {
  if (h.mode !== 'drag' && h.mode !== 'follow' && h.mode !== 'stopped') {
    return stay(h);
  }
  const from = { x: h.from.x - d.x, y: h.from.y - d.y };
  return stay({ ...h, from, offset: { x: (h.offset?.x ?? 0) + d.x, y: (h.offset?.y ?? 0) + d.y } });
}

// answered: a waiting card goes home when the server refused it, or
// answered and left it in the hand; else it waits on.
function answered(h: Hold, e: On<'answer'>): Step {
  if (h.mode !== 'wait') {
    return stay(h);
  }
  const a = answer({ step: h.step, now: e.step, sent: e.sent, more: e.more });
  if (a === 'wait') {
    return stay({ ...h, step: e.step });
  }
  return home(h, a === 'refused' ? [{ do: 'sound', name: 'playRefused' }, { do: 'undrop' }] : [{ do: 'undrop' }]);
}

// Heard is what a held card reads of the store.
type Heard = Pick<AppState, 'aiming' | 'aimed' | 'sent' | 'game' | 'held'>;

// heard is what a change of the store tells the hand card of that id. A
// card that left the hand hears nothing: DropLayer has it.
export function heard(id: number, s: Heard, prev: Heard): HoldEvent | null {
  if (!(s.game?.view.players ?? []).some((p) => (p.hand ?? []).some((c) => c.id === id))) {
    return null;
  }
  if (s.held !== prev.held && s.held !== null && s.held !== id) {
    return { on: 'other' };
  }
  const step = s.game?.step ?? 0;
  if (s.aiming?.source === id) {
    return { on: 'aims' };
  }
  if (prev.aiming?.source === id) {
    return { on: 'aimed', sent: s.sent !== null && s.sent === step, step };
  }
  if (s.game?.step === prev.game?.step && s.sent === prev.sent) {
    return null;
  }
  return { on: 'answer', step, sent: s.sent, more: s.game?.view.activating === id && (s.aimed !== null || s.sent === step) };
}
