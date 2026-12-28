// A part of the screen grows from nothing where it lies as it shows: a
// choice's cards (20.18), and the start-of-game screen's banner and
// waiting lines (20.22).
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { reducedMotion, viewScale } from '../motionPref';
import { useApp } from '../store';

// growIn grows an element in over seconds.
export function growIn(el: HTMLElement, seconds: number, easing: string): Animation {
  // anim: choice-grow, start-banner, start-wait
  return el.animate([{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: seconds * 1000, easing });
}

// useGrowIn grows the ref's element in each time it shows, at the
// animation speed; with less motion it is there at once.
export function useGrowIn<T extends HTMLElement>(shown: boolean, seconds: number, easing: string): RefObject<T | null> {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!shown || !el || reducedMotion()) {
      return;
    }
    // anim: start-banner, start-wait
    const a = growIn(el, seconds * viewScale(useApp.getState()), easing);
    return () => {
      a.cancel();
    };
  }, [shown, seconds, easing]);
  return ref;
}
