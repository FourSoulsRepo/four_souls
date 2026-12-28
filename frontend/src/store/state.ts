// What the one store holds (ADR 008), whose seat it is seen from, and
// the table as it starts again: after an update, a jump, or a game.
import type { DiceSkin, HostInfo, Icons, LanServer, MatInfo, RecordSummary, Rejoin, Settings } from '../bridge';
import type { CardInfo, Kind } from '../cards';
import type { LastRoll } from '../dice';
import type { Entry } from '../history/entry';
import type { Looked } from '../history/look';
import type { Move } from '../history/undo';
import type { AutoJoin, Screen, ServerUp, Session } from '../lobby';
import type { Block, Create, Envelope, Intent, Notice, OptionView, Presence } from '../protocol';
import type { Replaying, ReplaySpeed } from '../replay';
import type { Run, Step } from '../tutorial/guide';
import type { Aimed, Aiming, Big, Dropped, Flight, Kept, Placed, Playing, Why, Zoom } from '../ui';
import type { SettingsChange } from './settingsQueue';

// AppState is the one store's state and actions (ADR 008).
export interface AppState extends Session {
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

// freshStep is what one update's effects leave on the table until its
// view shows.
export const freshStep = () => ({ placed: [], left: [], lifted: [], charged: [], cost: null }) satisfies Partial<AppState>;

// freshScreen is a table with nothing on it that belongs to its last
// steps: a rollback and a replay's jump show such a one.
export const freshScreen = () =>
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
export const freshTable = () =>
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
