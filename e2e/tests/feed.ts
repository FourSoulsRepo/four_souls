// What a test puts into a page and keeps from it: a made-up update as
// the server would send it, and a record of what a page showed.
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import type { Effect } from '../../frontend/src/effects';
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

// recordEach keeps what read gives for each element the selector finds,
// once for each, in the order they came: as it joins the page, before
// any motion moves it; so one that grows may have no size yet. A hidden
// element (display, visibility) counts once it shows. An effect that
// plays twice is in it twice. read sees no value of the test but arg.
export async function recordEach<T, A = undefined>(
  page: Page,
  selector: string,
  read: (el: Element, arg: A) => T,
  ...[arg]: A extends undefined ? [] : [arg: A]
): Promise<() => Promise<T[]>> {
  const came = await record(
    page,
    ({ selector, read, arg, id }) => {
      const w = window as unknown as { met?: Record<string, { n: number; els: WeakSet<Element> }> };
      const met = ((w.met ??= {})[id] ??= { n: 0, els: new WeakSet() });
      const fresh = [...document.querySelectorAll(selector)].filter((el) => !met.els.has(el) && el.checkVisibility({ visibilityProperty: true }));
      if (fresh.length === 0) {
        return undefined;
      }
      const run = new Function(`return (${read})`)() as (el: Element, arg: unknown) => T;
      // n: the same again right after is another one, not the same look.
      met.n++;
      return {
        n: met.n,
        got: fresh.map((el) => {
          met.els.add(el);
          return run(el, arg);
        }),
      };
    },
    { selector, read: String(read), arg, id: randomUUID() },
  );
  return async () => (await came()).flatMap((c) => c.got);
}

// recordEffects keeps every effect the playback plays, in order
// (frontend/src/effects.ts). It says what was meant to play; what the
// page drew is for recordEach.
export function recordEffects(page: Page): Promise<() => Promise<Effect[]>> {
  // Nothing plays for a moment between two effects, so two alike count
  // twice.
  return record(page, () => window.fourSouls.store.getState().playing?.effect);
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
