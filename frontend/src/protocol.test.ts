// Checks the TS protocol types against Go's golden file
// (pkg/server/protocol/testdata/golden.jsonl). When Go changes a message,
// the golden file changes and this test fails until the types follow.
import { describe, expect, it } from 'vitest';
import golden from '../../pkg/server/protocol/testdata/golden.jsonl?raw';
import {
  errorText,
  httpBases,
  recordURL,
  wsURLs,
  type ClientMessages,
  type Message,
  type ServerMessages,
} from './protocol';

type Messages = ServerMessages & ClientMessages;
interface Line<K extends keyof Messages> {
  type: K;
  id?: number;
  data: Messages[K];
}

// One expected envelope per golden line. The compiler asks for a line of
// every message type, and checks each against its type. A message the
// server sends several times without an ID lists every line. A second
// line of one type may also be keyed by type and ID.
const modeled: { [K in keyof Messages]: Line<K> | Line<K>[] } & Record<`${string}#${string}`, Message<Messages>> = {
  hello: {
    type: 'hello',
    id: 1,
    data: { protocol: 7, app: '0.1.0', name: 'Ann', role: 'player', sets: ['b2'], dice: 'tear' },
  },
  welcome: {
    type: 'welcome',
    id: 1,
    data: { protocol: 7, app: '0.1.0', engine: '0.1.0', token: 't0k3n', seat: 0, presence: true, name: 'Basement' },
  },
  error: [
    {
      type: 'error',
      id: 2,
      data: { code: 'refused', message: 'no loot play available', rule: 'R-CARD-08', text: { key: 'refuse.no_loot_plays' } },
    },
    {
      type: 'error',
      id: 3,
      data: { code: 'bad_name', message: 'error.bad_name 20', text: { key: 'error.bad_name', args: { n: 20 } } },
    },
  ],
  intent: { type: 'intent', id: 2, data: { intent: { player: 0, kind: 0 } } },
  update: {
    type: 'update',
    data: {
      step: 1,
      events: [
        { kind: 'looted', player: 0, card: 'a_dime' },
        { kind: 'stack_resolved', player: 1, card: 'the_d6', label: { key: 'event.copy_of', args: { card: { card: 'a_dime' } } } },
      ],
      view: {
        players: [
          {
            id: 0,
            character: { id: 310, card: 'isaac', role: 1, charged: false },
            hp: 2,
            atk: 1,
            cents: 3,
            souls: 0,
            in_play: [{ id: 311, card: 'the_d6', role: 2, charged: true }],
            hand_size: 3,
            loot_plays: 0,
            attacks: 0,
            purchases: 0,
            printed_hp: 2,
            printed_atk: 1,
          },
          {
            id: 1,
            character: { id: 312, card: 'cain', role: 1, charged: true },
            hp: 2,
            atk: 1,
            cents: 3,
            souls: 0,
            in_play: [{ id: 313, card: 'sleight_of_hand', role: 2, charged: true }],
            hand_size: 3,
            hand: [
              { id: 317, card: 'three_cents', charged: false },
              { id: 318, card: 'four_cents', charged: false },
              { id: 319, card: 'three_cents', charged: false },
            ],
            loot_plays: 0,
            attacks: 0,
            purchases: 0,
            printed_hp: 2,
            printed_atk: 1,
          },
        ],
        shop: [
          { top: { id: 305, card: 'synthoil', role: 2, charged: true } },
          { top: { id: 306, card: 'breakfast', role: 2, charged: true } },
        ],
        monsters: [
          {
            top: {
              id: 308,
              card: 'pin',
              role: 3,
              charged: true,
              stats: { hp: 2, dc: 4, atk: 1, printed_hp: 2, printed_dc: 4, printed_atk: 1 },
            },
          },
          {
            top: {
              id: 309,
              card: 'pestilence',
              role: 3,
              charged: true,
              stats: { hp: 4, dc: 4, atk: 1, printed_hp: 4, printed_dc: 4, printed_atk: 1 },
            },
          },
        ],
        deck_sizes: [96, 98, 101, 0],
        discards: [null, null, null, null],
        discard_sizes: [0, 0, 0, 0],
        stack: null,
        turn: { active: 1, number: 1, step: 1, loot_plays: 0, attacks: 0, purchases: 0, entered: true },
        waiting: { kind: 1, player: 1 },
        win_souls: 4,
        responding: [1, 0],
      },
      allowed: [
        { player: 1, kind: 0 },
        { player: 1, kind: 7, objects: [312] },
        { player: 1, kind: 7, objects: [313] },
      ],
      aims: [
        {
          intent: 0,
          targets: [
            { object: 320, player: -1 },
            { player: 1, is_player: true },
          ],
          reason: { key: 'refuse.pick.monster_or_player' },
        },
      ],
      blocked: [
        { kind: 5, object: 0, reason: { key: 'refuse.not_your_turn' } },
        { kind: 3, object: 314, reason: { key: 'refuse.loot_your_turn' } },
      ],
      seats: [
        { seat: 0, name: 'Ann', connected: true, dice: 'tear' },
        { seat: 1, name: 'Bo', connected: false },
      ],
      rollback_mode: 'god',
      rollback_from: 1,
      rollback: { seat: 1, to: 1, undid: 3 },
      rollback_last: { step: 2, seat: 0, last: 3 },
      rollback_vote: { step: 2, seat: 1, author: 0, undo: 1, voters: [1], votes: [{ seat: 1, yes: true }], need: 1, deadline: 1760000000000 },
      rollback_end: { step: 2, seat: 1, why: 'declined' },
      rollback_cut: 9,
      you: 1,
    },
  },
  list: { type: 'list', id: 4, data: {} },
  games: [
    {
      type: 'games',
      id: 4,
      data: {
        games: [{ id: 'g1', host: 'Ann', seats: 4, taken: 2, sets: ['b2'], started: false, rollback: 'god' }],
      },
    },
    // A challenge game (ADR 028).
    {
      type: 'games',
      data: {
        games: [{ id: 'g2', host: 'Ann', seats: 2, taken: 1, sets: ['b2'], started: false, challenge: 'krampus', difficulty: 'hard' }],
      },
    },
    // A 2 vs 2 game (ADR 040).
    {
      type: 'games',
      data: {
        games: [{ id: 'g4', host: 'Ann', seats: 4, taken: 1, sets: ['b2'], started: false, teams: 'aabb' }],
      },
    },
  ],
  create: {
    type: 'create',
    id: 5,
    data: {
      seats: 3,
      sets: ['b2'],
      options: {
        picking: 'draft',
        draft_size: 3,
        ban_rounds: 1,
        ban_timer: 30,
        host_bans: ['eden'],
        response_timer: 90,
        rollback: 'god',
      },
    },
  },
  'create#23': {
    type: 'create',
    id: 23,
    data: { seats: 2, sets: ['b2'], options: { challenge: 'krampus', difficulty: 'hard' } },
  },
  'create#27': {
    type: 'create',
    id: 27,
    data: { seats: 4, sets: ['b2'], options: { teams: 'abab' } },
  },
  join: { type: 'join', id: 6, data: { game: 'g1' } },
  ready: { type: 'ready', id: 7, data: { ready: true } },
  leave: { type: 'leave', id: 8, data: {} },
  table: [
    {
      type: 'table',
      data: {
        game: 'g1',
        you: 1,
        seats: [
          { seat: 0, name: 'Ann', connected: true, ready: true, dice: 'tear' },
          { seat: 1, name: 'Bo', connected: true },
        ],
        sets: ['b2'],
        options: { picking: 'random' },
      },
    },
    {
      type: 'table',
      data: {
        game: 'g3',
        you: 0,
        seats: [
          { seat: 0, name: 'Ann', connected: true },
          { seat: 1, name: 'Bot 1', connected: false, ready: true, bot: 'standard', bot_n: 1 },
          { seat: 2, name: '', connected: false },
        ],
        sets: ['b2'],
        options: {},
      },
    },
  ],
  // Bots (ADR 033).
  'welcome#26': {
    type: 'welcome',
    id: 26,
    data: { protocol: 7, app: '0.1.0', engine: '0.1.0', token: 't0k3n', seat: -1, create: true, bots: ['standard', 'hard'] },
  },
  bot: { type: 'bot', id: 24, data: { seat: 2, level: 'hard' } },
  'bot#25': { type: 'bot', id: 25, data: { seat: 2, level: '' } },
  // Two vs two (ADR 040).
  swap: { type: 'swap', id: 28, data: { a: 1, b: 3 } },
  saved: { type: 'saved', data: { save: 'g1' } },
  load: { type: 'load', id: 14, data: { save: 'g1' } },
  wait_turn: { type: 'wait_turn', id: 15, data: { on: true } },
  rollback: { type: 'rollback', id: 18, data: { step: 7 } },
  'rollback#19': { type: 'rollback', id: 19, data: { step: 7, ask: true } },
  rollback_vote: { type: 'rollback_vote', id: 20, data: { yes: true } },
  rollback_cancel: { type: 'rollback_cancel', id: 21, data: {} },
  end: { type: 'end', id: 22, data: {} },
  notice: { type: 'notice', data: { kind: 'game_ended', game: 'g1' } },
  resync: { type: 'resync', id: 3, data: {} },
  setup: {
    type: 'setup',
    data: {
      phase: 'ban',
      round: 1,
      turn: 0,
      pool: ['isaac', 'cain'],
      banned: [{ seat: -1, card: 'eden' }],
      deadline: 1760000000000,
      seats: [{ seat: 0, name: 'Ann', connected: false }],
      you: 2,
    },
  },
  ban: { type: 'ban', id: 9, data: { card: 'cain' } },
  pick: { type: 'pick', id: 10, data: { card: 'isaac' } },
  vote: { type: 'vote', id: 12, data: { seat: 0, kick: true } },
  save: { type: 'save', id: 13, data: {} },
  explain: { type: 'explain', id: 11, data: { object: 314 } },
  explained: { type: 'explained', id: 11, data: { object: 314, blocked: [{ kind: 3, object: 314, reason: { key: 'refuse.loot_your_turn' } }] } },
  restarting: { type: 'restarting', data: {} },
  'intent#16': { type: 'intent', id: 16, data: { intent: { player: 0, kind: 9 } } },
  'presence#17': { type: 'presence', id: 17, data: { seat: 0, from: { hand: 2 }, point: { x: 0.25, y: 0.5 } } },
  presence: [
    { type: 'presence', data: { seat: 1, from: { object: 314 }, at: { player: 0 } } },
    { type: 'presence', data: { seat: 1, at: { deck: 2 } } },
    { type: 'presence', data: { seat: 1, at: { stack_id: 3 } } },
    { type: 'presence', data: { seat: 1, held: { hand: 4 } } },
  ],
};

// model is the expected envelope of a golden line. Of a list, it is the
// line that matches, else the first.
function model(env: Message<Messages>): Message<Messages> | undefined {
  const m = modeled[`${env.type}#${String(env.id)}`] ?? modeled[env.type];
  if (Array.isArray(m)) {
    return m.find((x) => JSON.stringify(x) === JSON.stringify(env)) ?? m[0];
  }
  return m;
}

const lines = golden
  .split('\n')
  .filter((l) => l.trim() !== '')
  .map((l) => JSON.parse(l) as Message<Messages>);

describe('golden protocol file', () => {
  it('has a line of every message type', () => {
    const types = new Set<string>(lines.map((env) => env.type));
    expect(Object.keys(modeled).filter((k) => !types.has(k.replace(/#\d+$/, '')))).toEqual([]);
  });

  it.each(lines)('$type $id matches the TS types', (env) => {
    expect(env).toEqual(model(env));
  });
});

describe('wsURLs', () => {
  it('adds the default port and the path', () => {
    expect(wsURLs(' 192.168.1.5 ')).toEqual(['ws://192.168.1.5:4774/ws']);
    expect(wsURLs('host.lan:5000')).toEqual(['ws://host.lan:5000/ws']);
    expect(wsURLs('[::1]:4774')).toEqual(['ws://[::1]:4774/ws']);
  });

  it('keeps plain ws:// for IPs, LAN names and a typed port', () => {
    for (const a of ['localhost', 'pc', '10.0.0.7', 'pc.lan', 'pc.local', 'nas.home.arpa', '[::1]']) {
      expect(wsURLs(a), a).toHaveLength(1);
      expect(wsURLs(a)?.[0], a).toMatch(/^ws:\/\/.+:4774\/ws$/);
    }
    expect(wsURLs('games.example.com:4774')).toEqual(['ws://games.example.com:4774/ws']);
  });

  it('tries wss:// first for a bare domain, then ws:// on 4774 (8.18)', () => {
    expect(wsURLs('games.example.com')).toEqual(['wss://games.example.com/ws', 'ws://games.example.com:4774/ws']);
  });

  it('keeps a typed scheme', () => {
    expect(wsURLs('wss://games.example.com')).toEqual(['wss://games.example.com/ws']);
    expect(wsURLs('WSS://games.example.com/ws')).toEqual(['wss://games.example.com/ws']);
    expect(wsURLs('https://games.example.com/')).toEqual(['wss://games.example.com/ws']);
    expect(wsURLs('wss://games.example.com:8443')).toEqual(['wss://games.example.com:8443/ws']);
    expect(wsURLs('ws://games.example.com')).toEqual(['ws://games.example.com:4774/ws']);
    expect(wsURLs('http://10.0.0.7:5000/ws/')).toEqual(['ws://10.0.0.7:5000/ws']);
  });

  it('rejects what is not an address', () => {
    for (const bad of ['', 'a b', 'ftp://x', 'wss://', 'wss://x/other', 'x:', 'x:0', 'x:70000', 'x:y']) {
      expect(wsURLs(bad), bad).toBeNull();
    }
  });
});

describe('errorText', () => {
  it('explains an outdated server', () => {
    expect(errorText({ code: 'server_outdated', message: '' })).toBe(
      'The server is older than this app. Ask the host to update.',
    );
  });
});

describe('httpBases', () => {
  it('follows wsURLs: wss first for a bare domain, the port kept (15.99)', () => {
    expect(httpBases('games.example.com')).toEqual(['https://games.example.com', 'http://games.example.com:4774']);
    expect(httpBases('192.168.1.5')).toEqual(['http://192.168.1.5:4774']);
    expect(httpBases('wss://games.example.com:8443/ws')).toEqual(['https://games.example.com:8443']);
    expect(httpBases('not an address')).toBeNull();
  });
});

describe('recordURL', () => {
  it('points at the record download of the same server', () => {
    expect(recordURL('ws://192.168.1.5:4774/ws', 'g1', 't0k3n')).toBe('http://192.168.1.5:4774/record?game=g1&token=t0k3n');
    expect(recordURL('wss://games.example.com/ws', 'g1', 't')).toBe('https://games.example.com/record?game=g1&token=t');
    expect(recordURL('', 'g1', 't')).toBeNull();
  });
});
