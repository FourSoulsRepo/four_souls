// Holds the menu's sky still when the menu draws slowly (37.20, FR-31):
// for this session only, with no setting. skyPace.ts judges the frames;
// this feeds it while the sky moves, and keeps the answer.
import { useEffect, useState } from 'react';
import { watchPace } from './skyPace';

let held = false;
let watched = true;

// neverHoldSky keeps the sky moving however slow it is: --diagnose
// measures the frames of the moving sky (ADR 035), so a held one would
// change its numbers.
export function neverHoldSky(): void {
  watched = false;
}

// useHeldSky tells if the sky must stand still. It watches as long as
// moving is true: a larger window may make a good pace slow.
export function useHeldSky(moving: boolean): boolean {
  const [still, setStill] = useState(held);
  useEffect(() => {
    if (!moving || still || !watched) {
      return;
    }
    const tooSlow = watchPace();
    let frame = 0;
    const tick = (now: number) => {
      if (tooSlow(now)) {
        held = true;
        setStill(true);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [moving, still]);
  return still;
}
