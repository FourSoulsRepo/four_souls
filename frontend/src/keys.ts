// Who gets a key. An open window that blocks the table owns the
// keyboard (37.4, modal.ts). Otherwise the table's hotkeys work (15.19,
// 15.20): B buys, A attacks, E ends the turn, Space passes (F-15), or
// throws a roll's die (15.61).
import { useEffect, useRef } from 'react';
import { moveFocus, reaches, tableBlocked, topWindow, type Keys } from './modal';

// gate, while set, decides which keys reach a window, useKey and
// useEscape: a tutorial step lets only its own hotkeys through (ADR
// 043, Decision 5).
let gate: ((e: KeyboardEvent) => boolean) | null = null;

// setKeyGate sets the gate; null lets every key through again.
export function setKeyGate(g: ((e: KeyboardEvent) => boolean) | null): void {
  gate = g;
}

function gated(e: KeyboardEvent): boolean {
  return gate !== null && !gate(e);
}

// Press is what the decisions read of a key event.
export type Press = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'repeat'>;

const modified = (e: Press) => e.ctrlKey || e.metaKey || e.altKey;

// tableKey decides a press for the hotkey key: 'run' it, 'hold' (its
// repeats: they do nothing, and nothing else may take them), or 'leave'
// it alone. gated: a tutorial step stops it. blocked: a window blocks
// the table. aside: it goes to a text field, a dialog or a menu.
export function tableKey(e: Press, key: string, at: { gated: boolean; blocked: boolean; aside: boolean }): 'run' | 'hold' | 'leave' {
  if (e.key.toLowerCase() !== key || modified(e) || at.gated || at.blocked || at.aside) {
    return 'leave';
  }
  return e.repeat ? 'hold' : 'run';
}

// windowKey decides a press while a window blocks the table: 'run' one
// of the window's own keys, 'tab' inside it, 'stop' it, or 'leave' it to
// the browser. on is where the focus is: in the top window, in one over
// it (the vote, the tutorial), or under it, where Enter and Space would
// press a button of the table.
export function windowKey(e: Press, keys: Keys, at: { gated: boolean; on: 'top' | 'over' | 'under' }): 'run' | 'tab' | 'stop' | 'leave' {
  const key = e.key.toLowerCase();
  if (at.gated || modified(e)) {
    return 'leave';
  }
  if (Object.hasOwn(keys, key)) {
    return e.repeat ? 'stop' : 'run';
  }
  if (at.on === 'over') {
    return 'leave';
  }
  if (key === 'tab') {
    return 'tab';
  }
  return at.on === 'under' && (key === ' ' || key === 'enter') ? 'stop' : 'leave';
}

// onWindowKey gives a key to the top window. What it takes goes no
// further: the window may close at once, and the same key must not
// reach what was under it.
function onWindowKey(e: KeyboardEvent): void {
  const top = topWindow();
  if (!top) {
    return;
  }
  const keys = top.keys();
  const what = windowKey(e, keys, { gated: gated(e), on: reaches(top, e.target instanceof Node ? e.target : null) });
  if (what === 'leave') {
    return;
  }
  e.preventDefault();
  e.stopImmediatePropagation();
  if (e.type !== 'keydown') {
    return;
  }
  if (what === 'run') {
    keys[e.key.toLowerCase() as keyof Keys]?.();
  } else if (what === 'tab') {
    moveFocus(top.el, e.shiftKey);
  }
}

// It listens from the start, so before every other listener: a key that
// opens a window is over before the window could take it. Unit tests
// have no window.
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', onWindowKey, true);
  window.addEventListener('keyup', onWindowKey, true);
}

// useKey calls run when key is pressed on the table. Space also stops a
// focused button from clicking, so it only ever passes.
export function useKey(key: string, run: () => void): void {
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  });
  useEffect(() => {
    const decide = (e: KeyboardEvent) => tableKey(e, key, { gated: gated(e), blocked: tableBlocked(), aside: aside(e.target) });
    const onDown = (e: KeyboardEvent) => {
      const what = decide(e);
      if (what === 'leave') {
        return;
      }
      if (key === ' ') {
        e.preventDefault();
      }
      if (what === 'run') {
        runRef.current();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (key === ' ' && decide(e) !== 'leave') {
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onDown, true);
    window.addEventListener('keyup', onUp, true);
    return () => {
      window.removeEventListener('keydown', onDown, true);
      window.removeEventListener('keyup', onUp, true);
    };
  }, [key]);
}

// aside: the key goes to a text field, a dialog, or a menu, not to the
// table. A dialog that does not block the table (the rollback vote)
// keeps the keys of its own buttons this way.
function aside(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return (
    target.isContentEditable ||
    /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) ||
    target.closest('[role="dialog"], [role="menu"]') !== null
  );
}

// useEscape calls back when Esc is pressed on a menu screen: one level
// up (M-03). Under an open window it waits, as the table does.
export function useEscape(back: () => void): void {
  const backRef = useRef(back);
  useEffect(() => {
    backRef.current = back;
  });
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.repeat && !gated(e) && !tableBlocked()) {
        backRef.current();
      }
    };
    window.addEventListener('keydown', onDown);
    return () => {
      window.removeEventListener('keydown', onDown);
    };
  }, []);
}
