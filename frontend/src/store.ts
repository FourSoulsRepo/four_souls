// The app's one store (ADR 008). Screens read it; only bridge results
// and server messages write it.
import { create } from 'zustand';
import { shownByChoices, type Choice } from './actions';
import {
  findGames,
  setFullscreen,
  getCards,
  getDice,
  getBacks,
  getFonts,
  getSounds,
  getIcons,
  getMats,
  getCardSets,
  saveRecord,
  getSettings,
  getVersions,
  checkSeat,
  closeRecord,
  quitApp,
  recordStep,
  saveSettings,
  serverStatus,
  startHosting,
  stopHosting,
  startTutorialServer,
  stopTutorialServer,
  type DiceSkin,
  type HostInfo,
  type Icons,
  type LanServer,
  type MatInfo,
  type RecordSummary,
  type Rejoin,
  type Settings,
} from './bridge';
import { landsOn } from './hold';
import { noHostSetup } from './hostSetup';
import { deckKinds, inLanguage, type CardInfo, type Kind } from './cards';
import { loadFonts } from './fonts';
import { language, languages, say, setCardLanguages, setLanguage, t } from './i18n';
import { setWordCards } from './words';
import { cardLanguagesOf } from './locale';
import { entriesFor, linkMarks, lookedAt, moveOf, restartCut, rolledBack, voteEnded, type Entry, type Looked, type Move, type Outcome } from './history';
import type { LinePart } from './stack';
import { seenOf } from './tutorial/checks';
import { advance, next as nextStep, skip as skipSteps, start as startSteps, type Run, type Step } from './tutorial/guide';
import { findTutorial } from './tutorial/tutorials';
import type { Box } from './zoom';
import { autoJoinStep, emptyLobby, forgotten, leftTable, lost, onMessage, remember, renamed, seatNameOf, type AutoJoin, type Screen, type ServerUp, type Session } from './lobby';
import { createAttempts, type Attempt } from './store/attempts';
import { waitForAnswer, type HelloWait } from './store/hello';
import { createSettingsQueue, type SettingsChange } from './store/settingsQueue';
import { Cancelled, connectFirst, disconnect, drop, send } from './net';
import { claim, claimEffect, claimed, forgetClaims, nextBeat } from './animations';
import { stopMarks } from './components/lunge';
import { lastRollAfter, type LastRoll } from './dice';
import { bonusSlot, chargedIn, createPlayback, effectsFor, hpOf, playedEnds, seenBefore, shopSlot, slotZone, type Death, type Effect } from './playback';
import { empty } from './presence';
import { animates, autoplayPause, clampStep, hideHands, replayUpdate, withoutRecordCards, withRecordCards, type Replaying, type ReplaySpeed } from './replay';
import { loadSounds, playSound, setSoundVolume } from './sounds';
import { endsGame } from './reconnect';
import { report } from './report';
import { createRetry } from './store/retry';
import { share } from './store/share';
import {
  httpBases,
  plainNames,
  protocolVersion,
  recordURL,
  wsURLs,
  type Create,
  type Envelope,
  type Hello,
  type Intent,
  type Msg,
  type Notice,
  type OptionView,
  type Presence,
  type Update,
} from './protocol';

export type { Screen } from './lobby';
import type { Block, CounterView } from './protocol';
import { setUiScale } from './uiScale';
import type { EffectList } from './stats';

// Zoom is the card shown large: on hover, or after a long press on touch
// (B-06). side is where it shows, away from the pointer.
export interface Zoom {
  ref: string;
  touch: boolean;
  // at is the hovered card or row; the zoom opens beside it (15.27).
  at: Box;
  // rise: a hand card's zoom rises from it instead (H-13).
  rise?: boolean;
  // grow: it grows out of the card, after a table card's wait (20.5).
  grow?: boolean;
  // why says why the player can't use the card now (15.29, F-17).
  why?: string;
  // caption goes below the card: who owns it, and the used ability's
  // words, highlighted (S-06, S-07).
  caption?: ZoomCaption;
  // outcome: what a history headline did, beside the card (15.90).
  outcome?: Outcome[];
  // swords: the outcome is an attack's, so swords stand before it, not
  // an arrow (20.21).
  swords?: boolean;
  // stats: why the card's stats are not its print, or what an effect of
  // this turn does, below the card (15.92, V-41).
  stats?: string[];
  // counters: the card's counters by kind, named below it, bottom right (18.15).
  counters?: CounterView[];
  // effects: every effect on a character's player, beside the card
  // (ADR 037 item 4, 18.32).
  effects?: ZoomEffects;
  // under: the cards under the zoomed card, beside it (19.244).
  under?: string[];
}

// ZoomEffects is a zoomed character's effect list and its title:
// "Effects on you", or another player's name.
export interface ZoomEffects extends EffectList {
  title: string;
}

export interface ZoomCaption {
  owner?: string;
  color?: string;
  ability?: string;
  // line says what a stack item without ability words did: whom an
  // attack roll was against, who dealt damage to whom (15.22).
  line?: LinePart[];
}

// Aiming is a click-started aim (15.25): the card, its play or use,
// the targets it may pick, and why anything else is wrong (15.33).
// A card already placed aims at its target prompt's options instead
// of a play or use (15.34).
export interface Aiming {
  source: number;
  intent?: Intent;
  choice?: Choice;
  targets: OptionView[];
  reason?: string;
}

// Why is a reason shown where the player clicked (15.29, F-18): a
// wrong aim, or a card or action they can't use now. n restarts its
// fade when the same reason shows again.
export interface Why {
  text: string;
  x: number;
  y: number;
  n: number;
}

// Aimed is a played card's target, kept until the target prompt.
export interface Aimed {
  step: number;
  target: OptionView;
}

// Playing is the effect on screen now; done ends it (playback.ts).
export interface Playing {
  effect: Effect;
  scale: number;
  key: number;
  done: () => void;
}

// Big is another player's card shown large (20.9): a played effect's
// card, kept after its effect ends, until it leaves or is sent away.
export interface Big {
  key: number;
  card: string;
  who: string;
  from: string[];
  to: string[];
  scale: number;
}

// Dropped is an own hand card played and held where it was let go
// (20.20): its object, its card, the step it was played at, and its box
// on screen then.
export interface Dropped {
  id: number;
  card: string;
  step: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

// Placed is a card a place effect left on its slot, at a screen point,
// until the next view is shown (19.3).
export interface Placed {
  key: number;
  card: string;
  x: number;
  y: number;
}

// Flight is a choice's cards on their way back to their deck (20.18).
export interface Flight {
  key: number;
  deck: Kind;
  scale: number;
  cards: { card: string; box: DOMRect }[];
  // under: the cards from this place on go to the bottom.
  under: number;
}

// Kept is a start-of-game pick after Confirm (20.22): the card waits
// at its place in the window, under zone, until playback flies it to
// its player from there. step is the update it was picked in.
export interface Kept {
  key: number;
  card: string;
  box: DOMRect;
  zone: string;
  step: number;
}

interface AppState extends Session {
  // playing is the event effect on screen, if any.
  playing: Playing | null;
  placed: Placed[];
  // big is another player's card shown large, if any (20.9).
  big: Big | null;
  // left is the sources of stack items whose card flew away; they hide
  // until the next view is shown (19.41).
  left: number[];
  // lifted is the table cards a dead card's flight took off their slot;
  // they hide until the next view is shown (19.73).
  lifted: number[];
  // charged is the cards a turn's recharge readied while its banner
  // shows; they show charged until the next view is shown (20.8).
  charged: number[];
  // history is the match so far, as this viewer saw it (7.9).
  history: Entry[];
  // moves name what each update did, for the Undo button (17.7); a
  // game without a rollback mode keeps none.
  moves: Move[];
  // lastRoll is the last roll shown, for the small die by the stack (15.63).
  lastRoll: LastRoll | null;
  // looking is the cards an effect lets this player look at, shown
  // until endLook (V-07).
  looking: Looked[];
  endLook: () => void;
  // receive handles one server message.
  receive: (env: Envelope) => void;
  // behind is set while updates wait to be shown: the player acts only
  // on the latest state.
  behind: boolean;
  // sent is the step an intent was sent at; actions wait for the next
  // update, or for the refusal.
  sent: number | null;
  // selected is the card whose action menu is open.
  selected: number | null;
  // explained holds why the card last asked about can't be used; a new
  // update clears it.
  explained: Block[];
  // explain asks the server why a card can't be used now (15.29).
  explain: (object: number) => void;
  act: (intent: Intent) => void;
  // aiming is the card the player aims with; its targets glow (15.25).
  aiming: Aiming | null;
  setAiming: (aiming: Aiming | null) => void;
  // held is the hand card the player drags now; the others see it held
  // (20.13).
  held: number | null;
  setHeld: (held: number | null) => void;
  // dropped is the own hand card played and held where it was let go,
  // until the server answers; once it leaves the hand it shrinks into
  // its stack row from there (20.20).
  dropped: Dropped | null;
  setDropped: (dropped: Dropped | null) => void;
  // flight and kept are a choice's cards after the pick (ChoiceBack.tsx).
  flight: Flight | null;
  kept: Kept | null;
  // cost is the price of the purchase option the pointer is on; the own
  // cents counter previews it (20.11). A new view forgets it.
  cost: number | null;
  setCost: (cost: number | null) => void;
  // why is the reason shown by the last refused click, if any.
  why: Why | null;
  showWhy: (text: string, x: number, y: number) => void;
  endWhy: () => void;
  // aimed is the target a card was aimed at, at the step its play was
  // sent; the target prompt that follows picks it (15.25).
  aimed: Aimed | null;
  // playAt sends a play and remembers its target.
  playAt: (intent: Intent, target: OptionView) => void;
  // takeAimed returns aimed and forgets it.
  takeAimed: () => Aimed | null;
  // waitTurn turns "wait for my turn" on or off (N-16).
  waitTurn: (on: boolean) => void;
  // rollBack asks to undo a step and every step after it (ADR 020). In
  // Soft it opens a vote; ask is the step's author asking the others.
  rollBack: (step: number, ask?: boolean) => void;
  // rollbackVote answers the open Soft vote (ADR 020, item 5).
  rollbackVote: (yes: boolean) => void;
  // rollbackCancel ends the vote this player opened (item 5.13).
  rollbackCancel: () => void;
  // jumped is set while the table shown came from a rollback: it shows
  // at once, with no animation (item 8.5).
  jumped: boolean;
  // presence is what the other seats point at now, by seat (15.36).
  presence: Record<number, Presence>;
  // sendPresence shares what this player points at (ADR 016).
  sendPresence: (p: Omit<Presence, 'seat'>) => void;
  // address is the server this app is connected to, for reconnecting.
  address: string;
  // reconnect says hello again with the seat's token (N-08).
  reconnect: () => Promise<void>;
  // reconnecting is set while the app reconnects by itself to a game
  // whose connection dropped (N-20); lostLong once it took long enough
  // for the "Connection lost" dialog.
  reconnecting: boolean;
  lostLong: boolean;
  // restarting is set when the server said it restarts (N-20).
  restarting: boolean;
  // notice is the server notice to show; endNotice closes it (N-20).
  notice: Notice | null;
  endNotice: () => void;
  // vote: kick the missing players, or wait for them (N-08).
  vote: (kick: boolean) => void;
  // saveRecord saves the finished game's record; it returns the file,
  // or '' when cancelled or failed (the error says why).
  saveRecord: () => Promise<string>;
  select: (id: number | null) => void;
  settings: Settings;
  // hosting is set while this app runs the game server.
  hosting: HostInfo | null;
  // connected is set while the socket to a server is open.
  connected: boolean;
  // cardSets are the sets this app has, sent in hello.
  cardSets: string[];
  // cards is the display data by ref; empty until loaded.
  cards: Map<string, CardInfo>;
  // languages are the Settings choices; the cards add theirs (16.10).
  languages: readonly string[];
  // dice are the dice looks (V-19); empty until loaded.
  dice: DiceSkin[];
  // mats are the mat images (V-24); empty until loaded or without images.
  mats: MatInfo[];
  // backs are the deck back images by kind (V-26); a missing kind is plain.
  backs: Map<Kind, string>;
  // icons are the game's own icon images (15.38); '' draws our own.
  icons: Icons;
  zoom: Zoom | null;
  loadCards: () => Promise<void>;
  setZoom: (zoom: Zoom | null) => void;
  show: (screen: Screen) => void;
  // playOpen: the main menu's Play group shows (M-06); it stays open
  // while the player is on its screens.
  playOpen: boolean;
  setPlayOpen: (open: boolean) => void;
  // path is the Play screen the player came by (M-03): its join screen
  // shows the LAN games or the Online servers.
  path: Path;
  openPath: (path: Path) => void;
  // rejoinable is the saved seat's game while its server says the seat
  // is still on: the menu offers Rejoin (15.99). null: none.
  rejoinable: { host: string; via: Rejoin['via'] } | null;
  // checkRejoin asks the saved seat's server whether it is still on; a
  // dead seat is forgotten, no answer keeps it for later.
  checkRejoin: () => Promise<void>;
  // rejoin takes the saved seat back, by the path it was joined by.
  rejoin: () => Promise<void>;
  loadSettings: () => Promise<void>;
  // patchSettings merges a change into the newest settings and saves
  // them, one save at a time (settingsQueue.ts); false when Go did not
  // store them, and the error says why. form: a form's own save, which
  // clears the error on screen; a save in the background never does.
  patchSettings: (change: SettingsChange, opts?: { form?: boolean }) => Promise<boolean>;
  // saveNickname saves the nickname if it changed (ST-06).
  saveNickname: (nickname: string) => Promise<boolean>;
  // joinServer connects to address and shows its game list. The
  // address goes to Recent unless recent is false (the LAN screen); a
  // token takes that seat back (15.97). join sits at that game once
  // the list comes; game '' takes the one open game (19.149).
  joinServer: (address: string, opts?: { recent?: boolean; token?: string; join?: { game: string; password?: string } }) => Promise<void>;
  // autoJoin is a LAN Join on its way; the LAN screen stays meanwhile.
  autoJoin: AutoJoin | null;
  // forgetServer drops an address from the Recent list (N-18).
  forgetServer: (address: string) => Promise<void>;
  // recentStatus is the last check of each Recent server, by address
  // (15.100); an address is missing while it is asked.
  recentStatus: Partial<Record<string, ServerUp>>;
  // checkRecent asks every Recent server at once whether it is up; each
  // answer fills its row as it comes.
  checkRecent: () => Promise<void>;
  // lan is the last search for games on the local network (N-13).
  lan: { searching: boolean; found: LanServer[]; error: string };
  findLanGames: () => Promise<void>;
  // host runs the server in this app and opens a game on it; sets
  // defaults to every set this app has.
  host: (game: Omit<Create, 'sets'> & { sets?: string[] }) => Promise<void>;
  // createGame opens a game on the connected server, which runs
  // elsewhere (N-17); sets defaults to every set this app has.
  createGame: (game: Omit<Create, 'sets'> & { sets?: string[] }) => void;
  // hostSaved runs the server in this app and shows its games and saved
  // games, to continue one (N-11).
  hostSaved: () => Promise<void>;
  // saveGame saves the running game; only the host may (N-11).
  saveGame: () => void;
  // endGame ends the running game for everyone; only the host may (19.84).
  endGame: () => void;
  // joinGame sits down at a game; a locked one needs its password.
  joinGame: (game: string, password?: string) => void;
  loadSave: (save: string) => void;
  setReady: (ready: boolean) => void;
  // seatBot seats a bot of the level, changes its level, or with level
  // '' takes it away; the host only (ADR 033, Decision 10.4).
  seatBot: (seat: number, level: string) => void;
  // swapSeats swaps two of lobby seats 1–3 of a 2 vs 2 table before the
  // start: people, bots and free seats alike; the host only (ADR 040).
  swapSeats: (a: number, b: number) => void;
  // pick picks one of the player's draft offers (GS-01, 14.11).
  pick: (card: string) => void;
  leaveTable: () => Promise<void>;
  // replay is the record watched on the table (10.2, ADR 031); null in
  // a game. Nobody sits at it: the table shows replay.seat at the bottom.
  replay: Replaying | null;
  // watch puts an opened record on the table, at its first step.
  watch: (summary: RecordSummary) => Promise<void>;
  // replayTo shows step index: one step forward plays its effects,
  // any other move shows its view at once (ADR 031, 4). It pauses.
  // The step shown moves once the step is there; a newer replayTo drops
  // the moves still on their way.
  replayTo: (index: number) => Promise<void>;
  // replayStep goes by steps from where the moves before it end, so two
  // quick clicks are two steps.
  replayStep: (by: 1 | -1) => Promise<void>;
  // replayPlay starts or stops the autoplay (ADR 031, 4.1, 4.6).
  replayPlay: (on: boolean) => void;
  replaySpeed: (speed: ReplaySpeed) => void;
  // replayHands shows or hides every hand (RP-04, 10.3): the step on
  // screen shows again at once, as after a jump. It pauses.
  replayHands: (show: boolean) => Promise<void>;
  // replayBar shows or hides the replay bar (ADR 031, 4.9); a small
  // button brings it back. It never pauses the autoplay.
  replayBar: (show: boolean) => void;
  // replaySeat shows the table from that player's seat (ADR 031, 4.10):
  // the step on screen is drawn again at once; autoplay goes on.
  replaySeat: (seat: number) => Promise<void>;
  // leaveReplay goes back to the records list.
  leaveReplay: () => void;
  // quit closes the connection, stops hosting, and goes to the menu,
  // or to another screen: the join screen, one level up from its games.
  quit: (to?: Screen) => Promise<void>;
  // redraw is the crash screen's "Back to the table" (37.6): what plays
  // stops, the updates still queued go, and the server is asked for the
  // state. game is another object once there is one to draw.
  redraw: () => void;
  // crashMenu is its "Main menu": quit, and no question stays open.
  crashMenu: () => void;
  // tutorial is the running tutorial's id (ADR 043); '' outside one.
  // Leaving it stops the tutorial server.
  tutorial: string;
  // startTutorial runs the app's tutorial server, starts tutorial id
  // there and shows its guide; an error shows in store.error.
  startTutorial: (id: string) => Promise<void>;
  // tutorialOffered keeps the first start's answer to the tutorial
  // offer (ADR 043, Decision 6): it never asks again.
  tutorialOffered: () => Promise<void>;
  // guide is the tutorial shown over the table (ADR 043, Decision 5);
  // null: none.
  guide: Run | null;
  // guideLooked are the cards whose zoom opened in the guide's step,
  // by card ref: a hover step ends once its zoom closed again (30.6).
  guideLooked: string[];
  // startGuide shows a step list from its first step.
  startGuide: (steps: readonly Step[]) => void;
  // guideCheck ends the action steps whose check holds on the store.
  guideCheck: () => void;
  // guideNext is "Next" on a text step, or on a hold step once its state
  // held (30.9); after the last one the guide ends, and a tutorial game
  // is left for the menu.
  guideNext: () => void;
  // guideSkip is "Skip tutorial": the last step, which says where the
  // tutorial is found again.
  guideSkip: () => void;
  // guideExit is "Exit": the guide ends and the player leaves the game.
  guideExit: () => Promise<void>;
  // closeAsk is set while the app asks whether to close: friends play
  // the game it hosts (35.15). Go asks for it as the window closes.
  closeAsk: boolean;
  askClose: () => void;
  // stayOpen keeps the app open; nothing changes.
  stayOpen: () => void;
  // closeAnyway stops hosting, so Go no longer asks, and closes the app.
  closeAnyway: () => Promise<void>;
}

// Path is a way to play from the main menu's Play group (M-03).
export type Path = 'lan' | 'online';

// noSeat is a forgotten saved seat.
const noSeat: Rejoin = { address: '', token: '', game: '', via: '' };

// seatOf is this player's seat: the game seat once the server named it
// (19.254), else the table's, or, for an app that came back to a running
// game after a restart, the welcome's.
export function seatOf(s: Pick<Session, 'lobby'>): number {
  return s.lobby.seat ?? s.lobby.table?.you ?? Math.max(s.lobby.welcome?.seat ?? 0, 0);
}

// viewerOf is the seat the game's words and effects are told for: none
// (-1) while a record plays, so they name every player (10.2).
export function viewerOf(s: Pick<Session, 'lobby'> & { replay: Replaying | null }): number {
  return s.replay ? -1 : seatOf(s);
}

// messageOf turns a rejected call into a message for the player. Wails
// rejects with Go's error string: a message as JSON when Go has words
// for it (ADR 021), else the error's own words.
export function messageOf(e: unknown): string {
  const text = typeof e === 'string' ? e : e instanceof Error ? e.message : undefined;
  if (text === undefined) {
    return t('error.unknown');
  }
  const m = goMsgs(text)?.[0];
  return m ? say(m, plainNames) : text;
}

// deckRatiosText says why the deck ratios can't be used (GS-07): Go's
// head line, with the short groups' lines joined into it.
export function deckRatiosText(why: string): string {
  const msgs = goMsgs(why) ?? [];
  const head = msgs.at(0);
  if (!head) {
    return why;
  }
  const list = msgs
    .slice(1)
    .map((g) => say(g, plainNames))
    .join(', ');
  return say({ ...head, args: { ...head.args, groups: list } }, plainNames);
}

// goMsgs reads messages Go sent as JSON text: one, or a list; else null.
export function goMsgs(text: string): Msg[] | null {
  if (!text.startsWith('{"key"') && !text.startsWith('[{"key"')) {
    return null;
  }
  try {
    const v: unknown = JSON.parse(text);
    const list = Array.isArray(v) ? v : [v];
    return list.filter((m): m is Msg => typeof m === 'object' && m !== null && typeof (m as Msg).key === 'string');
  } catch {
    return null;
  }
}

// presenceLife is how long a presence shows without being renewed, in
// ms; presenceRenew is how often a sender renews a still one.
export const presenceLife = 5000;
export const presenceRenew = 2000;

// dropConnection is for tests: it fails the connection as the network
// would, so reconnecting can be checked.
export const dropConnection = drop;

// cardsInLanguage names the cards in the language t() uses now.
function cardsInLanguage(cards: Map<string, CardInfo>): Map<string, CardInfo> {
  return new Map([...cards].map(([ref, c]) => [ref, inLanguage(c, language())]));
}

// onTable is an update for the table: the parts of its view and seats
// that prev, the update there now, has too are prev's objects, so only
// what changed is drawn (37.19). The update itself is always another
// object: it is news, even when its view is the same.
function onTable(prev: Update | null, u: Update): Update {
  return { ...u, view: share(prev?.view, u.view), seats: share(prev?.seats, u.seats) };
}

// freshStep is what one update's effects leave on the table until its
// view shows.
const freshStep = () => ({ placed: [], left: [], lifted: [], charged: [], cost: null }) satisfies Partial<AppState>;

// freshScreen is a table with nothing on it that belongs to its last
// steps: a rollback and a replay's jump show such a one.
const freshScreen = () =>
  ({
    ...freshStep(),
    big: null,
    lastRoll: null,
    looking: [],
    aiming: null,
    aimed: null,
    selected: null,
    sent: null,
    zoom: null,
    dropped: null,
    flight: null,
    kept: null,
  }) satisfies Partial<AppState>;

// freshTable is the table before a game: the app starts with it, and
// every way out of a game leaves it behind. A field of the game goes
// here; leave.test.ts fails for one that is missing.
const freshTable = () =>
  ({
    ...freshScreen(),
    game: null,
    replay: null,
    playing: null,
    history: [],
    moves: [],
    behind: false,
    jumped: false,
    explained: [],
    held: null,
    why: null,
    presence: {},
    restarting: false,
  }) satisfies Partial<AppState>;

export const useApp = create<AppState>()((set, get) => {
  let effectKey = 0;
  // names reads players from an update and cards from the card data.
  const names = (u: Update) => ({
    player: (p: number) => seatNameOf(u.seats, p),
    card: (ref: string) => get().cards.get(ref)?.name ?? ref,
  });
  // diedAt is where each dead card died, by its held object, until it
  // flies to the discard or a soul (19.73).
  const diedAt = new Map<number, Death>();
  // toldBy is what an update adds to the match's words: the history, the
  // moves, the last roll and the cards looked at.
  const toldBy = (s: AppState, u: Update): Partial<AppState> => {
    // A rollback greys the undone entries and adds its row (ADR 020).
    // A vote that ended with no rollback gets a row too (item 5).
    // A server restart that cut the history gets a row (item 10.6).
    const kept = u.rollback_cut ? restartCut(s.history, u.rollback_cut, u.view.turn.number) : s.history;
    const history = u.rollback
      ? rolledBack(kept, u.rollback, u.step, u.view.turn.number, viewerOf(s), names(u))
      : u.rollback_end
        ? voteEnded(kept, u.rollback_end, u.view.turn.number, viewerOf(s), names(u))
        : kept;
    const entries = entriesFor(
      u.events ?? [],
      s.game?.view.turn.number ?? u.view.turn.number,
      viewerOf(s),
      names(u),
      (history.at(-1)?.key ?? 0) + 1,
      u.view,
    );
    // Each entry keeps the first step of its update: a rollback's target.
    const first = s.game ? s.game.step + 1 : u.step;
    // The moves, for the Undo button: a rollback forgets those it
    // undid (17.7).
    const r = u.rollback;
    const moves = u.rollback_mode
      ? [...s.moves.filter((m) => !r || m.from < r.to), moveOf(u.events ?? [], entries, first, u.step, viewerOf(s), names(u))]
      : [];
    const looked = lookedAt(u.events ?? [], viewerOf(s), shownByChoices(s.game, u, viewerOf(s)));
    return {
      history: linkMarks(history, entries.map((e) => ({ ...e, step: first }))),
      moves,
      ...(u.rollback ? {} : { lastRoll: lastRollAfter(s.lastRoll, u.events ?? []), ...(looked.length > 0 ? { looking: looked } : {}) }),
    };
  };
  const failed = (e: unknown) => {
    report('playback', e);
  };
  const playback = createPlayback({
    begin: nextBeat,
    failed,
    show: (u) => {
      // An error in the words costs only them: the view shows (FR-12).
      let told: Partial<AppState> = {};
      try {
        told = toldBy(get(), u);
      } catch (e) {
        failed(e);
      }
      // A rollback jumps to the restored table: no animation, and what
      // the undone steps left on screen goes (ADR 020, item 8.5).
      if (u.rollback) {
        stopMarks();
      }
      // A played card's flight to its own place brings it there, unless
      // an effect just did (FR-44).
      const { dropped, game } = get();
      const lands = dropped && game && !u.rollback ? landsOn(dropped, game.view, u.view, viewerOf(get())) : null;
      if (dropped && lands && !claimed(dropped.card, 'arrive')) {
        claim(dropped.card, 'arrive', 'hand-play', lands);
      }
      set({
        ...(u.rollback ? freshScreen() : freshStep()),
        ...told,
        game: onTable(get().game, u),
        behind: playback.pending() > 0,
        jumped: u.rollback !== undefined,
      });
    },
    run: (effect, scale) =>
      new Promise((resolve) => {
        // A card that leaves the stack is gone from it, even when its
        // fly is skipped (19.41).
        const leaves = effect.kind === 'fly' ? effect.leaves : undefined;
        if (leaves !== undefined) {
          set((s) => ({ left: [...s.left, leaves] }));
        }
        const lifts = effect.kind === 'fly' ? effect.lifts : undefined;
        if (lifts !== undefined) {
          set((s) => ({ lifted: [...s.lifted, lifts] }));
        }
        // A turn's recharge readies its cards as the banner shows (20.8).
        const charges = effect.kind === 'turn' ? effect.charges : undefined;
        if (charges) {
          set((s) => ({ charged: [...s.charged, ...charges] }));
        }
        // A big played card goes when the middle is needed (20.9).
        const big = get().big;
        if (big && playedEnds(effect, big.card)) {
          set({ big: null });
        }
        // A clashing effect is logged and skipped (19.6).
        if (!claimEffect(effect)) {
          resolve();
          return;
        }
        const key = ++effectKey;
        const done = () => {
          window.clearTimeout(timer);
          if (get().playing?.key === key) {
            set({ playing: null });
          }
          resolve();
        };
        // An effect that never ends (its screen closed) must not block.
        const timer = window.setTimeout(done, 3000 * scale + 1000);
        set({ playing: { effect, scale, key, done } });
      }),
    // A rollback plays no effects (ADR 020, item 8.5); the dead cards
    // it undid are forgotten.
    effects: (u) => {
      if (u.rollback) {
        diedAt.clear();
        return [];
      }
      return effectsFor(u.events ?? [], {
        card: (ref) => get().cards.get(ref),
        name: names(u).player,
        character: (p) => u.view.players.find((x) => x.id === p)?.character.id,
        slot: (id) => slotZone(u.view, id),
        before: (id) => {
          const view = get().game?.view;
          return view ? slotZone(view, id) : undefined;
        },
        shopBefore: (ref) => {
          const view = get().game?.view;
          return view ? shopSlot(view, ref) : undefined;
        },
        bonusBefore: (ref) => {
          const view = get().game?.view;
          return view ? bonusSlot(view, ref) : undefined;
        },
        diedAt,
        seen: (ref, object) => seenBefore(get().game, ref, object),
        roll: (stack) => get().game?.view.stack?.find((it) => it.id === stack)?.roll,
        hpAfter: (e) => hpOf(u.view, e),
        charged: (p) => chargedIn(u.view, p),
        you: viewerOf(get()),
        looking: (deck) => {
          const w = get().game?.view.waiting;
          return w?.look !== undefined && deckKinds[w.look.deck ?? 0] === deck && w.player === viewerOf(get());
        },
      });
    },
    speed: () => get().settings.animation,
    rate: () => get().replay?.speed ?? 1,
    shown: () => get().game,
  });
  // keepSeat keeps the table's seat token in the settings, so the app
  // can take the seat back after a restart (N-08).
  const keepSeat = () => {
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
  };
  // endedGame is the forgotten seat's game, for its record download.
  let endedGame = '';
  // forgetSeat drops the saved seat: its game ended, or the player left
  // it on purpose (15.99). A crash or a closed window keeps it. token
  // drops that seat only, not one saved meanwhile.
  const forgetSeat = (token?: string) => {
    set({ rejoinable: null });
    void get().patchSettings(({ rejoin }) => {
      if (!rejoin.token || (token !== undefined && rejoin.token !== token)) {
        return null;
      }
      endedGame = rejoin.game;
      return { rejoin: noSeat };
    });
  };
  // ending: this app ended its game; its own notice is not shown (19.84).
  let ending = false;
  // serverStep is the newest step an update came at; explainedStep the
  // step the explained reasons were answered at (15.29).
  let serverStep = -1;
  let explainedStep = -1;
  // seated: the player sits at a table or plays a game.
  const seated = () => get().screen === 'game' || get().lobby.table !== null;

  // serverURL is the WebSocket URL that opened for address: wss:// or
  // ws:// (8.18). The record download follows its scheme.
  let serverURL = '';
  // speak turns to a language: t() reads it when the screens draw again.
  // It gives the cards named in it; the same ones when the app speaks it
  // already, as a new card map draws every card (37.19).
  const speak = (lang: string): Map<string, CardInfo> => {
    const before = language();
    setLanguage(lang);
    return language() === before ? get().cards : cardsInLanguage(get().cards);
  };
  // queueSettings saves the settings, one change after another; each
  // applies at once, without a restart.
  const queueSettings = createSettingsQueue(
    () => get().settings,
    async (s) => {
      const saved = await saveSettings(s);
      const before = get().settings;
      const cards = speak(saved.language);
      setSoundVolume(saved.volume);
      setUiScale(saved.scale);
      set({ settings: saved, cards });
      if (saved.fullscreen !== before.fullscreen) {
        setFullscreen(saved.fullscreen);
      }
    },
  );
  // changeRecent changes the Recent list; the same list saves nothing.
  const changeRecent = (change: (recent: Settings['recent']) => Settings['recent']) =>
    get().patchSettings((s) => {
      const recent = change(s.recent);
      return recent === s.recent ? null : { recent };
    });
  // statusRound counts the Recent checks; a late answer of an older one
  // is dropped.
  let statusRound = 0;
  // nameServer keeps the name from the server's welcome on its Recent
  // entry (N-18).
  const nameServer = (address: string, name: string) => {
    void changeRecent((recent) => renamed(recent, address, name));
  };

  // A seat's presence goes when it is not renewed in time: a lost
  // message never leaves an arrow behind. Senders renew it sooner.
  const presenceTimers = new Map<number, number>();
  const forget = (seat: number) => {
    window.clearTimeout(presenceTimers.get(seat));
    presenceTimers.delete(seat);
    set((s) => ({ presence: Object.fromEntries(Object.entries(s.presence).filter(([k]) => Number(k) !== seat)) }));
  };
  const clearPresence = () => {
    for (const t of presenceTimers.values()) {
      window.clearTimeout(t);
    }
    presenceTimers.clear();
    set({ presence: {} });
  };

  // stopEffects stops what plays, on the table and over it: the queue,
  // the update playing now, its effect, and every mark.
  const stopEffects = () => {
    playback.cancel();
    get().playing?.done();
    stopMarks();
    diedAt.clear();
    forgetClaims();
  };

  // leaveGame leaves nothing of a game, played or watched. Every way out
  // of one runs it. The next game counts its steps from 0 again, and a
  // step the old one acted at would hold its buttons (19.227).
  const leaveGame = () => {
    stopEffects();
    clearPresence();
    serverStep = -1;
    explainedStep = -1;
    set(freshTable());
  };

  // A replay's moves (10.2). opened counts the records opened and
  // closed, so a late answer for another one is dropped; moved counts
  // the jumps, so a move before a newer jump is dropped; played counts
  // the autoplay runs, so a paused one stops.
  let opened = 0;
  let moved = 0;
  let played = 0;
  // taking is the last takeStep; the next one waits for it.
  let taking: Promise<unknown> = Promise.resolve();
  // takeStep takes the replay to step to(at), and only then moves at, so
  // the bar and the table agree (FR-15). Steps are read one at a time, so
  // their answers never swap (FR-16); to is asked when its turn comes,
  // and null means nothing to do. One step forward plays its effects; any
  // other move, or the same step again, shows its view at once. hands
  // switches Show hands with it. It gives the step, or null when it was
  // not taken: a failed read says why in error.
  const takeStep = (to: (at: number) => number | null, live: () => boolean, hands?: boolean): Promise<Update | null> => {
    const record = opened;
    const counts = () => record === opened && live();
    const turn = taking.then(async () => {
      const r = get().replay;
      const at = r && counts() ? to(r.at) : null;
      if (at === null) {
        return null;
      }
      try {
        const step = await recordStep(at);
        const now = get().replay;
        if (!now || !counts()) {
          return null;
        }
        const show = hands ?? now.hands;
        const all = replayUpdate(step, now.summary);
        const u = show ? all : hideHands(all);
        set({ replay: { ...now, at, hands: show }, error: '' });
        // A step forward plays on after what still plays; a jump stops it.
        if (animates(now.at, at)) {
          playback.push(u);
        } else {
          showAt(u);
        }
        return u;
      } catch (e) {
        if (counts()) {
          set({ error: messageOf(e) });
        }
        return null;
      }
    });
    taking = turn;
    return turn;
  };
  // goingTo is where a move ends: inside the record; null for no move.
  const goingTo = (index: number, at: number): number | null => {
    const to = clampStep(index, get().replay?.summary.steps ?? 1);
    return to === at ? null : to;
  };
  // pauseReplay stops the autoplay; the step it is reading is dropped.
  const pauseReplay = () => {
    played++;
    set((s) => (s.replay ? { replay: { ...s.replay, playing: false } } : {}));
  };
  // showAt shows a step's view at once, with no effects (ADR 031, 4.3):
  // what earlier steps left on screen goes, and the history keeps only
  // the rows up to it.
  const showAt = (u: Update) => {
    stopEffects();
    set((s) => ({
      ...freshScreen(),
      game: onTable(s.game, u),
      jumped: true,
      behind: false,
      history: s.history.filter((e) => (e.step ?? 0) <= u.step),
      error: '',
    }));
  };
  // autoplay plays step after step until a pause, the end, or a step that
  // can't be read: each step's effects, then a short pause (ADR 031, 4.6).
  const autoplay = async () => {
    const run = ++played;
    const on = () => run === played && get().replay?.playing === true;
    while (on()) {
      const u = await takeStep((at) => goingTo(at + 1, at), on);
      if (!on()) {
        return;
      }
      if (!u) {
        pauseReplay();
        return;
      }
      await playback.idle();
      const wait = autoplayPause(u.events?.length ?? 0, get().replay?.speed ?? 1);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  };

  // open connects to address and says hello; the server answers with
  // welcome and its game list.
  // attempts knows which connection attempt counts (FR-05).
  const attempts = createAttempts();
  // leaveAttempt cancels the attempt on its way, as its screen closes:
  // no late answer pulls the player to a table.
  const leaveAttempt = () => {
    if (attempts.leave()) {
      disconnect();
      set({ connected: false, autoJoin: null, tutorial: '', lobby: emptyLobby });
    }
  };

  // startHost runs the server in this app; null when it cannot, or when
  // the player left meanwhile.
  async function startHost(me: Attempt): Promise<HostInfo | null> {
    try {
      const info = await startHosting();
      if (!me.live()) {
        // A newer attempt to host, or its game, uses the same server.
        if (attempts.kind() !== 'host' && !get().hosting) {
          await stopHosting().catch(() => undefined);
        }
        return null;
      }
      set({ hosting: info });
      return info;
    } catch (e) {
      if (me.live()) {
        set({ error: messageOf(e) });
      }
      return null;
    }
  }
  // hostHere runs the server in this app and connects to it; false when
  // it did not work out, and then no server is left running.
  async function hostHere(): Promise<boolean> {
    const me = attempts.begin('host');
    const info = await startHost(me);
    const ok = info !== null && (await open(`127.0.0.1:${String(info.port)}`, me)) === 'ok';
    me.end();
    if (info && !ok && attempts.kind() !== 'host' && get().hosting) {
      set({ hosting: null });
      await stopHosting().catch(() => undefined);
    }
    return ok;
  }

  // retry reconnects by itself to a game whose connection dropped.
  const retry = createRetry({
    attempt: async () => {
      const token = get().lobby.welcome?.token;
      if (!token) {
        return true;
      }
      const me = attempts.begin('reconnect');
      const outcome = await open(get().address, me, token);
      me.end();
      return outcome !== 'again';
    },
    on: (state) => {
      set(state.reconnecting ? state : { ...state, restarting: false });
    },
  });

  // gameOver leaves a game the server ended, or no longer has a seat
  // in, for the game list; n says why.
  const gameOver = (n: Notice) => {
    set({ notice: n });
    if (get().tutorial) {
      void get().quit(); // nothing to go back to: the menu (30.4)
      return;
    }
    forgetSeat();
    retry.stop();
    leaveGame();
    set((s) => leftTable(s));
  };

  // dropped: the server or the network closed the connection.
  const dropped = () => {
    // A game keeps its table and history, to reconnect to.
    if (get().screen !== 'game') {
      leaveGame();
    }
    clearPresence();
    set((s) => ({ ...lost(s), connected: false, autoJoin: null }));
    const s = get();
    if (s.screen === 'game' && !s.game?.view.over && s.lobby.welcome?.token) {
      retry.start();
    }
  };

  // open connects to address, says hello and waits for the answer
  // (hello.ts). A token takes its seat back; without one, a restarted
  // app still holds the seat of its last game there. The outcomes: ok,
  // connected; again, a later try may work; refused, it will not;
  // stopped, the player left or a newer attempt began.
  async function open(address: string, me: Attempt, token = seatAt(address)): Promise<'ok' | 'again' | 'refused' | 'stopped'> {
    const urls = wsURLs(address);
    if (!urls) {
      set({ error: t('error.bad_address') });
      return 'refused';
    }
    // failed leaves the server and shows why; a game keeps its table.
    const failed = (error: string) => {
      disconnect();
      set((s) => ({ connected: false, error, lobby: s.screen === 'game' ? s.lobby : emptyLobby }));
    };
    let wait: HelloWait | null = null;
    try {
      const [versions, sets] = await Promise.all([getVersions(), getCardSets()]);
      if (!me.live()) {
        return 'stopped';
      }
      const url = await connectFirst(urls, {
        message: (env) => {
          // A kick shows as its own notice, not as an error.
          if (wait?.read(env) !== 'kicked') {
            get().receive(env);
          }
        },
        close: () => {
          if (wait?.waiting()) {
            wait.close();
          } else {
            dropped();
          }
        },
        // The lobby knows no resync; it sends its list on every change.
        unreadable: () => {
          if (get().screen === 'game') {
            send('resync', {});
          }
        },
      });
      if (!me.live()) {
        return 'stopped';
      }
      serverURL = url;
      // A reconnect keeps the table it comes back to.
      set(token ? { address, error: '' } : { address, cardSets: sets, lobby: emptyLobby, error: '' });
      const hello: Hello = {
        protocol: protocolVersion,
        app: versions.app,
        name: get().settings.nickname,
        role: 'player',
        sets,
        ...(token ? { token } : {}),
        dice: get().settings.dice,
      };
      wait = waitForAnswer(send('hello', hello));
      const answer = await wait.result;
      if (!me.live()) {
        return 'stopped';
      }
      switch (answer) {
        case 'lobby':
          // The seat it came back for is gone (FR-06).
          if (get().screen === 'game') {
            gameOver({ kind: 'game_gone' });
            if (!me.live()) {
              return 'stopped'; // a tutorial goes to the menu
            }
          }
          set({ connected: true });
          return 'ok';
        case 'seat':
          set({ connected: true });
          return 'ok';
        case 'kicked':
          // The server closed the connection; the game list needs a new
          // one, without the seat.
          disconnect();
          gameOver({ kind: 'kicked' });
          return me.live() ? await open(address, me, '') : 'stopped';
        case 'refused':
          failed(get().error);
          return 'refused';
        case 'full':
          failed(get().error);
          return 'again';
        case 'closed':
          failed(get().error || t('lobby.lost'));
          return 'again';
        case 'silent':
          failed(t('error.no_connection'));
          return 'again';
      }
    } catch (e) {
      if (!me.live() || e instanceof Cancelled) {
        return 'stopped';
      }
      set({ error: messageOf(e) });
      return 'again';
    }
  }
  // seatAt is the saved seat's token at address; '' when it is elsewhere.
  function seatAt(address: string): string {
    const { rejoin } = get().settings;
    return rejoin.address === address ? rejoin.token : '';
  }

  return {
    ...freshTable(),
    endLook: () => {
      set({ looking: [] });
    },
    explain: (object) => {
      send('explain', { object });
    },
    receive: (env) => {
      if (env.type === 'table' || env.type === 'saved') {
        leaveGame();
      }
      set((s) => onMessage(s, env));
      const auto = get().autoJoin;
      if (auto) {
        const step = autoJoinStep(auto, env);
        set({ autoJoin: step.next });
        if (step.join) {
          send('join', step.join);
        }
        // A failed LAN Join leaves the server: the LAN screen shows why.
        if (step.fail) {
          disconnect();
          set({ connected: false, lobby: emptyLobby, screen: 'join' });
        }
      }
      if (env.type === 'explained') {
        set({ explained: env.data.blocked });
        explainedStep = serverStep;
      }
      if (env.type === 'update') {
        const step = env.data.step;
        serverStep = step;
        // Reasons hold until the step moves: other updates at the same
        // step change nothing they say.
        set(step === explainedStep ? { behind: true } : { behind: true, explained: [] });
        playback.push(env.data);
        if (env.data.view.over && !get().tutorial) {
          forgetSeat();
        }
      }
      if (env.type === 'error') {
        set({ sent: null, aimed: null });
      }
      if (env.type === 'table') {
        set({ aiming: null, aimed: null });
        keepSeat();
      }
      if (env.type === 'welcome') {
        nameServer(get().address, env.data.name ?? '');
        // An intent sent on the old connection gets no answer on this
        // one: the resync shows whether it was played (19.86).
        set({ sent: null });
      }
      if (env.type === 'restarting') {
        set({ restarting: true });
      }
      if (env.type === 'notice') {
        const n = env.data;
        const mine = ending && n.kind === 'game_ended';
        ending = false;
        if (endsGame(n)) {
          gameOver(n);
        }
        set({ notice: mine ? null : n });
      }
      if (env.type === 'presence') {
        const p = env.data;
        if (empty(p)) {
          forget(p.seat);
          return;
        }
        window.clearTimeout(presenceTimers.get(p.seat));
        presenceTimers.set(
          p.seat,
          window.setTimeout(() => {
            forget(p.seat);
          }, presenceLife),
        );
        set((s) => ({ presence: { ...s.presence, [p.seat]: p } }));
      }
    },
    act: (intent) => {
      send('intent', { intent });
      set({ sent: get().game?.step ?? null, selected: null, error: '' });
    },
    setAiming: (aiming) => {
      const s = get();
      // Every new step ends the aim. With none, a set as the table is
      // drawn would make React ask every changed part again (37.19).
      if (s.aiming !== aiming || s.selected !== null) {
        set({ aiming, selected: null });
      }
    },
    setHeld: (held) => {
      set({ held });
    },
    setDropped: (dropped) => {
      set({ dropped });
    },
    setCost: (cost) => {
      if (get().cost !== cost) {
        set({ cost });
      }
    },
    showWhy: (text, x, y) => {
      // A refusal sounds as it shows (20.20, ADR 027 "Playing from the hand" 11).
      playSound('playRefused');
      set((s) => ({ why: { text, x, y, n: (s.why?.n ?? 0) + 1 } }));
    },
    endWhy: () => {
      set({ why: null });
    },
    playAt: (intent, target) => {
      get().act(intent);
      set({ aiming: null, aimed: { step: get().game?.step ?? 0, target } });
    },
    takeAimed: () => {
      const { aimed } = get();
      set({ aimed: null });
      return aimed;
    },
    waitTurn: (on) => {
      send('wait_turn', { on });
    },
    rollBack: (step, ask) => {
      send('rollback', ask ? { step, ask } : { step });
      // Godmode's rollback is a new step; a Soft vote keeps the step,
      // so it would never clear sent.
      const g = get().game;
      set({ sent: g?.rollback_mode === 'god' ? g.step : get().sent, error: '' });
    },
    rollbackVote: (yes) => {
      send('rollback_vote', { yes });
    },
    rollbackCancel: () => {
      send('rollback_cancel', {});
    },
    sendPresence: (p) => {
      if (get().lobby.welcome?.presence) {
        send('presence', p);
      }
    },
    address: '',
    reconnect: async () => {
      const token = get().lobby.welcome?.token;
      if (!token) {
        return;
      }
      if (retry.active()) {
        await retry.now();
      } else {
        retry.start();
      }
    },
    reconnecting: false,
    lostLong: false,
    notice: null,
    endNotice: () => {
      set({ notice: null });
    },
    vote: (kick) => {
      send('vote', { kick });
    },
    saveRecord: async () => {
      const s = get();
      const link = recordURL(serverURL, s.lobby.table?.game ?? (s.settings.rejoin.game || endedGame), s.lobby.welcome?.token ?? '');
      if (!link) {
        return '';
      }
      try {
        return await saveRecord(link);
      } catch (e) {
        set({ error: messageOf(e) });
        return '';
      }
    },
    select: (id) => {
      set({ selected: id });
    },
    screen: 'splash',
    lobby: emptyLobby,
    error: '',
    settings: {
      nickname: '',
      recent: [],
      animation: 'normal',
      fullscreen: false,
      mat: '',
      dice: 'tear',
      no_end_turn_ask: false,
      rejoin: { address: '', token: '', game: '', via: '' },
      host: noHostSetup,
      lan_address: '',
      language: '',
      volume: 100,
      scale: 100,
      tutorial_offered: false,
    },
    hosting: null,
    lan: { searching: false, found: [], error: '' },
    connected: false,
    cardSets: [],
    cards: new Map(),
    languages: languages(),
    dice: [],
    mats: [],
    backs: new Map(),
    icons: { coin: '', sword: '', banner: '', sky: [] },
    loadCards: async () => {
      try {
        const [list, dice, mats, backs, icons, fonts, sounds] = await Promise.all([
          getCards(),
          getDice(),
          getMats(),
          getBacks(),
          getIcons(),
          getFonts(),
          getSounds(),
        ]);
        loadFonts(fonts);
        loadSounds(sounds);
        // A saved card-only language shows once its cards are known.
        const langs = setCardLanguages(cardLanguagesOf(list));
        // An ability's words are found in these cards' texts (29.11).
        setWordCards(new Map(list.map((c) => [c.ref, c])));
        set({
          languages: langs,
          cards: new Map(list.map((c) => [c.ref, inLanguage(c, language())])),
          dice,
          mats,
          backs: new Map(backs.filter((b) => b.image !== '').map((b) => [b.kind, b.image])),
          icons,
        });
      } catch (e) {
        set({ error: t('error.card_data', { error: messageOf(e) }) });
      }
    },
    setZoom: (zoom) => {
      set({ zoom });
    },
    show: (screen) => {
      leaveAttempt();
      set({ screen, error: '', zoom: null });
    },
    playOpen: false,
    setPlayOpen: (open) => {
      set({ playOpen: open });
    },
    path: 'lan',
    openPath: (path) => {
      leaveAttempt();
      set({ path, screen: 'join', error: '', zoom: null });
    },
    rejoinable: null,
    checkRejoin: async () => {
      const r = get().settings.rejoin;
      const bases = r.token ? httpBases(r.address) : null;
      if (!bases) {
        set({ rejoinable: null });
        return;
      }
      try {
        const seat = await checkSeat(bases, r.token);
        if (get().settings.rejoin.token !== r.token) {
          return; // another seat was saved meanwhile
        }
        if (seat.live) {
          set({ rejoinable: { host: seat.host, via: r.via } });
        } else {
          forgetSeat(r.token);
        }
      } catch {
        set({ rejoinable: null });
      }
    },
    rejoin: async () => {
      const r = get().settings.rejoin;
      if (!r.token) {
        return;
      }
      set({ rejoinable: null });
      get().openPath(r.via || 'online');
      await get().joinServer(r.address, { token: r.token, recent: r.via !== 'lan' });
    },
    loadSettings: async () => {
      try {
        const s = await getSettings();
        const cards = speak(s.language);
        setSoundVolume(s.volume);
        setUiScale(s.scale);
        set({ settings: s, cards });
      } catch {
        // Keep the defaults; Go already falls back to them.
      }
    },
    patchSettings: async (change, opts) => {
      try {
        const wrote = await queueSettings(change);
        if (wrote && opts?.form) {
          set({ error: '' });
        }
        return true;
      } catch (e) {
        set({ error: messageOf(e) });
        return false;
      }
    },
    saveNickname: (nickname) => get().patchSettings((s) => (nickname === s.nickname ? null : { nickname }), { form: true }),
    findLanGames: async () => {
      if (get().lan.searching) {
        return;
      }
      set({ lan: { ...get().lan, searching: true } });
      try {
        set({ lan: { searching: false, found: await findGames(), error: '' } });
      } catch (e) {
        set({ lan: { searching: false, found: [], error: messageOf(e) } });
      }
    },
    autoJoin: null,
    joinServer: async (address, opts) => {
      const join = opts?.join;
      const me = attempts.begin('join');
      set({ autoJoin: join ? { game: join.game, password: join.password ?? '', sent: false } : null });
      const outcome = await open(address, me, opts?.token);
      me.end();
      if (outcome === 'ok' && opts?.recent !== false) {
        // The welcome came before this save, so its name joins it here.
        const name = get().lobby.welcome?.name ?? '';
        await changeRecent((recent) => renamed(remember(recent, address), address, name));
      } else if (outcome === 'again' || outcome === 'refused') {
        set({ autoJoin: null });
      }
    },
    forgetServer: async (address) => {
      await changeRecent((recent) => forgotten(recent, address));
    },
    recentStatus: {},
    checkRecent: async () => {
      const round = ++statusRound;
      set({ recentStatus: {} });
      await Promise.all(
        get().settings.recent.map(async ({ address }) => {
          const bases = httpBases(address);
          let up: ServerUp = 'down';
          try {
            up = bases ? await serverStatus(bases) : 'down';
          } catch {
            // no address answered: down
          }
          if (round === statusRound) {
            set({ recentStatus: { ...get().recentStatus, [address]: up } });
          }
        }),
      );
    },
    host: async (game) => {
      if (await hostHere()) {
        send('create', { ...game, sets: game.sets ?? get().cardSets });
      }
    },
    createGame: (game) => {
      send('create', { ...game, sets: game.sets ?? get().cardSets });
    },
    hostSaved: async () => {
      if (await hostHere()) {
        set({ screen: 'join' });
      }
    },
    saveGame: () => {
      send('save', {});
    },
    endGame: () => {
      ending = true;
      send('end', {});
    },
    joinGame: (game, password) => {
      send('join', password ? { game, password } : { game });
    },
    loadSave: (save) => {
      send('load', { save });
    },
    setReady: (ready) => {
      send('ready', { ready });
    },
    seatBot: (seat, level) => {
      send('bot', { seat, level });
    },
    swapSeats: (a, b) => {
      send('swap', { a, b });
    },
    pick: (card) => {
      send('pick', { card });
    },
    watch: async (summary) => {
      played++;
      opened++;
      taking = Promise.resolve();
      leaveGame();
      // Cards the app lacks draw from the record's text (RP-10).
      const cards = withRecordCards(withoutRecordCards(get().cards), summary.cards);
      set({ replay: { summary, at: 0, speed: 1, playing: false, hands: true, bar: true, seat: 0 }, cards, screen: 'game', error: '' });
      await takeStep(
        () => 0,
        () => true,
      );
    },
    replayTo: async (index) => {
      pauseReplay();
      const me = ++moved;
      await takeStep(
        (at) => goingTo(index, at),
        () => me === moved,
      );
    },
    replayStep: async (by) => {
      pauseReplay();
      const me = moved;
      await takeStep(
        (at) => goingTo(at + by, at),
        () => me === moved,
      );
    },
    replayPlay: (on) => {
      const r = get().replay;
      if (!r) {
        return;
      }
      played++;
      set({ replay: { ...r, playing: on } });
      if (on) {
        void autoplay();
      }
    },
    replaySpeed: (speed) => {
      const r = get().replay;
      if (r) {
        set({ replay: { ...r, speed } });
      }
    },
    replayHands: async (show) => {
      pauseReplay();
      // The switch moves with the table, as at does.
      await takeStep(
        (at) => at,
        () => true,
        show,
      );
    },
    replayBar: (show) => {
      const r = get().replay;
      if (r) {
        set({ replay: { ...r, bar: show } });
      }
    },
    replaySeat: async (seat) => {
      const r = get().replay;
      if (!r || r.seat === seat) {
        return;
      }
      set({ replay: { ...r, seat } });
      // Autoplay goes on. The step shown is drawn again with no effects;
      // an effect in flight is cut.
      await takeStep(
        (at) => at,
        () => true,
      );
    },
    leaveReplay: () => {
      const handle = get().replay?.summary.handle;
      played++;
      opened++;
      leaveGame();
      set({ cards: withoutRecordCards(get().cards), screen: 'records', error: '' });
      // Go lets the record's steps go (GR-61).
      if (handle !== undefined) {
        void closeRecord(handle).catch(() => undefined);
      }
    },
    leaveTable: async () => {
      if (get().hosting || get().tutorial) {
        await get().quit();
        return;
      }
      send('leave', {});
      forgetSeat();
      leaveGame();
      set((s) => leftTable(s));
    },
    redraw: () => {
      stopEffects();
      set(freshScreen());
      const { replay, screen, connected, reconnecting } = get();
      // same is for when nothing new will come: the update there is.
      const same = () => {
        set(({ game }) => ({ game: game && { ...game }, behind: false }));
      };
      if (replay) {
        void takeStep(
          (at) => at,
          () => true,
        ).then((step) => {
          if (!step) {
            same();
          }
        });
      } else if (screen === 'game' && connected) {
        send('resync', {});
      } else if (!reconnecting) {
        same(); // the game is over and its server gone
      }
    },
    crashMenu: () => {
      set({ notice: null, closeAsk: false });
      void get().quit();
    },
    quit: async (to = 'menu') => {
      if (get().replay) {
        get().leaveReplay(); // nobody sits at it: no seat to forget
      }
      // A tutorial keeps no seat: the saved one is another game's.
      if (seated() && !get().tutorial) {
        forgetSeat();
      }
      attempts.leave();
      retry.stop();
      disconnect();
      leaveGame();
      const { hosting, tutorial } = get();
      set({ connected: false, hosting: null, lobby: emptyLobby, screen: to, error: '', autoJoin: null, guide: null, guideLooked: [], tutorial: '' });
      if (hosting) {
        await stopHosting().catch(() => undefined);
      }
      if (tutorial) {
        await stopTutorialServer().catch(() => undefined);
      }
    },
    tutorial: '',
    startTutorial: async (id) => {
      const tut = findTutorial(id);
      if (!tut || get().tutorial) {
        return;
      }
      const me = attempts.begin('tutorial');
      // At once, so a second click starts nothing (FR-09).
      set({ tutorial: id });
      let outcome: Awaited<ReturnType<typeof open>> = 'refused';
      let started = false;
      try {
        const address = await startTutorialServer();
        started = true;
        // '': never a saved seat; a tutorial game is always a new one.
        outcome = await open(address, me, '');
      } catch (e) {
        if (me.live()) {
          set({ error: messageOf(e) });
        }
      }
      if (outcome !== 'ok') {
        if (me.live()) {
          set({ tutorial: '' });
        }
        me.end();
        // A tutorial started meanwhile uses the same server.
        if (started && !get().tutorial) {
          await stopTutorialServer().catch(() => undefined);
        }
        return;
      }
      me.end();
      // The server starts the game at once; the table opens with it.
      send('create', { seats: tut.seats, sets: get().cardSets, options: { tutorial: id } });
      get().startGuide(tut.steps);
    },
    tutorialOffered: async () => {
      await get().patchSettings((s) => (s.tutorial_offered ? null : { tutorial_offered: true }));
    },
    guide: null,
    guideLooked: [],
    startGuide: (steps) => {
      set({ guide: startSteps(steps), guideLooked: [] });
    },
    guideCheck: () => {
      const s = get();
      if (!s.guide) {
        return;
      }
      const where = { you: seatOf(s), behind: s.behind, sent: s.sent, zoom: s.zoom?.ref ?? '', looked: s.guideLooked, explained: s.explained.map((b) => b.object) };
      const run = advance(s.guide, seenOf(s.game, where));
      if (run !== s.guide) {
        set({ guide: run });
      }
    },
    guideNext: () => {
      const run = get().guide;
      if (!run) {
        return;
      }
      const after = nextStep(run);
      set({ guide: after });
      // A tutorial ends with its guide: back to the menu (30.4).
      if (after === null && get().tutorial) {
        void get().quit();
      }
    },
    guideSkip: () => {
      const run = get().guide;
      if (run) {
        set({ guide: skipSteps(run) });
      }
    },
    guideExit: async () => {
      set({ guide: null });
      await get().quit();
    },
    closeAsk: false,
    askClose: () => {
      set({ closeAsk: true });
    },
    stayOpen: () => {
      set({ closeAsk: false });
    },
    closeAnyway: async () => {
      set({ closeAsk: false });
      // A failed stop still quits: Go stops the server on its way out.
      await stopHosting().catch(() => undefined);
      quitApp();
    },
  };
});

// A tutorial step that asks for an action ends on the store (ADR 043,
// Decision 5): every new state on screen checks it, and a new zoom or
// reason (30.6). A new step forgets the cards shown large; a zoom that
// opens in the step adds its card.
useApp.subscribe((s, prev) => {
  if (!s.guide) {
    return;
  }
  const step = s.guide.index !== prev.guide?.index;
  const ref = s.zoom?.ref;
  // Only a zoom that opens in the step counts: one open when it began
  // was not asked for.
  const opened = !step && ref !== undefined && ref !== prev.zoom?.ref && !s.guideLooked.includes(ref);
  const looked = step ? [] : opened ? [...s.guideLooked, ref] : s.guideLooked;
  if (looked !== s.guideLooked && (looked.length > 0 || s.guideLooked.length > 0)) {
    useApp.setState({ guideLooked: looked });
    return; // that set checks the step
  }
  const moved = s.game !== prev.game || s.behind !== prev.behind || s.sent !== prev.sent || step;
  if (moved || ref !== prev.zoom?.ref || s.explained !== prev.explained || s.guideLooked !== prev.guideLooked) {
    s.guideCheck();
  }
});
