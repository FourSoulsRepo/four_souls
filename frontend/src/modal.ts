// The open windows (37.4). An open window that blocks the table owns
// the keyboard: the table's hotkeys wait (keys.ts), Tab stays inside,
// and the focus goes back where it was when it closes. Which window
// blocks the table: docs/wiki/Layers.md, "Windows and the keyboard".
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

// Layer is the row of Layers.md a window is drawn in.
export type Layer = 'close-ask' | 'game-menu' | 'overlay' | 'vote' | 'tutorial' | 'menu' | 'look' | 'choice';

// Keys are a window's own keys, by KeyboardEvent.key in lower case.
export type Keys = Partial<Record<'escape' | 'e', () => void>>;

export interface OpenWindow {
  el: HTMLElement;
  // z is its layer's number in layers.css.
  z: number;
  // blocks: the table waits under it. The rollback vote and the tutorial
  // do not block; they are listed so their own buttons keep their keys
  // over a window that does.
  blocks: boolean;
  keys: () => Keys;
}

const open: OpenWindow[] = [];

// above: a is drawn over b, by layer, then by place in the document.
function above(a: OpenWindow, b: OpenWindow): boolean {
  return a.z === b.z ? (b.el.compareDocumentPosition(a.el) & 4 /* following */) !== 0 : a.z > b.z;
}

// topWindow is the window that owns the keyboard: the one drawn on top
// of those that block the table. None: the table has its keys.
export function topWindow(): OpenWindow | undefined {
  return open.filter((w) => w.blocks).reduce<OpenWindow | undefined>((top, w) => (top && !above(w, top) ? top : w), undefined);
}

// tableBlocked: a window blocks the table.
export function tableBlocked(): boolean {
  return topWindow() !== undefined;
}

// reaches: a key on target is top's, or that of a window over it.
export function reaches(top: OpenWindow, target: Node | null): 'top' | 'over' | 'under' {
  if (top.el.contains(target)) {
    return 'top';
  }
  return open.some((w) => w !== top && above(w, top) && w.el.contains(target)) ? 'over' : 'under';
}

// layerZ is a layer's number, from layers.css.
export function layerZ(layer: Layer): number {
  return Number(getComputedStyle(document.documentElement).getPropertyValue(`--z-${layer}`));
}

// focusTop moves the focus into the top window, unless it is there or
// in a window over it: on the element marked data-focus, else on the
// window itself, so Enter and Space press nothing by accident.
function focusTop(): void {
  const top = topWindow();
  if (top && reaches(top, document.activeElement) === 'under') {
    (top.el.querySelector<HTMLElement>('[data-focus]') ?? top.el).focus({ preventScroll: true });
  }
}

// openWindow lists w as open and gives it the focus if it blocks the
// table. The function it returns closes it: the focus goes back where
// it was, or into the window now on top.
export function openWindow(w: OpenWindow): () => void {
  const from = document.activeElement;
  open.push(w);
  focusTop();
  return () => {
    const had = w.el.contains(document.activeElement) || document.activeElement === document.body;
    open.splice(open.indexOf(w), 1);
    if (w.blocks && had && from instanceof HTMLElement && from.isConnected) {
      from.focus({ preventScroll: true });
    }
    focusTop();
  };
}

// useWindow lists the element of ref as an open window while on.
export function useWindow(ref: RefObject<HTMLElement | null>, layer: Layer, { on = true, blocks = true, keys = {} }: { on?: boolean; blocks?: boolean; keys?: Keys } = {}): void {
  const keysRef = useRef(keys);
  useEffect(() => {
    keysRef.current = keys;
  });
  useLayoutEffect(() => {
    const el = ref.current;
    return on && el ? openWindow({ el, z: layerZ(layer), blocks, keys: () => keysRef.current }) : undefined;
  }, [ref, layer, on, blocks]);
}

// nextStop is the place in a list of n controls Tab goes to from place
// at (-1: from none of them), around the ends; -1 when there is none.
export function nextStop(n: number, at: number, back: boolean): number {
  if (n === 0) {
    return -1;
  }
  if (at < 0) {
    return back ? n - 1 : 0;
  }
  return (at + (back ? n - 1 : 1)) % n;
}

// moveFocus is Tab inside a window. The browser's own Tab would leave
// it, and WebKit's skips buttons.
export function moveFocus(el: HTMLElement, back: boolean): void {
  const all = [...el.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex="0"]')].filter(
    (c) => !c.matches(':disabled') && c.getClientRects().length > 0 && !otherRadio(c),
  );
  // Of no controls, at(-1) is none: the window itself takes the focus.
  const to = all.at(nextStop(all.length, all.findIndex((c) => c === document.activeElement), back));
  (to ?? el).focus();
  // As the browser's Tab does: a text field's words are selected.
  if (to instanceof HTMLInputElement) {
    to.select();
  }
}

// otherRadio: a radio button that is not its group's chosen one; the
// arrow keys reach it, as everywhere.
function otherRadio(c: HTMLElement): boolean {
  return c instanceof HTMLInputElement && c.type === 'radio' && !c.checked;
}

// windowOver: a window that blocks the table is drawn over layer.
export function windowOver(layer: Layer): boolean {
  return (topWindow()?.z ?? -Infinity) > layerZ(layer);
}
