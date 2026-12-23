// Table hotkeys (15.19, 15.20): B buys, A attacks, E ends the turn,
// Space passes (F-15), or throws a roll's die (15.61).
import { useEffect, useRef } from 'react';

// gate, while set, decides which keys reach useKey and useEscape: a
// tutorial step lets only its own hotkeys through (ADR 043, Decision 5).
let gate: ((e: KeyboardEvent) => boolean) | null = null;

// setKeyGate sets the gate; null lets every key through again.
export function setKeyGate(g: ((e: KeyboardEvent) => boolean) | null): void {
  gate = g;
}

function gated(e: KeyboardEvent): boolean {
  return gate !== null && !gate(e);
}

// useKey calls run when key is pressed on the table. Keys typed into a
// text field, or pressed inside a dialog or menu, are left alone. Space
// also stops a focused button from clicking, so it only ever passes.
export function useKey(key: string, run: () => void): void {
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  });
  useEffect(() => {
    const ours = (e: KeyboardEvent) =>
      e.key.toLowerCase() === key && !e.ctrlKey && !e.metaKey && !e.altKey && !aside(e.target) && !gated(e);
    const onDown = (e: KeyboardEvent) => {
      if (!ours(e)) {
        return;
      }
      if (key === ' ') {
        e.preventDefault();
      }
      if (!e.repeat) {
        runRef.current();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (key === ' ' && ours(e)) {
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

// aside: the key goes to a text field, a dialog, or a menu, not to the table.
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
// up (M-03).
export function useEscape(back: () => void): void {
  const backRef = useRef(back);
  useEffect(() => {
    backRef.current = back;
  });
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.repeat && !gated(e)) {
        backRef.current();
      }
    };
    window.addEventListener('keydown', onDown);
    return () => {
      window.removeEventListener('keydown', onDown);
    };
  }, []);
}
