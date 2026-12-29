import { useEffect, useRef } from 'react';

// useHere tells whether the screen still shows. A screen asks it after a
// wait, before it goes on to a connection or a record: a player who left
// meanwhile is not pulled to a table (FR-05).
export function useHere(): () => boolean {
  const hereRef = useRef(true);
  useEffect(() => {
    hereRef.current = true;
    return () => {
      hereRef.current = false;
    };
  }, []);
  return () => hereRef.current;
}
