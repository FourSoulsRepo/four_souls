// The tutorial guide against the store (ADR 043, Decision 5): a step
// that asks for an action ends by what is on screen. Pure: the store
// asks on each change.
import { seenOf } from '../tutorial/checks';
import { advance, type Run } from '../tutorial/guide';
import { seatOf, type AppState } from './state';

export type Watched = Pick<AppState, 'guide' | 'guideLooked' | 'game' | 'behind' | 'sent' | 'zoom' | 'explained' | 'lobby'>;

// guideRun is the guide past the action steps whose check holds; the
// same run when none does.
export function guideRun(s: Watched): Run | null {
  if (!s.guide) {
    return null;
  }
  const where = { you: seatOf(s), behind: s.behind, sent: s.sent, zoom: s.zoom?.ref ?? '', looked: s.guideLooked, explained: s.explained.map((b) => b.object) };
  return advance(s.guide, seenOf(s.game, where));
}

// guideWatch is what a change of the store means for the guide; null:
// nothing. Every new state on screen checks the step, and a new zoom or
// reason (30.6). A new step forgets the cards shown large; a zoom that
// opens in the step adds its card.
export function guideWatch(s: Watched, prev: Watched): Partial<Pick<AppState, 'guide' | 'guideLooked'>> | null {
  if (!s.guide) {
    return null;
  }
  const step = s.guide.index !== prev.guide?.index;
  const ref = s.zoom?.ref;
  // Only a zoom that opens in the step counts: one open when it began
  // was not asked for.
  const opened = !step && ref !== undefined && ref !== prev.zoom?.ref && !s.guideLooked.includes(ref);
  const looked = step ? [] : opened ? [...s.guideLooked, ref] : s.guideLooked;
  if (looked !== s.guideLooked && (looked.length > 0 || s.guideLooked.length > 0)) {
    return { guideLooked: looked }; // that change checks the step
  }
  const moved = s.game !== prev.game || s.behind !== prev.behind || s.sent !== prev.sent || step;
  if (moved || ref !== prev.zoom?.ref || s.explained !== prev.explained || s.guideLooked !== prev.guideLooked) {
    const guide = guideRun(s);
    return guide === s.guide ? null : { guide };
  }
  return null;
}
