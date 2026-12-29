import { memo, useEffect, useRef } from 'react';
import { drew } from '../draws';
import type { Entry } from '../history/entry';
import { stepName } from '../history/lines';
import { undoButton, type Undo } from '../history/undo';
import { t } from '../i18n';
import type { GameView } from '../protocol';
import { beforeStart, type Names } from '../stack';
import { seatOf, useApp } from '../store';
import { boxOf } from '../zoom';
import { BotText } from './BotIcon';
import './InfoPanels.css';

// TurnBadge shows the turn number, whose turn it is and its step (V-05).
// Before turn 1 it names the first-player roll (15.43), or, before
// that, the start of the game: the start-of-game choices (19.142).
export function TurnBadge({ view, names }: { view: GameView; names: Names }) {
  const { turn } = view;
  return (
    <div className="turn-badge" role="status" aria-label={t('turn_badge.label')} data-tour="turn">
      {view.first_roll
        ? t('turn_badge.first_roll')
        : beforeStart(view)
          ? t('turn_badge.start')
          : <BotText text={t('turn_badge.turn', { n: turn.number, player: names.player(turn.active), step: stepName(turn.step) })} />}
    </div>
  );
}

// HistoryPanel lists the match so far, newest at the bottom (V-03). The
// history strip opens it (15.22); hide closes it. Card names zoom their
// card on hover or tap. In a game with rollback one Undo button under
// the title undoes the latest move (17.7). Undone rows are greyed, and
// a row tells who rolled back (ADR 020).
export function HistoryPanel({ hide, name }: { hide: () => void; name: (p: number) => string }) {
  const history = useApp((s) => s.history);
  const moves = useApp((s) => s.moves);
  const game = useApp((s) => s.game);
  const waiting = useApp((s) => s.behind || s.sent === s.game?.step);
  const you = useApp(seatOf);
  const undo = game ? undoButton(game, you, moves, name) : null;
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [history.length]);
  return (
    <aside className="history" aria-label={t('history.title')}>
      <header>
        <h2>{t('history.title')}</h2>
        {game?.rollback_mode === 'god' && (
          <span className="history-mode" title={t('history.mode_god_tip')}>
            {t('history.mode_god')}
          </span>
        )}
        {game?.rollback_mode === 'soft' && (
          <span className="history-mode" title={t('history.mode_soft_tip')}>
            {t('history.mode_soft')}
          </span>
        )}
        <button type="button" className="flat-button small" onClick={hide}>
          {t('history.hide')}
        </button>
      </header>
      {undo && <UndoButton undo={undo} disabled={waiting} />}
      <ol ref={listRef} className="selectable">
        {history.map((e) => (
          <HistoryRow key={e.key} entry={e} title={rowTitle(e)} />
        ))}
      </ol>
    </aside>
  );
}

// HistoryRow is one line of the history. A long game has over a thousand,
// and an update adds a few: memo draws only those (37.19). title is a
// prop, not made here, so a new language draws every row again.
const HistoryRow = memo(function HistoryRow({ entry: e, title }: { entry: Entry; title: string }) {
  drew('row');
  const setZoom = useApp((s) => s.setZoom);
  return (
    <li
      className={rowClass(e)}
      title={title}
      onPointerEnter={(ev) => {
        if (e.card && ev.pointerType === 'mouse') {
          setZoom({ ref: e.card, touch: false, at: boxOf(ev.currentTarget) });
        }
      }}
      onPointerLeave={(ev) => {
        if (e.card && ev.pointerType === 'mouse') {
          setZoom(null);
        }
      }}
      onClick={(ev) => {
        if (e.card) {
          setZoom({ ref: e.card, touch: true, at: boxOf(ev.currentTarget) });
        }
      }}
    >
      <span className="history-icon" aria-hidden="true">
        {e.icon}
      </span>
      <span>
        <BotText text={e.text} />
      </span>
    </li>
  );
});

// UndoButton is the History's one Undo button (17.7, ADR 020): it
// undoes the latest move, at once in Godmode, by a vote in Soft; the
// Soft author asks instead. Its tooltip names the move. Greyed, it
// still takes a click, to say why (15.29).
function UndoButton({ undo, disabled }: { undo: Undo; disabled: boolean }) {
  const rollBack = useApp((s) => s.rollBack);
  const showWhy = useApp((s) => s.showWhy);
  const setZoom = useApp((s) => s.setZoom);
  const { why, step } = undo;
  return (
    <div className="history-undo">
      <button
        type="button"
        className="flat-button small"
        title={undo.title}
        aria-disabled={why ? true : undefined}
        disabled={disabled && !why}
        onClick={(ev) => {
          if (why) {
            showWhy(why, ev.clientX, ev.clientY);
            return;
          }
          if (step !== undefined) {
            setZoom(null);
            rollBack(step, undo.ask);
          }
        }}
      >
        <span aria-hidden="true">↶ </span>
        {undo.label}
      </button>
    </div>
  );
}

// rowTitle is a row's tooltip: its turn and words; an undone row says so.
function rowTitle(e: Entry): string {
  const line = e.turn > 0 ? t('history.row', { n: e.turn, line: e.text }) : e.text;
  return e.undone ? t('history.undone', { line }) : line;
}

// rowClass marks turn lines, undone rows and rollback rows.
function rowClass(e: Entry): string | undefined {
  const out = [e.icon === '▶' ? 'history-turn' : '', e.undone ? 'undone' : '', e.rollback ? 'history-rolled' : ''].filter(Boolean);
  return out.length > 0 ? out.join(' ') : undefined;
}
