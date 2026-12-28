// How much motion the player wants (37.14): the animation speed setting,
// and the system's "reduce motion". Each function reads the store's
// state it is given, so it is a selector too, useApp(isCalm). markCalm
// tells the CSS.
import type { Settings } from './bridge';
import type { Speed } from './playback';

export interface MotionState {
  settings: Pick<Settings, 'animation'>;
}

// speedScale is the setting as a factor of a motion's normal time; 0 is
// "off".
export function speedScale(speed: Speed): number {
  switch (speed) {
    case 'slow':
      return 1.6;
    case 'fast':
      return 0.5;
    case 'off':
      return 0;
    default:
      return 1;
  }
}

// motionScale is how long a motion takes that plays outside playback's
// queue, as a factor of its normal time (ST-05).
export function motionScale(s: MotionState): number {
  return speedScale(s.settings.animation);
}

// viewScale is how long the table's own animations take as the view
// changes (a card's pop-in, its effect icons, the moving rows): 0 when
// animations are off, or while a rollback's table shows (ADR 020).
export function viewScale(s: MotionState & { jumped: boolean }): number {
  return s.jumped ? 0 : motionScale(s);
}

// motionOff: the setting is "off".
export function motionOff(s: MotionState): boolean {
  return motionScale(s) === 0;
}

const reduceQuery = '(prefers-reduced-motion: reduce)';

// reducedMotion is true when the system asks for less motion. It is
// read as each motion starts, so a change takes effect at once.
export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(reduceQuery).matches;
}

// calmAt: a motion at this scale does not play, or the system asks for
// less motion.
export function calmAt(scale: number): boolean {
  return scale <= 0 || reducedMotion();
}

// isCalm is calmAt for the speed setting.
export function isCalm(s: MotionState): boolean {
  return calmAt(motionScale(s));
}

// markCalm keeps data-calm on the page's root while motion is calm, now
// and as the setting or the system's wish changes. The CSS has one rule
// for both: under :root[data-calm] its motions stand still (37.16).
export function markCalm<S extends MotionState>(root: Pick<Element, 'toggleAttribute'>, store: { getState: () => S; subscribe: (on: (s: S, old: S) => void) => unknown }): void {
  const mark = () => {
    root.toggleAttribute('data-calm', isCalm(store.getState()));
  };
  mark();
  store.subscribe((s, old) => {
    if (s.settings !== old.settings) {
      mark();
    }
  });
  window.matchMedia(reduceQuery).addEventListener('change', mark);
}
