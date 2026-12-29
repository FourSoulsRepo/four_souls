// The rules page's scrolling (37.8, FR-102). A link scrolls to its rule,
// also when the address already names it; the browser's Back and Forward
// return to the place the reader left. The browser's own restoring comes
// before the page is drawn, so the places are kept here, one per history
// entry, for as long as the site stays open.
import { useEffect } from 'react';

const places = new Map<number, number>();

// entry is the number this page gave the current history entry;
// undefined for one a link has just opened.
function entry(): number | undefined {
  const state = window.history.state as { entry?: number } | null;
  return state?.entry;
}

function scrollToRule(rule: string) {
  const el = rule === '' ? null : document.getElementById(`rule-${rule}`);
  if (el) {
    el.scrollIntoView({ block: 'start' });
  } else {
    window.scrollTo(0, 0);
  }
}

export function useReadingPlace(rule: string): void {
  useEffect(() => {
    let at = entry();
    const place = at === undefined ? undefined : places.get(at);
    if (at === undefined) {
      // Random, so a reload never meets a number from before it.
      at = Math.random();
      window.history.replaceState({ entry: at }, '');
    }
    if (place === undefined) {
      scrollToRule(rule);
    } else {
      window.scrollTo(0, place);
    }

    const keep = () => {
      // After Back, a late scroll may come before the page is redrawn.
      if (entry() === at) {
        places.set(at, window.scrollY);
      }
    };
    const click = (e: MouseEvent) => {
      keep();
      const link = e.target instanceof Element ? e.target.closest('a') : null;
      const newTab = e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
      if (link && !newTab && link.getAttribute('href') === window.location.hash) {
        scrollToRule(rule);
      }
    };
    window.addEventListener('scroll', keep, { passive: true });
    window.addEventListener('click', click);
    return () => {
      window.removeEventListener('scroll', keep);
      window.removeEventListener('click', click);
    };
  }, [rule]);
}
