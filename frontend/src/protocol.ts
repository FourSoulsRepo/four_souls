// Network messages (ADR 006), mirroring pkg/server/protocol/protocol.go.
// Only what the client uses so far; protocol.test.ts checks these types
// against Go's golden file. Go sends a nil list as null.
// The game update (Update) declares every field Go sends; the client
// reads each or lists why not (TS-07, viewFields.test.ts).
import { say, t } from './i18n';
import type { Msg } from './locale';

export type { Msg } from './locale';

export const protocolVersion = 7;
export const defaultPort = 4774;

// Message is one message of a map below: its type names its data.
export type Message<M> = { [K in keyof M]: { type: K; id?: number; data: M[K] } }[keyof M];

// Envelope is a message from the server. net.ts reads it and casts it,
// the only place that does; its type may be one a newer server sends,
// so a switch over it has a default.
export type Envelope = Message<ServerMessages>;

// Empty is the data of a message that has none.
export type Empty = Record<string, never>;

// ServerMessages and ClientMessages are every message type and its data
// (FR-82, FR-83); Go's golden file has a line for each.
export interface ServerMessages {
  welcome: Welcome;
  update: Update;
  error: ProtocolError;
  games: Games;
  table: Table;
  setup: Setup;
  explained: Explained;
  saved: Saved;
  presence: Presence;
  restarting: Empty;
  notice: Notice;
}

// The server fills in the seat of a presence and a vote. The app sends
// list only to hear from a silent server (the games come unasked), and
// no ban (it has no ban screen).
export interface ClientMessages {
  hello: Hello;
  intent: { intent: Intent };
  resync: Empty;
  list: Empty;
  create: Create;
  join: Join;
  ready: Ready;
  leave: Empty;
  ban: PickCard;
  pick: PickCard;
  wait_turn: { on: boolean };
  explain: { object: number };
  vote: { kick: boolean; seat?: number };
  save: Empty;
  load: Load;
  presence: Partial<Presence>;
  rollback: RollbackTo;
  rollback_vote: RollbackVoteAnswer;
  rollback_cancel: Empty;
  end: Empty;
  bot: Bot;
  swap: Swap;
}

export interface Hello {
  protocol: number;
  app: string;
  name: string;
  role: 'player' | 'spectator' | 'judge';
  sets: string[];
  token?: string;
  dice?: string; // the player's dice look (V-19)
}

export interface Welcome {
  protocol: number;
  app: string;
  engine: string;
  token: string;
  seat: number;
  // create is set when this app may open a game on the server (N-17).
  create?: boolean;
  // presence is set when the server relays live aiming and hover; the
  // app sends none otherwise (15.35, ADR 016).
  presence?: boolean;
  // name is the server's name, shown instead of its address (N-18).
  name?: string;
  // bots lists the bot levels a host may seat here (ADR 033); none: no bots.
  bots?: string[];
}

// Presence is what a player points at now (15.35, ADR 016): the card
// they aim from or hold, and the spot the arrow or pointer is over. Each one
// replaces the sender's last; an empty one means nothing. The server
// fills in seat.
export interface Presence {
  seat: number;
  from?: Spot;
  at?: Spot;
  // point is the pointer on the board frame, 0 to 1, while over no spot.
  point?: { x: number; y: number };
  // held is a card they drag to play it (20.13).
  held?: Spot;
}

// Spot is one thing on the table; exactly one field is set. hand is
// the sender's own hand slot, from 1, never the card (A-16).
export interface Spot {
  object?: number;
  hand?: number;
  player?: number;
  deck?: number;
  stack_id?: number;
}

export interface ProtocolError {
  code: string;
  message: string;
  rule?: string;
  // text is what the player reads (ADR 021); message is for developers.
  text?: Msg;
}

export interface GameInfo {
  id: string;
  host: string;
  seats: number;
  taken: number;
  sets: string[] | null;
  started: boolean;
  // locked: joining needs the game password (N-14).
  locked?: boolean;
  // rollback is the game's rollback mode (ADR 020).
  rollback?: RollbackMode;
  // challenge and difficulty name a challenge game (ADR 028).
  challenge?: string;
  difficulty?: Difficulty;
  // teams is the game's team mode (ADR 040); none: free-for-all.
  teams?: TeamMode;
}

export interface SaveInfo {
  id: string;
  host: string;
  seats: string[] | null;
  saved: number; // Unix ms
  engine: string;
}

export interface Games {
  games: GameInfo[] | null;
  saves?: SaveInfo[];
}

// Options is the detailed match setup (GS-10).
export interface Options {
  picking?: 'random' | 'draft';
  draft_size?: number;
  ban_rounds?: number;
  ban_timer?: number; // seconds; 0: no timer
  host_bans?: string[];
  no_bonus_souls?: boolean;
  // no_give_cents forbids giving ¢ (R-BARTER-10, ADR 041); none: on.
  // A challenge always sets it.
  no_give_cents?: boolean;
  no_deck_ratios?: boolean;
  // room_deck plays with the room deck (R-SETUP-16, 14.13); the server
  // turns it off when the sets have no rooms.
  room_deck?: boolean;
  random_seats?: boolean; // seat the players in a random order at the start
  response_timer?: number; // seconds; 0: off, else at least 60
  rollback?: RollbackMode; // none: Disabled (ADR 020)
  // challenge is a co-op challenge's ID, e.g. 'krampus'; none: a
  // regular game (ADR 028). It needs 2 seats; bonus souls are off.
  challenge?: string;
  difficulty?: Difficulty;
  // teams makes a 2 vs 2 game (ADR 040); none: free-for-all. It needs
  // 4 seats and no challenge. Lobby seats 0 and 1 are team A, 2 and 3 B.
  teams?: TeamMode;
  // seed fixes the deal; only a test server takes it (ADR 032). The
  // app never sends it; e2e tests do.
  seed?: number;
  // tutorial starts that tutorial game at once, e.g. 'controls'; only
  // the app's tutorial server takes it (ADR 043, Decision 1).
  tutorial?: string;
}

// Difficulty is a challenge's difficulty (ADR 028, Decision 4.2).
export type Difficulty = 'normal' | 'hard' | 'ultra';

// TeamMode is the turn order of a 2 vs 2 game (ADR 040, item 3):
// aabb plays lobby seats 0, 1, 2, 3; abab plays 0, 2, 1, 3.
export type TeamMode = 'aabb' | 'abab';

// Ban is one banned character; seat -1 is the host's list.
export interface Ban {
  seat: number;
  card: string;
}

// Setup is the ban and pick phase before the game (GS-01 to GS-04).
// Offers and their starting items go only to their own player.
export interface Setup {
  phase: 'ban' | 'pick';
  round?: number;
  turn: number; // the seat that bans now; -1 when everyone picks
  pool: string[] | null;
  banned: Ban[] | null;
  offers?: string[];
  // items are the offers' starting items, by index; '' for a character
  // that picks one at the start (Eden, R-SETUP-09).
  items?: string[];
  picked?: boolean[]; // who has picked, per seat
  deadline?: number; // Unix ms when the ban turn ends; 0: no timer
  seats: Seat[];
  you?: number; // your game seat, as in Update (19.254)
}

// RollbackMode: soft, the others vote; god, anyone, at once.
export type RollbackMode = 'soft' | 'god';

export interface Create {
  seats: number;
  sets: string[];
  options?: Options;
  // password, if set, is needed to join (N-14).
  password?: string;
}

export interface Join {
  game: string;
  password?: string;
}

export interface Ready {
  ready: boolean;
}

// PickCard names a character to pick, or to ban.
export interface PickCard {
  card: string;
}

export interface Load {
  save: string;
}

export interface Seat {
  seat: number;
  name: string;
  connected: boolean;
  ready?: boolean;
  kicked?: boolean;
  // dice is the seat's dice look (V-19); none draws the default one.
  dice?: string;
  // bot is a bot seat's level, bot_n its number: name is "Bot N" (ADR 033).
  bot?: string;
  bot_n?: number;
}

// Bot seats, changes or removes (level "") a bot; the host only (ADR 033).
export interface Bot {
  seat: number;
  level: string;
}

// Swap swaps two of lobby seats 1 to 3 of a team table before the
// start: people, bots and free seats alike; the host only (ADR 040).
export interface Swap {
  a: number;
  b: number;
}

export interface Table {
  game: string;
  you: number;
  seats: Seat[] | null;
  sets: string[] | null;
  options?: Options;
  loaded?: string;
}

export interface Saved {
  save: string;
}

// Notice tells the player something the game screen does not show
// (N-20): engine_updated, game_lost, game_idle; game_ended (19.84);
// game_broken (ADR 048, Decision 4). The app makes 'game_gone' and
// 'kicked' itself from the server's answer to hello (reconnect.ts).
export interface Notice {
  kind: string;
  game?: string;
  // reason of game_idle: 'empty' (nobody connected), 'long' (24 hours)
  // or 'lobby' (the table's game did not start in time, GR-07).
  reason?: string;
}

// lanName and ipv4 are hosts never behind an HTTPS proxy: a bare one
// goes straight to plain ws:// (N-19).
const lanName = /\.(local|lan|home|internal|home\.arpa)$/i;
const ipv4 = /^[\d.]+$/;

// wsURLs turns what a player types into the server's WebSocket URLs to
// try in turn, or null (8.18, N-19):
//   - "192.168.1.5", "host:4774", "[::1]:4774", "localhost", "pc.lan":
//     ws:// on that port, 4774 by default;
//   - "wss://games.example.com", "ws://host:5000", "https://…",
//     "http://…": that scheme only; wss:// on 443 by default;
//   - "games.example.com": wss:// on 443 first, for a server behind an
//     HTTPS proxy (ADR 017), then ws:// on 4774.
export function wsURLs(address: string): string[] | null {
  let a = address.trim();
  let secure: boolean | null = null; // null: try both
  const scheme = /^(wss?|https?):\/\//i.exec(a);
  if (scheme) {
    secure = /^(wss|https):/i.test(a);
    a = a.slice(scheme[0].length);
    const tail = ['/ws/', '/ws', '/'].find((t) => a.endsWith(t));
    if (tail) {
      a = a.slice(0, -tail.length);
    }
  }
  const close = a.startsWith('[') ? a.indexOf(']') + 1 : 0; // IPv6 in brackets
  const colon = a.indexOf(':', close);
  const host = colon < 0 ? a : a.slice(0, colon);
  const portText = colon < 0 ? '' : a.slice(colon + 1);
  if (!/^(\[[0-9a-fA-F:.]+\]|[\w.-]+)$/.test(host) || (colon >= 0 && !/^\d{1,5}$/.test(portText))) {
    return null;
  }
  const port = portText ? Number(portText) : null;
  if (port !== null && (port < 1 || port > 65535)) {
    return null;
  }
  const plain = `ws://${host}:${String(port ?? defaultPort)}/ws`;
  const tls = port === null ? `wss://${host}/ws` : `wss://${host}:${String(port)}/ws`;
  if (secure !== null) {
    return [secure ? tls : plain];
  }
  const domain = port === null && host.includes('.') && !host.startsWith('[') && !ipv4.test(host) && !lanName.test(host);
  return domain ? [tls, plain] : [plain];
}

// httpBases are the server's http(s) addresses for what a player typed,
// in the order wsURLs tries them: http:// for ws://, https:// for
// wss:// (15.99). null when it is not an address.
export function httpBases(address: string): string[] | null {
  return wsURLs(address)?.map((u) => u.replace(/^ws/, 'http').replace(/\/ws$/, '')) ?? null;
}

// recordURL is where the server at a WebSocket URL serves a finished
// game's record to one of its players (RP-05): http:// for ws://,
// https:// for wss://.
export function recordURL(ws: string, game: string, token: string): string | null {
  if (!/^wss?:\/\/.+\/ws$/.test(ws)) {
    return null;
  }
  const q = new URLSearchParams({ game, token });
  return `${ws.replace(/^ws/, 'http').replace(/\/ws$/, '/record')}?${q.toString()}`;
}

// errorText is what the player reads for a server error: its text in
// the player's language, else its message (ADR 021). No
// refusal sent as an error names a card or a player.
export function errorText(e: ProtocolError): string {
  switch (e.code) {
    case 'client_outdated':
      return t('error.client_outdated');
    case 'server_outdated':
      return t('error.server_outdated');
  }
  const text = e.text ? say(e.text, plainNames) : e.message;
  return e.code === 'refused' && e.rule ? t('error.refused', { reason: text, rule: e.rule }) : text;
}

// MsgNames names the cards and players of a message (ADR 021, 6).
export interface MsgNames {
  player: (p: number) => string;
  card: (ref: string) => string;
}

// plainNames shows refs as they are, where no names are at hand.
export const plainNames: MsgNames = {
  player: (p) => t('table.player_n', { n: p + 1 }),
  card: (ref) => ref,
};

// Engine types (rules_engine), as updates carry them. Enums are
// numbers in Go's order; see the constants below.

// Deck order in deck_sizes and discards.
export const Deck = { treasure: 0, loot: 1, monster: 2, room: 3 } as const;

// Card roles (CardView.role).
export const Role = { none: 0, character: 1, item: 2, monster: 3, event: 4, soul: 5, curse: 6 } as const;

// CounterView is one kind of counter on a card: '' or no name is the
// general kind, and a named kind (gold) has its own colour (18.15).
export interface CounterView {
  name?: string;
  count: number;
}

export interface CardView {
  id: number;
  card: string;
  role?: number;
  charged: boolean;
  damage?: number;
  counters?: CounterView[];
  stats?: MonsterStats; // only on monsters
  // abilities: each ability's words by the activate intent's choice;
  // only on a played card with two or more to pick from (C-05).
  abilities?: string[];
  // souls: the soul value the card adds to its owner, on a soul in play
  // or a character; older servers send none (V-43).
  souls?: number;
  // zero_souls: a soul in play worth 0, drawn as a grey crystal; souls
  // is then left out. Older views have neither and count 1 (19.269).
  zero_souls?: boolean;
  // dice: the die numbers the card keeps, e.g. a stored roll (15.67).
  dice?: number[];
  // flipped: the back face is up; card is then the back's ref (ADR 023).
  flipped?: boolean;
  // copy: the card whose abilities this card uses by copying them, e.g.
  // Placebo's or Glitch's; older servers send none (19.106).
  copy?: string;
  // more_copies: the cards it gained abilities from after copy, in the
  // order gained (Trick on Hard, 19.157).
  more_copies?: string[];
  // under: the cards put under this card, face up for everyone, e.g.
  // Friendly Ball's monster; older servers send none (19.244).
  under?: string[];
}


// MonsterStats are a monster's stats now and as printed (C-03).
export interface MonsterStats {
  hp: number;
  dc: number;
  atk: number;
  printed_hp: number;
  printed_dc: number;
  printed_atk: number;
  sources?: StatSource[]; // what changes HP, DC and ATK now (V-41)
  // rewards: what the monster gives now, only while this turn changed
  // them (Trick or Treat, 14.33); older servers send none.
  rewards?: RewardView[];
}

// RewardView is one reward line; roll gives as many as a roll shows.
export interface RewardView {
  kind: "cents" | "loot" | "treasure";
  amount?: number;
  roll?: boolean;
}

// StatSource is one source of a stat change (V-41), or another effect on
// a player (ADR 037, 18.30). card is "" or absent when the source is
// hidden; older servers send no sources. A flag stat (a lock, no souls)
// has amount 1. A "shield" without amount prevents the whole next
// damage; "shield_cap" caps it at amount. The keys from "skip_turn" on
// are hidden effects that are no stats (ADR 037 items 3.17, 3.18, 18.36).
export interface StatSource {
  stat: "hp" | "atk" | "dc" | "roll" | "attack_roll" | "attacked_dc" | "damage_taken" | "shop_price" | "loot_plays" | "attacks" | "purchases" | "loot_step" | "lock_others" | "loot_double" | "death_ward" | "recharge_limit" | "hand_cap" | "lock_turn" | "no_char_recharge" | "reveal_hand" | "choose_attack" | "no_forced_loss" | "paid_discount" | "no_souls" | "penalty_item_to" | "player_attack_dc" | "one_ability" | "one_loot" | "attack_tax" | "shield" | "shield_cap" | "skip_turn" | "extra_turn" | "copy_next_loot" | "lingering" | "double_rewards" | "roll_to_one" | "compost" | "many_dice" | "next_attack_helper";
  source?: number;
  card?: string;
  amount?: number; // absent on a shield of the whole next damage
  // next_turn: till the player's next turn, which they skip; next_loot:
  // till a player next loots, maybe past this turn (18.36).
  lasts: "in_play" | "turn" | "next_roll" | "next_turn" | "next_loot";
  when?: Msg; // a condition, e.g. "first attack roll"
  // everyone: a game-wide effect, sent on the player who made it (18.36).
  everyone?: boolean;
  // numbers: the printed numbers of the line as they read now, in its
  // order (32.13): roll_to_one's [2, 3, 1]. Older servers send none.
  numbers?: number[];
}

export interface SlotView {
  top?: CardView;
  covered?: CardView[];
}

export interface PlayerView {
  id: number;
  character: CardView;
  hp: number;
  atk: number;
  cents: number;
  souls: number;
  dead?: boolean;
  in_play: CardView[] | null;
  hand_size: number;
  hand?: CardView[]; // the viewer's own hand, or one revealed to all (Guppy's Eye)
  treasure_top?: CardView;
  // What the player may still do now; attacks and purchases on their turn.
  loot_plays: number;
  attacks: number;
  purchases: number;
  // The character's printed stats and what changes them (V-41); older
  // servers send none.
  printed_hp?: number;
  printed_atk?: number;
  sources?: StatSource[];
  // counters: on the player, not the character, e.g. fear counters
  // (R-MECH-13); older servers send none.
  counters?: CounterView[];
}

export interface Turn {
  active: number;
  number: number;
  step: number;
  loot_plays: number;
  attacks: number;
  purchases: number;
  attack_rolls?: number;
  bonus_loot_used?: number;
  bonus_attacks_used?: number;
  bonus_purchases_used?: number;
  must_attack?: number;
  // must_attack_more: more monsters owed an attack as must_attack is
  // (Krampus and The Harbingers); each stays owed (Q-82, 19.298).
  must_attack_more?: number[];
  // manual_attack: Monster Manual's monster, owed before any other (Q-76).
  manual_attack?: number;
  // manual_more: the monsters of later Monster Manual uses (19.298).
  manual_more?: number[];
  must_attacks?: number;
  must_attack_deck?: number;
  // must_attack_one_of: the cards the active player owes an extra
  // attack on one of (Boss Rush!, Friendly Ball, Lust for Blood!; 19.241).
  // Only older records send it; newer servers send the cards below.
  must_attack_one_of?: number[];
  // must_attack_one_of_cards: the same duty by card ref, so a boss that
  // comes up from under a dead one still counts (19.241, owner 2026-11-24).
  must_attack_one_of_cards?: string[];
  // must_attack_more_of: later duties of that kind, each its own list
  // of cards; each stays owed, the attacker picks the order (Q-82, 19.298).
  must_attack_more_of?: string[][];
  deck_attacks?: number;
  // attack_now: an owed additional attack comes before any purchase (Q-62).
  attack_now?: boolean;
  // deck_attacks_made: attacks on the monster deck this turn (Ambush!, Q-64).
  deck_attacks_made?: number;
  end_declared?: boolean;
  death_end?: boolean;
  entered?: boolean;
  // The engine's own turn state (TS-07, 22.4): Q-31's random attack,
  // Credit Card, Sibling Rivalry, R-TURN-12 and R-TURN-18.
  random_attack_made?: boolean;
  shop_bought?: number;
  free_shop_item?: boolean;
  next_helpers?: number[];
  next_share?: number[];
  monster_died?: boolean;
  room_replaced?: boolean;
  late_rooms?: number[];
}

export interface Target {
  object?: number;
  player: number;
  is_player?: boolean;
}

export interface AbilityRef {
  card: string;
  index: number;
  lingering?: boolean; // index is into the card's lingering abilities
}

export interface Chosen {
  kind: number;
  player: number;
  object?: number;
  stack_id?: number;
  spent?: boolean;
}

export interface StackItem {
  id: number;
  kind: number;
  controller: number;
  source: number;
  // noted: what its ability counts, read as it went on the stack (Q-67).
  noted?: number[];
  // chose: its targets were chosen as it went on the stack (Q-75).
  chose?: boolean;
  card?: string;
  roll?: number;
  amount?: number;
  label?: Msg; // what it is, e.g. "attack roll" (ADR 021)
  target: Target;
  attack?: boolean;
  ability: AbilityRef;
  mode?: number;
  targets?: Chosen[];
  roll_for: AbilityRef;
  roll_result?: number;
  event_player?: number;
  event_amount?: number;
  event_stack?: number;
  event_object?: number;
  event_source?: number;
  event_by?: number;
  reward?: number;
  checked?: number;
  // text is the used ability's words, or its chosen mode's (15.21).
  text?: string;
  // source_card and target_card name the cards of source and target
  // while anyone may see them (15.22).
  source_card?: string;
  target_card?: string;
  // sources and final: a thrown roll's changes and its result as it
  // resolves, if they change it (15.94).
  sources?: StatSource[];
  final?: number;
}

export interface Prompt {
  kind: number;
  player: number;
  count?: number;
  options?: Msg[];
  purpose?: number;
  text?: Msg; // the question, or the roll a throw is for
  // look is the deck whose top cards the prompt's player looks at, and
  // how many (20.18); everyone gets it, only the chooser the cards.
  // The treasure deck, 0, comes as no deck.
  look?: { deck?: number; count?: number };
  // players, on start-of-game choices, are all who may answer now, in
  // seat order: they choose at the same time (20.22). Each sees their
  // own choice as player; the rest see the first.
  players?: number[];
  // roller is whose dice roll the dice options are for: they show in
  // that player's dice look (19.301). None before a roll: the
  // viewer's own look.
  roller?: number;
}

export interface GameView {
  players: PlayerView[];
  shop: SlotView[] | null;
  monsters: SlotView[] | null;
  // rooms are the room slots; none without the room deck (14.13).
  rooms?: SlotView[];
  // bosses and minions are a challenge's final boss and minion slots;
  // none in a regular game (ADR 028, 14.21).
  bosses?: SlotView[];
  minions?: SlotView[];
  deck_sizes: number[];
  // discards: the top card of each discard pile; discard_sizes: the sizes.
  discards: (CardView | null)[];
  discard_sizes: number[];
  bonus_souls?: CardView[];
  // revealed is the card a deck attack drew, until its slot is picked (19.9).
  revealed?: CardView;
  // subject is the card the open question is about, e.g. the deck top
  // a player looks at; only for the chooser (19.11).
  subject?: CardView;
  // ordering are the cards of an open order prompt, in their order now;
  // only for the chooser (19.16).
  ordering?: CardView[];
  stack: StackItem[] | null;
  turn: Turn;
  waiting: Prompt;
  over?: boolean;
  winners?: number[];
  // teams is the team, 0 or 1, of each seat of a 2 vs 2 game; none in
  // a free-for-all game (ADR 040, item 4.7).
  teams?: number[];
  // win_souls is the soul value that wins; older servers send none (V-30).
  win_souls?: number;
  // options says what each choice option points at; only for the chooser.
  options?: OptionView[];
  // activating is the card whose mode or targets the chooser picks now
  // (15.34); only for the chooser.
  activating?: number;
  // modes are every "choose one-" option of the card whose mode the
  // chooser picks, in card order (15.58); only for the chooser.
  modes?: ModeView[];
  // Who passed in a row in the open priority window, and who may still
  // respond, the waiting player first (V-11).
  passed?: number[];
  responding?: number[];
  // attack is the active player's attack while it lasts; buying a
  // declared purchase (15.30). Older servers send neither.
  attack?: AttackView;
  buying?: boolean;
  // random_attack: the active player owes an attack on a random
  // monster (Pilfering Krampus, Q-31); older servers send none (18.35).
  random_attack?: boolean;
  // owed: the attack the active player must still make, as the engine
  // enforces it (37.26). Empty: the turn holds a duty that can't be met
  // now. None: no duty, or an older server or record (forcedAttack).
  owed?: OwedView;
  // first_roll is the first-player roll before turn 1: who still rolls,
  // in seat order, and this round's dice so far (GS-06, 15.43).
  first_roll?: FirstRoll;
  // challenge is the co-op challenge being played; none in a regular
  // game (ADR 028, 14.20).
  challenge?: ChallengeView;
}

// OwedView is what the active player must attack (R-ATK-03): one of
// targets, the monster deck first, left more attacks in all, or a random
// monster (Q-31).
export interface OwedView {
  targets?: number[];
  deck?: boolean;
  left?: number;
  random?: boolean;
}

// ChallengeView is a co-op challenge: its ID and difficulty ("normal",
// "hard", "ultra"), the rounds left, the rule card, the presents, and
// how it ended: lost, with the reason (ADR 028).
export interface ChallengeView {
  id: string;
  difficulty: string;
  timer: number;
  card: CardView;
  presents?: PresentView[];
  lost?: boolean;
  reason?: Msg;
}

// PresentView is a present: its kind ("cents", "loot", "treasure",
// "soul") and, face down, its counters, never its card (ADR 028).
// destroyed: it went to the treasure discard; flipped: Happy Holidays!
// turned it face up (R-KRAMPUS-10). card shows once it is face up;
// player is who gained it as an item, or -1.
export interface PresentView {
  kind: string;
  counters: number;
  destroyed?: boolean;
  flipped?: boolean;
  card?: string;
  player: number;
}

// FirstRoll is the first-player roll in progress: the lowest goes
// first; a tie among the lowest rolls again, with only those players.
export interface FirstRoll {
  // round counts from 1; each tie starts the next.
  round: number;
  players: number[];
  rolls?: number[];
}

// AttackView is an attack in progress: its target once chosen, and
// whether it was declared on the monster deck.
export interface AttackView {
  target?: number;
  deck?: boolean;
  odds?: OddsView; // once aimed (15.94)
  // helpers roll after each attack roll; share also gain its rewards
  // (R-ATK-21, Sibling Rivalry, 19.188).
  helpers?: number[];
  share?: number[];
}

// OddsView is the attacker's next roll against the target (15.94): its
// DC, the die faces that hit, the ATK of a hit, and what changes them.
export interface OddsView {
  dc: number;
  hits: number[];
  atk: number;
  sources?: StatSource[];
}

// ModeView is one "choose one-" option: its words, and the prompt
// option that picks it, or -1 when it has no valid target now (15.58).
export interface ModeView {
  text: string; // the card's own words (card data, not translated yet)
  option: number;
}

// OptionView is what one option of a choose prompt points at.
export interface OptionView {
  object?: number;
  player: number;
  is_player?: boolean;
  deck?: boolean;
  stack_id?: number;
  // outcome is what the option leads to, when the engine can tell
  // (replacement order, 19.17).
  outcome?: OutcomeView;
  // price is what buying the option costs, in a purchase prompt (20.11).
  price?: number;
}

// OutcomeView is what an order of replacements gives (19.17): what then
// happens, the cards whose effect no longer applies, or that the player
// orders the rest next.
export interface OutcomeView {
  actions?: { kind: number; player: number; amount: number; card?: string }[];
  unused?: string[];
  again?: boolean;
  // damage is the damage then taken, in a damage order (19.286).
  damage?: number;
  // again_by orders the rest, when that is not the chooser (37.26).
  again_by?: number;
  // offers are the optional replacements on the way (Krampus's forgo):
  // who is asked, and the answer that takes it. The fields above take
  // each of them; declined is the outcome when each is declined (37.26).
  offers?: { player: number; take: Msg }[];
  declined?: OutcomeView;
}

// Aim is what the allowed intent at index intent asks to target first.
export interface Aim {
  intent: number;
  targets: OptionView[];
  reason?: Msg; // what it may target, for a wrong click (15.33)
}

// Block says why the intent of that kind, on object if a card, can't be
// sent now (15.29).
// Explained answers an explain: the reasons a card can't be used now.
export interface Explained {
  object: number;
  blocked: Block[];
}

export interface Block {
  kind: number;
  object: number;
  reason: Msg;
}

export interface Intent {
  player: number;
  kind: number;
  objects?: number[];
  choice?: number;
  // amount: the ¢ of a give; its allowed template holds all the giver's ¢ (ADR 041).
  amount?: number;
}

export interface GameEvent {
  kind: string;
  player: number;
  object?: number;
  card?: string;
  amount?: number;
  text?: string; // a code ("combat", "starting item"), never shown as it is
  label?: Msg; // a stack item's label; a random pick's option (ADR 021)
  private?: boolean;
  // seen_by: who else sees a private card (the giver of a hand card).
  seen_by?: number[];
  prev?: number;
  source?: number;
  stack_id?: number;
  // dice: every die of a roll of several dice on dice_rolled; the first
  // is amount (19.39).
  dice?: number[];
  // by: the player who dealt damage, plus 1; 0 or none for a monster
  // or nobody (15.77). On a death: the killer (15.88). On looked_at:
  // the owner of the hand the card is in; 0 for a deck card (19.71).
  by?: number;
  // item: the stack item that resolved, on stack_resolved (15.22).
  item?: StackItem;
  // sources: what changed a resolved roll, on roll_resolved (15.94).
  sources?: StatSource[];
  // deck: where a looked-at deck card lies, for a bot seat's memory
  // (ADR 033, Decision 19.11); hidden with card.
  deck?: DeckPlace;
}

// DeckPlace is a deck card's place: its deck and depth cards above it.
export interface DeckPlace {
  deck: number;
  depth: number;
}

export interface Vote {
  seat: number;
  kick: boolean;
}

export interface Pause {
  away: number[];
  votes: Vote[] | null;
  // grace is when a kick vote opens, Unix ms, after a server restart
  // (N-20); absent: open now.
  grace?: number;
}

// Update is the state for this client after a step (N-04).
export interface Update {
  step: number;
  events: GameEvent[] | null;
  view: GameView;
  allowed: Intent[] | null;
  aims?: Aim[]; // the first targets of allowed plays and uses (15.25)
  blocked?: Block[]; // why other cards and turn actions can't be used (15.29)
  seats: Seat[] | null;
  deadline?: number; // Unix ms; the response timer
  wait_turn?: boolean;
  pause?: Pause;
  // rollback_mode and rollback_from: the game's rollback mode and the
  // first step it may target (ADR 020); none: no rollback.
  rollback_mode?: RollbackMode;
  rollback_from?: number;
  // rollback: this update rolled the game back to before step to; the
  // view is that table, and step is the rollback's own number.
  rollback?: Rollback;
  // rollback_last: the latest step a rollback may target now, with its
  // author (ADR 020, item 3). Nothing to undo: none.
  rollback_last?: RollbackStep;
  // rollback_vote: the open Soft vote; the game waits (item 5).
  rollback_vote?: RollbackVote;
  // rollback_end: this update ended a vote with no rollback.
  rollback_end?: RollbackEnd;
  // rollback_cut: the step where a server restart cut the history;
  // nothing up to it can be rolled back (ADR 020, item 10.6).
  rollback_cut?: number;
  // you: this player's game seat. Random seats and the 2 vs 2 order
  // move it from the lobby seat (19.254). None in a replay's update.
  you?: number;
}

// RollbackStep: last is the move's last step when the answers its play
// asks follow it (17.8); none: the move is the step alone.
export interface RollbackStep {
  step: number;
  seat: number;
  last?: number;
}

// RollbackVote: seat opened it to undo author's step and undo steps in
// all; need of the voters must say yes. deadline: Unix ms; none: no timer.
export interface RollbackVote {
  step: number;
  // last: the target's last step, as in RollbackStep (17.8).
  last?: number;
  seat: number;
  author: number;
  undo: number;
  voters: number[];
  votes: RollbackBallot[] | null;
  need: number;
  deadline?: number;
}

export interface RollbackBallot {
  seat: number;
  yes: boolean;
}

// RollbackEnd: the vote seat opened on step ended with no rollback.
export interface RollbackEnd {
  step: number;
  seat: number;
  why: 'declined' | 'cancelled' | 'timeout' | 'left' | 'failed';
}

export interface Rollback {
  seat: number;
  to: number;
  undid: number;
}

// RollbackTo asks the server to undo a step and every step after it.
// In Soft the step's author asks instead: ask opens the vote.
export interface RollbackTo {
  step: number;
  ask?: boolean;
}

// RollbackVoteAnswer is a voter's yes or no on the open Soft vote.
export interface RollbackVoteAnswer {
  yes: boolean;
}
