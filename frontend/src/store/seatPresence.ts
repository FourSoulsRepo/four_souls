// What the other seats point at now (15.36, ADR 016). A seat's presence
// goes when it is not renewed in time: a lost message never leaves an
// arrow behind. Senders renew it sooner.
import { empty } from '../presence';
import type { Presence } from '../protocol';

// presenceLife is how long a presence shows without being renewed, in
// ms; presenceRenew is how often a sender renews a still one.
export const presenceLife = 5000;
export const presenceRenew = 2000;

export interface SeatPresence {
  // receive takes a seat's message; an empty one ends its presence.
  receive: (p: Presence) => void;
  // clear forgets every seat: the game or its connection is gone.
  clear: () => void;
}

// createSeatPresence tells show each change, as all presences by seat.
export function createSeatPresence(show: (seats: Record<number, Presence>) => void): SeatPresence {
  let seats: Record<number, Presence> = {};
  const timers = new Map<number, number>();
  const change = (next: Record<number, Presence>) => {
    seats = next;
    show(seats);
  };
  const forget = (seat: number) => {
    window.clearTimeout(timers.get(seat));
    timers.delete(seat);
    change(Object.fromEntries(Object.entries(seats).filter(([k]) => Number(k) !== seat)));
  };
  return {
    receive: (p) => {
      if (empty(p)) {
        forget(p.seat);
        return;
      }
      window.clearTimeout(timers.get(p.seat));
      timers.set(
        p.seat,
        window.setTimeout(() => {
          forget(p.seat);
        }, presenceLife),
      );
      change({ ...seats, [p.seat]: p });
    },
    clear: () => {
      for (const t of timers.values()) {
        window.clearTimeout(t);
      }
      timers.clear();
      change({});
    },
  };
}
