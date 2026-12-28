// The aims the game itself starts and ends (15.25, 15.34, 20.23); a
// click on a card starts the others (Interact.ts).
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { aimedOption, Purpose, type Actions } from '../actions';
import { onScreen, promptAim } from '../aim';
import { tablePick } from '../prompt';
import type { OptionView, Update } from '../protocol';
import { useApp } from '../store';
import { playerOf } from '../table';

// AttackArrow aims an attack's pick on the table from the own character
// (20.23, ADR 027 "Target arrow" 16.14); the others see it as an aim.
export interface AttackArrow {
  source: number;
  targets: OptionView[];
}

// useAims keeps the store's aim in step with the update on screen. It
// returns the attack's arrow while there is one: not while a card aims.
export function useAims({ step, view }: Update, you: number, actions: Actions, canAct: boolean): AttackArrow | null {
  const { choice } = actions;
  const act = useApp((s) => s.act);
  const aiming = useApp((s) => s.aiming);
  const setAiming = useApp((s) => s.setAiming);
  const aimed = useApp((s) => s.aimed);
  const takeAimed = useApp((s) => s.takeAimed);
  // A new state ends an aim: its targets may be gone (15.25). Before
  // paint, so a placed card's aim below replaces it without a blink.
  useLayoutEffect(() => {
    setAiming(null);
  }, [step, setAiming]);
  // A target prompt of the player's own play or use aims from its card,
  // with no dialog (15.34, T-13). A card aimed already gets its pick
  // below; a target off the table keeps the dialog.
  const placed = useMemo(() => promptAim(view.activating, choice), [view.activating, choice]);
  useLayoutEffect(() => {
    if (placed && canAct && !aimed && onScreen(placed)) {
      setAiming(placed);
    }
  }, [placed, canAct, aimed, setAiming]);
  // A card aimed at a target: its target prompt picks that target at
  // once (15.25). Only the first state after the play gets the chance.
  useEffect(() => {
    if (!aimed || !canAct || step <= aimed.step) {
      return;
    }
    takeAimed();
    const pick = aimedOption(choice, aimed.target);
    if (pick) {
      act(pick);
    }
  }, [aimed, canAct, step, choice, act, takeAimed]);
  const targets = useMemo(
    () => (canAct && choice?.purpose === Purpose.attackTarget && tablePick(choice) ? choice.options.flatMap((o) => (o.target ? [o.target] : [])) : null),
    [canAct, choice],
  );
  const source = playerOf(view, you)?.character.id;
  return targets && !aiming && source !== undefined ? { source, targets } : null;
}
