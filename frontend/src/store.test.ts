import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkSeat, closeRecord, getBacks, getCards, getDice, getFonts, getIcons, getMats, getSettings, getSounds, quitApp, recordStep, saveSettings, serverStatus, startTutorialServer, stopHosting, stopTutorialServer, type RecordStep, type RecordSummary } from './bridge';
import { language, setCardLanguages, setLanguage } from './i18n';
import { disconnect, send } from './net';
import { noHostSetup } from './hostSetup';
import type { Envelope, GameView, Update } from './protocol';
import { messageOf, seatOf, useApp } from './store';

vi.mock('./bridge', () => ({
  checkSeat: vi.fn(),
  closeRecord: vi.fn(),
  getBacks: vi.fn(),
  getCards: vi.fn(),
  getDice: vi.fn(),
  getFonts: vi.fn(),
  getIcons: vi.fn(),
  getMats: vi.fn(),
  getSettings: vi.fn(),
  getSounds: vi.fn(),
  quitApp: vi.fn(),
  recordStep: vi.fn(),
  saveSettings: vi.fn(),
  serverStatus: vi.fn(),
  startTutorialServer: vi.fn(),
  stopHosting: vi.fn(),
  stopTutorialServer: vi.fn(),
}));
vi.mock('./net', () => ({ disconnect: vi.fn(), drop: vi.fn(), send: vi.fn() }));

const initial = useApp.getState();
// settle lets every save and step on its way finish.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  useApp.setState(initial, true);
  vi.resetAllMocks();
  vi.mocked(closeRecord).mockResolvedValue();
});

describe('screens', () => {
  it('starts on the splash', () => {
    expect(useApp.getState().screen).toBe('splash');
  });

  it('show switches the screen and clears the error', () => {
    useApp.setState({ error: 'old' });
    useApp.getState().show('settings');
    expect(useApp.getState()).toMatchObject({ screen: 'settings', error: '' });
  });
});

describe('settings', () => {
  it('loads what Go has', async () => {
    vi.mocked(getSettings).mockResolvedValue({ nickname: 'Ann', recent: [], animation: 'normal', fullscreen: false, mat: 'basement', dice: 'tear', no_end_turn_ask: false, rejoin: { address: '', token: '', game: '', via: '' as const }, host: noHostSetup, lan_address: '', language: '', volume: 100, scale: 100, tutorial_offered: false });
    await useApp.getState().loadSettings();
    expect(useApp.getState().settings.nickname).toBe('Ann');
  });

  it('keeps the defaults when loading fails', async () => {
    vi.mocked(getSettings).mockRejectedValue('no bindings');
    await useApp.getState().loadSettings();
    expect(useApp.getState().settings.nickname).toBe('');
  });

  it('keeps what Go stored, not what was typed', async () => {
    vi.mocked(saveSettings).mockResolvedValue({ nickname: 'Ann', recent: [], animation: 'normal', fullscreen: false, mat: 'basement', dice: 'tear', no_end_turn_ask: false, rejoin: { address: '', token: '', game: '', via: '' as const }, host: noHostSetup, lan_address: '', language: '', volume: 100, scale: 100, tutorial_offered: false });
    expect(await useApp.getState().patchSettings({ nickname: '  Ann  ' })).toBe(true);
    expect(useApp.getState().settings.nickname).toBe('Ann');
  });

  it('names and pictures the cards in the saved language at once (16.5, 16.6)', async () => {
    const images = { en: '/cardimg/en/b2/isaac.webp', ru: '/cardimg/ru/b2/isaac.webp' };
    const isaac = { ref: 'isaac', set: 'b2', type: 'Character Card', name: 'Isaac', names: { en: 'Isaac', ru: 'Исаак' }, effects: [], footnotes: [], stats: [], rewards: [], image: images.en, images };
    useApp.setState({ cards: new Map([['isaac', isaac]]) });
    setCardLanguages(['en', 'ru']);
    vi.mocked(saveSettings).mockImplementation((s) => Promise.resolve(s));
    expect(await useApp.getState().patchSettings({ language: 'ru' })).toBe(true);
    expect(useApp.getState().cards.get('isaac')).toMatchObject({ name: 'Исаак', image: images.ru });
    expect(await useApp.getState().patchSettings({ language: 'en' })).toBe(true);
    expect(useApp.getState().cards.get('isaac')).toMatchObject({ name: 'Isaac', image: images.en });
  });

  // A new map draws every card on the table (37.19).
  it('keeps the card map when a save leaves the language', async () => {
    const cards = new Map([['isaac', { ref: 'isaac', set: 'b2', type: 'Character Card', name: 'Isaac', effects: [], footnotes: [], stats: [], rewards: [], image: '' }]]);
    useApp.setState({ cards });
    vi.mocked(saveSettings).mockImplementation((s) => Promise.resolve(s));
    expect(await useApp.getState().patchSettings({ volume: 40 })).toBe(true);
    expect(useApp.getState().settings.volume).toBe(40);
    expect(useApp.getState().cards).toBe(cards);
    expect(await useApp.getState().patchSettings({ language: 'ru' })).toBe(true);
    expect(useApp.getState().cards).not.toBe(cards);
    expect(await useApp.getState().patchSettings({ language: 'en' })).toBe(true);
  });

  // A language with card names only (16.10): listed once the cards load,
  // and a setting saved before that names the cards in it then.
  it('lists a card-only language and names the cards in it', async () => {
    setCardLanguages([]);
    setLanguage('xx');
    const isaac = { ref: 'isaac', set: 'b2', type: 'Character Card', name: 'Isaac', names: { en: 'Isaac', xx: 'Xisaac' }, effects: [], footnotes: [], stats: [], rewards: [], image: '' };
    vi.mocked(getCards).mockResolvedValue([isaac]);
    vi.mocked(getDice).mockResolvedValue([]);
    vi.mocked(getMats).mockResolvedValue([]);
    vi.mocked(getBacks).mockResolvedValue([]);
    vi.mocked(getIcons).mockResolvedValue({ coin: '', sword: '', banner: '', sky: [] });
    vi.mocked(getFonts).mockResolvedValue({ title: '', body: '', cyrillic: '' });
    vi.mocked(getSounds).mockResolvedValue({
      attackHit: [],
      effectCast: [],
      effectImpact: [],
      diceRoll: [],
      lootDraw: [],
      playerDied: [],
      treasureGain: [],
      soulGain: [],
      attackHit2: [],
      attackHit3: [],
      lootLand: [],
      lootDrawOther: [],
      dragBed: [],
      dragAir: [],
      turnStart: [],
      cardPlayOther: [],
      endTurnCue: [],
      timerTick: [],
      timerLast: [],
      choiceDeal: [],
      choicePick: [],
      cardGrab: [],
      aimCancel: [],
      playRefused: [],
      historyHover: [],
      choiceUnpick: [],
      choiceConfirm: [],
    });
    expect(useApp.getState().languages).not.toContain('xx');
    await useApp.getState().loadCards();
    expect(useApp.getState().languages).toContain('xx');
    expect(language()).toBe('xx');
    expect(useApp.getState().cards.get('isaac')?.name).toBe('Xisaac');
    setLanguage('en');
  });

  it('shows the Go error and keeps the old settings', async () => {
    useApp.setState({ settings: { nickname: 'Ann', recent: [], animation: 'normal', fullscreen: false, mat: 'basement', dice: 'tear', no_end_turn_ask: false, rejoin: { address: '', token: '', game: '', via: '' as const }, host: noHostSetup, lan_address: '', language: '', volume: 100, scale: 100, tutorial_offered: false } });
    vi.mocked(saveSettings).mockRejectedValue('nickname must be 1–20 characters');
    expect(await useApp.getState().patchSettings({ nickname: ' ' })).toBe(false);
    expect(useApp.getState()).toMatchObject({
      settings: { nickname: 'Ann' },
      error: 'nickname must be 1–20 characters',
    });
  });
});

// The app saves settings by itself too: the seat of the table joined, the
// server's name in Recent. Here each save takes 20 ms.
describe('settings saves that overlap', () => {
  const settings = { ...initial.settings, nickname: 'Ann', recent: [{ address: 'a', name: '' }] };
  const seat = { address: 'a', token: 't0k3n', game: 'g1', via: 'lan' };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(saveSettings).mockImplementation((s) => new Promise((resolve) => setTimeout(resolve, 20, s)));
    useApp.setState({ settings, address: 'a', path: 'lan' });
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const welcome = (name: string): Envelope => ({ type: 'welcome', data: { protocol: 5, app: '0.1.0', engine: '0.1.0', token: 't0k3n', seat: 0, name } });
  const table: Envelope = { type: 'table', data: { game: 'g1', you: 0, seats: [], sets: [] } };

  it('the seat and the server name are both kept (FR-13)', async () => {
    useApp.getState().receive(welcome('Basement'));
    useApp.getState().receive(table);
    await vi.advanceTimersByTimeAsync(100);
    const both = { rejoin: seat, recent: [{ address: 'a', name: 'Basement' }] };
    expect(useApp.getState().settings).toMatchObject(both);
    // The file holds what the last save wrote.
    expect(vi.mocked(saveSettings).mock.lastCall?.[0]).toMatchObject(both);
  });

  it('a dead seat is forgotten, not the one saved meanwhile', async () => {
    useApp.setState({ settings: { ...settings, rejoin: { ...seat, token: 'old', via: 'lan' } } });
    vi.mocked(checkSeat).mockResolvedValue({ live: false, game: '', host: '', started: false });
    useApp.getState().receive(welcome(''));
    useApp.getState().receive(table);
    await useApp.getState().checkRejoin();
    await vi.advanceTimersByTimeAsync(100);
    expect(useApp.getState().settings.rejoin).toEqual(seat);
  });

  it('a save in the background keeps the error on screen (FR-14)', async () => {
    useApp.getState().receive(welcome('Basement'));
    useApp.setState({ error: 'Update the app.' });
    await vi.advanceTimersByTimeAsync(100);
    expect(useApp.getState().settings.recent).toEqual([{ address: 'a', name: 'Basement' }]);
    expect(useApp.getState().error).toBe('Update the app.');
  });

  it("a form's own save clears it", async () => {
    useApp.setState({ error: 'nickname must be 1–20 characters' });
    const saved = useApp.getState().saveNickname('Bo');
    await vi.advanceTimersByTimeAsync(100);
    expect(await saved).toBe(true);
    expect(useApp.getState()).toMatchObject({ error: '', settings: { nickname: 'Bo' } });
  });
});

describe('messageOf', () => {
  it('reads strings, errors and anything else', () => {
    expect(messageOf('bad')).toBe('bad');
    expect(messageOf(new Error('worse'))).toBe('worse');
    expect(messageOf(42)).toBe('something went wrong');
  });
});

describe('seatOf', () => {
  it('takes the seat from the table, or from the welcome after a restart', () => {
    const welcome = { protocol: 1, app: 'a', engine: 'e', token: 't', seat: 1 };
    const table = { game: 'g1', you: 0, seats: null, sets: null };
    expect(seatOf({ lobby: { ...initial.lobby, welcome, table } })).toBe(0);
    expect(seatOf({ lobby: { ...initial.lobby, welcome } })).toBe(1);
    expect(seatOf({ lobby: { ...initial.lobby, welcome: { ...welcome, seat: -1 } } })).toBe(0);
  });

  // The game seat wins over the table's: Random seats (UC-37 step 5)
  // and A B A B (ADR 040 item 3.4, lobby seat 1 plays as seat 2) move
  // it (19.254).
  it('takes the game seat over the table seat', () => {
    const welcome = { protocol: 1, app: 'a', engine: 'e', token: 't', seat: 1 };
    const table = { game: 'g1', you: 1, seats: null, sets: null };
    expect(seatOf({ lobby: { ...initial.lobby, welcome, table, seat: 2 } })).toBe(2);
    expect(seatOf({ lobby: { ...initial.lobby, welcome, seat: 0 } })).toBe(0);
  });
});

describe('recent servers (N-18)', () => {
  const settings = { nickname: 'Ann', recent: [{ address: 'a', name: '' }, { address: 'b', name: '' }], animation: 'normal' as const, fullscreen: false, mat: 'basement', dice: 'tear', no_end_turn_ask: false, rejoin: { address: '', token: '', game: '', via: '' as const }, host: noHostSetup, lan_address: '', language: '', volume: 100, scale: 100, tutorial_offered: false };

  beforeEach(() => {
    vi.mocked(saveSettings).mockImplementation((s) => Promise.resolve(s));
    useApp.setState({ settings, address: 'b' });
  });

  it('a welcome names the server in Recent', async () => {
    useApp.getState().receive({ type: 'welcome', data: { protocol: 5, app: '0.1.0', engine: '0.1.0', token: 't', seat: -1, name: 'Basement' } });
    await vi.waitFor(() => {
      expect(useApp.getState().settings.recent).toEqual([{ address: 'a', name: '' }, { address: 'b', name: 'Basement' }]);
    });
  });

  it('a welcome without a change saves nothing', async () => {
    useApp.getState().receive({ type: 'welcome', data: { protocol: 5, app: '0.1.0', engine: '0.1.0', token: 't', seat: -1 } });
    await settle();
    expect(saveSettings).not.toHaveBeenCalled();
  });

  it('forgetServer drops the address', async () => {
    await useApp.getState().forgetServer('a');
    expect(useApp.getState().settings.recent).toEqual([{ address: 'b', name: '' }]);
  });
});

describe('server notices (N-20)', () => {
  it('a lost game goes back to the game list and shows the notice', () => {
    useApp.setState({ screen: 'game', connected: true });
    useApp.getState().receive({ type: 'notice', data: { kind: 'game_lost', game: 'g1' } });
    expect(useApp.getState()).toMatchObject({ screen: 'join', game: null, notice: { kind: 'game_lost' } });
    useApp.getState().endNotice();
    expect(useApp.getState().notice).toBeNull();
  });

  it('a newer engine keeps the game on screen', () => {
    useApp.setState({ screen: 'game', connected: true });
    useApp.getState().receive({ type: 'notice', data: { kind: 'engine_updated' } });
    expect(useApp.getState()).toMatchObject({ screen: 'game', notice: { kind: 'engine_updated' } });
  });

  it('restarting is remembered for the badge', () => {
    useApp.getState().receive({ type: 'restarting', data: {} });
    expect(useApp.getState().restarting).toBe(true);
  });

  it('a welcome forgets the intent sent on the old connection (19.86)', () => {
    useApp.setState({ screen: 'game', sent: 7 });
    useApp.getState().receive({ type: 'welcome', data: { protocol: 5, app: '0.1.0', engine: '0.1.0', token: 't', seat: 0 } });
    expect(useApp.getState().sent).toBeNull();
  });
});

// A dedicated server keeps the connection between games, and each game
// counts its steps from 0: a step a left game acted at must not hold
// the next game's buttons (19.227).
describe('a left game forgets its steps (19.227)', () => {
  const ended: Envelope[] = [
    { type: 'table', data: { game: 'g2', you: 1, seats: [], sets: [] } },
    { type: 'saved', data: { save: 's1' } },
    { type: 'notice', data: { kind: 'game_ended', game: 'g1' } },
  ];
  for (const env of ended) {
    it(`after ${env.type}`, () => {
      useApp.setState({ screen: 'game', connected: true, sent: 1, aimed: { step: 1, target: { object: 5, player: 0 } } });
      useApp.getState().receive(env);
      expect(useApp.getState()).toMatchObject({ sent: null, aimed: null });
    });
  }

  it('after Leave', async () => {
    useApp.setState({ screen: 'game', connected: true, sent: 1, aimed: { step: 1, target: { object: 5, player: 0 } } });
    await useApp.getState().leaveTable();
    expect(useApp.getState()).toMatchObject({ sent: null, aimed: null });
  });
});

describe('bots (ADR 033)', () => {
  it('seats, changes and takes away a bot with the bot message', () => {
    useApp.getState().seatBot(2, 'hard');
    expect(send).toHaveBeenCalledWith('bot', { seat: 2, level: 'hard' });
    useApp.getState().seatBot(2, '');
    expect(send).toHaveBeenCalledWith('bot', { seat: 2, level: '' });
  });
});

describe('teams (ADR 040)', () => {
  it('swaps two lobby seats with the swap message', () => {
    useApp.getState().swapSeats(1, 3);
    expect(send).toHaveBeenCalledWith('swap', { a: 1, b: 3 });
  });
});

describe('LAN Join (19.149)', () => {
  const game = { id: 'g1', host: 'Ann', seats: 2, taken: 1, sets: ['b2'], started: false, locked: true };

  it('sends the join with the row password when the games come, and stays on the LAN screen', () => {
    useApp.setState({ screen: 'join', path: 'lan', connected: true, autoJoin: { game: 'g1', password: 'pw', sent: false } });
    useApp.getState().receive({ type: 'games', data: { games: [game] } });
    expect(send).toHaveBeenCalledWith('join', { game: 'g1', password: 'pw' });
    expect(useApp.getState().autoJoin).toMatchObject({ sent: true });
    useApp.getState().receive({ type: 'table', data: { game: 'g1', you: 1, seats: [], sets: ['b2'] } });
    expect(useApp.getState()).toMatchObject({ screen: 'table', autoJoin: null });
  });

  it('a refused join leaves the server and keeps the error for the LAN screen', () => {
    useApp.setState({ screen: 'join', path: 'lan', connected: true, autoJoin: { game: 'g1', password: 'no', sent: true } });
    useApp.getState().receive({ type: 'error', data: { code: 'password_wrong', message: 'Wrong password.' } });
    expect(disconnect).toHaveBeenCalled();
    expect(useApp.getState()).toMatchObject({ screen: 'join', connected: false, autoJoin: null });
    expect(useApp.getState().error).not.toBe('');
  });

  it('without a LAN Join the games only list, and an error keeps the connection', () => {
    useApp.setState({ screen: 'join', connected: true });
    useApp.getState().receive({ type: 'games', data: { games: [{ ...game, locked: false }] } });
    useApp.getState().receive({ type: 'error', data: { code: 'full', message: 'Full.' } });
    expect(send).not.toHaveBeenCalled();
    expect(disconnect).not.toHaveBeenCalled();
    expect(useApp.getState().connected).toBe(true);
  });
});

describe('the saved seat (15.99)', () => {
  const rejoin = { address: '192.168.1.5', token: 't0k3n', game: 'g1', via: 'lan' as const };
  const settings = { nickname: 'Ann', recent: [], animation: 'normal' as const, fullscreen: false, mat: '', dice: 'tear', no_end_turn_ask: false, rejoin, host: noHostSetup, lan_address: '', language: '', volume: 100, scale: 100, tutorial_offered: false };
  const none = { address: '', token: '', game: '', via: '' };

  beforeEach(() => {
    vi.mocked(saveSettings).mockImplementation((s) => Promise.resolve(s));
    useApp.setState({ settings });
  });

  it('a live seat is offered with its path; the server is asked by its http address', async () => {
    vi.mocked(checkSeat).mockResolvedValue({ live: true, game: 'g1', host: 'Bo', started: true });
    await useApp.getState().checkRejoin();
    expect(checkSeat).toHaveBeenCalledWith(['http://192.168.1.5:4774'], 't0k3n');
    expect(useApp.getState().rejoinable).toEqual({ host: 'Bo', via: 'lan' });
  });

  it('a dead seat is forgotten', async () => {
    vi.mocked(checkSeat).mockResolvedValue({ live: false, game: '', host: '', started: false });
    await useApp.getState().checkRejoin();
    expect(useApp.getState().rejoinable).toBeNull();
    await vi.waitFor(() => {
      expect(useApp.getState().settings.rejoin).toEqual(none);
    });
  });

  it('no answer keeps the seat for later, without a button', async () => {
    vi.mocked(checkSeat).mockRejectedValue(new Error('server: no answer'));
    useApp.setState({ rejoinable: { host: 'Bo', via: 'lan' } });
    await useApp.getState().checkRejoin();
    await settle();
    expect(useApp.getState().rejoinable).toBeNull();
    expect(saveSettings).not.toHaveBeenCalled();
  });

  it('nothing saved: nothing to ask', async () => {
    useApp.setState({ settings: { ...settings, rejoin: { ...none, via: '' as const } } });
    await useApp.getState().checkRejoin();
    expect(checkSeat).not.toHaveBeenCalled();
  });
});

describe('Recent servers (15.100)', () => {
  const recent = [
    { address: 'games.example.com', name: 'Up' },
    { address: '192.168.1.9', name: '' },
  ];
  const settings = { nickname: 'Ann', recent, animation: 'normal' as const, fullscreen: false, mat: '', dice: 'tear', no_end_turn_ask: false, rejoin: { address: '', token: '', game: '', via: '' as const }, host: noHostSetup, lan_address: '', language: '', volume: 100, scale: 100, tutorial_offered: false };

  beforeEach(() => {
    useApp.setState({ settings });
  });

  it('each row gets its answer: open games, or down', async () => {
    vi.mocked(serverStatus).mockImplementation((bases) =>
      bases[0]?.startsWith('https://games.example.com') ? Promise.resolve({ open: 2 }) : Promise.reject(new Error('server: no answer')),
    );
    await useApp.getState().checkRecent();
    expect(serverStatus).toHaveBeenCalledWith(['http://192.168.1.9:4774']);
    expect(useApp.getState().recentStatus).toEqual({ 'games.example.com': { open: 2 }, '192.168.1.9': 'down' });
  });

  it('rows show at once; a slow answer fills its row alone', async () => {
    let answer: (s: { open: number }) => void = () => undefined;
    vi.mocked(serverStatus).mockImplementation((bases) =>
      bases[0]?.startsWith('https://') ? new Promise((resolve) => (answer = resolve)) : Promise.resolve({ open: 0 }),
    );
    useApp.setState({ recentStatus: { '192.168.1.9': 'down' } });
    const done = useApp.getState().checkRecent();
    expect(useApp.getState().recentStatus).toEqual({});
    await vi.waitFor(() => {
      expect(useApp.getState().recentStatus).toEqual({ '192.168.1.9': { open: 0 } });
    });
    answer({ open: 1 });
    await done;
    expect(useApp.getState().recentStatus['games.example.com']).toEqual({ open: 1 });
  });

  it('a late answer of an older check is dropped', async () => {
    let first: (s: { open: number }) => void = () => undefined;
    vi.mocked(serverStatus).mockImplementationOnce(() => new Promise((resolve) => (first = resolve)));
    vi.mocked(serverStatus).mockResolvedValue({ open: 3 });
    const old = useApp.getState().checkRecent();
    await useApp.getState().checkRecent();
    first({ open: 9 });
    await old;
    expect(useApp.getState().recentStatus['games.example.com']).toEqual({ open: 3 });
  });
});

describe('rollback (ADR 020)', () => {
  const view = (turn: number): GameView => ({
    players: [],
    shop: null,
    monsters: null,
    deck_sizes: [1, 1, 1, 0],
    discards: [null, null, null, null],
    discard_sizes: [0, 0, 0, 0],
    stack: null,
    turn: { active: 0, number: turn, step: 4, loot_plays: 0, attacks: 0, purchases: 0 },
    waiting: { kind: 1, player: 0 },
  });
  const update = (u: Partial<Update> & { step: number }): Envelope => ({
    type: 'update',
    data: { events: null, view: view(1), allowed: null, seats: [{ seat: 1, name: 'Bo', connected: true }], rollback_mode: 'god', rollback_from: 1, ...u },
  });

  it('jumps to the restored table, greys the undone rows and adds a row', async () => {
    const { receive } = useApp.getState();
    receive(update({ step: 0 }));
    receive(update({ step: 2, events: [{ kind: 'attack_declared', player: 1 }] }));
    receive(update({ step: 3, events: [{ kind: 'purchase_declared', player: 1 }], view: view(2) }));
    await vi.waitFor(() => {
      expect(useApp.getState().game?.step).toBe(3);
    });
    // Each row keeps the first step of its update.
    expect(useApp.getState().history.map((e) => e.step)).toEqual([1, 3]);
    expect(useApp.getState().jumped).toBe(false);
    receive(update({ step: 4, rollback: { seat: 1, to: 3, undid: 1 } }));
    await vi.waitFor(() => {
      expect(useApp.getState().game?.step).toBe(4);
    });
    const s = useApp.getState();
    expect(s.jumped).toBe(true);
    expect(s.history.map((e) => [e.text, e.undone ?? false])).toEqual([
      ['Bo declares an attack', false],
      ['Bo declares a purchase', true],
      ['Bo rolls back 1 step', false],
    ]);
    // The undone move is forgotten; the rollback's own has no name (17.7).
    expect(s.moves).toEqual([
      { from: 0, to: 0 },
      { from: 1, to: 2, text: 'Bo declares an attack' },
      { from: 4, to: 4 },
    ]);
    // The next update animates again; its rows start after the rollback.
    receive(update({ step: 5, events: [{ kind: 'attack_declared', player: 1 }] }));
    await vi.waitFor(() => {
      expect(useApp.getState().game?.step).toBe(5);
    });
    expect(useApp.getState().jumped).toBe(false);
    expect(useApp.getState().history.at(-1)?.step).toBe(5);
  });

  it('a Soft vote keeps the step; its end adds a row and the game goes on', async () => {
    const { receive } = useApp.getState();
    const soft = (u: Partial<Update> & { step: number }) => update({ rollback_mode: 'soft', rollback_last: { step: 1, seat: 1 }, ...u });
    useApp.setState({ lobby: { ...useApp.getState().lobby, table: { game: 'g', you: 0, seats: [], sets: [] } } });
    receive(soft({ step: 0 }));
    receive(soft({ step: 1, events: [{ kind: 'attack_declared', player: 1 }] }));
    await vi.waitFor(() => {
      expect(useApp.getState().game?.step).toBe(1);
    });
    // Opening the vote sends the rollback but leaves sent: the step stays.
    useApp.getState().rollBack(1);
    expect(send).toHaveBeenCalledWith('rollback', { step: 1 });
    expect(useApp.getState().sent).toBeNull();
    useApp.getState().rollBack(1, true);
    expect(send).toHaveBeenCalledWith('rollback', { step: 1, ask: true });
    const vote = { step: 1, seat: 0, author: 1, undo: 1, voters: [0], votes: [{ seat: 0, yes: true }], need: 1 };
    receive(soft({ step: 1, rollback_vote: vote }));
    await vi.waitFor(() => {
      expect(useApp.getState().game?.rollback_vote).toEqual(vote);
    });
    receive(soft({ step: 1, rollback_end: { step: 1, seat: 0, why: 'cancelled' } }));
    await vi.waitFor(() => {
      expect(useApp.getState().game?.rollback_vote).toBeUndefined();
    });
    const s = useApp.getState();
    expect(s.history.map((e) => e.text)).toEqual(['Bo declares an attack', 'You cancelled the rollback vote']);
    expect(s.history[0]?.undone).toBeUndefined();
    expect(s.jumped).toBe(false);
  });
});

describe('replay (10.2, ADR 031)', () => {
  const view = (turn: number): GameView => ({
    players: [],
    shop: null,
    monsters: null,
    deck_sizes: [1, 1, 1, 0],
    discards: [null, null, null, null],
    discard_sizes: [0, 0, 0, 0],
    stack: null,
    turn: { active: 0, number: turn, step: 4, loot_plays: 0, attacks: 0, purchases: 0 },
    waiting: { kind: 1, player: 0 },
  });
  // Six steps, two turns; every odd step has an event.
  const steps: RecordStep[] = Array.from({ length: 6 }, (_, i) => ({
    index: i,
    n: i + 1,
    events: i % 2 === 1 ? [{ kind: 'attack_declared', player: 0 }] : [],
    view: view(1 + Math.floor(i / 3)),
  }));
  const summary: RecordSummary = {
    handle: 3,
    path: '/r/g.fsrec',
    game: 'g',
    server: '',
    started: 0,
    seats: [
      { seat: 0, name: 'Ann' },
      { seat: 1, name: 'Bo' },
    ],
    sets: ['b2'],
    challenge: '',
    difficulty: '',
    cards: [],
    steps: 6,
    turns: [
      { number: 1, active: 0, step: 0 },
      { number: 2, active: 1, step: 3 },
    ],
  };

  beforeEach(() => {
    vi.mocked(recordStep).mockImplementation((i) => {
      const s = steps.at(i);
      return s ? Promise.resolve(s) : Promise.reject(new Error('no such step'));
    });
    // No effects: the steps show as soon as they come.
    useApp.setState({ settings: { ...useApp.getState().settings, animation: 'off' } });
  });

  it('Watch shows the first step at once; nobody at the table is "you"', async () => {
    await useApp.getState().watch(summary);
    const s = useApp.getState();
    expect(s).toMatchObject({ screen: 'game', jumped: true, replay: { at: 0, speed: 1, playing: false } });
    expect(s.game).toMatchObject({ step: 1, allowed: null, seats: [{ seat: 0, name: 'Ann', connected: true }, { seat: 1, name: 'Bo', connected: true }] });
    expect(s.game?.deadline).toBeUndefined();
  });

  it('a step forward plays as live; back shows at once and drops its rows', async () => {
    await useApp.getState().watch(summary);
    await useApp.getState().replayTo(1);
    await vi.waitFor(() => {
      expect(useApp.getState().game?.step).toBe(2);
    });
    expect(useApp.getState().jumped).toBe(false);
    expect(useApp.getState().history.map((e) => e.text)).toEqual(['Ann declares an attack']);
    await useApp.getState().replayTo(0);
    expect(useApp.getState()).toMatchObject({ jumped: true, history: [], replay: { at: 0 } });
    expect(useApp.getState().game?.step).toBe(1);
  });

  it('a jump to a turn shows its first step at once', async () => {
    await useApp.getState().watch(summary);
    await useApp.getState().replayTo(3);
    expect(useApp.getState()).toMatchObject({ jumped: true, replay: { at: 3 } });
    expect(useApp.getState().game?.view.turn.number).toBe(2);
  });

  it('autoplay waits after each step, by the speed, and stops at the end', async () => {
    vi.useFakeTimers();
    try {
      await useApp.getState().watch(summary);
      useApp.getState().replaySpeed(2);
      useApp.getState().replayPlay(true);
      await vi.advanceTimersByTimeAsync(0);
      expect(useApp.getState().game?.step).toBe(2);
      // Step 2 had an event: 0.8 s at 1×, 0.4 s at 2×.
      await vi.advanceTimersByTimeAsync(399);
      expect(useApp.getState().game?.step).toBe(2);
      await vi.advanceTimersByTimeAsync(1);
      expect(useApp.getState().game?.step).toBe(3);
      // Step 3 had none: 0.2 s at 1×, 0.1 s at 2×.
      await vi.advanceTimersByTimeAsync(100);
      expect(useApp.getState().game?.step).toBe(4);
      // Pause holds the step.
      useApp.getState().replayPlay(false);
      await vi.advanceTimersByTimeAsync(2000);
      expect(useApp.getState().game?.step).toBe(4);
      useApp.getState().replayPlay(true);
      await vi.advanceTimersByTimeAsync(2000);
      expect(useApp.getState().game?.step).toBe(6);
      expect(useApp.getState().replay).toMatchObject({ at: 5, playing: false });
    } finally {
      vi.useRealTimers();
    }
  });

  it('hiding the bar never pauses the autoplay; Watch shows it again (10.7)', async () => {
    vi.useFakeTimers();
    try {
      await useApp.getState().watch(summary);
      expect(useApp.getState().replay?.bar).toBe(true);
      useApp.getState().replayPlay(true);
      useApp.getState().replayBar(false);
      expect(useApp.getState().replay).toMatchObject({ bar: false, playing: true });
      await vi.advanceTimersByTimeAsync(2000);
      expect(useApp.getState().replay).toMatchObject({ bar: false, at: 5 });
      useApp.getState().replayBar(true);
      expect(useApp.getState().replay?.bar).toBe(true);
      useApp.getState().replayBar(false);
      await useApp.getState().watch(summary);
      expect(useApp.getState().replay?.bar).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('turns the table to a seat at once; autoplay goes on; Watch starts at seat 0 (4.10)', async () => {
    vi.useFakeTimers();
    try {
      await useApp.getState().watch(summary);
      expect(useApp.getState().replay?.seat).toBe(0);
      await useApp.getState().replaySeat(1);
      expect(useApp.getState()).toMatchObject({ jumped: true, replay: { seat: 1, at: 0, playing: false } });
      expect(useApp.getState().game?.step).toBe(1);
      useApp.getState().replayPlay(true);
      await vi.advanceTimersByTimeAsync(0);
      expect(useApp.getState().game?.step).toBe(2);
      await useApp.getState().replaySeat(0);
      expect(useApp.getState().replay).toMatchObject({ seat: 0, playing: true });
      expect(useApp.getState().game?.step).toBe(2);
      await vi.advanceTimersByTimeAsync(4000);
      expect(useApp.getState().replay).toMatchObject({ at: 5, playing: false });
      expect(useApp.getState().game?.step).toBe(6);
      await useApp.getState().replaySeat(1);
      await useApp.getState().watch(summary);
      expect(useApp.getState().replay?.seat).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  // answers makes each step wait until the test gives its answer.
  const answers = () => {
    const asked: { index: number; give: () => void; fail: () => void }[] = [];
    vi.mocked(recordStep).mockImplementation(
      (index) =>
        new Promise((resolve, reject) => {
          asked.push({
            index,
            give: () => {
              const step = steps.at(index);
              if (step) {
                resolve(step);
              }
            },
            fail: () => {
              reject(new Error('unreadable'));
            },
          });
        }),
    );
    return asked;
  };

  it('Pause while a step loads leaves the bar and the table on one step (FR-15)', async () => {
    await useApp.getState().watch(summary);
    const asked = answers();
    useApp.getState().replayPlay(true);
    await settle();
    expect(useApp.getState().replay?.at).toBe(0);
    useApp.getState().replayPlay(false);
    asked[0]?.give();
    await settle();
    expect(useApp.getState()).toMatchObject({ replay: { at: 0, playing: false }, game: { step: 1 } });
  });

  it('quick steps are asked for one at a time and end on the last one (FR-16)', async () => {
    await useApp.getState().watch(summary);
    const asked = answers();
    void useApp.getState().replayStep(1);
    void useApp.getState().replayStep(1);
    await settle();
    expect(asked.map((a) => a.index)).toEqual([1]);
    asked[0]?.give();
    await settle();
    expect(useApp.getState().replay?.at).toBe(1);
    expect(asked.map((a) => a.index)).toEqual([1, 2]);
    asked[1]?.give();
    await settle();
    expect(useApp.getState()).toMatchObject({ jumped: false, replay: { at: 2 }, game: { step: 3 } });
  });

  it('a jump drops the moves still on their way', async () => {
    await useApp.getState().watch(summary);
    const asked = answers();
    void useApp.getState().replayTo(4);
    await settle();
    void useApp.getState().replayTo(2);
    void useApp.getState().replayTo(5);
    asked[0]?.give();
    await settle();
    expect(asked.map((a) => a.index)).toEqual([4, 5]);
    asked[1]?.give();
    await settle();
    expect(useApp.getState()).toMatchObject({ replay: { at: 5 }, game: { step: 6 } });
  });

  it('a step that fails stops the autoplay, and Play tries it again (FR-17)', async () => {
    await useApp.getState().watch(summary);
    const asked = answers();
    useApp.getState().replayPlay(true);
    await settle();
    asked[0]?.fail();
    await settle();
    expect(useApp.getState()).toMatchObject({ error: 'unreadable', replay: { at: 0, playing: false }, game: { step: 1 } });
    useApp.getState().replayPlay(true);
    await settle();
    asked[1]?.give();
    await settle();
    expect(useApp.getState()).toMatchObject({ error: '', replay: { at: 1, playing: true }, game: { step: 2 } });
    useApp.getState().replayPlay(false);
  });

  it('leaving goes back to the records list', async () => {
    await useApp.getState().watch(summary);
    useApp.getState().leaveReplay();
    expect(useApp.getState()).toMatchObject({ screen: 'records', replay: null, game: null });
    // Go lets this opening of the record go (GR-61).
    expect(closeRecord).toHaveBeenCalledExactlyOnceWith(3);
  });

  it('hides and shows hands on the step shown; hands show first (10.3)', async () => {
    const withHand = (s: RecordStep): RecordStep => ({
      ...s,
      view: { ...s.view, players: [{ id: 0, hand_size: 1, hand: [{ id: 7, card: 'a_penny' }] } as unknown as GameView['players'][number]] },
    });
    vi.mocked(recordStep).mockImplementation((i) => {
      const s = steps.at(i);
      return s ? Promise.resolve(withHand(s)) : Promise.reject(new Error('no such step'));
    });
    await useApp.getState().watch(summary);
    expect(useApp.getState().replay?.hands).toBe(true);
    expect(useApp.getState().game?.view.players[0]?.hand).toHaveLength(1);
    await useApp.getState().replayTo(2);
    await useApp.getState().replayHands(false);
    expect(useApp.getState()).toMatchObject({ jumped: true, replay: { at: 2, hands: false, playing: false } });
    expect(useApp.getState().game?.view.players[0]).toMatchObject({ hand: undefined, hand_size: 1 });
    // The next step keeps them hidden.
    await useApp.getState().replayTo(3);
    expect(useApp.getState().game?.view.players[0]?.hand).toBeUndefined();
    await useApp.getState().replayHands(true);
    expect(useApp.getState().game?.view.players[0]?.hand).toHaveLength(1);
    // A new replay shows them again.
    await useApp.getState().replayHands(false);
    await useApp.getState().watch(summary);
    expect(useApp.getState().replay?.hands).toBe(true);
  });

  it("draws a card the app lacks from the record's text, only while it plays (RP-10)", async () => {
    useApp.setState({ cards: new Map() });
    await useApp.getState().watch({ ...summary, cards: [{ ref: 'zz_future', name: 'Future Card', type: 'Loot Card', effects: ['Gain 9¢.'] }] });
    expect(useApp.getState().cards.get('zz_future')).toMatchObject({ name: 'Future Card', effects: ['Gain 9¢.'], image: '' });
    useApp.getState().leaveReplay();
    expect(useApp.getState().cards.has('zz_future')).toBe(false);
  });
});

// Closing the app while friends play the hosted game asks first (owner
// answer 13, 35.15): Go keeps the window and asks; the player answers.
describe('close question', () => {
  it('stays open: nothing stops, nothing quits', () => {
    useApp.getState().askClose();
    expect(useApp.getState().closeAsk).toBe(true);
    useApp.getState().stayOpen();
    expect(useApp.getState().closeAsk).toBe(false);
    expect(stopHosting).not.toHaveBeenCalled();
    expect(quitApp).not.toHaveBeenCalled();
  });

  it('closes anyway: stops hosting first, then quits', async () => {
    const order: string[] = [];
    vi.mocked(stopHosting).mockImplementation(() => {
      order.push('stop');
      return Promise.resolve();
    });
    vi.mocked(quitApp).mockImplementation(() => {
      order.push('quit');
    });
    useApp.getState().askClose();
    await useApp.getState().closeAnyway();
    expect(order).toEqual(['stop', 'quit']);
    expect(useApp.getState().closeAsk).toBe(false);
  });

  it('quits even when stopping fails', async () => {
    vi.mocked(stopHosting).mockRejectedValue(new Error('stuck'));
    useApp.getState().askClose();
    await useApp.getState().closeAnyway();
    expect(quitApp).toHaveBeenCalledOnce();
  });
});

// The guide over the table (ADR 043, Decision 5): an action step ends
// when the update on screen shows its result, and only then (30.3).
describe('tutorial guide', () => {
  const view = (turn: number): GameView => ({
    players: [],
    shop: null,
    monsters: null,
    deck_sizes: [1, 1, 1, 0],
    discards: [null, null, null, null],
    discard_sizes: [0, 0, 0, 0],
    stack: null,
    turn: { active: 0, number: turn, step: 4, loot_plays: 0, attacks: 0, purchases: 0 },
    waiting: { kind: 1, player: 0 },
  });
  const game = (step: number, turn: number): Update => ({ step, events: null, view: view(turn), allowed: [{ player: 0, kind: 1 }], seats: null });

  it('moves on from an action step on the right state only', async () => {
    const { testGuide } = await import('./tutorial/testGuide');
    useApp.setState({ game: game(1, 1) });
    useApp.getState().startGuide(testGuide);
    expect(useApp.getState().guide?.index).toBe(0);
    // A text step: a new turn does not move it; Next does.
    useApp.setState({ game: game(2, 2) });
    expect(useApp.getState().guide?.index).toBe(0);
    useApp.setState({ game: game(3, 1) });
    useApp.getState().guideNext();
    expect(useApp.getState().guide?.index).toBe(1);
    // The End turn step: Next does nothing, another update in turn 1
    // neither; turn 2 on screen ends it.
    useApp.getState().guideNext();
    useApp.setState({ game: game(4, 1) });
    expect(useApp.getState().guide?.index).toBe(1);
    useApp.setState({ game: game(5, 2) });
    expect(useApp.getState().guide?.index).toBe(2);
    // The last step: Finish ends the guide.
    useApp.getState().guideNext();
    expect(useApp.getState().guide).toBeNull();
  });

  // A hover step ends once its card showed large and the zoom closed
  // again (30.6); a new step forgets what showed large before.
  it('a hover step ends when its zoom closes again', async () => {
    const { zoomSeen } = await import('./tutorial/checks');
    const text = () => 'text';
    const at = { left: 0, top: 0, right: 1, bottom: 1 };
    useApp.setState({ game: game(1, 1), zoom: { ref: 'little_horn', touch: false, at } });
    useApp.getState().startGuide([{ id: 'hover', text, done: zoomSeen('little_horn') }, { id: 'last', text }]);
    // A zoom open when the step began does not count: it was not asked for.
    useApp.setState({ zoom: null });
    expect(useApp.getState()).toMatchObject({ guideLooked: [], guide: { index: 0 } });
    useApp.setState({ zoom: { ref: 'pooter', touch: false, at } });
    useApp.setState({ zoom: null });
    expect(useApp.getState().guide?.index).toBe(0);
    useApp.setState({ zoom: { ref: 'little_horn', touch: false, at } });
    expect(useApp.getState().guide?.index).toBe(0);
    useApp.setState({ zoom: null });
    expect(useApp.getState()).toMatchObject({ guide: { index: 1 }, guideLooked: [] });
  });

  it('Skip goes to the last step; Exit ends the guide and leaves', async () => {
    const { testGuide } = await import('./tutorial/testGuide');
    useApp.setState({ game: game(1, 1), screen: 'game' });
    useApp.getState().startGuide(testGuide);
    useApp.getState().guideSkip();
    expect(useApp.getState().guide?.index).toBe(2);
    await useApp.getState().guideExit();
    expect(useApp.getState()).toMatchObject({ guide: null, screen: 'menu', game: null });
    expect(stopTutorialServer).not.toHaveBeenCalled();
  });
});

// The tutorial entry (ADR 043, Decision 6; 30.4): leaving a tutorial
// game, by Exit, Finish or the game menu, stops its server.
describe('tutorial game', () => {
  const steps = [{ id: 'only', text: () => 'only' }];

  it('Exit leaves for the menu and stops the tutorial server', async () => {
    vi.mocked(stopTutorialServer).mockResolvedValue();
    useApp.setState({ screen: 'game', tutorial: 'controls' });
    useApp.getState().startGuide(steps);
    await useApp.getState().guideExit();
    expect(useApp.getState()).toMatchObject({ guide: null, screen: 'menu', tutorial: '' });
    expect(stopTutorialServer).toHaveBeenCalledTimes(1);
  });

  it('Finish on the last step leaves too', async () => {
    vi.mocked(stopTutorialServer).mockResolvedValue();
    useApp.setState({ screen: 'game', tutorial: 'controls' });
    useApp.getState().startGuide(steps);
    useApp.getState().guideNext();
    await vi.waitFor(() => {
      expect(stopTutorialServer).toHaveBeenCalledTimes(1);
    });
    expect(useApp.getState()).toMatchObject({ guide: null, screen: 'menu', tutorial: '' });
  });

  it('the game menu Leave stops it', async () => {
    vi.mocked(stopTutorialServer).mockResolvedValue();
    useApp.setState({ screen: 'game', tutorial: 'controls' });
    await useApp.getState().leaveTable();
    expect(useApp.getState()).toMatchObject({ screen: 'menu', tutorial: '' });
    expect(stopTutorialServer).toHaveBeenCalledTimes(1);
  });

  it('leaving keeps the saved seat of another game', async () => {
    vi.mocked(stopTutorialServer).mockResolvedValue();
    const rejoin = { address: '10.0.0.2:4774', token: 'tok', game: 'g1', via: 'lan' as const };
    useApp.setState({ screen: 'game', tutorial: 'controls', settings: { ...useApp.getState().settings, rejoin } });
    await useApp.getState().quit();
    await settle();
    expect(saveSettings).not.toHaveBeenCalled();
    expect(useApp.getState().settings.rejoin).toEqual(rejoin);
  });

  it('a server that fails to start shows its error and starts nothing', async () => {
    vi.mocked(startTutorialServer).mockRejectedValue(new Error('no port'));
    await useApp.getState().startTutorial('controls');
    expect(useApp.getState()).toMatchObject({ error: 'no port', tutorial: '', guide: null });
    expect(send).not.toHaveBeenCalled();
  });

  it('an unknown tutorial starts no server', async () => {
    await useApp.getState().startTutorial('nope');
    expect(startTutorialServer).not.toHaveBeenCalled();
  });

  it('the first start keeps its answer to the offer, once', async () => {
    const saved = { ...useApp.getState().settings, tutorial_offered: true };
    vi.mocked(saveSettings).mockResolvedValue(saved);
    await useApp.getState().tutorialOffered();
    expect(saveSettings).toHaveBeenCalledWith(expect.objectContaining({ tutorial_offered: true }));
    await useApp.getState().tutorialOffered();
    expect(saveSettings).toHaveBeenCalledTimes(1);
  });
});
