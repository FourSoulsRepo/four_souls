import { describe, expect, it } from 'vitest';
import { emptyLobby } from '../lobby';
import { seatOf } from './state';

describe('seatOf', () => {
  it('takes the seat from the table, or from the welcome after a restart', () => {
    const welcome = { protocol: 1, app: 'a', engine: 'e', token: 't', seat: 1 };
    const table = { game: 'g1', you: 0, seats: null, sets: null };
    expect(seatOf({ lobby: { ...emptyLobby, welcome, table } })).toBe(0);
    expect(seatOf({ lobby: { ...emptyLobby, welcome } })).toBe(1);
    expect(seatOf({ lobby: { ...emptyLobby, welcome: { ...welcome, seat: -1 } } })).toBe(0);
  });

  // The game seat wins over the table's: Random seats (UC-37 step 5)
  // and A B A B (ADR 040 item 3.4, lobby seat 1 plays as seat 2) move
  // it (19.254).
  it('takes the game seat over the table seat', () => {
    const welcome = { protocol: 1, app: 'a', engine: 'e', token: 't', seat: 1 };
    const table = { game: 'g1', you: 1, seats: null, sets: null };
    expect(seatOf({ lobby: { ...emptyLobby, welcome, table, seat: 2 } })).toBe(2);
    expect(seatOf({ lobby: { ...emptyLobby, welcome, seat: 0 } })).toBe(0);
  });
});
