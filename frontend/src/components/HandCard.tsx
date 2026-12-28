// Playing a card from the own hand (20.20, ADR 027 "Playing from the
// hand"). A card is picked up by a drag or a click; on touch a tap lifts
// it in the fan. Held, it grows a little and its glow turns gold over
// the board. A release or a click there plays it; anywhere else, a
// right click or Esc puts it back, and it goes home from where it was.
// A card that needs a target is dragged too: on the board's edge it
// stops and the arrow takes over; back down, the drag goes on. Played,
// it stays where it was let go until the server answers; then it
// shrinks into its stack row (DropLayer), or goes home when refused.
// The hand closes the gap it leaves (useHandGap). Speed "off" and
// reduced motion: no growth, no flight home, no shrink, no gap tween.
import { motion } from 'motion/react';
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type RefObject } from 'react';
import { arrivedBy } from '../animations';
import { feel, type FanPose } from '../feel';
import { gapMoves, into } from '../hold';
import { isCalm } from '../motionPref';
import type { CardView } from '../protocol';
import { useApp, type Dropped } from '../store';
import { Card } from './Card';
import type { Interact } from './Interact';
import { useHandHold } from './useHandHold';
import { playerOf } from '../table';
import { rem } from '../uiScale';
import { discardZone, findStackRow, firstZone, objectZone } from '../zones';
import './HandCard.css';

// calm: animation speed "off" or reduced motion, so no new motion. It
// is read as each motion starts.
function calm(): boolean {
  return isCalm(useApp.getState());
}

// HandCard is a card in the viewer's hand, turned and dropped by its
// place in the fan (pose). handHold.ts decides how it is held,
// useHandHold.ts makes it so. A held card tilts by its motion and two
// loops follow it (20.6, holdCard); its inner box turns, so its own
// move stays apart.
export function HandCard({ card, ui, pose }: { card: CardView; ui: Interact; pose: FanPose }) {
  const aiming = useApp((s) => s.aiming?.source === card.id);
  // A card just drawn is playable only a moment after it lands (20.7).
  const [landing, setLanding] = useState(() => arrivedBy(card.card) === 'loot-draw');
  useEffect(() => {
    if (!landing) {
      return;
    }
    const id = window.setTimeout(() => {
      setLanding(false);
    }, feel.draw.ready * 1000);
    return () => {
      window.clearTimeout(id);
    };
  }, [landing]);
  const action = landing ? undefined : ui.play(card.id);
  const handle = ui.object(card.id);
  const { hold, returning, pitch, roll, ref, click: grab, on } = useHandHold({ card, action, drop: pose.drop });

  // A playable card's click picks it up or aims; one that can't be
  // played says why, and a card in a pick answers the pick (handle).
  const click = handle.highlight === 'act' ? grab : handle.onClick;
  const clickRef = useRef<((e?: ReactMouseEvent) => void) | undefined>(undefined);
  useLayoutEffect(() => {
    clickRef.current = click;
  });
  // tap is the click the memoised Card gets: always the same function,
  // which does what the card's click does now (37.19).
  const tap = useCallback((e?: ReactMouseEvent) => {
    clickRef.current?.(e);
  }, []);

  const { mode, offset } = hold;
  const cls = [
    'hand-card',
    action ? 'playable' : '',
    !landing && handle.highlight === 'act' ? 'usable' : '',
    landing ? 'landing' : '',
    mode === 'drag' || mode === 'follow' ? 'dragging' : '',
    mode === 'follow' || mode === 'lift' ? 'held' : '',
    mode === 'lift' || (mode === 'wait' && offset === null) ? 'lifted' : '',
    mode === 'stopped' ? 'stopped' : '',
    mode === 'wait' ? 'waiting' : '',
    hold.over ? 'over' : '',
    returning ? 'returning' : '',
    aiming ? 'aiming' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const style: CSSProperties = offset
    ? {
        transform: 'none',
        translate: `${String(offset.x)}px ${String(offset.y)}px`,
        scale: String(feel.play.grow),
        perspective: rem(feel.drag.perspective),
      }
    : { '--fan-angle': `${String(pose.angle)}deg`, '--fan-drop': rem(pose.drop) };
  return (
    <div ref={ref} className={cls} data-hand={card.id} style={style} {...on}>
      {/* anim: drag-tilt */}
      <motion.div className="drag-tilt" style={{ rotateX: pitch, rotateY: roll }}>
        <Card cardRef={card.card} size="hand" objectId={card.id} rise {...handle} onClick={click ? tap : undefined} />
      </motion.div>
    </div>
  );
}

// DropLayer shows an own played card shrinking into its stack row once
// the server took it (20.20, ADR 027 "Playing from the hand" 12): from
// where it was held, as the view without it is drawn.
export function DropLayer({ you }: { you: number }) {
  const dropped = useApp((s) => s.dropped);
  const gone = useApp((s) => {
    const d = s.dropped;
    if (!d || !s.game || s.game.step === d.step) {
      return false;
    }
    return !(playerOf(s.game.view, you)?.hand ?? []).some((c) => c.id === d.id);
  });
  if (!dropped || !gone) {
    return null;
  }
  return <DropGhost key={`${String(dropped.id)}-${String(dropped.step)}`} dropped={dropped} />;
}

// rowOf is where a played card goes: its stack row (the newest item of
// its card), else its place on the table (a trinket), else the loot
// discard (it resolved at once). An effect that brought the card there
// already owns its arrival: then it goes nowhere (FR-44).
function rowOf(d: Dropped): DOMRect | null {
  const items = (useApp.getState().game?.view.stack ?? []).filter((it) => it.card === d.card);
  const top = items.reduce<number | undefined>((m, it) => (m === undefined || it.id > m ? it.id : m), undefined);
  const row = top === undefined ? null : findStackRow(top);
  const by = arrivedBy(d.card);
  const free = by === undefined || by === 'hand-play';
  const el = row ?? (free ? firstZone([objectZone(d.id), discardZone('loot')]) : null);
  return el?.getBoundingClientRect() ?? null;
}

function DropGhost({ dropped }: { dropped: Dropped }) {
  const setDropped = useApp((s) => s.setDropped);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) {
      return;
    }
    const row = rowOf(dropped);
    const p = into(
      { x: dropped.x, y: dropped.y, w: dropped.w, h: dropped.h },
      { w: el.offsetWidth, h: el.offsetHeight },
      row ? { x: row.left, y: row.top, w: row.width, h: row.height } : null,
    );
    // anim: hand-play
    const a = el.animate(
      [
        { transform: `translate(0px, 0px) scale(${String(p.from)})`, opacity: 1 },
        // It fades only at the very end, once it is row-sized.
        { offset: feel.play.intoFade, opacity: 1 },
        { transform: `translate(${String(p.dx)}px, ${String(p.dy)}px) scale(${String(p.to)})`, opacity: 0 },
      ],
      { duration: feel.play.into * 1000, easing: feel.play.intoCurve, fill: 'forwards' },
    );
    a.onfinish = () => {
      if (useApp.getState().dropped === dropped) {
        setDropped(null);
      }
    };
    return () => {
      a.cancel();
    };
  }, [dropped, setDropped]);
  // On the body: inside the table a transformed box would move it.
  return createPortal(
    <div ref={ref} className="hand-drop" style={{ left: dropped.x, top: dropped.y, transform: 'scale(0)' }} aria-hidden="true">
      <Card cardRef={dropped.card} size="hand" noZoom />
    </div>,
    document.body,
  );
}

// useHandGap closes the gap a card leaves in the own hand (20.20, ADR
// 027 "Playing from the hand" 13): the cards that stay move from their
// old places to their new ones. A held card keeps its own place.
export function useHandGap(hand: RefObject<HTMLDivElement | null>, ids: string): void {
  const lastRef = useRef(new Map<number, number>());
  useLayoutEffect(() => {
    const el = hand.current;
    if (!el) {
      return;
    }
    const now = new Map<number, number>();
    const cards = [...el.querySelectorAll<HTMLElement>(':scope > .hand-card')];
    for (const c of cards) {
      now.set(Number(c.dataset.hand), c.offsetLeft);
    }
    const moves = calm() ? [] : gapMoves(lastRef.current, now);
    lastRef.current = now;
    for (const m of moves) {
      const c = cards.find((x) => Number(x.dataset.hand) === m.id);
      if (!c || ['waiting', 'dragging', 'stopped'].some((k) => c.classList.contains(k))) {
        continue;
      }
      // anim: hand-gap
      c.animate([{ translate: `${String(m.dx)}px 0px` }, { translate: '0px 0px' }], { duration: feel.play.gap * 1000, easing: feel.play.gapCurve });
    }
  }, [hand, ids]);
}
