// The history's rows (7.9): what lines.ts makes of the events, and the
// strip, the popout and the Undo button read.
import type { StackItem } from '../protocol';

export interface Entry {
  key: number;
  turn: number;
  icon: string;
  text: string;
  // card is the card the entry is about, for its zoom.
  card?: string;
  // item is the stack item that resolved, for the history strip (15.22).
  item?: StackItem;
  // headline: a play, an ability, a buy or a kill (15.88); the strip
  // shows these (15.89).
  headline?: boolean;
  // badge marks a strip tile that is no plain stack item: a buy, or a
  // death that shows the dead card (15.89).
  badge?: 'buy' | 'kill';
  // from is the card the strip's popout shows large: the played card,
  // the dealer, the killer or the buyer (15.90).
  from?: string;
  // outcome is what the headline did, for the popout (15.90).
  outcome?: Outcome[];
  // step is the first step of the update that brought the entry: a
  // rollback to before it undoes it (ADR 020). A rollback row has its
  // own number.
  step?: number;
  // undone: a rollback undid it; the history greys it.
  undone?: boolean;
  // rollback marks the row that tells who rolled back.
  rollback?: boolean;
  // restarted marks the row where a server restart cut the history.
  restarted?: boolean;
  // owner is the seat whose play, buy or kill it is: the strip tile's
  // frame takes that player's color (20.21).
  owner?: number;
  // attack marks an attack's roll, damage and kill: the popout shows
  // swords between the card and its target (20.21).
  attack?: boolean;
  // play is the key of the play or attack roll whose item dealt this
  // damage: a kill of its target marks that play too (20.21).
  play?: number;
}

// Outcome is one result in the strip's popout (15.90): a card, with a
// red damage number or a skull, or cents as a plain mark.
export interface Outcome {
  // text names it, for screen readers and cards without a ref.
  text: string;
  card?: string;
  mark?: 'damage' | 'death' | 'cents';
  // amount: the damage, or the cents won (negative if lost).
  amount?: number;
}
