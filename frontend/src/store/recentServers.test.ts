// The Recent list alone; store.test.ts checks its late answers.
import { expect, it, vi } from 'vitest';
import type { RecentServer, Settings } from '../bridge';
import { createRecentServers, type RecentDeps } from './recentServers';
import type { AppState } from './state';

function start(recent: RecentServer[]) {
  let settings = { recent } as Settings;
  let recentStatus: AppState['recentStatus'] = {};
  const saves: RecentServer[][] = [];
  const ask = vi.fn<RecentDeps['ask']>();
  const servers = createRecentServers({
    get: () => ({
      settings,
      recentStatus,
      patchSettings: (change) => {
        const patch = typeof change === 'function' ? change(settings) : change;
        if (patch?.recent) {
          saves.push(patch.recent);
          settings = { ...settings, ...patch };
        }
        return Promise.resolve(true);
      },
    }),
    set: (patch) => {
      recentStatus = patch.recentStatus;
    },
    ask,
  });
  return { servers, ask, saves, status: () => recentStatus };
}

const a = { address: 'a:1', name: '' };
const b = { address: 'b:1', name: 'Bo' };

it('a joined server comes first, with its name (N-18)', async () => {
  const { servers, saves } = start([b]);
  await servers.joined('a:1', 'Basement');
  expect(saves).toEqual([[{ address: 'a:1', name: 'Basement' }, b]]);
});

it('a welcome names only a server on the list, and saves only news', async () => {
  const { servers, saves } = start([a, b]);
  await servers.named('c:1', 'New');
  await servers.named('b:1', 'Bo');
  expect(saves).toEqual([]);
  await servers.named('a:1', 'Basement');
  expect(saves).toEqual([[{ address: 'a:1', name: 'Basement' }, b]]);
});

it('forgets one', async () => {
  const { servers, saves } = start([a, b]);
  await servers.forget('a:1');
  expect(saves).toEqual([[b]]);
});

it('asks every server; one with no answer, or a bad address, is down (15.100)', async () => {
  const { servers, ask, status } = start([a, b, { address: 'not an address', name: '' }]);
  ask.mockImplementation((bases) => (bases[0]?.includes('a:1') ? Promise.resolve({ open: 2 }) : Promise.reject(new Error('no answer'))));
  await servers.check();
  expect(status()).toEqual({ 'a:1': { open: 2 }, 'b:1': 'down', 'not an address': 'down' });
  expect(ask).toHaveBeenCalledTimes(2);
});
