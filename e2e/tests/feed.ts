// What a test puts into a page and keeps from it: a made-up update as
// the server would send it, and a record of what a page showed.
import type { Page } from '@playwright/test';
import type { GameEvent, Update } from '../../frontend/src/protocol';
import { seen, untilIdle } from './turn';

// feed gives each page a made-up update, once all of them are at rest,
// so no real one comes after it (ET-04). change edits a copy of the
// update the page shows, one step on and with no events, and may read
// arg. The update goes out as change returns. send lets it go sooner:
// it sends the update as it is by then and goes on to the next step, so
// one change can send several at once. feed returns what change did on
// the first page. change runs in the page: it sees no value of the test
// but arg.
export async function feed<R = void, A = undefined>(
  pages: Page | Page[],
  change: (game: Update, arg: A, send: () => void) => R | Promise<R>,
  ...[arg]: A extends undefined ? [] : [arg: A]
): Promise<R> {
  const all = Array.isArray(pages) ? pages : [pages];
  await untilIdle(all);
  const out: R[] = [];
  for (const page of all) {
    out.push(
      (await page.evaluate(
        async ({ change, arg }) => {
          const { game: shown } = window.fourSouls.inGame();
          const game = { ...structuredClone(shown), step: shown.step + 1, events: [] };
          let sent = false;
          const send = () => {
            sent = true;
            window.fourSouls.store.getState().receive({ type: 'update', data: structuredClone(game) });
            game.step++;
            game.events = [];
          };
          const run = new Function(`return (${change})`)() as (game: Update, arg: unknown, send: () => void) => unknown;
          const result = await run(game, arg, send);
          if (!sent) {
            send();
          }
          return result;
        },
        { change: String(change), arg },
      )) as R,
    );
  }
  return out[0] as R;
}

// record keeps what look gives in the page, from now on, and returns
// what reads it: each new value, in order. look runs on every change of
// the store and of the page, so an effect that is over before the test
// could look is in it. undefined is nothing to keep: the same thing seen
// again after it counts again. look sees no value of the test but arg.
export async function record<T, A = undefined>(page: Page, look: (arg: A) => T | undefined, ...[arg]: A extends undefined ? [] : [arg: A]): Promise<() => Promise<T[]>> {
  const id = await page.evaluate(
    ({ look, arg }) => {
      const w = window as unknown as Window & { records?: unknown[][] };
      const kept: unknown[] = [];
      const id = (w.records ??= []).push(kept) - 1;
      const run = new Function(`return (${look})`)() as (arg: unknown) => unknown;
      let last: string | undefined;
      const note = () => {
        const value = run(arg);
        const now = JSON.stringify(value) as string | undefined;
        if (now !== undefined && now !== last) {
          kept.push(value);
        }
        last = now;
      };
      note();
      w.fourSouls.store.subscribe(note);
      new MutationObserver(note).observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
      return id;
    },
    { look: String(look), arg },
  );
  return () => page.evaluate((id) => (window as unknown as { records: unknown[][] }).records[id] ?? [], id) as Promise<T[]>;
}

// recordEvents keeps the game events of every update that comes after the
// one on screen now, and returns what reads them.
export async function recordEvents(page: Page): Promise<() => Promise<GameEvent[]>> {
  const { step } = await seen(page);
  const updates = await record(
    page,
    (shown) => {
      const { game } = window.fourSouls.store.getState();
      return game && game.step > shown && game.events?.length ? { step: game.step, events: game.events } : undefined;
    },
    step,
  );
  return async () => (await updates()).flatMap((u) => u.events);
}
