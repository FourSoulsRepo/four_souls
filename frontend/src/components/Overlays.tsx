import { useEffect, useState } from 'react';
import { challengeEnd } from '../challenge';
import { t } from '../i18n';
import type { Update } from '../protocol';
import { noticeText } from '../reconnect';
import { useApp } from '../store';
import { teamEndTitle } from '../teams';
import { BotText } from './BotIcon';
import './Overlays.css';

// LostOverlay: the connection dropped during the game. The seat waits
// on the server; reconnecting takes it back (N-08).
export function LostOverlay() {
  const error = useApp((s) => s.error);
  const reconnect = useApp((s) => s.reconnect);
  const quit = useApp((s) => s.quit);
  const [busy, setBusy] = useState(false);
  return (
    <div className="overlay" role="dialog" aria-label={t('lost.title')}>
      <div className="overlay-box">
        <h2>{t('lost.title')}</h2>
        <p className="muted">{error}</p>
        <p>{t('lost.text')}</p>
        <div className="overlay-buttons">
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void reconnect().finally(() => {
                setBusy(false);
              });
            }}
          >
            {t('lost.reconnect')}
          </button>
          <button
            type="button"
            onClick={() => {
              void quit();
            }}
          >
            {t('lost.leave')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ReconnectBadge: the connection dropped and the app reconnects by
// itself; the table stays usable to look at (N-20). The "Connection
// lost" dialog replaces it after a while.
export function ReconnectBadge() {
  const restarting = useApp((s) => s.restarting);
  return (
    <div className="reconnect-badge" role="status" aria-label={t('lost.reconnecting_label')}>
      {restarting ? t('lost.restarting') : t('lost.reconnecting')}
    </div>
  );
}

// NoticeOverlay: a server notice, on any screen (N-20).
export function NoticeOverlay() {
  const notice = useApp((s) => s.notice);
  const endNotice = useApp((s) => s.endNotice);
  if (!notice) {
    return null;
  }
  const { title, text } = noticeText(notice);
  return (
    <div className="overlay" role="dialog" aria-label={title}>
      <div className="overlay-box">
        <h2>{title}</h2>
        <p>{text}</p>
        <div className="overlay-buttons">
          <button type="button" className="primary" onClick={endNotice}>
            {t('notice.ok')}
          </button>
        </div>
      </div>
    </div>
  );
}

// CloseAskOverlay: the window was closed while friends play the game
// this app hosts (35.15); closing anyway ends it for them. On any screen.
export function CloseAskOverlay() {
  const asking = useApp((s) => s.closeAsk);
  const stayOpen = useApp((s) => s.stayOpen);
  const closeAnyway = useApp((s) => s.closeAnyway);
  if (!asking) {
    return null;
  }
  return (
    <div className="overlay close-ask-overlay" role="dialog" aria-label={t('app.close_ask.title')}>
      <div className="overlay-box">
        <h2>{t('app.close_ask.title')}</h2>
        <p>{t('app.close_ask.text')}</p>
        <div className="overlay-buttons">
          <button type="button" className="primary" onClick={stayOpen}>
            {t('app.close_ask.stay')}
          </button>
          <button
            type="button"
            onClick={() => {
              void closeAnyway();
            }}
          >
            {t('app.close_ask.quit')}
          </button>
        </div>
      </div>
    </div>
  );
}

// useNow is the time, renewed at until so the screen changes then.
function useNow(until: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (until <= now) {
      return;
    }
    const t = window.setTimeout(() => {
      setNow(Date.now());
    }, until - now);
    return () => {
      window.clearTimeout(t);
    };
  }, [until, now]);
  return now;
}

// PauseOverlay: the game waits for players who left; the others vote
// to wait or to kick them (N-08). Right after a server restart there is
// no kick vote for a while: the players are coming back (N-20).
export function PauseOverlay({ game, you, name }: { game: Update; you: number; name: (p: number) => string }) {
  const vote = useApp((s) => s.vote);
  const pause = game.pause;
  const now = useNow(pause?.grace ?? 0);
  if (!pause) {
    return null;
  }
  const votes = pause.votes ?? [];
  const mine = votes.find((v) => v.seat === you);
  const grace = (pause.grace ?? 0) > now;
  return (
    <div className="overlay" role="dialog" aria-label={t('pause.label')}>
      <div className="overlay-box">
        <h2>
          <BotText text={t('pause.title', { players: pause.away.map(name).join(', ') })} />
        </h2>
        <p className="muted">{grace ? t('pause.restarted') : t('pause.left')}</p>
        <ul className="overlay-votes">
          {votes.map((v) => (
            <li key={v.seat}>
              <BotText text={name(v.seat)} />: {v.kick ? t('pause.vote_kick') : t('pause.vote_wait')}
            </li>
          ))}
        </ul>
        <div className="overlay-buttons">
          <button
            type="button"
            className={mine && !mine.kick ? 'chosen' : ''}
            onClick={() => {
              vote(false);
            }}
          >
            {t('pause.wait')}
          </button>
          <button
            type="button"
            className={mine?.kick ? 'chosen' : ''}
            disabled={grace}
            onClick={() => {
              vote(true);
            }}
          >
            {t('pause.kick')}
          </button>
        </div>
      </div>
    </div>
  );
}

// winTitle is the end screen's title of a free-for-all: the winner, or
// the winners of a tie (R-WIN-03).
function winTitle(winners: number[], you: number, name: (p: number) => string): string {
  if (winners.includes(you)) {
    return t('over.you_win');
  }
  if (winners.length === 1) {
    return t('over.wins', { player: name(winners[0] ?? 0) });
  }
  if (winners.length > 1) {
    return t('over.win', { players: winners.slice(0, -1).map(name).join(', '), last: name(winners.at(-1) ?? 0) });
  }
  return t('over.title');
}

// EndOverlay: the winner, and the match record to keep (RP-05). A
// challenge says won or lost, and why it was lost (ADR 028, 11.6). A
// 2 vs 2 game names the winning team and both its players, or a tie
// (ADR 040, item 8.4).
export function EndOverlay({ game, you, name }: { game: Update; you: number; name: (p: number) => string }) {
  const saveRecord = useApp((s) => s.saveRecord);
  const quit = useApp((s) => s.quit);
  const error = useApp((s) => s.error);
  const cards = useApp((s) => s.cards);
  const cardName = (ref: string) => cards.get(ref)?.name ?? ref;
  const [saved, setSaved] = useState('');
  const winners = game.view.winners ?? [];
  const challenge = challengeEnd(game.view, { player: name, card: cardName });
  const team = teamEndTitle(winners, game.view.teams, you, name);
  const title = challenge?.title ?? team ?? winTitle(winners, you, name);
  return (
    <div className="overlay" role="dialog" aria-label={t('over.title')}>
      <div className="overlay-box">
        <h2>
          <BotText text={title} />
        </h2>
        {challenge?.reason && (
          <p className="over-reason">
            <BotText text={challenge.reason} />
          </p>
        )}
        <p className="muted">{t('over.hint')}</p>
        <div className="overlay-buttons">
          <button
            type="button"
            className="primary"
            onClick={() => {
              void saveRecord().then(setSaved);
            }}
          >
            {t('over.save')}
          </button>
          <button
            type="button"
            onClick={() => {
              void quit();
            }}
          >
            {t('over.menu')}
          </button>
        </div>
        <p className="overlay-status" role="status">
          {saved ? t('over.saved', { path: saved }) : error}
        </p>
      </div>
    </div>
  );
}
