// The one WebSocket to the game server (ADR 006). Thin on purpose: the
// lobby logic lives in lobby.ts and the store.
import { t } from './i18n';
import type { ClientMessages, Envelope } from './protocol';

let socket: WebSocket | null = null;
let nextID = 1;
// sent is the open socket's Handlers.sent.
let sent: Handlers['sent'] = () => undefined;
// cancel settles the connect on its way; null when there is none.
let cancel: (() => void) | null = null;
// lose ends the open socket as lost; null when none is open.
let lose: (() => void) | null = null;
// calls counts connectFirst and disconnect, so an older connectFirst
// tries no more URLs.
let calls = 0;

// connectTimeout: a host that never answers (or a port the browser
// blocks) must not leave the player waiting forever.
const connectTimeout = 5000;

// Cancelled is why a connect ended when disconnect() or a newer connect
// stopped it: nothing failed, so there is nothing to show (FR-02).
export class Cancelled extends Error {
  constructor() {
    super('cancelled');
    this.name = 'Cancelled';
  }
}

export interface Handlers {
  message: (env: Envelope) => void;
  // close runs when the server or the network closes an open socket, and
  // on giveUp(), not on disconnect().
  close: () => void;
  // sent runs after each message that went out.
  sent: (type: keyof ClientMessages) => void;
  // unreadable runs once for a run of messages that cannot be read; a
  // readable one ends the run (FR-10).
  unreadable: () => void;
}

// connect opens the socket; it resolves once open. It always settles.
function connect(url: string, on: Handlers): Promise<void> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    socket = ws;
    let open = false;
    let bad = false;
    const timer = window.setTimeout(() => {
      fail(new Error(t('error.no_connection')));
    }, connectTimeout);
    const settled = () => {
      window.clearTimeout(timer);
      cancel = null;
    };
    const fail = (e: Error) => {
      settled();
      socket = null;
      ws.close();
      reject(e);
    };
    cancel = () => {
      fail(new Cancelled());
    };
    ws.onopen = () => {
      if (socket !== ws) {
        return; // timed out or cancelled as it opened
      }
      open = true;
      lose = () => {
        socket = null;
        lose = null;
        ws.close();
        on.close();
      };
      sent = on.sent;
      settled();
      resolve();
    };
    ws.onmessage = (e: MessageEvent<string>) => {
      if (socket !== ws) {
        return; // left behind by disconnect() or a newer connect
      }
      const env = read(e.data);
      if (env) {
        bad = false;
        on.message(env);
      } else if (!bad) {
        bad = true;
        on.unreadable();
      }
    };
    ws.onclose = () => {
      if (socket !== ws) {
        return; // closed by disconnect()
      }
      if (open) {
        lose?.();
      } else {
        fail(new Error(t('error.no_connection')));
      }
    };
  });
}

// read is one message, or null when it cannot be read; the log says so.
// Its data is not checked: Go's golden file holds the types to Go's
// (protocol.test.ts).
function read(data: string): Envelope | null {
  try {
    const env = JSON.parse(data) as Envelope | null;
    if (typeof env?.type === 'string') {
      return env;
    }
  } catch {
    // no JSON: logged below
  }
  console.error(`unreadable server message: ${data.slice(0, 200)}`);
  return null;
}

// connectFirst tries each URL in turn, e.g. wss:// then ws:// (8.18),
// and resolves with the one that opened. It rejects with the last
// error when none does, and with Cancelled when it was stopped.
export async function connectFirst(urls: string[], on: Handlers): Promise<string> {
  disconnect();
  const mine = calls;
  let last: unknown = new Error(t('error.no_connection'));
  for (const url of urls) {
    if (mine !== calls) {
      throw new Cancelled();
    }
    try {
      await connect(url, on);
      return url;
    } catch (e) {
      if (e instanceof Cancelled) {
        throw e;
      }
      last = e;
    }
  }
  throw last;
}

// send sends one message and returns its ID; replies carry the same ID.
// Without an open socket the message is dropped (FR-08, 19.190): the
// next welcome frees the buttons and brings the state (19.86).
export function send<K extends keyof ClientMessages>(type: K, data: ClientMessages[K]): number {
  const id = nextID++;
  if (socket && socket.readyState === socket.OPEN) {
    socket.send(JSON.stringify({ type, id, data }));
    sent(type);
  }
  return id;
}

export function disconnect(): void {
  calls++;
  cancel?.();
  const ws = socket;
  socket = null;
  lose = null;
  ws?.close();
}

// giveUp ends a connection that no longer answers (37.28). The browser
// would wait for the other side to close too, for minutes in WebKit, so
// close runs at once, and nothing that socket still brings counts.
export function giveUp(): void {
  lose?.();
}

// drop closes the socket as if the network failed, so close runs.
// Tests use it to check reconnecting.
export function drop(): void {
  socket?.close();
}
