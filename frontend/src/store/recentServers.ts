// The Recent list (N-18): the servers joined lately, kept in the
// settings, and whether each one is up (15.100).
import type { Settings } from '../bridge';
import { forgotten, remember, renamed, type ServerUp } from '../lobby';
import { httpBases } from '../protocol';
import type { AppState } from './state';

export interface RecentDeps {
  get: () => Pick<AppState, 'settings' | 'patchSettings' | 'recentStatus'>;
  set: (patch: Pick<AppState, 'recentStatus'>) => void;
  // ask asks a server how many games wait for players.
  ask: (bases: string[]) => Promise<ServerUp>;
}

export interface RecentServers {
  // joined puts the server first, with the name of its welcome.
  joined: (address: string, name: string) => Promise<void>;
  // named keeps the name of a server's welcome on its entry.
  named: (address: string, name: string) => Promise<void>;
  forget: (address: string) => Promise<void>;
  // check asks every server at once; each answer fills its row as it
  // comes.
  check: () => Promise<void>;
}

export function createRecentServers({ get, set, ask }: RecentDeps): RecentServers {
  // change changes the list; the same list saves nothing.
  const change = async (to: (recent: Settings['recent']) => Settings['recent']) => {
    await get().patchSettings((s) => {
      const recent = to(s.recent);
      return recent === s.recent ? null : { recent };
    });
  };
  // round counts the checks; a late answer of an older one is dropped.
  let round = 0;
  return {
    joined: (address, name) => change((recent) => renamed(remember(recent, address), address, name)),
    named: (address, name) => change((recent) => renamed(recent, address, name)),
    forget: (address) => change((recent) => forgotten(recent, address)),
    check: async () => {
      const mine = ++round;
      set({ recentStatus: {} });
      await Promise.all(
        get().settings.recent.map(async ({ address }) => {
          const bases = httpBases(address);
          let up: ServerUp = 'down';
          try {
            up = bases ? await ask(bases) : 'down';
          } catch {
            // no address answered: down
          }
          if (mine === round) {
            set({ recentStatus: { ...get().recentStatus, [address]: up } });
          }
        }),
      );
    },
  };
}
