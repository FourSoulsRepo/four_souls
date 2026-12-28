import { useEffect, useState } from 'react';
import { challengeEnd } from '../challenge';
import { t } from '../i18n';
import type { Update } from '../protocol';
import { noticeText } from '../reconnect';
import { useApp } from '../store';
import { teamEndTitle } from '../teams';
import { BotText } from './BotIcon';
import { Ask } from './Overlay';
import './Overlays.css';

// LostOverlay: the connection dropped during the game. The seat waits
// on the server; reconnecting takes it back (N-08).
export function LostOverlay() {
  const error = useApp((s) => s.error);
  const reconnect = useApp((s) => s.reconnect);
  const quit = useApp((s) => s.quit);
  const [busy, setBusy] = useState(false);
  return (
    <Ask
      label={t('lost.title')}
      title={t('lost.title')}
      buttons={[
        {
          text: t('lost.reconnect'),
          look: 'primary',
          disabled: busy,
          act: () => {
            setBusy(true);
            void reconnect().finally(() => {
              setBusy(false);
            });
          },
        },
        {
          text: t('lost.leave'),
          act: () => {
            void quit();
          },
        },
      ]}
    >
      <p className="muted">{error}</p>
      <p>{t('lost.text')}</p>
    </Ask>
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

// NoticeOverlay: a server notice, on any screen (N-20). Esc is its OK.
export function NoticeOverlay() {
  const notice = useApp((s) => s.notice);
  const endNotice = useApp((s) => s.endNotice);
  if (!notice) {
    return null;
  }
  const { title, text } = noticeText(notice);
  return (
    <Ask label={title} title={title} keys={{ escape: endNotice }} buttons={[{ text: t('notice.ok'), look: 'primary', act: endNotice }]}>
      <p>{text}</p>
    </Ask>
  );
}

// CloseAskOverlay: the window was closed while friends play the game
// this app hosts (35.15); closing anyway ends it for them. On any screen.
// Esc keeps playing.
export function CloseAskOverlay() {
  const asking = useApp((s) => s.closeAsk);
  const stayOpen = useApp((s) => s.stayOpen);
  const closeAnyway = useApp((s) => s.closeAnyway);
  if (!asking) {
    return null;
  }
  return (
    <Ask
      label={t('app.close_ask.title')}
      layer="close-ask"
      title={t('app.close_ask.title')}
      keys={{ escape: stayOpen }}
      buttons={[
        { text: t('app.close_ask.stay'), look: 'primary', act: stayOpen },
        {
          text: t('app.close_ask.quit'),
          act: () => {
            void closeAnyway();
          },
        },
      ]}
    >
      <p>{t('app.close_ask.text')}</p>
    </Ask>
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
    <Ask
      label={t('pause.label')}
      title={<BotText text={t('pause.title', { players: pause.away.map(name).join(', ') })} />}
      buttons={[
        {
          text: t('pause.wait'),
          look: mine && !mine.kick ? 'chosen' : undefined,
          act: () => {
            vote(false);
          },
        },
        {
          text: t('pause.kick'),
          look: mine?.kick ? 'chosen' : undefined,
          disabled: grace,
          act: () => {
            vote(true);
          },
        },
      ]}
    >
      <p className="muted">{grace ? t('pause.restarted') : t('pause.left')}</p>
      <ul className="overlay-votes">
        {votes.map((v) => (
          <li key={v.seat}>
            <BotText text={name(v.seat)} />: {v.kick ? t('pause.vote_kick') : t('pause.vote_wait')}
          </li>
        ))}
      </ul>
    </Ask>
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
    <Ask
      label={t('over.title')}
      title={<BotText text={title} />}
      buttons={[
        {
          text: t('over.save'),
          look: 'primary',
          act: () => {
            void saveRecord().then(setSaved);
          },
        },
        {
          text: t('over.menu'),
          act: () => {
            void quit();
          },
        },
      ]}
      status={saved ? t('over.saved', { path: saved }) : error}
    >
      {challenge?.reason && (
        <p className="over-reason">
          <BotText text={challenge.reason} />
        </p>
      )}
      <p className="muted">{t('over.hint')}</p>
    </Ask>
  );
}
