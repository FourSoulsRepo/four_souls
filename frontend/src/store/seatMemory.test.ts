// The saved seat alone; store.test.ts checks it inside the store.
import { expect, it, vi } from 'vitest';
import type { Rejoin, SeatInfo, Settings } from '../bridge';
import { emptyLobby } from '../lobby';
import type { Table, Welcome } from '../protocol';
import { createSeatMemory, type SeatDeps } from './seatMemory';
import type { AppState } from './state';

const none: Rejoin = { address: '', token: '', game: '', via: '' };
const mine: Rejoin = { address: '10.0.0.2:1', token: 'tok', game: 'g1', via: 'lan' };

function start(rejoin: Rejoin, more: Partial<AppState> = {}) {
  let settings = { rejoin } as Settings;
  const saves: Rejoin[] = [];
  const offers: AppState['rejoinable'][] = [];
  const ask = vi.fn<SeatDeps['ask']>();
  const memory = createSeatMemory({
    get: () => ({
      address: mine.address,
      path: 'lan',
      tutorial: '',
      lobby: { ...emptyLobby, welcome: { token: 'tok' } as Welcome, table: { game: 'g1' } as Table },
      settings,
      patchSettings: (change) => {
        const patch = typeof change === 'function' ? change(settings) : change;
        if (patch?.rejoin) {
          saves.push(patch.rejoin);
          settings = { ...settings, ...patch };
        }
        return Promise.resolve(true);
      },
      ...more,
    }),
    set: ({ rejoinable }) => offers.push(rejoinable),
    ask,
  });
  return { memory, saves, offers, ask };
}

it('keeps the seat at the table, once', () => {
  const { memory, saves } = start(none);
  memory.keep();
  memory.keep();
  expect(saves).toEqual([mine]);
});

// ADR 043: the tutorial's server stops when the player leaves it.
it('keeps no tutorial seat, and none without a token', () => {
  const tutorial = start(none, { tutorial: 'controls' });
  tutorial.memory.keep();
  const nobody = start(none, { lobby: emptyLobby });
  nobody.memory.keep();
  expect([...tutorial.saves, ...nobody.saves]).toEqual([]);
});

it('gives its token to its own server only', () => {
  const { memory } = start(mine);
  expect(memory.token(mine.address)).toBe('tok');
  expect(memory.token('10.0.0.3:1')).toBe('');
});

// RP-05: the finished game's record is still there to download.
it('remembers the game of the seat it forgot', () => {
  const { memory, saves, offers } = start(mine);
  expect(memory.game()).toBe('g1');
  memory.forget();
  expect(saves).toEqual([none]);
  expect(offers).toEqual([null]);
  expect(memory.game()).toBe('g1');
  memory.forget();
  expect(saves).toHaveLength(1);
  expect(memory.game()).toBe('g1');
});

it('forgets only the seat it is told to', () => {
  const { memory, saves } = start(mine);
  memory.forget('other');
  expect(saves).toEqual([]);
  memory.forget('tok');
  expect(saves).toEqual([none]);
});

it.each<{ about: string; answer: Partial<SeatInfo> | Error; offer: AppState['rejoinable']; saves: Rejoin[] }>([
  { about: 'a live seat is offered', answer: { live: true, host: 'Bo' }, offer: { host: 'Bo', via: 'lan' }, saves: [] },
  { about: 'a dead one is forgotten', answer: { live: false }, offer: null, saves: [none] },
  { about: 'no answer keeps it for later', answer: new Error('no answer'), offer: null, saves: [] },
])('$about (15.99)', async ({ answer, offer, saves }) => {
  const s = start(mine);
  s.ask.mockImplementation(() => (answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer as SeatInfo)));
  await s.memory.check();
  expect(s.ask).toHaveBeenCalledWith(['http://10.0.0.2:1'], 'tok');
  expect(s.offers).toEqual([offer]);
  expect(s.saves).toEqual(saves);
});

it('an answer about a seat replaced meanwhile changes nothing', async () => {
  const s = start({ ...mine, token: 'old' });
  s.ask.mockImplementation(() => {
    s.memory.keep(); // the player sat down elsewhere
    return Promise.resolve({ live: false } as SeatInfo);
  });
  await s.memory.check();
  expect(s.saves).toEqual([mine]);
  expect(s.offers).toEqual([]);
});
