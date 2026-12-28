import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answerOf, answerTimeout, waitForAnswer } from './hello';

const error = (code: string, id?: number) => ({ type: 'error', id, data: { code, message: code } });

describe('answerOf', () => {
  it.each(['table', 'setup', 'update'])('%s is a seat', (type) => {
    expect(answerOf({ type }, 1)).toBe('seat');
  });

  it('a welcome is no answer yet: a kicked player gets one too (FR-01)', () => {
    expect(answerOf({ type: 'welcome', id: 1, data: { seat: 0 } }, 1)).toBeNull();
    expect(answerOf({ type: 'notice' }, 1)).toBeNull();
  });

  it('the game list means no seat (FR-06)', () => {
    expect(answerOf({ type: 'games' }, 1)).toBe('lobby');
  });

  // The codes are the server's: room.go attach, ws.go refuseConn, hub.go hello.
  it('says how the server refused', () => {
    expect(answerOf(error('not_seated'), 1)).toBe('kicked');
    expect(answerOf(error('server_full', 0), 1)).toBe('full');
    expect(answerOf(error('client_outdated', 1), 1)).toBe('refused');
    expect(answerOf(error('server_outdated', 1), 1)).toBe('refused');
    expect(answerOf(error('bad_name', 1), 1)).toBe('refused');
  });

  it('an error about another message is no answer', () => {
    expect(answerOf(error('paused', 2), 1)).toBeNull();
  });
});

describe('waitForAnswer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('ends with the first answer only', async () => {
    const w = waitForAnswer(1);
    expect(w.waiting()).toBe(true);
    expect(w.read({ type: 'welcome', data: { seat: 0 } })).toBeNull();
    expect(w.read(error('not_seated'))).toBe('kicked');
    expect(w.waiting()).toBe(false);
    expect(w.read({ type: 'update' })).toBeNull();
    w.close();
    await expect(w.result).resolves.toBe('kicked');
  });

  it('ends when the connection closes', async () => {
    const w = waitForAnswer(1);
    w.close();
    await expect(w.result).resolves.toBe('closed');
  });

  it('ends when the server says nothing', async () => {
    const w = waitForAnswer(1);
    await vi.advanceTimersByTimeAsync(answerTimeout);
    await expect(w.result).resolves.toBe('silent');
  });

  it('a seat with nothing to show yet is a seat (UC-28, 4d)', async () => {
    const w = waitForAnswer(1);
    w.read({ type: 'welcome', data: { seat: 1 } });
    await vi.advanceTimersByTimeAsync(answerTimeout);
    await expect(w.result).resolves.toBe('seat');
  });
});
