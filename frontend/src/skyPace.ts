// Is the menu too slow for the moving sky? (37.20, FR-31). Drawn without
// a GPU, the sky's six window-sized layers take a full core and the menu
// drops to 27 to 40 frames a second; still, they cost nothing. Pure: it
// gets the time of each frame; skyWatch.ts feeds it and holds the sky.

// settle: the first second after the sky shows is not judged. The menu
// is drawn then, and its pictures and fonts are read.
export const settle = 1000;

// slowRate: a second with fewer frames than this is slow. It lies
// between the pace without a GPU and the 60 of a working one.
export const slowRate = 45;

// inRow: so many slow seconds in a row stop the sky. A busy moment (a
// file read, a window opening) is over sooner, and one good second
// starts the count again.
export const inRow = 4;

// away: a gap this long is no slow frame. The window was hidden or the
// computer slept, so the watch starts over.
export const away = 1000;

// watchPace starts a watch: call it with each frame's time, in ms; it is
// true once the sky must stop.
export function watchPace(): (now: number) => boolean {
  let last: number | undefined;
  // from is when the second being counted began, or will begin.
  let from = 0;
  let frames = 0;
  let slow = 0;
  return (now) => {
    if (last === undefined || now - last >= away) {
      from = now + settle;
      frames = 0;
      slow = 0;
    }
    last = now;
    if (now <= from) {
      return false;
    }
    frames++;
    const span = now - from;
    if (span < 1000) {
      return false;
    }
    slow = (frames * 1000) / span < slowRate ? slow + 1 : 0;
    from = now;
    frames = 0;
    return slow >= inRow;
  };
}
