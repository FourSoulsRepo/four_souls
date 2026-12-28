// The bridge's own logic, against mocked Wails calls (FR-95): what it
// reads from Go's values, and that each call reaches the right one.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as about from '../../wailsjs/go/about/About';
import * as assets from '../../wailsjs/go/assets/Assets';
import * as hostGo from '../../wailsjs/go/host/Host';
import * as joinGo from '../../wailsjs/go/join/Join';
import * as prefs from '../../wailsjs/go/prefs/Prefs';
import * as probe from '../../wailsjs/go/probe/Probe';
import * as recordsGo from '../../wailsjs/go/records/Records';
import * as setup from '../../wailsjs/go/setup/Setup';
import * as updater from '../../wailsjs/go/updater/Updater';
import * as runtime from '../../wailsjs/runtime/runtime';
import { noHostSetup } from '../hostSetup';
import * as bridge from '.';

vi.mock('../../wailsjs/go/about/About');
vi.mock('../../wailsjs/go/assets/Assets');
vi.mock('../../wailsjs/go/host/Host');
vi.mock('../../wailsjs/go/join/Join');
vi.mock('../../wailsjs/go/prefs/Prefs');
vi.mock('../../wailsjs/go/probe/Probe');
vi.mock('../../wailsjs/go/records/Records');
vi.mock('../../wailsjs/go/setup/Setup');
vi.mock('../../wailsjs/go/updater/Updater');
vi.mock('../../wailsjs/runtime/runtime');

// answers makes a mocked Go call answer with plain JSON, as Wails gives
// it: the generated types are classes, and a literal is not one.
const answers = (call: unknown, value: unknown) => {
  vi.mocked(call as () => Promise<unknown>).mockResolvedValue(value);
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe('settings', () => {
  const stored: bridge.Settings = {
    nickname: 'Ann',
    recent: [{ address: 'a:1', name: 'Basement' }],
    animation: 'fast',
    fullscreen: true,
    mat: 'basement',
    dice: 'tear',
    no_end_turn_ask: true,
    rejoin: { address: 'a:1', token: 't', game: 'g', via: 'lan' },
    host: { ...noHostSetup, seats: 3 },
    lan_address: '10.0.0.2',
    language: 'ru',
    volume: 40,
    scale: 125,
    tutorial_offered: true,
  };

  it('come and go with every field', async () => {
    answers(prefs.Settings, stored);
    expect(await bridge.getSettings()).toEqual(stored);
    vi.mocked(prefs.SaveSettings).mockImplementation((s) => Promise.resolve(s));
    expect(await bridge.saveSettings(stored)).toEqual(stored);
    expect(vi.mocked(prefs.SaveSettings).mock.lastCall?.[0]).toMatchObject(stored);
  });

  // A nil Go slice comes as null; a choice this app does not know falls
  // back to its first one.
  it.each([
    { from: { recent: null }, to: { recent: [] } },
    { from: { animation: 'slow' }, to: { animation: 'slow' } },
    { from: { animation: 'off' }, to: { animation: 'off' } },
    { from: { animation: 'warp' }, to: { animation: 'normal' } },
    { from: { rejoin: { ...stored.rejoin, via: 'online' } }, to: { rejoin: { ...stored.rejoin, via: 'online' } } },
    { from: { rejoin: { ...stored.rejoin, via: 'mail' } }, to: { rejoin: { ...stored.rejoin, via: '' } } },
  ])('$from read as $to', async ({ from, to }) => {
    answers(prefs.Settings, { ...stored, ...from });
    expect(await bridge.getSettings()).toEqual({ ...stored, ...to });
  });
});

describe('an update check', () => {
  // ADR 029: a reason the app does not know still stops the install.
  it.each([
    { reason: '', canInstall: true, want: { reason: '', canInstall: true } },
    { reason: '', canInstall: false, want: { reason: '', canInstall: false } },
    { reason: 'not_newer', canInstall: false, want: { reason: 'not_newer', canInstall: false } },
    { reason: 'no_archive', canInstall: false, want: { reason: 'no_archive', canInstall: false } },
    { reason: 'not_version', canInstall: false, want: { reason: 'not_version', canInstall: false } },
    { reason: 'not_writable', canInstall: false, want: { reason: 'not_writable', canInstall: false } },
    { reason: 'on_the_moon', canInstall: true, want: { reason: 'other', canInstall: false } },
  ])('"$reason", $canInstall', async ({ reason, canInstall, want }) => {
    answers(updater.Check, { current: '1', latest: 'v2', notes: 'n', url: 'u', releases: 'r', asset: 'a', newer: true, canInstall, reason });
    expect(await bridge.checkUpdate()).toEqual({ current: '1', latest: 'v2', notes: 'n', ...want });
  });

  it('hears how far the download is, until it stops listening', () => {
    const stop = vi.fn();
    vi.mocked(runtime.EventsOn).mockReturnValue(stop);
    const heard = vi.fn();
    expect(bridge.onUpdateProgress(heard)).toBe(stop);
    const [event, tell] = vi.mocked(runtime.EventsOn).mock.lastCall ?? [];
    expect(event).toBe('update:progress');
    tell?.({ done: 1, total: 2, more: 3 });
    expect(heard).toHaveBeenCalledWith({ done: 1, total: 2 });
  });
});

describe('a link', () => {
  it.each([
    ['https://github.com/x', true],
    ['http://github.com/x', false],
    ['HTTPS://github.com/x', false],
    ['file:///etc/passwd', false],
    ['mailto:a@example.com', false],
    ['', false],
  ])('"%s" opens: %s', (url, opens) => {
    bridge.openExternal(url);
    expect(vi.mocked(runtime.BrowserOpenURL).mock.calls).toEqual(opens ? [[url]] : []);
  });
});

describe('records', () => {
  const entry = { path: '/r', name: 'r', started: 1, players: [{ seat: 0, name: 'Ann' }], finished: true, winners: [0], steps: 9, challenge: '' };

  it.each([
    ['', ''],
    ['newer', 'newer'],
    ['unreadable', 'unreadable'],
    ['cursed', 'unreadable'],
  ])('why "%s" is "%s"', async (why, want) => {
    answers(recordsGo.List, [{ ...entry, why }]);
    expect(await bridge.listRecords()).toEqual([{ ...entry, why: want }]);
  });

  it('names the teams only when there are some', async () => {
    answers(recordsGo.List, [{ ...entry, why: '', teams: [0, 1] }]);
    expect(await bridge.listRecords()).toEqual([{ ...entry, why: '', teams: [0, 1] }]);
  });
});

describe('servers', () => {
  // Go leaves out empty fields.
  it('a LAN game without its marks is open and not started', async () => {
    const game = { id: 'g', host: 'Bo', seats: 2, taken: 1 };
    answers(joinGo.FindGames, [{ address: 'a:1', protocol: 7, app: '1', games: [game, { ...game, locked: true, started: true }] }]);
    expect(await bridge.findGames()).toEqual([
      { address: 'a:1', protocol: 7, app: '1', games: [{ ...game, locked: false, started: false }, { ...game, locked: true, started: true }] },
    ]);
  });

  it.each([
    [{ live: false }, { live: false, game: '', host: '', started: false }],
    [{ live: true, game: 'g', host: 'Bo', started: true }, { live: true, game: 'g', host: 'Bo', started: true }],
  ])('a seat %o', async (sent, want) => {
    answers(joinGo.CheckSeat, sent);
    expect(await bridge.checkSeat(['http://a:1'], 'tok')).toEqual(want);
    expect(joinGo.CheckSeat).toHaveBeenCalledWith(['http://a:1'], 'tok');
  });
});

describe('the window', () => {
  it('goes in and out of full screen', () => {
    bridge.setFullscreen(true);
    expect(runtime.WindowFullscreen).toHaveBeenCalledOnce();
    expect(runtime.WindowUnfullscreen).not.toHaveBeenCalled();
    bridge.setFullscreen(false);
    expect(runtime.WindowUnfullscreen).toHaveBeenCalledOnce();
  });

  it('listens for the close question', () => {
    const heard = vi.fn();
    bridge.onCloseAsk(heard);
    expect(runtime.EventsOn).toHaveBeenCalledWith('app:close-ask', heard);
  });

  it('logs an error to the console and to Go', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    bridge.logError('bad');
    expect(log).toHaveBeenCalledWith('bad');
    expect(runtime.LogError).toHaveBeenCalledWith('bad');
    log.mockRestore();
  });
});

// The calls that only pass on: each to its own Go function, with its
// arguments, and its answer back.
describe('a plain call reaches its Go function', () => {
  const answer = { some: 'answer' };
  const calls: [name: string, call: () => unknown, go: unknown, args?: unknown[]][] = [
    ['getCardSets', () => bridge.getCardSets(), setup.CardSets],
    ['deckRatiosBlocked', () => bridge.deckRatiosBlocked(['b2'], 3), setup.DeckRatios, [['b2'], 3]],
    ['getCards', () => bridge.getCards(), assets.Cards],
    ['getDice', () => bridge.getDice(), assets.Dice],
    ['getBacks', () => bridge.getBacks(), assets.Backs],
    ['getIcons', () => bridge.getIcons(), assets.Icons],
    ['getFonts', () => bridge.getFonts(), assets.Fonts],
    ['getSounds', () => bridge.getSounds(), assets.Sounds],
    ['getMats', () => bridge.getMats(), assets.Mats],
    ['stopHosting', () => bridge.stopHosting(), hostGo.Stop],
    ['othersPlaying', () => bridge.othersPlaying(), hostGo.OthersPlaying],
    ['stopTutorialServer', () => bridge.stopTutorialServer(), hostGo.StopTutorial],
    ['saveRecord', () => bridge.saveRecord('http://a'), recordsGo.SaveRecord, ['http://a']],
    ['openRecord', () => bridge.openRecord('/r'), recordsGo.Open, ['/r']],
    ['closeRecord', () => bridge.closeRecord(7), recordsGo.Close, [7]],
    ['deleteRecord', () => bridge.deleteRecord('/r'), recordsGo.Delete, ['/r']],
    ['exportRecord', () => bridge.exportRecord('/r'), recordsGo.Export, ['/r']],
    ['pickRecordFile', () => bridge.pickRecordFile(), recordsGo.PickFile],
    ['downloadUpdate', () => bridge.downloadUpdate(), updater.Download],
    ['cancelUpdate', () => bridge.cancelUpdate(), updater.Cancel],
    ['installUpdate', () => bridge.installUpdate(), updater.ApplyAndQuit],
    ['probeVariant', () => bridge.probeVariant(), probe.Variant],
  ];
  it.each(calls)('%s', async (_, call, go, args = []) => {
    answers(go, answer);
    expect(await call()).toBe(answer);
    expect(vi.mocked(go as () => unknown).mock.calls).toEqual([args]);
  });

  // These copy the fields they know.
  const step = { index: 1, n: 2, events: null, view: {} };
  const copies: [name: string, call: () => unknown, go: unknown, sent: unknown, want: unknown][] = [
    ['getVersions', () => bridge.getVersions(), about.Versions, { app: '1', engine: '2', more: 3 }, { app: '1', engine: '2' }],
    ['getNotice', () => bridge.getNotice(), about.Notice, [{ parts: [{ text: 'a', url: 'u' }] }], [[{ text: 'a', url: 'u' }]]],
    ['getChallenges', () => bridge.getChallenges(), setup.Challenges, [{ id: 'krampus', difficulties: ['hard'] }], [{ id: 'krampus', difficulties: ['hard'] }]],
    ['recordStep', () => bridge.recordStep(1), recordsGo.Step, step, step],
    ['serverStatus', () => bridge.serverStatus(['http://a']), joinGo.ServerStatus, { open: 2, more: 3 }, { open: 2 }],
  ];
  it.each(copies)('%s', async (_, call, go, sent, want) => {
    answers(go, sent);
    expect(await call()).toEqual(want);
  });
});
