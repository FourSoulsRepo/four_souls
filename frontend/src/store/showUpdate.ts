// What an update makes of the store as it shows, and the effects it
// plays before that. Pure: tablePlayback.ts says when.
import { shownByChoices } from '../actions';
import { cardName, deckKinds } from '../cards';
import { lastRollAfter } from '../dice';
import { entriesFor } from '../history/lines';
import { lookedAt } from '../history/look';
import { linkMarks } from '../history/strip';
import { moveOf, restartCut, rolledBack, voteEnded } from '../history/undo';
import { seatNameOf } from '../lobby';
import { bonusSlot, chargedIn, curseSlot, effectsFor, hpOf, seenBefore, shopSlot, slotZone, type Death, type Effect } from '../effects';
import type { Update } from '../protocol';
import { share } from './share';
import { freshScreen, freshStep, viewerOf, type AppState } from './state';
import { playerOf } from '../table';

// Shown is what of the store an update is read against.
export type Shown = Pick<AppState, 'game' | 'history' | 'moves' | 'lastRoll' | 'cards' | 'lobby' | 'replay'>;

// names reads players from an update and cards from the card data.
const names = (s: Shown, u: Update) => ({
  player: (p: number) => seatNameOf(u.seats, p),
  card: (ref: string) => cardName(s.cards, ref),
});

// onTable is an update for the table: the parts of its view and seats
// that prev, the update there now, has too are prev's objects, so only
// what changed is drawn (37.19). The update itself is always another
// object: it is news, even when its view is the same.
function onTable(prev: Update | null, u: Update): Update {
  return { ...u, view: share(prev?.view, u.view), seats: share(prev?.seats, u.seats) };
}

// toldBy is what an update adds to the match's words: the history, the
// moves, the last roll and the cards looked at.
function toldBy(s: Shown, u: Update): Partial<AppState> {
  const you = viewerOf(s);
  const n = names(s, u);
  // A rollback greys the undone entries and adds its row (ADR 020).
  // A vote that ended with no rollback gets a row too (item 5).
  // A server restart that cut the history gets a row (item 10.6).
  const kept = u.rollback_cut ? restartCut(s.history, u.rollback_cut, u.view.turn.number) : s.history;
  const history = u.rollback
    ? rolledBack(kept, u.rollback, u.step, u.view.turn.number, you, n)
    : u.rollback_end
      ? voteEnded(kept, u.rollback_end, u.view.turn.number, you, n)
      : kept;
  const entries = entriesFor(
    u.events ?? [],
    s.game?.view.turn.number ?? u.view.turn.number,
    you,
    n,
    (history.at(-1)?.key ?? 0) + 1,
    u.view,
  );
  // Each entry keeps the first step of its update: a rollback's target.
  const first = s.game ? s.game.step + 1 : u.step;
  // The moves, for the Undo button: a rollback forgets those it
  // undid (17.7).
  const r = u.rollback;
  const moves = u.rollback_mode
    ? [...s.moves.filter((m) => !r || m.from < r.to), moveOf(u.events ?? [], entries, first, u.step, you, n)]
    : [];
  const looked = lookedAt(u.events ?? [], you, shownByChoices(s.game, u, you));
  return {
    history: linkMarks(history, entries.map((e) => ({ ...e, step: first }))),
    moves,
    ...(u.rollback ? {} : { lastRoll: lastRollAfter(s.lastRoll, u.events ?? []), ...(looked.length > 0 ? { looking: looked } : {}) }),
  };
}

// showUpdate is the store with update u on the table; behind: more wait
// to be shown. A rollback jumps to the restored table: no animation, and
// what the undone steps left on screen goes (ADR 020, item 8.5). failed
// hears of an error in the words, which costs only them (FR-12).
export function showUpdate(s: Shown, u: Update, behind: boolean, failed: (e: unknown) => void): Partial<AppState> {
  let told: Partial<AppState> = {};
  try {
    told = toldBy(s, u);
  } catch (e) {
    failed(e);
  }
  return {
    ...(u.rollback ? freshScreen() : freshStep()),
    ...told,
    game: onTable(s.game, u),
    behind,
    jumped: u.rollback !== undefined,
  };
}

// showJump is the store with a replay's step u on the table at once
// (ADR 031, 4.3): what earlier steps left on screen goes, and the
// history keeps only the rows up to it.
export function showJump(s: Shown, u: Update): Partial<AppState> {
  return {
    ...freshScreen(),
    game: onTable(s.game, u),
    jumped: true,
    behind: false,
    history: s.history.filter((e) => (e.step ?? 0) <= u.step),
    error: '',
  };
}

// effectsOf is what an update plays over the table that shows now. A
// rollback plays none (ADR 020, item 8.5). diedAt is where each dead
// card died, by its held object, until it flies to the discard or a
// soul (19.73): kept from update to update, forgotten by a rollback.
export function effectsOf(s: Shown, u: Update, diedAt: Map<number, Death>): Effect[] {
  if (u.rollback) {
    diedAt.clear();
    return [];
  }
  const now = s.game?.view;
  const you = viewerOf(s);
  return effectsFor(u.events ?? [], {
    card: (ref) => s.cards.get(ref),
    name: names(s, u).player,
    character: (p) => playerOf(u.view, p)?.character.id,
    slot: (id) => slotZone(u.view, id),
    before: (id) => (now ? slotZone(now, id) : undefined),
    shopBefore: (ref) => (now ? shopSlot(now, ref) : undefined),
    curseBefore: (ref) => (now ? curseSlot(now, ref) : undefined),
    bonusBefore: (ref) => (now ? bonusSlot(now, ref) : undefined),
    diedAt,
    seen: (ref, object) => seenBefore(s.game, ref, object),
    roll: (stack) => now?.stack?.find((it) => it.id === stack)?.roll,
    hpAfter: (e) => hpOf(u.view, e),
    charged: (p) => chargedIn(u.view, p),
    you,
    looking: (deck) => {
      const w = now?.waiting;
      return w?.look !== undefined && deckKinds[w.look.deck ?? 0] === deck && w.player === you;
    },
  });
}
