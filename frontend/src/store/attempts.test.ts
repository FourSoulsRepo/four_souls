import { expect, it } from 'vitest';
import { createAttempts } from './attempts';

it('a newer attempt makes the one before it stale (FR-05)', () => {
  const all = createAttempts();
  const first = all.begin('join');
  expect(first.live()).toBe(true);
  const second = all.begin('host');
  expect([first.live(), second.live(), all.kind()]).toEqual([false, true, 'host']);
  first.end(); // a stale one ends nothing
  expect(second.live()).toBe(true);
});

it('leaving makes the attempt stale, and says whether there was one', () => {
  const all = createAttempts();
  expect(all.leave()).toBe(false);
  const me = all.begin('join');
  expect(all.leave()).toBe(true);
  expect([me.live(), all.kind(), all.leave()]).toEqual([false, null, false]);
});

it('an ended attempt leaves nothing to cancel', () => {
  const all = createAttempts();
  const me = all.begin('tutorial');
  me.end();
  expect([me.live(), all.kind(), all.leave()]).toEqual([false, null, false]);
});
