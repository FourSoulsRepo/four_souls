// What the browser really stacks (37.17, ADR 015). A layer of layers.css
// counts only in the window's own stacking; inside a parent that starts
// a stacking context (opacity, a transform, …) it orders nothing but its
// siblings. The fixture runs this audit on every page as a test ends.
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(import.meta.dirname, '..', '..', 'frontend', 'src', 'layers.css'), 'utf8');

// layers are the ids by number, as layers.css has them.
const layers = Object.fromEntries([...css.matchAll(/--z-([a-z-]+):\s*(-?\d+);/g)].map((m) => [m[2], m[1]]));

// stackingFaults lists each z-index on the page that does not do what
// its rule says: a layer trapped inside a parent, a local number that
// has no parent to stay in and so joins the layers, and one on an
// element that takes no z-index at all.
export function stackingFaults(page: Page): Promise<string[]> {
  return page.evaluate((layers) => {
    // takes: z-index counts on a box of this style inside parent.
    const takes = (parent: Element | null, s: CSSStyleDeclaration) =>
      s.position !== 'static' || (parent !== null && /flex|grid/.test(getComputedStyle(parent).display));
    // starts is why el starts a stacking context, or ''.
    const starts = (el: Element): string => {
      const s = getComputedStyle(el);
      if (s.position === 'fixed' || s.position === 'sticky') {
        return `position: ${s.position}`;
      }
      if (s.zIndex !== 'auto' && takes(el.parentElement, s)) {
        return `z-index: ${s.zIndex}`;
      }
      const plain: Record<string, string> = { opacity: '1', 'mix-blend-mode': 'normal', isolation: 'auto' };
      for (const p of ['transform', 'translate', 'rotate', 'scale', 'filter', 'backdrop-filter', '-webkit-backdrop-filter', 'perspective', 'clip-path', 'mask-image', '-webkit-mask-image', 'view-transition-name']) {
        plain[p] = 'none';
      }
      for (const [p, none] of Object.entries(plain)) {
        const v = s.getPropertyValue(p);
        if (v !== '' && v !== none) {
          return `${p}: ${v}`;
        }
      }
      if (/layout|paint|strict|content/.test(s.contain)) {
        return `contain: ${s.contain}`;
      }
      const soon = s.willChange.split(', ').find((p) => p in plain || p === 'z-index' || p === 'contain');
      return soon ? `will-change: ${soon}` : '';
    };
    const name = (el: Element) => [el.tagName.toLowerCase(), ...el.classList].join('.');
    const faults = new Set<string>();
    for (const el of document.querySelectorAll('body *')) {
      for (const part of ['', '::before', '::after']) {
        const s = getComputedStyle(el, part || null);
        if (s.zIndex === 'auto' || s.zIndex === '' || (part && (s.content === 'none' || s.content === 'normal'))) {
          continue;
        }
        const layer = layers[s.zIndex];
        const what = `${layer ?? `local ${s.zIndex}`} on ${name(el)}${part}`;
        let up = part ? el : el.parentElement;
        if (!takes(up, s)) {
          faults.add(`${what} does nothing: position: static`);
          continue;
        }
        let why = '';
        while (up && up !== document.documentElement && !(why = starts(up))) {
          up = up.parentElement;
        }
        if (layer && why) {
          faults.add(`${what} is trapped in ${up ? name(up) : ''} (${why})`);
        } else if (!layer && !why) {
          faults.add(`${what} joins the window's layers`);
        }
      }
    }
    return [...faults];
  }, layers);
}
