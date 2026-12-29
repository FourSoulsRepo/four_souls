// The cards this viewer looks at (V-07), for the look dialog.
import type { GameEvent } from '../protocol';

// Looked is one card this viewer looks at; id is its object. owner is
// the seat whose hand it is in; none for a deck card (19.71).
export interface Looked {
  id: number;
  card: string;
  owner?: number;
}

// lookedAt is the cards this viewer looks at in one update's events,
// for the look dialog (V-07). A card looked at twice in one update
// shows once (19.13). shown are the cards a choice showed just before,
// or shows with the look (19.306): they are not shown again (19.130);
// the history still tells the look.
export function lookedAt(events: GameEvent[], you: number, shown: ReadonlySet<string> = new Set()): Looked[] {
  const seen = new Set<number>();
  return events.flatMap((e) => {
    if (e.kind !== 'looked_at' || e.player !== you || !e.card || shown.has(e.card)) return [];
    const id = e.object ?? 0;
    if (seen.has(id)) return [];
    seen.add(id);
    return [{ id, card: e.card, ...(e.by ? { owner: e.by - 1 } : {}) }];
  });
}

// lookGroups splits looked-at cards by the hand they are in, in the
// order they came; deck cards make one group with no owner (19.71).
export function lookGroups(cards: Looked[]): { owner?: number; cards: Looked[] }[] {
  const groups: { owner?: number; cards: Looked[] }[] = [];
  for (const c of cards) {
    const g = groups.find((x) => x.owner === c.owner);
    if (g) {
      g.cards.push(c);
    } else {
      groups.push({ ...(c.owner === undefined ? {} : { owner: c.owner }), cards: [c] });
    }
  }
  return groups;
}
