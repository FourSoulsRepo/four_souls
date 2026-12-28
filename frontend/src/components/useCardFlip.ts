// A two-sided card's turn to its other side on the table (ADR 023).
import { useEffect, useState } from 'react';
import { feel } from '../feel';
import { useApp } from '../store';

// halfFlip is half of a card's turn to its other side (ADR 023), in ms.
export function halfFlip(scale: number): number {
  return (feel.flip.time * 1000 * scale) / 2;
}

// Flip is a card turning to its other side: from is the face that turns
// away; half is set once it is edge-on and the new face shows.
interface Flip {
  from: string;
  half: boolean;
}

// useCardFlip turns a table card whose object changed side (ADR 023): the
// old face turns edge-on, then the new face turns to the front. It
// returns the face to draw now, and the half that turns, if any. A
// rollback's table (scale 0) only jumps.
export function useCardFlip(cardRef: string | undefined, objectId: number | undefined, scale: number): { face: string | undefined; turn?: 'out' | 'in' } {
  const sides = useApp((s) => (cardRef ? s.cards.get(cardRef) : undefined));
  const [seen, setSeen] = useState(cardRef);
  const [flip, setFlip] = useState<Flip | null>(null);
  if (seen !== cardRef) {
    setSeen(cardRef);
    const other = seen !== undefined && (sides?.back === seen || sides?.front === seen);
    setFlip(other && objectId !== undefined && scale > 0 ? { from: seen, half: false } : null);
  }
  useEffect(() => {
    if (!flip) {
      return;
    }
    const id = window.setTimeout(
      () => {
        setFlip(flip.half ? null : { ...flip, half: true });
      },
      halfFlip(scale),
    );
    return () => {
      window.clearTimeout(id);
    };
  }, [flip, scale]);
  if (!flip) {
    return { face: cardRef };
  }
  return flip.half ? { face: cardRef, turn: 'in' } : { face: flip.from, turn: 'out' };
}
