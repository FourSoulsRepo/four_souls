// The saved seat (N-08, 15.99): the seat of the last table joined, kept
// in the settings, so a restarted app can take it back.
import type { Rejoin, SeatInfo } from '../bridge';
import { httpBases } from '../protocol';
import type { AppState } from './state';

export interface SeatDeps {
  get: () => Pick<AppState, 'address' | 'lobby' | 'path' | 'settings' | 'tutorial' | 'patchSettings'>;
  set: (patch: Pick<AppState, 'rejoinable'>) => void;
  // ask asks a server whether a token still holds a seat.
  ask: (bases: string[], token: string) => Promise<SeatInfo>;
}

export interface SeatMemory {
  // keep saves the seat at the table joined now.
  keep: () => void;
  // forget drops the saved seat: its game ended, or the player left it
  // on purpose. A crash or a closed window keeps it. token drops that
  // seat only, not one saved meanwhile.
  forget: (token?: string) => void;
  // token is the saved seat's at address; '' when it is elsewhere.
  token: (address: string) => string;
  // game is the saved seat's game, or the last forgotten one's, for its
  // record download.
  game: () => string;
  // check asks the saved seat's server whether it is still on, and
  // offers it; a dead seat is forgotten, no answer keeps it for later.
  check: () => Promise<void>;
}

// noSeat is a forgotten saved seat.
const noSeat: Rejoin = { address: '', token: '', game: '', via: '' };

export function createSeatMemory({ get, set, ask }: SeatDeps): SeatMemory {
  let endedGame = '';
  const forget = (token?: string) => {
    set({ rejoinable: null });
    void get().patchSettings(({ rejoin }) => {
      if (!rejoin.token || (token !== undefined && rejoin.token !== token)) {
        return null;
      }
      endedGame = rejoin.game;
      return { rejoin: noSeat };
    });
  };
  return {
    keep: () => {
      const s = get();
      if (s.tutorial) {
        return; // its server stops when the player leaves (ADR 043)
      }
      const r = { address: s.address, token: s.lobby.welcome?.token ?? '', game: s.lobby.table?.game ?? '', via: s.path };
      if (r.token) {
        void s.patchSettings(({ rejoin: old }) =>
          r.address !== old.address || r.token !== old.token || r.game !== old.game || r.via !== old.via ? { rejoin: r } : null,
        );
      }
    },
    forget,
    token: (address) => {
      const { rejoin } = get().settings;
      return rejoin.address === address ? rejoin.token : '';
    },
    game: () => get().settings.rejoin.game || endedGame,
    check: async () => {
      const r = get().settings.rejoin;
      const bases = r.token ? httpBases(r.address) : null;
      if (!bases) {
        set({ rejoinable: null });
        return;
      }
      try {
        const seat = await ask(bases, r.token);
        if (get().settings.rejoin.token !== r.token) {
          return; // another seat was saved meanwhile
        }
        if (seat.live) {
          set({ rejoinable: { host: seat.host, via: r.via } });
        } else {
          forget(r.token);
        }
      } catch {
        set({ rejoinable: null });
      }
    },
  };
}
