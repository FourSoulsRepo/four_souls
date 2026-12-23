import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Info, Start, StartTutorial } from '../../wailsjs/go/host/Host';
import { host } from '../../wailsjs/go/models';
import { startHosting, startTutorialServer } from '.';

vi.mock('../../wailsjs/go/host/Host', () => ({
  Info: vi.fn(),
  Start: vi.fn(),
  Stop: vi.fn(),
  StartTutorial: vi.fn(),
  StopTutorial: vi.fn(),
}));

// Go once sent no network's empty address list as null (19.248).
type Sent = Awaited<ReturnType<typeof Start>>;
// A plain object, cast: Wails' Info is a class, and a literal is not one.
const sent = (addresses: string[] | null | undefined, running = true, port = 4774): Sent =>
  ({ running, port, addresses }) as unknown as Sent;

describe('startHosting', () => {
  beforeEach(() => {
    vi.mocked(Start).mockReset();
    vi.mocked(Info).mockReset();
  });

  it('gives the addresses Go sends', async () => {
    vi.mocked(Start).mockResolvedValue(sent(['192.168.1.5']));
    await expect(startHosting()).resolves.toEqual({ port: 4774, addresses: ['192.168.1.5'] });
  });

  it('makes a null or missing address list empty', async () => {
    for (const addresses of [null, undefined]) {
      vi.mocked(Start).mockResolvedValue(sent(addresses));
      await expect(startHosting()).resolves.toEqual({ port: 4774, addresses: [] });
    }
  });

  it('makes it empty when a game is hosted already, too', async () => {
    vi.mocked(Start).mockRejectedValue(new Error('hosted'));
    vi.mocked(Info).mockResolvedValue(sent(null));
    await expect(startHosting()).resolves.toEqual({ port: 4774, addresses: [] });
  });

  it('fails when nothing is hosted', async () => {
    vi.mocked(Start).mockRejectedValue(new Error('port taken'));
    vi.mocked(Info).mockResolvedValue(sent([], false, 0));
    await expect(startHosting()).rejects.toThrow('port taken');
  });
});

describe('startTutorialServer', () => {
  it('gives the address Go sends', async () => {
    vi.mocked(StartTutorial).mockResolvedValue(host.TutorialInfo.createFrom({ running: true, address: '127.0.0.1:50123' }));
    await expect(startTutorialServer()).resolves.toBe('127.0.0.1:50123');
  });
});
