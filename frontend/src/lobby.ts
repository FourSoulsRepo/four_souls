// The lobby state and how server messages change it. Pure, so it is
// tested without a socket.
import type { Difficulty, Envelope, GameInfo, Games, Options, ProtocolError, RollbackMode, Saved, SaveInfo, Seat, Setup, Table, Update, Welcome } from './protocol';
import { errorText } from './protocol';
import type { LanServer, RecentServer, Rejoin } from './bridge';
import { t } from './i18n';

// 'cards' is a dev-only card gallery for tests (?screen=cards).
export type Screen = 'splash' | 'welcome' | 'menu' | 'settings' | 'host' | 'join' | 'table' | 'game' | 'cards' | 'update' | 'records' | 'learn';

export interface Lobby {
  welcome: Welcome | null;
  games: GameInfo[];
  saves: SaveInfo[];
  // table is the table the player sits at; null in the game list.
  table: Table | null;
  // saved is the ID the host saved the game under; '' if none.
  saved: string;
  // setup is the ban and pick phase before the game; null outside it.
  setup: Setup | null;
  // seat is the game seat the server names in each setup and update;
  // null at a table and out of a game. Random seats and the 2 vs 2
  // order move it from the table's seat (19.254).
  seat: number | null;
}

export const emptyLobby: Lobby = { welcome: null, games: [], saves: [], table: null, saved: '', setup: null, seat: null };

// Session is the part of the store that server messages change.
export interface Session {
  screen: Screen;
  lobby: Lobby;
  // game is the update on screen; playback shows each update after its
  // effects (playback.ts). null before the game.
  game: Update | null;
  // error is the last failure to show the player; '' if none.
  error: string;
}

// onMessage returns the session after one server message.
export function onMessage(s: Session, env: Envelope): Session {
  const l = s.lobby;
  switch (env.type) {
    case 'welcome':
      return { ...s, lobby: { ...l, welcome: env.data as Welcome } };
    case 'games': {
      const g = env.data as Games;
      return { ...s, lobby: { ...l, games: g.games ?? [], saves: g.saves ?? [] } };
    }
    case 'table':
      return { screen: 'table', lobby: { ...l, table: env.data as Table, saved: '', setup: null, seat: null }, game: null, error: '' };
    case 'setup': {
      const setup = env.data as Setup;
      return { ...s, screen: 'game', lobby: { ...l, setup, seat: setup.you ?? l.seat }, error: s.screen === 'game' ? s.error : '' };
    }
    case 'update': {
      // The update itself goes to playback, which shows it in turn; its
      // seat counts at once, for the words of the updates before it.
      const seat = (env.data as Update).you ?? l.seat;
      const next = l.setup || seat !== l.seat ? { ...s, lobby: { ...l, setup: null, seat } } : s;
      return s.screen === 'game' ? next : { ...next, screen: 'game', error: '' };
    }
    case 'saved':
      return { ...s, screen: 'join', lobby: { ...l, table: null, saved: (env.data as Saved).save, seat: null }, game: null };
    case 'error':
      return { ...s, error: errorText(env.data as ProtocolError) };
    default:
      return s;
  }
}

// leftTable is the session after the player leaves the table: back to
// the server's game list.
export function leftTable(s: Session): Session {
  return { screen: 'join', lobby: { ...s.lobby, table: null, setup: null, seat: null }, game: null, error: '' };
}

// lost is the session after the connection dropped. A server error sent
// just before the close says more than "lost". During a game the table
// stays, so the player can reconnect to the same seat (N-08).
export function lost(s: Session): Session {
  const error = s.error || t('lobby.lost');
  if (s.screen === 'game') {
    return { ...s, error };
  }
  return { screen: 'join', lobby: emptyLobby, game: null, error };
}

// canCreate reports whether the Games list offers "Create a game": the
// server allows it (a dedicated one), and this app does not host. A
// friend of an app's host never opens games there (N-17).
export function canCreate(lobby: Lobby, hosting: boolean): boolean {
  return !hosting && lobby.welcome?.create === true;
}

// remember puts an address first in the recent list, once; it keeps
// the name the server gave before.
export function remember(recent: RecentServer[], address: string, max = 5): RecentServer[] {
  const a = address.trim();
  const name = recent.find((r) => r.address === a)?.name ?? '';
  return [{ address: a, name }, ...recent.filter((r) => r.address !== a)].slice(0, max);
}

// renamed gives the address's entry the name from the server's welcome
// (N-18). It returns the same list when nothing changes, so nothing is
// saved; an address not in the list stays out.
export function renamed(recent: RecentServer[], address: string, name: string): RecentServer[] {
  const a = address.trim();
  if (!recent.some((r) => r.address === a && r.name !== name)) {
    return recent;
  }
  return recent.map((r) => (r.address === a ? { ...r, name } : r));
}

// forgotten drops the address from the recent list (N-18).
export function forgotten(recent: RecentServer[], address: string): RecentServer[] {
  return recent.filter((r) => r.address !== address);
}

// serverLabel is how a recent server shows: its name, else its address.
export function serverLabel(r: RecentServer): string {
  return r.name || r.address;
}

// ServerUp is one check of a server (15.100): its open games while it
// answers, 'down' when no address of it answered.
export type ServerUp = { open: number } | 'down';

// upText is a Recent row's status: still asking, down, or how many
// games wait for players.
export function upText(up: ServerUp | undefined): string {
  if (up === undefined) {
    return t('lobby.online.checking');
  }
  if (up === 'down') {
    return t('lobby.online.down');
  }
  return t('lobby.online.open_games', { n: up.open });
}

// botLevelName names a bot level (ADR 033); an unknown one (a newer
// server's) shows its ID.
export function botLevelName(level: string): string {
  switch (level) {
    case 'standard':
      return t('bot.level.standard');
    case 'hard':
      return t('bot.level.hard');
    // The tutorial's opponent (ADR 043, Decision 4): "Bot 1 (Tutorial)".
    case 'script':
      return t('bot.level.script');
    default:
      return level;
  }
}

// NamedSeat is what names a seat: a game's or table's seat, or a
// record's (bindings/records).
export type NamedSeat = Pick<Seat, 'name' | 'bot' | 'bot_n'>;

// seatName is how a seat's player shows: a bot as a translated "Bot N
// (level)" (ADR 033, Decision 10.3), a player by the name it chose.
export function seatName(s: NamedSeat): string {
  if (!s.bot) {
    return s.name;
  }
  // The tutorial's opponent shows by its character, as the guide's texts
  // name it (owner, 2026-12-21; ADR 043, Decision 4).
  if (s.bot === 'script') {
    return t('bot.script_name');
  }
  return t('bot.name', { n: s.bot_n ?? 0, level: botLevelName(s.bot) });
}

// seatNameOf names seat p by the seats of a table or game: seatName,
// else "Player N" for a seat the list lacks.
export function seatNameOf(seats: readonly (NamedSeat & Pick<Seat, 'seat'>)[] | null | undefined, p: number): string {
  const s = seats?.find((x) => x.seat === p);
  return s ? seatName(s) : t('table.player_n', { n: p + 1 });
}

// SeatMark is a name a line may hold: a seat's name as it shows
// (seatName), and its level when the seat is a bot's.
export interface SeatMark {
  name: string;
  bot?: string;
}

// seatMarks are the names of every seat, bots' and players' alike, so a
// line can put the robot before a bot's name and never before a
// player's (23.12, 19.214).
export function seatMarks(seats: readonly NamedSeat[] | null | undefined): SeatMark[] {
  return (seats ?? []).flatMap((s) => {
    const name = seatName(s);
    if (name === '') {
      return [];
    }
    return s.bot ? [{ name, bot: s.bot }] : [{ name }];
  });
}

// NamePiece is a piece of a line: plain text, or a bot's name, which
// shows after the robot of its level bot.
export interface NamePiece {
  text: string;
  bot?: string;
}

// namePieces splits a line at the bot names in it (seatMarks). Lines
// arrive as text, so a name is found by its words: at each place the
// longest name wins, so a name inside another never splits it, and of
// two equal names the player's, so a player who took a bot's name never
// gets the robot (19.214). A player's name stays plain
// text; a line with no bot name is one plain piece.
export function namePieces(text: string, marks: readonly SeatMark[]): NamePiece[] {
  const names = [...marks].sort((a, b) => b.name.length - a.name.length || (a.bot ? 1 : 0) - (b.bot ? 1 : 0));
  if (!names.some((m) => m.bot && text.includes(m.name))) {
    return text === '' ? [] : [{ text }];
  }
  const out: NamePiece[] = [];
  const plain = (t: string) => {
    const last = out.at(-1);
    if (last && !last.bot) {
      last.text += t;
    } else {
      out.push({ text: t });
    }
  };
  let rest = text;
  while (rest !== '') {
    let at = -1;
    let found: SeatMark | undefined;
    for (const m of names) {
      const i = rest.indexOf(m.name);
      if (i >= 0 && (at < 0 || i < at)) {
        at = i;
        found = m;
      }
    }
    if (!found) {
      plain(rest);
      break;
    }
    if (at > 0) {
      plain(rest.slice(0, at));
    }
    if (found.bot) {
      out.push({ text: found.name, bot: found.bot });
    } else {
      plain(found.name);
    }
    rest = rest.slice(at + found.name.length);
  }
  return out;
}

// botLead splits a bot's name after its first word: the robot keeps to
// that word on its line, and the rest may wrap, as in a narrow side
// column (23.12).
export function botLead(name: string): [string, string] {
  const i = name.indexOf(' ');
  return i < 0 ? [name, ''] : [name.slice(0, i), name.slice(i)];
}

// isAway reports whether a seat's player lost the connection. A bot has
// no connection, yet it is never away (ADR 033, Decision 11.2).
export function isAway(s: Seat): boolean {
  return s.name !== '' && !s.connected && !s.bot;
}

// isTableHost reports whether the viewer hosts the table: the first
// player in seat order. That is seat 0, or, once the host left a table
// without bots, the player the server moves there on the first bot
// (ADR 033, Decision 10.12).
export function isTableHost(table: Table): boolean {
  const first = (table.seats ?? []).find((s) => s.name !== '' && !s.bot);
  return first?.seat === table.you;
}

// botLevels lists the bot levels the viewer may seat at the table: those
// the server allows (Welcome.bots), for its host only, and never at a
// loaded save's table, whose seats wait for its players (Decision 10.5).
// Empty: no bot buttons.
export function botLevels(table: Table, welcome: Welcome | null): string[] {
  if (table.loaded || !isTableHost(table)) {
    return [];
  }
  return welcome?.bots ?? [];
}

// TeamGroup is one team's lobby seats (ADR 040, item 2.1): team 0 is
// Team A, 1 Team B.
export interface TeamGroup {
  team: number;
  seats: Seat[];
}

// teamOfSeat is a lobby seat's team: seats 0 and 1 are Team A, 2 and 3
// Team B (ADR 040, item 2.1).
export function teamOfSeat(seat: number): number {
  return seat < 2 ? 0 : 1;
}

// teamGroups splits a 2 vs 2 table's seats into Team A and Team B; null
// at a free-for-all table and at a loaded save's, whose lobby seats are
// not its teams (ADR 040, item 2.5).
export function teamGroups(table: Table): TeamGroup[] | null {
  if (!table.options?.teams || table.loaded) {
    return null;
  }
  const seats = table.seats ?? [];
  return [0, 1].map((team) => ({ team, seats: seats.filter((s) => teamOfSeat(s.seat) === team) }));
}

// swapWith is the seat a host's "Move to Team A" button swaps a Team B
// seat with: seat 1, the host's teammate's seat; null for every other
// seat, for a guest, and at a free-for-all or loaded table (ADR 040,
// items 2.3 to 2.5). Who sits with the host is all a team sets.
export function swapWith(table: Table, seat: number): number | null {
  if (!teamGroups(table) || !isTableHost(table) || teamOfSeat(seat) !== 1) {
    return null;
  }
  return 1;
}

// teamsText names a 2 vs 2 game's turn order, for the game list and the
// table (ADR 040); an unknown one (a newer server's) shows its ID.
export function teamsText(mode: string): string {
  switch (mode) {
    case 'aabb':
      return t('lobby.options.teams_aabb');
    case 'abab':
      return t('lobby.options.teams_abab');
    default:
      return mode;
  }
}

// optionsText sums up the match setup for the table.
export function optionsText(o: Options | undefined): string {
  const parts = [o?.picking === 'draft' ? t('lobby.options.draft', { n: o.draft_size ?? 3 }) : t('lobby.options.random')];
  if (o?.challenge) {
    parts.unshift(challengeText(o.challenge, o.difficulty));
  }
  if (o?.teams) {
    parts.unshift(teamsText(o.teams));
  }
  if (o?.ban_rounds) {
    parts.push(t('lobby.options.ban_rounds', { n: o.ban_rounds }));
  }
  if (o?.response_timer) {
    parts.push(t('lobby.options.timer', { n: o.response_timer }));
  }
  // A challenge always plays without them (ADR 028); its name says so.
  if (o?.no_bonus_souls && !o.challenge) {
    parts.push(t('lobby.options.no_bonus_souls'));
  }
  // Giving ¢ is on by default; a challenge never has it (R-BARTER-10).
  if (o?.no_give_cents && !o.challenge) {
    parts.push(t('lobby.options.no_give_cents'));
  }
  if (o?.random_seats) {
    parts.push(t('lobby.options.random_seats'));
  }
  // The server turns the deck ratios off when the sets are too small.
  if (o && !o.no_deck_ratios) {
    parts.push(t('lobby.options.deck_ratios'));
  }
  if (o?.room_deck) {
    parts.push(t('lobby.options.room_deck'));
  }
  if (o?.rollback) {
    parts.push(rollbackText(o.rollback));
  }
  return parts.join(' · ');
}

// challengeName names a challenge; an unknown one shows its ID.
export function challengeName(id: string): string {
  switch (id) {
    case 'krampus':
      return t('challenge.name.krampus');
    case 'trick_or_treat':
      return t('challenge.name.trick_or_treat');
    default:
      return id;
  }
}

// difficultyName names a challenge's difficulty; an unknown one (a newer
// server's) shows its ID.
export function difficultyName(d: string | undefined): string {
  switch (d) {
    case 'normal':
      return t('challenge.difficulty.normal');
    case 'hard':
      return t('challenge.difficulty.hard');
    case 'ultra':
      return t('challenge.difficulty.ultra');
    default:
      return d ?? '';
  }
}

// challengeText names a challenge game and its difficulty, for the game
// list and the table (ADR 028).
export function challengeText(id: string, d: Difficulty | undefined): string {
  return t('lobby.options.challenge', { challenge: challengeName(id), difficulty: difficultyName(d) });
}

// rollbackText names a rollback mode for the game list and the table
// (ADR 020, item 1.4).
export function rollbackText(mode: RollbackMode): string {
  return mode === 'god' ? t('lobby.options.rollback_god') : t('lobby.options.rollback_soft');
}

// LanRow is one game found on the local network, as the LAN screen
// lists it (N-13).
export interface LanRow {
  key: string;
  address: string;
  text: string;
  joinable: boolean;
  // rejoin: a started game this app held a seat in (15.97); joining
  // takes the seat back.
  rejoin: boolean;
  // game is the probe's game id, which Join sits at (19.149); host
  // names the row's password field; locked: joining needs it.
  game: string;
  host: string;
  locked: boolean;
}

// lanRows lists the found games. A server that speaks another protocol
// version shows, but cannot be joined; neither can a full or started
// game, unless this app held a seat in it (rejoin is its saved seat).
export function lanRows(found: LanServer[], protocol: number, rejoin: Rejoin): LanRow[] {
  return found.flatMap((f) =>
    f.games.map((g, i) => {
      const same = f.protocol === protocol;
      const version = same ? '' : ` · ${t('lobby.lan.needs_app', { app: f.app })}`;
      const mine = rejoin.token !== '' && g.id !== '' && g.id === rejoin.game;
      const open = !g.started && g.taken < g.seats;
      const state = g.started ? ` · ${t('lobby.lan.in_progress')}` : '';
      return {
        key: `${f.address}#${String(i)}`,
        address: f.address,
        text: `${g.locked ? '🔒 ' : ''}${t('lobby.game_row', { host: g.host, taken: g.taken, n: g.seats })}${state} · ${f.address}${version}`,
        joinable: same && (open || mine),
        rejoin: same && mine,
        game: g.id,
        host: g.host,
        locked: g.locked,
      };
    }),
  );
}

// AutoJoin is a LAN Join on its way (19.149): the game to sit at once
// the server lists its games. An empty game takes the host's one open
// game (a typed address). sent: the join went out.
export interface AutoJoin {
  game: string;
  password: string;
  sent: boolean;
}

// oneOpenGame is the game a typed LAN address joins: the only game
// there, waiting, with a free seat and no password; '' otherwise, and
// the Games list shows (19.149).
export function oneOpenGame(games: GameInfo[]): string {
  if (games.length !== 1) {
    return '';
  }
  const [g] = games;
  return g.started || g.taken >= g.seats || g.locked ? '' : g.id;
}

// AutoStep is what one server message does to a LAN Join: the next
// state, the join to send, or fail (disconnect, back to the LAN screen).
export interface AutoStep {
  next: AutoJoin | null;
  join?: { game: string; password?: string };
  fail: boolean;
}

// autoJoinStep moves a LAN Join on by one message. The join goes when
// the games list comes: a rejoined seat gets no list, so no join. Any
// error ends it as failed; a seat or a game ends it as done.
export function autoJoinStep(a: AutoJoin, env: Envelope): AutoStep {
  switch (env.type) {
    case 'games': {
      if (a.sent) {
        return { next: a, fail: false };
      }
      const game = a.game || oneOpenGame((env.data as Games).games ?? []);
      if (!game) {
        return { next: null, fail: false };
      }
      return { next: { ...a, game, sent: true }, join: a.password ? { game, password: a.password } : { game }, fail: false };
    }
    case 'error':
      return { next: null, fail: true };
    case 'table':
    case 'setup':
    case 'update':
    case 'saved':
      return { next: null, fail: false };
    default:
      return { next: a, fail: false };
  }
}
