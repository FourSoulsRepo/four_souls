import { describe, expect, it } from 'vitest';
import { endsGame, noticeText, retryDelay } from './reconnect';

describe('retryDelay (N-20)', () => {
  it('tries at once, then 1, 2, 4, 8 seconds, then every 10', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 20].map(retryDelay)).toEqual([0, 1000, 2000, 4000, 8000, 10000, 10000, 10000]);
  });
});

describe('notices (N-20)', () => {
  it('the engine notice keeps the game; a lost or idle one ends it', () => {
    expect(endsGame({ kind: 'engine_updated' })).toBe(false);
    expect(endsGame({ kind: 'game_lost' })).toBe(true);
    expect(endsGame({ kind: 'game_idle', reason: 'empty' })).toBe(true);
    expect(endsGame({ kind: 'game_ended' })).toBe(true);
    expect(endsGame({ kind: 'game_broken' })).toBe(true); // ADR 048, Decision 4
    expect(endsGame({ kind: 'game_gone' })).toBe(true); // FR-06
    expect(endsGame({ kind: 'kicked' })).toBe(true); // step 37, question 2
  });

  it('says what happened', () => {
    expect(noticeText({ kind: 'engine_updated' }).text).toContain('behave differently');
    expect(noticeText({ kind: 'game_lost' }).text).toContain('start a new one');
    expect(noticeText({ kind: 'game_idle', reason: 'long' }).text).toContain('24 hours');
    expect(noticeText({ kind: 'game_idle', reason: 'empty' }).text).toContain('Nobody played');
    expect(noticeText({ kind: 'game_idle', reason: 'lobby' }).text).toContain('did not start'); // GR-07
    expect(noticeText({ kind: 'game_ended' }).text).toContain('The host ended');
    expect(noticeText({ kind: 'game_broken' }).text).toContain('cannot go on');
    expect(noticeText({ kind: 'game_gone' }).text).toContain('no longer has this game');
    expect(noticeText({ kind: 'kicked' }).title).toBe('You were voted out of this game');
  });
});
