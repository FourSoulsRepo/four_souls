// A card's zoom from the element it lies on: hover, long touch, right
// click, or the own arrow at rest (B-06, 20.5, 20.23).
import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';
import { arrowShows } from '../aim';
import { feel } from '../feel';
import type { CounterView } from '../protocol';
import { useApp, type ZoomEffects } from '../store';
import { boxOf, restWatch, type RestWatch } from '../zoom';

// How long a touch must rest on a card to zoom it (B-06).
const LONG_PRESS_MS = 450;

// warmUntil is when a table card's zoom stops showing at once after
// the last one closed (feel.zoom.grace, 20.5), in ms since the page
// loaded.
let warmUntil = 0;

// useZoom zooms a card from the element it is spread on: on mouse
// hover, beside it or rising from it, or after a long touch (B-06). A
// card and a soul crystal share it (V-43). Nothing zooms without a
// card ref or when zoomable is false. A hand card's (rise) zooms at
// once; any other waits feel.zoom.delay and grows, unless a zoom shows
// or just closed: then it shows at once (20.5, ADR 027 principle 2).
// While the own arrow aims, no card zooms as the arrow passes: one
// zooms once the arrow rests still on it for feel.zoom.rest, and the
// arrow's next move closes it (20.23, ADR 027 "Target arrow").
export function useZoom(
  cardRef: string | undefined,
  zoomable: boolean,
  rise = false,
  why?: string,
  stats: string[] = [],
  counters: CounterView[] = [],
  effects?: ZoomEffects,
  under: string[] = [],
) {
  const setZoom = useApp((s) => s.setZoom);
  const pressRef = useRef(0);
  // waitRef is the pending timer of a table card's zoom.
  const waitRef = useRef(0);
  const downRef = useRef<{ x: number; y: number } | null>(null);
  // restRef waits for the arrow to rest on the card (20.23).
  const restRef = useRef<RestWatch | null>(null);
  const on = zoomable && cardRef !== undefined;
  const unrest = () => {
    restRef.current?.stop();
    restRef.current = null;
  };

  // A card that leaves the screen while hovered gets no pointer-leave:
  // the card that started a mouse zoom ends it then.
  const zoomedRef = useRef(false);
  // Nor does a card whose hovered part was redrawn, such as an image
  // that failed and became a drawn face (19.50): the zoom also ends on
  // the first pointer-over outside the card. unwatch stops that watch.
  const unwatchRef = useRef<(() => void) | null>(null);
  const unwatch = () => {
    unwatchRef.current?.();
    unwatchRef.current = null;
  };
  useEffect(
    () => () => {
      unwatch();
      unrest();
      window.clearTimeout(waitRef.current);
      // Nor does a pressed card get a pointer-up: its long press ends (37.3).
      window.clearTimeout(pressRef.current);
      const { zoom, setZoom: clear } = useApp.getState();
      if (zoomedRef.current && zoom && zoom.ref === cardRef && !zoom.touch) {
        clear(null);
      }
    },
    [cardRef],
  );
  const watch = (el: HTMLElement) => {
    unwatch();
    const over = (e: Event) => {
      if (e.target instanceof Node && el.contains(e.target)) {
        return;
      }
      unwatch();
      window.clearTimeout(waitRef.current);
      zoomedRef.current = false;
      const { zoom, setZoom: clear } = useApp.getState();
      if (zoom && zoom.ref === cardRef && !zoom.touch) {
        clear(null);
      }
    };
    document.addEventListener('pointerover', over, true);
    unwatchRef.current = () => {
      document.removeEventListener('pointerover', over, true);
    };
  };

  const cancelPress = () => {
    window.clearTimeout(pressRef.current);
    downRef.current = null;
  };
  const show = (el: HTMLElement, grow: boolean) => {
    setZoom({
      ref: cardRef ?? '',
      touch: false,
      at: boxOf(el),
      rise,
      ...(grow ? { grow } : {}),
      ...(why ? { why } : {}),
      ...(stats.length > 0 ? { stats } : {}),
      ...(counters.length > 0 ? { counters } : {}),
      ...(effects ? { effects } : {}),
      ...(under.length > 0 ? { under } : {}),
    });
  };
  // rest restarts the wait for the arrow to rest on the card.
  const rest = (el: HTMLElement, x: number, y: number) => {
    restRef.current ??= restWatch(feel.zoom.rest * 1000, () => {
      show(el, true);
    });
    restRef.current.move(x, y);
  };
  return {
    onPointerEnter: (e: PointerEvent<HTMLElement>) => {
      // A held hand card passes over cards without zooming them (20.20).
      if (on && e.pointerType === 'mouse' && useApp.getState().held === null) {
        zoomedRef.current = true;
        const el = e.currentTarget;
        watch(el);
        window.clearTimeout(waitRef.current);
        unrest();
        if (arrowShows()) {
          rest(el, e.clientX, e.clientY);
          return;
        }
        const open = useApp.getState().zoom;
        if (rise || (open && !open.touch) || performance.now() < warmUntil) {
          show(el, false);
          return;
        }
        waitRef.current = window.setTimeout(() => {
          show(el, true);
        }, feel.zoom.delay * 1000);
      }
    },
    onPointerLeave: (e: PointerEvent<HTMLElement>) => {
      cancelPress();
      if (on && e.pointerType === 'mouse') {
        unwatch();
        unrest();
        window.clearTimeout(waitRef.current);
        zoomedRef.current = false;
        const open = useApp.getState().zoom;
        if (open && !open.touch && !open.rise) {
          warmUntil = performance.now() + feel.zoom.grace * 1000;
        }
        setZoom(null);
      }
    },
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (on && e.pointerType !== 'mouse') {
        const at = boxOf(e.currentTarget);
        downRef.current = { x: e.clientX, y: e.clientY };
        pressRef.current = window.setTimeout(() => {
          setZoom({
            ref: cardRef,
            touch: true,
            at,
            ...(why ? { why } : {}),
            ...(stats.length > 0 ? { stats } : {}),
            ...(counters.length > 0 ? { counters } : {}),
            ...(effects ? { effects } : {}),
            ...(under.length > 0 ? { under } : {}),
          });
        }, LONG_PRESS_MS);
      }
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      // While the arrow aims, each move starts the rest again (20.23).
      if (on && e.pointerType === 'mouse' && useApp.getState().held === null) {
        if (arrowShows()) {
          window.clearTimeout(waitRef.current);
          rest(e.currentTarget, e.clientX, e.clientY);
        } else {
          unrest();
        }
      }
      // A finger that moves is dragging, not pressing.
      const d = downRef.current;
      if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) {
        cancelPress();
      }
    },
    onPointerUp: cancelPress,
    onPointerCancel: cancelPress,
    onContextMenu: (e: MouseEvent<HTMLElement>) => {
      e.preventDefault(); // a long press must not open the menu
      // A right click opens the mouse zoom at once, with no wait (20.18).
      if (on && e.button === 2 && downRef.current === null) {
        const el = e.currentTarget;
        zoomedRef.current = true;
        watch(el);
        window.clearTimeout(waitRef.current);
        setZoom({
          ref: cardRef,
          touch: false,
          at: boxOf(el),
          rise,
          ...(why ? { why } : {}),
          ...(stats.length > 0 ? { stats } : {}),
          ...(counters.length > 0 ? { counters } : {}),
          ...(effects ? { effects } : {}),
          ...(under.length > 0 ? { under } : {}),
        });
      }
    },
  };
}
