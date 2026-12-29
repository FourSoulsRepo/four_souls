// The store and net.ts together, against a fake server on fake sockets:
// every connection attempt ends, and only one counts (step 37.2).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findGames, getCardSets, getVersions, saveRecord, saveSettings, startHosting, startTutorialServer, stopHosting, stopTutorialServer, type HostInfo } from './bridge';
import type { GameView, Update } from './protocol';
import { checkConnection, useApp } from './store';

vi.mock('./bridge', () => ({
  findGames: vi.fn(),
  getCardSets: vi.fn(),
  getVersions: vi.fn(),
  saveRecord: vi.fn(),
  saveSettings: vi.fn(),
  setFullscreen: vi.fn(),
  startHosting: vi.fn(),
  startTutorialServer: vi.fn(),
  stopHosting: vi.fn(),
  stopTutorialServer: vi.fn(),
}));

interface Message {
  type: string;
  id: number;
  data: { token?: string };
}
// onHello is the server; null never opens a connection.
type Server = (s: FakeSocket, hello: Message) => void;
let onHello: Server | null = null;
const sockets: FakeSocket[] = [];

class FakeSocket {
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  readonly OPEN = 1;
  readyState = 0;
  sent: Message[] = [];
  // state is what the server says to resync; null: a dead path, on which
  // nothing comes, not even the other side's close.
  state: unknown = update;
  delay = 5;
  constructor(readonly url: string) {
    sockets.push(this);
    if (onHello) {
      setTimeout(() => {
        if (this.readyState === 0) {
          this.readyState = 1;
          this.onopen?.();
        }
      }, 5);
    }
  }
  send(data: string) {
    const m = JSON.parse(data) as Message;
    this.sent.push(m);
    if (m.type === 'hello') {
      setTimeout(() => onHello?.(this, m), 5);
    } else if (m.type === 'resync' || m.type === 'list') {
      // As room.go and hub.go answer; list in a game is an error.
      setTimeout(() => {
        if (this.state !== null) {
          this.say(m.type === 'resync' ? 'update' : 'games', m.type === 'resync' ? this.state : { games: [] }, 0);
        }
      }, this.delay);
    }
  }
  say(type: string, data: unknown, id?: number) {
    this.onmessage?.({ data: JSON.stringify({ type, id, data }) });
  }
  close() {
    if (this.readyState !== 3) {
      this.readyState = 3;
      if (this.state !== null) {
        setTimeout(() => this.onclose?.(), 1);
      }
    }
  }
}

const app = () => useApp.getState();
const last = () => {
  const s = sockets.at(-1);
  if (!s) {
    throw new Error('no socket');
  }
  return s;
};
const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const view = { players: [], shop: null, monsters: null, deck_sizes: [1, 1, 1, 0], discards: [null, null, null, null], discard_sizes: [0, 0, 0, 0], stack: null, turn: { active: 0, number: 1, step: 4, loot_plays: 0, attacks: 0, purchases: 0 }, waiting: { kind: 1, player: 0 } } as unknown as GameView;
const update = { step: 1, events: null, view, allowed: null, seats: [{ seat: 0, name: 'Me', connected: true }], you: 0 } as unknown as Update;

// The servers follow pkg/server: hub.go hello, room.go attach.
const inGame: Server = (s, m) => {
  s.say('welcome', { token: 'tok', seat: 0, name: 'Srv' }, m.id);
  s.say('update', update);
};
const lobby: Server = (s, m) => {
  s.say('welcome', { token: m.data.token ?? 'new', seat: -1, name: 'Srv' }, m.id);
  s.say('games', { games: [] });
};
const refuse =
  (code: string): Server =>
  (s, m) => {
    s.say('error', { code, message: code }, m.id);
    s.close();
  };
// kicked refuses the voted-out seat after its welcome; without the
// token the player is in the lobby.
const kicked: Server = (s, m) => {
  if (m.data.token === 'tok') {
    s.say('welcome', { token: 'tok', seat: 0 }, m.id);
    s.say('error', { code: 'not_seated', message: 'No seat for this token.' });
    s.close();
  } else {
    lobby(s, m);
  }
};

const initial = app();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('WebSocket', FakeSocket);
  vi.resetAllMocks();
  vi.mocked(getVersions).mockResolvedValue({ app: '1', engine: '1' });
  vi.mocked(getCardSets).mockResolvedValue(['b2']);
  vi.mocked(saveSettings).mockImplementation((s) => Promise.resolve(s));
  vi.mocked(stopHosting).mockResolvedValue();
  vi.mocked(stopTutorialServer).mockResolvedValue();
  useApp.setState(initial, true);
  onHello = inGame;
  sockets.length = 0;
});

afterEach(async () => {
  await app().quit();
  await tick(20000);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('reconnecting', () => {
  // playThenDrop joins a game, then drops it; server answers from then on.
  const playThenDrop = async (server: Server | null) => {
    onHello = inGame;
    app().openPath('online');
    void app().joinServer('h:1', { recent: false });
    await tick(100);
    expect(app()).toMatchObject({ screen: 'game', connected: true });
    onHello = server;
    last().close();
    sockets.length = 0;
  };

  it('takes the seat back at once', async () => {
    await playThenDrop(inGame);
    await tick(100);
    expect(app()).toMatchObject({ screen: 'game', connected: true, reconnecting: false, error: '' });
    expect(sockets).toHaveLength(1);
    expect(last().sent[0]?.data.token).toBe('tok');
  });

  it('a kicked player sees why, then the game list, with no retries (FR-01)', async () => {
    await playThenDrop(kicked);
    await tick(60000);
    expect(app()).toMatchObject({ screen: 'join', connected: true, reconnecting: false, game: null, error: '', notice: { kind: 'kicked' } });
    // One hello with the seat, one without it.
    expect(sockets.map((s) => s.sent[0]?.data.token)).toEqual(['tok', undefined]);
  });

  // protocol.CheckVersion's code; trying again changes nothing.
  it('an outdated app stops and shows the reason (FR-01)', async () => {
    await playThenDrop(refuse('client_outdated'));
    await tick(60000);
    expect(sockets).toHaveLength(1);
    expect(app()).toMatchObject({ screen: 'game', connected: false, reconnecting: false });
    expect(app().error).not.toBe('');
  });

  // Waits of UC-07, 1c: 0, 1, 2, 4, 8, then every 10 s.
  it('a full server keeps the waits between attempts (FR-01)', async () => {
    await playThenDrop(refuse('server_full'));
    await tick(31000);
    expect(sockets.length).toBeLessThanOrEqual(7);
    expect(sockets.length).toBeGreaterThanOrEqual(5);
    expect(app()).toMatchObject({ reconnecting: true, lostLong: true, error: 'server_full' });
    onHello = inGame;
    await tick(10100);
    expect(app()).toMatchObject({ connected: true, reconnecting: false });
  });

  it('a server that closes before it answers keeps the waits too', async () => {
    await playThenDrop((s) => {
      s.close();
    });
    await tick(31000);
    expect(sockets.length).toBeLessThanOrEqual(7);
    expect(app()).toMatchObject({ screen: 'game', reconnecting: true });
  });

  it('a server that never answers hello is given up on', async () => {
    await playThenDrop(() => undefined);
    await tick(5100);
    expect(sockets[0]?.readyState).toBe(3);
    onHello = inGame;
    await tick(2000);
    expect(app()).toMatchObject({ connected: true, reconnecting: false });
  });

  it('a game that is gone says so and shows the game list (FR-06)', async () => {
    await playThenDrop(lobby);
    await tick(60000);
    expect(app()).toMatchObject({ screen: 'join', connected: true, game: null, notice: { kind: 'game_gone' } });
    expect(sockets).toHaveLength(1);
  });

  it('leaving during a stuck attempt: the next game reconnects (FR-02)', async () => {
    await playThenDrop(null);
    await tick(100);
    expect(app().reconnecting).toBe(true);
    await app().quit();
    await tick(20000);
    expect(app()).toMatchObject({ screen: 'menu', connected: false, reconnecting: false });
    await playThenDrop(inGame);
    await tick(100);
    expect(app()).toMatchObject({ screen: 'game', connected: true, reconnecting: false });
  });

  it('Reconnect after a refusal tries again', async () => {
    await playThenDrop(refuse('client_outdated'));
    await tick(1000);
    onHello = inGame;
    void app().reconnect();
    await tick(100);
    expect(app()).toMatchObject({ connected: true, reconnecting: false, error: '' });
  });

  it('a click while the socket connects throws nothing (FR-08)', async () => {
    await playThenDrop(null);
    await tick(100);
    expect(() => {
      app().setReady(true);
    }).not.toThrow();
  });

  it('an unreadable message in a game asks for the state again (FR-10)', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    onHello = inGame;
    void app().joinServer('h:1', { recent: false });
    await tick(100);
    last().onmessage?.({ data: '{' });
    expect(last().sent.at(-1)?.type).toBe('resync');
    log.mockRestore();
  });
});

// The waits are UC-07, 1g: 5 s for a move, 30 s of silence, 10 s for
// the question's answer.
describe('a connection that dies without a word (FR-07)', () => {
  const play = async () => {
    onHello = inGame;
    app().openPath('online');
    void app().joinServer('h:1', { recent: false });
    await tick(100);
    expect(app()).toMatchObject({ screen: 'game', connected: true });
    return last();
  };
  const types = (s: FakeSocket) => s.sent.map((m) => m.type);
  const pass = { kind: 1, player: 0 };

  it('a move with no answer: a question, then a new connection, and the move can be made again (19.86)', async () => {
    const s = await play();
    s.state = null;
    app().act(pass);
    await tick(4000);
    expect(types(s)).toEqual(['hello', 'intent']);
    await tick(2000);
    expect(types(s)).toEqual(['hello', 'intent', 'resync']);
    expect(app()).toMatchObject({ connected: true, sent: 1 });
    await tick(11000);
    expect(sockets).toHaveLength(2);
    expect(last().sent[0]?.data.token).toBe('tok');
    expect(app()).toMatchObject({ connected: true, reconnecting: false, sent: null });
    expect(types(last())).toEqual(['hello']); // the app never sends the move again itself
    // What the old connection still brings is not read.
    s.say('update', { ...update, step: 9 });
    await tick(100);
    expect(app().game?.step).toBe(1);
  });

  it('a player who waits: silence is enough', async () => {
    const s = await play();
    s.state = null;
    await tick(29000);
    expect(types(s)).toEqual(['hello']);
    await tick(13000);
    expect(sockets).toHaveLength(2);
    expect(app()).toMatchObject({ connected: true, reconnecting: false });
  });

  it('a quiet live server is asked every 30 s, and the table is not drawn again', async () => {
    const s = await play();
    const { game } = app();
    await tick(10 * 60_000);
    expect(sockets).toHaveLength(1);
    expect(types(s).filter((t) => t === 'resync').length).toBeLessThanOrEqual(20);
    expect(app().game).toBe(game);
    expect(app().behind).toBe(false);
  });

  it('news in the answer is shown', async () => {
    const s = await play();
    s.state = { ...update, seats: [{ seat: 0, name: 'Me', connected: false }] };
    await tick(32000);
    expect(app().game?.seats?.[0]?.connected).toBe(false);
  });

  it('a server that takes 9 s for every answer is never left', async () => {
    const s = await play();
    s.delay = 9000;
    for (let i = 0; i < 20; i++) {
      app().act(pass);
      await tick(17_000);
    }
    await tick(5 * 60_000);
    expect(sockets).toHaveLength(1);
    expect(app()).toMatchObject({ connected: true, reconnecting: false });
  });

  it('checkConnection asks at once', async () => {
    const s = await play();
    checkConnection();
    expect(types(s)).toEqual(['hello', 'resync']);
  });

  it('the crash screen gets its answer drawn also while a question waits', async () => {
    const s = await play();
    const { game } = app();
    s.state = null;
    checkConnection();
    app().redraw();
    // The server drops a resync while one waits: one answer for both.
    s.say('update', update);
    await tick(100);
    expect(app().game).not.toBe(game);
  });

  it('a question that meets the end of the game shows no error', async () => {
    const s = await play();
    s.state = null;
    checkConnection();
    s.say('error', { code: 'bad_message', message: 'not in a game' }, s.sent.at(-1)?.id);
    expect(app().error).toBe('');
    s.say('error', { code: 'bad_message', message: 'another' }, 999);
    expect(app().error).not.toBe('');
  });

  it('in the lobby it asks for the list; no answer ends in the lost message', async () => {
    onHello = lobby;
    app().openPath('online');
    void app().joinServer('h:1', { recent: false });
    await tick(100);
    const s = last();
    await tick(5 * 60_000);
    expect(new Set(types(s))).toEqual(new Set(['hello', 'list']));
    expect(app()).toMatchObject({ connected: true, error: '' });
    s.state = null;
    await tick(43_000);
    expect(sockets).toHaveLength(1);
    expect(app()).toMatchObject({ screen: 'join', connected: false });
    expect(app().error).not.toBe('');
  });
});

describe('leaving what is on its way (FR-05)', () => {
  it.each([3, 8])('Back %i ms into a join stays on the menu', async (ms) => {
    app().openPath('online');
    const done = app().joinServer('h:1', { token: 'tok' });
    await tick(ms);
    app().show('menu');
    await tick(20000);
    await done;
    expect(app()).toMatchObject({ screen: 'menu', connected: false, game: null, error: '' });
    expect(last().readyState).toBe(3);
  });

  it('only the newest join counts', async () => {
    onHello = null;
    const old = app().joinServer('old:1', { recent: false });
    await tick(10);
    onHello = lobby;
    await Promise.all([app().joinServer('new:1', { recent: false }), tick(20000)]);
    await old;
    expect(app()).toMatchObject({ connected: true, address: 'new:1' });
  });

  it('leaving while the host server starts stops it again', async () => {
    let ready: (i: HostInfo) => void = () => undefined;
    vi.mocked(startHosting).mockReturnValue(new Promise((r) => (ready = r)));
    const done = app().host({ seats: 2 });
    app().show('join');
    ready({ port: 9, addresses: [] });
    await tick(100);
    await done;
    expect(stopHosting).toHaveBeenCalledTimes(1);
    expect(app()).toMatchObject({ screen: 'join', hosting: null, connected: false });
    expect(sockets).toHaveLength(0);
  });

  it('hosting goes on to the table it creates', async () => {
    onHello = lobby;
    vi.mocked(startHosting).mockResolvedValue({ port: 9, addresses: [] });
    await Promise.all([app().host({ seats: 2 }), tick(100)]);
    expect(last().sent.map((m) => m.type)).toEqual(['hello', 'create']);
    expect(stopHosting).not.toHaveBeenCalled();
    expect(app().hosting).not.toBeNull();
  });
});

describe('joining', () => {
  // A restarted app offers a seat that was voted out while it was closed.
  it('a rejoin to a kicked seat shows why and the game list', async () => {
    onHello = kicked;
    const rejoin = { address: 'h:1', token: 'tok', game: 'g1', via: 'online' as const };
    useApp.setState({ settings: { ...app().settings, rejoin } });
    await Promise.all([app().rejoin(), tick(100)]);
    expect(app()).toMatchObject({ screen: 'join', connected: true, notice: { kind: 'kicked' }, error: '' });
    expect(app().settings.rejoin.token).toBe('');
  });

  it('a refused hello stays on the screen with its reason', async () => {
    onHello = refuse('client_outdated');
    app().openPath('online');
    await Promise.all([app().joinServer('h:1'), tick(100)]);
    expect(app()).toMatchObject({ screen: 'join', connected: false });
    expect(app().error).not.toBe('');
    expect(app().settings.recent).toEqual([]);
  });

  it('a joined server goes to Recent with its name (N-18)', async () => {
    onHello = lobby;
    await Promise.all([app().joinServer('h:1'), tick(100)]);
    expect(app().settings.recent).toEqual([{ address: 'h:1', name: 'Srv' }]);
  });
});

describe('the record of a finished game (RP-05)', () => {
  // An app that came back after a restart has no table message: the game
  // is the saved seat's, also once the end forgot that seat.
  it('comes from the server joined, with the seat that just ended', async () => {
    vi.mocked(saveRecord).mockResolvedValue('/r.fsrec');
    const rejoin = { address: '10.0.0.2:1', token: 'tok', game: 'g1', via: 'lan' as const };
    useApp.setState({ settings: { ...app().settings, rejoin } });
    await Promise.all([app().joinServer('10.0.0.2:1', { recent: false }), tick(100)]);
    last().say('update', { ...update, step: 2, view: { ...view, over: true } });
    await tick(100);
    expect(app().settings.rejoin.token).toBe('');
    expect(await app().saveRecord()).toBe('/r.fsrec');
    expect(saveRecord).toHaveBeenCalledWith('http://10.0.0.2:1/record?game=g1&token=tok');
  });

  it('says why it was not saved', async () => {
    vi.mocked(saveRecord).mockRejectedValue(new Error('disk full'));
    await Promise.all([app().joinServer('10.0.0.2:1', { recent: false }), tick(100)]);
    expect(await app().saveRecord()).toBe('');
    expect(app().error).toBe('disk full');
  });
});

describe('the LAN search (N-13)', () => {
  it('runs once at a time and lists what it found', async () => {
    const found = [{ address: 'a:1', protocol: 7, app: '1', games: [] }];
    vi.mocked(findGames).mockImplementation(() => new Promise((r) => setTimeout(r, 50, found)));
    const both = [app().findLanGames(), app().findLanGames()];
    expect(app().lan.searching).toBe(true);
    await tick(50);
    await Promise.all(both);
    expect(findGames).toHaveBeenCalledTimes(1);
    expect(app().lan).toEqual({ searching: false, found, error: '' });
  });

  it('shows why it failed', async () => {
    vi.mocked(findGames).mockRejectedValue('no network');
    await app().findLanGames();
    expect(app().lan).toEqual({ searching: false, found: [], error: 'no network' });
  });
});

describe('the tutorial', () => {
  it('a double click starts it once (FR-09)', async () => {
    onHello = lobby;
    vi.mocked(startTutorialServer).mockResolvedValue('127.0.0.1:9');
    const both = [app().startTutorial('controls'), app().startTutorial('controls')];
    await tick(100);
    await Promise.all(both);
    expect(startTutorialServer).toHaveBeenCalledTimes(1);
    expect(sockets.flatMap((s) => s.sent.map((m) => m.type))).toEqual(['hello', 'create']);
  });

  it('Back while it starts stays on the menu and stops its server', async () => {
    let ready: (address: string) => void = () => undefined;
    vi.mocked(startTutorialServer).mockReturnValue(new Promise((r) => (ready = r)));
    const done = app().startTutorial('controls');
    app().show('menu');
    ready('127.0.0.1:9');
    await tick(100);
    await done;
    expect(app()).toMatchObject({ screen: 'menu', tutorial: '', guide: null });
    expect(stopTutorialServer).toHaveBeenCalledTimes(1);
    expect(sockets).toHaveLength(0);
  });
});
