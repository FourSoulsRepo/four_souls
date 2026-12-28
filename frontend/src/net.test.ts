import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Cancelled, connectFirst, disconnect, drop, giveUp, send, type Handlers } from './net';

// FakeSocket opens when its URL is in `listening`, hangs when it is in
// `hanging`, and fails otherwise.
const listening = new Set<string>();
const hanging = new Set<string>();
const sockets: FakeSocket[] = [];

class FakeSocket {
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  readonly OPEN = 1;
  readyState = 0;
  sent: string[] = [];
  constructor(readonly url: string) {
    sockets.push(this);
    if (!hanging.has(url)) {
      queueMicrotask(() => {
        if (listening.has(url)) {
          this.readyState = 1;
          this.onopen?.();
        } else {
          this.close();
        }
      });
    }
  }
  send(data: string) {
    if (this.readyState === 0) {
      throw new Error('InvalidStateError: still in CONNECTING state');
    }
    this.sent.push(data);
  }
  close() {
    if (this.readyState !== 3) {
      this.readyState = 3;
      queueMicrotask(() => this.onclose?.());
    }
  }
}

const tried = () => sockets.map((s) => s.url);
const handlers = () => ({ message: vi.fn<Handlers['message']>(), close: vi.fn<() => void>(), sent: vi.fn<Handlers['sent']>(), unreadable: vi.fn<() => void>() });
const wss = 'wss://games.example.com/ws';
const ws = 'ws://games.example.com:4774/ws';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('WebSocket', FakeSocket);
  listening.clear();
  hanging.clear();
  sockets.length = 0;
});

afterEach(() => {
  disconnect();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('connectFirst', () => {
  it('takes wss:// when it opens', async () => {
    listening.add(wss).add(ws);
    await expect(connectFirst([wss, ws], handlers())).resolves.toBe(wss);
    expect(tried()).toEqual([wss]);
  });

  it('falls back to ws:// when wss:// fails (8.18)', async () => {
    listening.add(ws);
    await expect(connectFirst([wss, ws], handlers())).resolves.toBe(ws);
    expect(tried()).toEqual([wss, ws]);
  });

  it('fails when none opens', async () => {
    await expect(connectFirst([wss, ws], handlers())).rejects.toThrow('Could not connect to the server.');
    expect(tried()).toEqual([wss, ws]);
  });

  it('gives up on a host that never answers and tries the next', async () => {
    hanging.add(wss);
    listening.add(ws);
    const done = connectFirst([wss, ws], handlers());
    await vi.advanceTimersByTimeAsync(5000);
    await expect(done).resolves.toBe(ws);
    expect(sockets[0]?.readyState).toBe(3);
  });

  it('disconnect ends a pending connect and tries no other URL (FR-02)', async () => {
    hanging.add(wss);
    listening.add(ws);
    const done = connectFirst([wss, ws], handlers());
    disconnect();
    await expect(done).rejects.toBeInstanceOf(Cancelled);
    expect(tried()).toEqual([wss]);
  });

  it('a newer connect ends the one before it', async () => {
    hanging.add(wss);
    listening.add(ws);
    const old = connectFirst([wss, ws], handlers());
    const next = connectFirst([ws], handlers());
    await expect(old).rejects.toBeInstanceOf(Cancelled);
    await expect(next).resolves.toBe(ws);
    expect(tried()).toEqual([wss, ws]);
  });
});

describe('an open connection', () => {
  const open = async () => {
    listening.add(ws);
    const on = handlers();
    await connectFirst([ws], on);
    const s = sockets.at(-1);
    if (!s) {
      throw new Error('no socket');
    }
    return { on, s };
  };

  it('says when the network closes it, not when the app does', async () => {
    const lost = await open();
    drop();
    await Promise.resolve();
    expect(lost.on.close).toHaveBeenCalledTimes(1);
    const left = await open();
    disconnect();
    await Promise.resolve();
    expect(left.on.close).not.toHaveBeenCalled();
  });

  it('a socket left behind says nothing more (FR-05)', async () => {
    const { on, s } = await open();
    disconnect();
    s.onmessage?.({ data: '{"type":"table"}' });
    expect(on.message).not.toHaveBeenCalled();
  });

  it('logs what it cannot read and asks once for a run of it (FR-10)', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { on, s } = await open();
    for (const data of ['{', 'null', '7', '{"id":1}']) {
      s.onmessage?.({ data });
    }
    expect(log).toHaveBeenCalledTimes(4);
    expect(on.unreadable).toHaveBeenCalledTimes(1);
    s.onmessage?.({ data: '{"type":"update"}' });
    expect(on.message).toHaveBeenCalledWith({ type: 'update' });
    s.onmessage?.({ data: '{' });
    expect(on.unreadable).toHaveBeenCalledTimes(2);
  });

  it('send writes only on an open socket (FR-08, 19.190)', async () => {
    send('ready', { ready: true });
    hanging.add(wss);
    connectFirst([wss], handlers()).catch(() => undefined);
    expect(() => send('presence', {})).not.toThrow();
    expect(sockets[0]?.sent).toEqual([]);
    const { s } = await open();
    const id = send('ready', { ready: true });
    expect(s.sent).toEqual([JSON.stringify({ type: 'ready', id, data: { ready: true } })]);
  });
});

describe('giveUp (37.28)', () => {
  it('ends the socket at once, before the other side closes', async () => {
    listening.add(ws);
    const on = handlers();
    await connectFirst([ws], on);
    giveUp();
    expect(on.close).toHaveBeenCalledTimes(1);
    expect(sockets[0]?.readyState).toBe(3);
    sockets[0]?.onmessage?.({ data: '{"type":"games","data":{}}' });
    await vi.advanceTimersByTimeAsync(100); // its own close comes
    expect(on.message).not.toHaveBeenCalled();
    expect(on.close).toHaveBeenCalledTimes(1);
  });

  it('does nothing without an open socket', async () => {
    hanging.add(ws);
    const on = handlers();
    const done = connectFirst([ws], on);
    giveUp();
    expect(sockets[0]?.readyState).toBe(0);
    disconnect();
    await expect(done).rejects.toThrow(Cancelled);
    giveUp();
    expect(on.close).not.toHaveBeenCalled();
  });

  it('sent hears only what went out', async () => {
    listening.add(ws);
    const on = handlers();
    await connectFirst([ws], on);
    send('resync', {});
    disconnect();
    send('resync', {});
    expect(on.sent.mock.calls).toEqual([['resync']]);
  });
});
