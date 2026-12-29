// What the mouse can reach (37.5, FR-20). A control may be drawn and yet
// be covered or cut off, so each one is hit-tested at 25 points.
import type { Page } from '@playwright/test';

// tableControls are the table's controls, and how many of a control's 25
// points must hit it. A button is all there but its round corners. A
// card may lie partly under a badge or its neighbour; a hand card hangs
// past the window's edge and under the next one.
export const tableControls: Record<string, number> = {
  '.turn-action': 20,
  '.give-cents': 20,
  '.end-turn': 20,
  '.stack-pass': 20,
  '.history-toggle': 20,
  '.game-menu-button': 20,
  '.board-slots .card': 13,
  '.board-decks .pile': 13,
  '.bonus-souls .card': 5,
  '.own-character > .card': 13,
  '.opp-character > .card': 13,
  '.own-items .card': 13,
  '.opp-items .card': 13,
  '.hand-card .card': 2,
};

// menuControls: the main menu's buttons, the open Play group's too.
export const menuControls: Record<string, number> = { '.menu-buttons button': 20 };

// settingsControls: the settings form, on its screen or in the game
// menu, and Back. A range is thin: its middle line is enough.
export const settingsControls: Record<string, number> = {
  '.panel input:not([type=checkbox])': 5,
  '.panel input[type=checkbox]': 15,
  '.panel select': 20,
  '.screen button': 20,
};

// unreachable lists the controls on the page that the mouse cannot use.
// A control in a list that scrolls is scrolled to first, as a player
// does; the table itself never scrolls.
export function unreachable(page: Page, controls: Record<string, number>): Promise<string[]> {
  return page.evaluate((controls) => {
    const out: string[] = [];
    // smallest: a control narrower than this cannot be used, px.
    const smallest = 12;
    const reveal = (el: Element) => {
      for (let up = el.parentElement; up; up = up.parentElement) {
        const s = getComputedStyle(up);
        const r = el.getBoundingClientRect();
        const box = up.getBoundingClientRect();
        if (/auto|scroll/.test(s.overflowX) && up.scrollWidth > up.clientWidth) {
          up.scrollLeft += r.left + r.width / 2 - box.left - box.width / 2;
        }
        if (/auto|scroll/.test(s.overflowY) && up.scrollHeight > up.clientHeight) {
          up.scrollTop += r.top + r.height / 2 - box.top - box.height / 2;
        }
      }
    };
    for (const [selector, need] of Object.entries(controls)) {
      for (const [i, el] of [...document.querySelectorAll(selector)].entries()) {
        reveal(el);
        const r = el.getBoundingClientRect();
        const name = `${selector} ${String(i)} (${el.getAttribute('aria-label') ?? el.textContent})`;
        if (r.width < smallest || r.height < smallest) {
          out.push(`${name}: ${r.width.toFixed(0)}x${r.height.toFixed(0)} px`);
          continue;
        }
        let hits = 0;
        let over = '';
        for (let x = 1; x <= 5; x++) {
          for (let y = 1; y <= 5; y++) {
            const top = document.elementFromPoint(r.left + (r.width * x) / 6, r.top + (r.height * y) / 6);
            if (top && el.contains(top)) {
              hits++;
            } else {
              over = top ? `${top.tagName.toLowerCase()}.${top.classList.value}` : 'outside the window';
            }
          }
        }
        if (hits < need) {
          out.push(`${name}: ${String(hits)} of 25 points, under ${over}`);
        }
      }
    }
    return out;
  }, controls);
}
