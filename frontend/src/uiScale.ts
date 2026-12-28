// The interface scale (ST-10, 18.18). The CSS sizes everything in rem,
// so the root font size scales the whole window. Pixel numbers in code
// (feel.ts, card sizes) are px at 100 %; px() turns one into screen px
// at the current scale. A scale too large for the window is limited to
// what fits (37.5); the setting keeps its value.

// The setting's bounds and default, in percent, as internal/settings,
// and the slider's step.
export const minScale = 75;
export const maxScale = 200;
export const defaultScale = 100;
export const scaleStep = 5;

// Shape is what a game puts on its table that needs room: how many
// players sit at it, and the board's wider kinds (Table.css).
export interface Shape {
  players: number;
  rooms: boolean;
  challenge: boolean;
}

export interface Size {
  width: number;
  height: number;
}

// menuShape: off the table the window counts as the smallest table, a
// plain one for two, which needs more room than any menu screen.
export const menuShape: Shape = { players: 2, rooms: false, challenge: false };

// slotCard is the least width of a slot card, Table.css's --u, in px at
// 100 %: about what a full table has in the app's own 1024x768 window.
// The player areas keep their size, so a scale too large takes the
// board's room (FR-20).
const slotCard = 44;

// tableNeeds is the window a table needs, in px at 100 %. The board is
// so many slot cards wide and high, as Table.css has them. Around it:
// the paddings, a column for a player at each side, and the players
// above and below.
export function tableNeeds({ players, rooms, challenge }: Shape): Size {
  const wide = challenge ? (rooms ? 16.75 : 15.15) : rooms ? 14.35 : 12.75;
  const high = challenge ? 4.8 : 3.6;
  const sides = players > 2 ? 2 * 150 : 0;
  return { width: wide * slotCard + 28 + sides, height: high * slotCard + 425 };
}

// scaleThatFits is the largest scale a window has room for, in the
// setting's steps. It limits only what is over 100 %.
export function scaleThatFits(window: Size, shape: Shape): number {
  const need = tableNeeds(shape);
  const most = Math.min(window.width / need.width, window.height / need.height) * 100;
  return Math.min(maxScale, Math.max(defaultScale, Math.floor(most / scaleStep) * scaleStep));
}

// windowFits is scaleThatFits for the app's window as it is now.
export function windowFits(shape: Shape): number {
  return scaleThatFits({ width: window.innerWidth, height: window.innerHeight }, shape);
}

let saved = defaultScale;
let table = menuShape;
let factor = 1;

// scaleOf reads a saved percent; anything out of bounds is the default.
export function scaleOf(percent: number): number {
  return Number.isFinite(percent) && percent >= minScale && percent <= maxScale ? percent : defaultScale;
}

// setUiScale takes the saved percent; what is applied is no more than
// the window has room for.
export function setUiScale(percent: number): void {
  saved = scaleOf(percent);
  apply();
}

// setTable says which table is on screen; menuShape for none.
export function setTable(shape: Shape): void {
  table = shape;
  apply();
}

// apply sets the root font size to percent of the browser's 16 px.
function apply(): void {
  const p = typeof window === 'undefined' ? saved : Math.min(saved, windowFits(table));
  factor = p / 100;
  if (typeof document !== 'undefined') {
    document.documentElement.style.fontSize = p === defaultScale ? '' : `${String(p)}%`;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('resize', apply);
}

// uiScale is the current scale as a factor: 1 at 100 %.
export function uiScale(): number {
  return factor;
}

// px is n px at 100 %, in screen px at the current scale.
export function px(n: number): number {
  return n * factor;
}

// rem is n px at 100 % as a CSS length, which the browser scales.
export function rem(n: number): string {
  return `${String(n / 16)}rem`;
}
