// One finger that drags (37.24): Playwright only taps. Chromium gets
// real touches from its own debug protocol. WebKit has none, so there
// the page gets the pointer events a finger makes, with the capture the
// browser would do; its own touch handling (scrolling, the click after a
// tap) is not tested by it.
import type { Page } from '@playwright/test';

export interface Finger {
  down: (x: number, y: number) => Promise<void>;
  // move goes there in some steps.
  move: (x: number, y: number, steps?: number) => Promise<void>;
  up: () => Promise<void>;
}

type Send = (what: 'down' | 'move' | 'up', x: number, y: number) => Promise<void>;

async function realTouch(page: Page): Promise<Send> {
  const cdp = await page.context().newCDPSession(page);
  const types = { down: 'touchStart', move: 'touchMove', up: 'touchEnd' } as const;
  return async (what, x, y) => {
    await cdp.send('Input.dispatchTouchEvent', { type: types[what], touchPoints: what === 'up' ? [] : [{ x, y }] });
  };
}

async function pointerEvents(page: Page): Promise<Send> {
  await page.evaluate(() => {
    const w = window as unknown as { finger: (what: string, x: number, y: number) => void };
    let taken: Element | null = null;
    // The browser knows no such pointer, and would refuse to capture it.
    Element.prototype.setPointerCapture = function (this: Element) {
      taken = this;
    };
    w.finger = (what, x, y) => {
      const el = taken ?? document.elementFromPoint(x, y);
      if (what === 'down') {
        taken = el;
      }
      el?.dispatchEvent(
        new PointerEvent(`pointer${what}`, { bubbles: true, cancelable: true, composed: true, pointerId: 77, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, button: what === 'move' ? -1 : 0, buttons: what === 'up' ? 0 : 1 }),
      );
      if (what === 'up') {
        taken = null;
      }
    };
  });
  return (what, x, y) =>
    page.evaluate(
      ([w, px, py]) => {
        (window as unknown as { finger: (what: string, x: number, y: number) => void }).finger(w, px, py);
      },
      [what, x, y] as const,
    );
}

export async function finger(page: Page): Promise<Finger> {
  const real = page.context().browser()?.browserType().name() === 'chromium';
  const send = await (real ? realTouch(page) : pointerEvents(page));
  let at = { x: 0, y: 0 };
  return {
    down: async (x, y) => {
      at = { x, y };
      await send('down', x, y);
    },
    move: async (x, y, steps = 4) => {
      const from = at;
      for (let i = 1; i <= steps; i++) {
        at = { x: from.x + ((x - from.x) * i) / steps, y: from.y + ((y - from.y) * i) / steps };
        await send('move', at.x, at.y);
      }
    },
    up: () => send('up', at.x, at.y),
  };
}
