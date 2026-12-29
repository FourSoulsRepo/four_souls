// Reconnecting by itself after a lost game connection (N-20, 8.24).
// Pure, so it is tested without a socket.
import { t } from './i18n';
import type { Notice } from './protocol';

// retryDelay is the wait in ms before reconnect attempt n (from 0): at
// once, then 1, 2, 4, 8 seconds, then every 10.
export function retryDelay(n: number): number {
  return n <= 0 ? 0 : Math.min(1000 * 2 ** (n - 1), 10000);
}

// lostDialogAfter is how long the small badge shows before the
// "Connection lost" dialog; tests shorten it.
let dialogAfter = 30000;

export function lostDialogAfter(): number {
  return dialogAfter;
}

export function setLostDialogAfter(ms: number): void {
  dialogAfter = ms;
}

// noticeText is the dialog for a server notice.
export function noticeText(n: Notice): { title: string; text: string } {
  switch (n.kind) {
    case 'engine_updated':
      return {
        title: t('notice.engine_updated.title'),
        text: t('notice.engine_updated.text'),
      };
    case 'game_lost':
      return {
        title: t('notice.game_lost.title'),
        text: t('notice.game_lost.text'),
      };
    case 'game_idle':
      return {
        title: t('notice.game_idle.title'),
        text: idleText(n.reason),
      };
    case 'game_ended':
      return {
        title: t('notice.game_idle.title'),
        text: t('notice.game_ended.text'),
      };
    case 'game_broken':
      return {
        title: t('notice.game_lost.title'),
        text: t('notice.game_broken.text'),
      };
    case 'game_gone':
      return {
        title: t('notice.game_idle.title'),
        text: t('notice.game_gone.text'),
      };
    case 'kicked':
      return {
        title: t('notice.kicked.title'),
        text: t('notice.kicked.text'),
      };
    default:
      return { title: t('notice.title'), text: n.kind };
  }
}

// idleText is why an idle limit ended the game: 24 hours, a table that
// never started (GR-07), or nobody connected.
function idleText(reason?: string): string {
  if (reason === 'long') {
    return t('notice.game_idle.long');
  }
  if (reason === 'lobby') {
    return t('notice.game_idle.lobby');
  }
  return t('notice.game_idle.idle');
}

// ending are the notices that end the game. The app itself makes two of
// them from the answer to hello: 'game_gone', the server no longer has
// the game (FR-06), and 'kicked', the others voted the seat out (FR-01).
const ending = new Set(['game_lost', 'game_idle', 'game_ended', 'game_broken', 'game_gone', 'kicked']);

// endsGame: after this notice the game is gone; the app shows the
// server's game list.
export function endsGame(n: Notice): boolean {
  return ending.has(n.kind);
}
