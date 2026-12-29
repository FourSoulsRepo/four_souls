// Rollback in the history (ADR 020): the undone rows, the rows that say
// why, and the Undo button with the move it names (17.7).
import { t } from '../i18n';
import type { GameEvent, Rollback, RollbackEnd, RollbackStep, Update } from '../protocol';
import type { Names } from '../stack';
import type { Entry } from './entry';

// rolledBack is the history after a rollback (ADR 020, item 8): every
// entry from the target step on is undone, and a row tells who rolled
// back. step is the rollback's own number.
export function rolledBack(history: Entry[], r: Rollback, step: number, turn: number, you: number, n: Names): Entry[] {
  const out = history.map((e) => (e.step !== undefined && e.step >= r.to && !e.undone ? { ...e, undone: true } : e));
  const text = r.seat === you ? t('history.rolled_back.you', { n: r.undid }) : t('history.rolled_back.other', { player: n.player(r.seat), n: r.undid });
  out.push({ key: (history.at(-1)?.key ?? 0) + 1, turn, icon: '↶', text, step, rollback: true });
  return out;
}

// Move is what one update did, for the Undo button (17.7): from and to
// are its first and last step. text names it; barrier, if set, is the
// first barrier it holds, in words for "Nothing to undo since …".
export interface Move {
  from: number;
  to: number;
  text?: string;
  barrier?: string;
}

// barrierWords name the Soft barriers a player can tell apart (ADR 020,
// item 4). The server decides what is one; this only names it.
function barrierWords(kind: string): string | undefined {
  switch (kind) {
    case 'dice_rolled':
    case 'roll_changed':
      return t('history.barrier.die');
    case 'random_pick':
      return t('history.barrier.random');
    case 'damaged':
      return t('history.barrier.damage');
    case 'died':
    case 'object_died':
      return t('history.barrier.died');
    case 'turn_ended':
    case 'turn_ended_early':
      return t('history.barrier.turn_ended');
    case 'turn_skipped':
      return t('history.barrier.turn_skipped');
    case 'looted':
    case 'gained_treasure':
      return t('history.barrier.drawn');
    case 'card_revealed':
    case 'present_destroyed':
    case 'presents_flipped':
      return t('history.barrier.revealed');
    case 'looked_at':
      return t('history.barrier.seen');
    default:
      return undefined;
  }
}

// barrierOf names a barrier event; any other private one shows a hidden
// card, but for a hand card put on the loot deck (item 4.22).
function barrierOf(e: GameEvent): string | undefined {
  return barrierWords(e.kind) ?? (e.private && e.kind !== 'moved_to_deck' ? t('history.barrier.seen') : undefined);
}

// moveOf names what one update did. A played card or a used ability is
// named by its play, which has no history line (15.88): "Bo plays A
// Penny!". An ended turn says so; anything else is its first line.
export function moveOf(events: GameEvent[], entries: Entry[], from: number, to: number, you: number, n: Names): Move {
  const play = events.find((e) => e.kind === 'loot_played' || e.kind === 'activated');
  const ended = events.find((e) => e.kind === 'turn_ended' || e.kind === 'turn_ended_early');
  const text = play
    ? playText(play, you, n)
    : ended
      ? ended.player === you
        ? t('history.move.end_turn.you')
        : t('history.move.end_turn.other', { player: n.player(ended.player) })
      : entries.find((e) => !e.rollback && e.icon !== '▶')?.text;
  const barrier = events.map(barrierOf).find((w) => w !== undefined);
  return { from, to, ...(text ? { text } : {}), ...(barrier ? { barrier } : {}) };
}

// playText names a played card or a used ability: "Bo plays A Penny!".
function playText(e: GameEvent, you: number, n: Names): string {
  const card = e.card ? n.card(e.card) : t('history.an_ability_lower');
  const player = n.player(e.player);
  if (e.kind === 'loot_played') {
    return e.player === you ? t('history.move.play.you', { card }) : t('history.move.play.other', { player, card });
  }
  return e.player === you ? t('history.move.use.you', { card }) : t('history.move.use.other', { player, card });
}

// moveText names the move a target starts: its update's, or an
// answer's up to its last step (a play that asks a target is named by
// the answer's update). A move with no line of its own never borrows
// the next one's: a trigger order or a card's question is "Bo's
// choice" (17.8).
export function moveText(moves: Move[], target: RollbackStep, you: number, name: (p: number) => string): string {
  const last = target.last ?? target.step;
  const text = moves.find((m) => m.to >= target.step && m.from <= last && m.text)?.text;
  return text ?? (target.seat === you ? t('history.choice.you') : t('history.choice.other', { player: name(target.seat) }));
}

// Undo is the History's one Undo button (17.7, ADR 020). step is the
// latest target the server lists; ask: the Soft author asks the others.
// why, if set, is why it is greyed; title names the move, or says why.
export interface Undo {
  label: string;
  step?: number;
  ask: boolean;
  why?: string;
  title: string;
}

// undoButton is the Undo button for this viewer, or null in Disabled
// mode. One press undoes the latest move; Godmode at once, Soft by a
// vote of the others, or the author's ask (items 5 and 6).
export function undoButton(
  u: Pick<Update, 'rollback_mode' | 'rollback_from' | 'rollback_last' | 'rollback_vote' | 'rollback_cut' | 'pause'> & { view: { over?: boolean } },
  you: number,
  moves: Move[],
  name: (p: number) => string,
): Undo | null {
  if (!u.rollback_mode) {
    return null;
  }
  const target = u.rollback_last;
  const ask = u.rollback_mode === 'soft' && target?.seat === you;
  const label = ask ? t('history.undo.ask') : t('history.undo.undo');
  const why =
    you < 0
      ? t('history.undo.spectator')
      : u.view.over
        ? t('history.undo.over')
        : u.rollback_vote
          ? t('history.undo.voting')
          : u.pause
            ? t('history.undo.paused')
            : !target
              ? nothingWhy(u, moves)
              : undefined;
  if (why !== undefined || !target) {
    const title = why ?? t('history.undo.nothing');
    return { label, ask, why: title, title };
  }
  const move = moveText(moves, target, you, name);
  return { label, step: target.step, ask, title: ask ? t('history.undo.ask_title', { move }) : t('history.undo.title', { move }) };
}

// nothingWhy says why no move is left to undo: the barrier just before
// rollback_from, if the history names it.
function nothingWhy(u: Pick<Update, 'rollback_mode' | 'rollback_from' | 'rollback_cut'>, moves: Move[]): string {
  const at = (u.rollback_from ?? 1) - 1;
  if (u.rollback_cut && at <= u.rollback_cut) {
    return t('history.undo.restarted');
  }
  const barrier = u.rollback_mode === 'soft' ? moves.find((m) => m.from <= at && at <= m.to)?.barrier : undefined;
  return barrier ? t('history.undo.since', { barrier }) : t('history.undo.yet');
}

// voteEnded adds the row of a Soft vote that ended with no rollback.
export function voteEnded(history: Entry[], end: RollbackEnd, turn: number, you: number, n: Names): Entry[] {
  const text = {
    declined: () => t('history.vote.declined'),
    cancelled: () => (end.seat === you ? t('history.vote.cancelled.you') : t('history.vote.cancelled.other', { player: n.player(end.seat) })),
    timeout: () => t('history.vote.timeout'),
    left: () => t('history.vote.left'),
    failed: () => t('history.vote.failed'),
  }[end.why]();
  return [...history, { key: (history.at(-1)?.key ?? 0) + 1, turn, icon: '↶', text, rollback: true }];
}

// restartCut adds the row where a server restart cut the rollback
// history (ADR 020, item 10.6): nothing before it can be rolled back.
// cut is the step the restart came at; a row for it shows once.
export function restartCut(history: Entry[], cut: number, turn: number): Entry[] {
  if (history.some((e) => e.restarted && e.step === cut)) {
    return history;
  }
  const text = t('history.restarted');
  return [...history, { key: (history.at(-1)?.key ?? 0) + 1, turn, icon: '⟳', text, step: cut, rollback: true, restarted: true }];
}
