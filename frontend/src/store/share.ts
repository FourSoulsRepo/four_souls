// share keeps what an update did not change (37.19). Every update comes
// as a fresh tree, so to React each card in it is another card. share
// gives next's value with prev's objects wherever they are equal, so an
// unchanged player, slot or card stays the same object, and a memoised
// component of it is not drawn. It changes neither tree.

// share is next, with every equal part taken from prev; prev itself when
// all of it is equal. Both are data as JSON has it.
export function share<T>(prev: unknown, next: T): T {
  return shared(prev, next) as T;
}

function shared(prev: unknown, next: unknown): unknown {
  if (Object.is(prev, next) || !isTree(prev) || !isTree(next)) {
    return next;
  }
  if (Array.isArray(next)) {
    return Array.isArray(prev) ? sharedList(prev, next) : next;
  }
  if (Array.isArray(prev)) {
    return next;
  }
  const before = new Map<string, unknown>(Object.entries(prev));
  const parts = Object.entries(next).map(([key, value]): [string, unknown] => [key, shared(before.get(key), value)]);
  // A missing key is not an undefined one.
  const same = parts.length === before.size && parts.every(([key, value]) => before.has(key) && Object.is(before.get(key), value));
  return same ? prev : Object.fromEntries(parts);
}

// sharedList matches the things with an id by it, so a card that leaves
// a row, or moves in it, changes no other; the rest by their place.
function sharedList(prev: unknown[], next: unknown[]): unknown[] {
  const byId = new Map<number, unknown>();
  for (const v of prev) {
    const id = idOf(v);
    if (id !== undefined) {
      byId.set(id, v);
    }
  }
  const list = next.map((v, i) => {
    const id = idOf(v);
    return shared(id === undefined ? prev.at(i) : byId.get(id), v);
  });
  return list.length === prev.length && list.every((v, i) => Object.is(v, prev.at(i))) ? prev : list;
}

function isTree(v: unknown): v is object {
  return typeof v === 'object' && v !== null;
}

function idOf(v: unknown): number | undefined {
  return isTree(v) && 'id' in v && typeof v.id === 'number' ? v.id : undefined;
}
