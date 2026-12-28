// The calm form of a motion (37.16): with reduced motion a card, a die,
// a number or a mark does not travel, turn or scale. It fades in at the
// place that tells the same, stays long enough to read, and fades out.
import { feel } from '../feel';

export interface CalmLook {
  // delay waits first, in seconds.
  delay?: number;
  // enter is how long it fades in, in seconds (feel.calm.fade).
  enter?: number;
  // stays: it does not fade out; what comes next takes its place.
  stays?: boolean;
}

// calmFrames is a fade in place over seconds. A fade never takes more
// than a third of them, so a short one can still be read.
export function calmFrames(seconds: number, { enter = feel.calm.fade, stays = false }: CalmLook = {}): Keyframe[] {
  const part = (fade: number) => Math.min(fade / seconds, 1 / 3);
  return [
    { offset: 0, opacity: 0 },
    { offset: part(enter), opacity: 1 },
    ...(stays ? [{ offset: 1, opacity: 1 }] : [{ offset: 1 - part(feel.calm.fade), opacity: 1 }, { offset: 1, opacity: 0 }]),
  ];
}

// calmFade fades an element in place over seconds.
export function calmFade(el: Element, seconds: number, look: CalmLook = {}): Animation {
  // anim: fly, reveal, banner, popup, dice, roll-shot, dice-throw, hit-shot, death-skull
  return el.animate(calmFrames(seconds, look), { duration: seconds * 1000, delay: (look.delay ?? 0) * 1000, fill: 'both' });
}
