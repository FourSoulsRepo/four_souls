// The page side of a held hand card (37.24): it turns the pointer, Esc
// and the store into the events of handHold.ts, and runs the commands
// that come back: sounds, motions, the store. It decides nothing.
import { useMotionValue, type MotionValue } from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type HTMLAttributes, type MouseEvent as ReactMouseEvent, type RefObject } from 'react';
import type { Action } from '../actions';
import { targetAt, zonesAt } from '../aim';
import { feel } from '../feel';
import { heard, holdStep, inFan, type Can, type Hold, type HoldCommand, type HoldEvent } from '../handHold';
import { useKey } from '../keys';
import { isCalm } from '../motionPref';
import type { Point } from '../pose';
import type { CardView } from '../protocol';
import { playSound } from '../sounds';
import { useApp } from '../store';
import { px } from '../uiScale';
import { swallowAimClick } from './Aim';
import { holdCard, type Held } from './dragFeel';

const app = () => useApp.getState();

// calm: animation speed "off" or reduced motion, so no new motion. It
// is read as each motion starts.
const calm = () => isCalm(app());

const stepNow = () => app().game?.step ?? 0;

// onPlayArea: the point is over the board, where hand cards are played.
function onPlayArea(x: number, y: number): boolean {
  return document.elementsFromPoint(x, y).some((el) => el.closest('[data-drop="play"]') !== null);
}

// Pose is the parts of a hand card's place that its motions tween.
interface Pose {
  transform: string;
  translate: string;
  scale: string;
}

function poseOf(el: HTMLElement): Pose {
  const cs = getComputedStyle(el);
  return { transform: cs.transform, translate: cs.translate, scale: cs.scale };
}

// HeldCard is the hand card as it is now: its play, if it has one, and
// how far the fan drops it.
export interface HeldCard {
  card: CardView;
  action: Action | undefined;
  drop: number;
}

function canOf({ action }: HeldCard): Can {
  if (!action) {
    return 'no';
  }
  return action.targets?.length ? 'aim' : 'play';
}

export interface HandHold {
  hold: Hold;
  // returning: the card flies home (hand-return).
  returning: boolean;
  pitch: MotionValue<number>;
  roll: MotionValue<number>;
  ref: RefObject<HTMLDivElement | null>;
  // click is a click on the card: it picks the card up, or aims.
  click: (e?: ReactMouseEvent) => void;
  // on are the handlers of the card's box. Plain pointer events with
  // pointer capture, so mouse and touch share them and the release is
  // never missed (ADR 008).
  on: HTMLAttributes<HTMLDivElement>;
}

export function useHandHold(now: HeldCard): HandHold {
  const [hold, setHold] = useState(inFan);
  // holdRef is the hold between two draws: events come faster.
  const holdRef = useRef(inFan);
  const nowRef = useRef(now);
  useLayoutEffect(() => {
    nowRef.current = now;
  });
  const ref = useRef<HTMLDivElement>(null);
  // feelRef is the held card's tilt and loops.
  const feelRef = useRef<Held | null>(null);
  const pitch = useMotionValue(0);
  const roll = useMotionValue(0);
  // returning counts the flights home; each runs once (hand-return).
  const [returning, setReturning] = useState(0);
  // fromRef is the pose a flight home starts from.
  const fromRef = useRef<Pose | null>(null);

  // send takes an event through handHold.ts. el is what a press gives
  // its pointer to.
  const send = useCallback(
    (event: HoldEvent, el?: Element) => {
      const flat = () => {
        feelRef.current?.end();
        feelRef.current = null;
      };
      // halt stops the card's own motions (a flight home, a closing gap),
      // which would keep it from the pointer (37.3). It returns how far
      // from its place in the hand the card was drawn: it is held from
      // there. A held card has no drop of the fan.
      const halt = (box: HTMLElement): Point | null => {
        const running = box.getAnimations().filter((a) => !(a instanceof CSSTransition));
        if (running.length === 0) {
          return null;
        }
        const from = box.getBoundingClientRect();
        for (const a of running) {
          a.cancel();
        }
        const home = box.getBoundingClientRect();
        setReturning(0);
        return { x: from.x + from.width / 2 - home.x - home.width / 2, y: from.y + from.height / 2 - home.y - home.height / 2 + px(nowRef.current.drop) };
      };
      // eslint-disable-next-line complexity -- one flat switch over the commands
      const run = (c: HoldCommand) => {
        const { card, action } = nowRef.current;
        const box = ref.current;
        switch (c.do) {
          case 'capture':
            el?.setPointerCapture(c.pointer);
            break;
          case 'sound':
            playSound(c.name);
            break;
          case 'unzoom':
            app().setZoom(null);
            break;
          case 'hold':
            app().setHeld(card.id);
            break;
          case 'free':
            if (app().held === card.id) {
              app().setHeld(null);
            }
            break;
          case 'halt': {
            const d = box && halt(box);
            if (d) {
              feed({ on: 'halted', d });
            }
            break;
          }
          case 'grow':
            if (box && !calm()) {
              // anim: hand-hold
              box.animate([{ scale: '1' }, { scale: String(feel.play.grow) }], { duration: feel.play.growTime * 1000, easing: feel.play.growCurve });
            }
            break;
          case 'feel':
            flat();
            feelRef.current = holdCard(c.x, c.y, calm(), (p, r) => {
              pitch.set(p);
              roll.set(r);
            });
            break;
          case 'tilt':
            feelRef.current?.move(c.x, c.y);
            break;
          case 'flat':
            flat();
            break;
          case 'fly':
            // From where it is now; it starts once the fan's pose is drawn.
            if (box && !calm()) {
              fromRef.current = poseOf(box);
              for (const a of box.getAnimations()) {
                a.cancel();
              }
              setReturning((n) => n + 1);
            }
            break;
          case 'drop':
            if (box && !calm()) {
              const r = box.getBoundingClientRect();
              app().setDropped({ id: card.id, card: card.card, step: stepNow(), x: r.left, y: r.top, w: r.width, h: r.height });
            }
            break;
          case 'undrop':
            app().setDropped(null);
            break;
          case 'aim':
            if (action?.targets) {
              app().setAiming({ source: card.id, intent: action.intent, targets: action.targets, ...(action.reason ? { reason: action.reason } : {}) });
            }
            break;
          case 'unaim':
            app().setAiming(null);
            break;
          case 'play':
            if (action) {
              app().act(action.intent);
            }
            break;
          case 'target': {
            swallowAimClick();
            const a = app().aiming;
            const target = a ? targetAt(zonesAt(c.x, c.y), a.targets) : undefined;
            if (a?.intent && target) {
              app().playAt(a.intent, target);
            }
            break;
          }
        }
      };
      // feed sets the next hold first: a command may bring the next event
      // (the store answers at once), which must find it.
      const feed = (e: HoldEvent) => {
        const next = holdStep(holdRef.current, e);
        holdRef.current = next.hold;
        setHold(next.hold);
        next.run.forEach(run);
      };
      feed(event);
    },
    [pitch, roll],
  );

  // The flight home, once the fan's pose is drawn.
  useLayoutEffect(() => {
    const el = ref.current;
    const from = fromRef.current;
    if (returning === 0 || !el || !from) {
      return;
    }
    fromRef.current = null;
    // anim: hand-return
    const a = el.animate([{ ...from }, { ...poseOf(el) }], { duration: feel.play.back * 1000, easing: feel.play.backCurve });
    a.onfinish = () => {
      setReturning((n) => (n === returning ? 0 : n));
    };
  }, [returning]);

  useEffect(
    () =>
      useApp.subscribe((s, prev) => {
        const e = heard(nowRef.current.card.id, s, prev);
        if (e) {
          send(e);
        }
      }),
    [send],
  );

  // A card held by a click follows the pointer (a tapped one stays
  // lifted). The next click is the hold's, wherever it is, and reaches
  // nothing else.
  useEffect(() => {
    if (hold.mode !== 'follow' && hold.mode !== 'lift') {
      return;
    }
    const move = (e: PointerEvent) => {
      if (holdRef.current.mode === 'follow') {
        send({ on: 'follow', x: e.clientX, y: e.clientY, board: onPlayArea(e.clientX, e.clientY) });
      }
    };
    const click = (e: MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
      const button = e.target instanceof Element && e.target.closest('button') !== null;
      send({ on: 'place', board: onPlayArea(e.clientX, e.clientY), button, can: canOf(nowRef.current), step: stepNow() });
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('click', click, true);
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('click', click, true);
    };
  }, [hold.mode, send]);

  // A right click puts any held card back, a dragged one too: else, in
  // the tests, WebKit played it and Chromium left it stuck on the board.
  const held = hold.mode === 'drag' || hold.mode === 'follow' || hold.mode === 'lift';
  useEffect(() => {
    if (!held) {
      return;
    }
    const menu = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      send({ on: 'back' });
    };
    window.addEventListener('contextmenu', menu, true);
    return () => {
      window.removeEventListener('contextmenu', menu, true);
    };
  }, [held, send]);

  useKey('escape', () => {
    send({ on: 'back' });
  });

  useEffect(
    () => () => {
      send({ on: 'gone' });
    },
    [send],
  );

  return {
    hold,
    returning: returning > 0,
    pitch,
    roll,
    ref,
    click: (e) => {
      send({ on: 'click', x: e?.clientX ?? 0, y: e?.clientY ?? 0, can: canOf(now) });
    },
    on: {
      onPointerDown: (e) => {
        // The pressed element takes the pointer, as a touch does by
        // itself: a click still goes to it (37.3).
        const el = e.target instanceof Element ? e.target : e.currentTarget;
        const aiming = app().aiming;
        send(
          {
            on: 'press',
            x: e.clientX,
            y: e.clientY,
            pointer: e.pointerId,
            mouse: e.pointerType === 'mouse',
            main: e.button === 0,
            can: canOf(now),
            aiming: aiming !== null && aiming.source !== now.card.id,
          },
          el,
        );
      },
      onPointerMove: (e) => {
        // A hover is no move of the hold.
        if (holdRef.current.press !== e.pointerId) {
          return;
        }
        const down = (e.buttons & 1) !== 0;
        send({ on: 'move', x: e.clientX, y: e.clientY, pointer: e.pointerId, down, board: onPlayArea(e.clientX, e.clientY), can: canOf(now) }, e.currentTarget);
      },
      onPointerUp: (e) => {
        send({ on: 'release', x: e.clientX, y: e.clientY, pointer: e.pointerId, board: onPlayArea(e.clientX, e.clientY), can: canOf(now), step: stepNow() });
      },
      onPointerCancel: () => {
        send({ on: 'cancel' });
      },
      onClickCapture: (e) => {
        if (holdRef.current.dragged) {
          send({ on: 'swallowed' });
          e.stopPropagation();
        }
      },
    },
  };
}
