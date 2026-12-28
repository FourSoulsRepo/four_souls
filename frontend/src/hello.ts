// The server's answer to hello (FR-01, FR-06). An open socket is no seat
// yet: a kicked player gets a welcome first, then the refusal. Only a
// table, a setup, an update or the game list ends the wait well.
import type { Envelope, ProtocolError, Welcome } from './protocol';

// answerTimeout is how long an attempt waits for the answer, in ms.
export const answerTimeout = 5000;

// HelloAnswer is how the server took the hello:
// - seat: at a table or in a game; lobby: no seat, the game list came;
// - kicked: the seat was voted out; full: no room now, later maybe;
// - refused: any other error, e.g. another protocol version;
// - closed: the connection went first; silent: no answer in time.
export type HelloAnswer = 'seat' | 'lobby' | 'kicked' | 'full' | 'refused' | 'closed' | 'silent';

// answerOf reads one message as the answer to the hello sent with id;
// null when it is none. An error about another message is none.
export function answerOf(env: Envelope, id: number): HelloAnswer | null {
  switch (env.type) {
    case 'table':
    case 'setup':
    case 'update':
      return 'seat';
    case 'games':
      return 'lobby';
    case 'error': {
      if (env.id && env.id !== id) {
        return null;
      }
      const { code } = env.data as ProtocolError;
      return code === 'not_seated' ? 'kicked' : code === 'server_full' ? 'full' : 'refused';
    }
    default:
      return null;
  }
}

export interface HelloWait {
  // read takes each message while waiting; it returns the answer, if
  // the message is it.
  read: (env: Envelope) => HelloAnswer | null;
  close: () => void;
  waiting: () => boolean;
  result: Promise<HelloAnswer>;
}

// waitForAnswer waits for the answer to the hello sent with id. A game
// whose bans and picks start over after a server restart sends nothing
// until every player is back (UC-28, 4d): a welcome that names a seat
// and no refusal in time is a seat too.
export function waitForAnswer(id: number): HelloWait {
  let waiting = true;
  let seated = false;
  let resolve: (a: HelloAnswer) => void = () => undefined;
  const result = new Promise<HelloAnswer>((r) => {
    resolve = r;
  });
  const settle = (a: HelloAnswer) => {
    if (waiting) {
      waiting = false;
      window.clearTimeout(timer);
      resolve(a);
    }
  };
  const timer = window.setTimeout(() => {
    settle(seated ? 'seat' : 'silent');
  }, answerTimeout);
  return {
    read: (env) => {
      if (!waiting) {
        return null;
      }
      if (env.type === 'welcome') {
        seated = (env.data as Welcome).seat >= 0;
      }
      const a = answerOf(env, id);
      if (a) {
        settle(a);
      }
      return a;
    },
    close: () => {
      settle('closed');
    },
    waiting: () => waiting,
    result,
  };
}
