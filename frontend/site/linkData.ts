// useLinkData ties a view to the <data> of its address (37.8). An
// address the reader opened (a link, the browser's Back, the menu) is
// decoded and shown; one the view wrote itself is not read back, so it
// never replaces what the reader has typed since (FR-100).
import { useEffect, useEffectEvent, useRef } from 'react';
import { replaceHash } from './route';

export interface LinkReader<T> {
  // data is the route's <data>; '' for none.
  data: string;
  // decode reads a link's data, '' too; it throws on a broken link.
  decode: (data: string) => Promise<T>;
  // show takes over what a link the reader opened holds.
  show: (value: T, data: string) => void;
  // broken says that link can't be read.
  broken: () => void;
}

// WriteLink puts data into the address once it is encoded: as a new
// history entry with push, else in place of the current one. It gives
// the data written, or undefined when a newer read or write came first.
export type WriteLink = (encoding: Promise<string>, hashOf: (data: string) => string, how?: 'push') => Promise<string | undefined>;

export function useLinkData<T>({ data, decode, show, broken }: LinkReader<T>): WriteLink {
  // current is the data the view shows or reads, or last wrote.
  const currentRef = useRef<string>(undefined);
  // turn counts reads and writes: only the newest one finishes.
  const turnRef = useRef(0);

  const read = useEffectEvent(async () => {
    if (data === currentRef.current) {
      return;
    }
    currentRef.current = data;
    const turn = ++turnRef.current;
    let done: () => void;
    try {
      const value = await decode(data);
      done = () => {
        show(value, data);
      };
    } catch {
      done = broken;
    }
    if (turn === turnRef.current) {
      done();
    }
  });

  useEffect(() => {
    void read();
  }, [data]);

  // A view that is gone writes no address; shown again, it reads anew.
  useEffect(
    () => () => {
      turnRef.current++;
      currentRef.current = undefined;
    },
    [],
  );

  return async (encoding, hashOf, how) => {
    const turn = ++turnRef.current;
    const written = await encoding;
    if (turn !== turnRef.current) {
      return undefined;
    }
    currentRef.current = written;
    if (how === 'push') {
      window.location.hash = hashOf(written);
    } else {
      replaceHash(hashOf(written));
    }
    return written;
  };
}
