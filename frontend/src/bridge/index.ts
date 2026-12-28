// The only module that talks to Wails.
// Everything else imports from here, so a move to Wails v3 or a browser
// build replaces this folder and nothing else (A-14).
import type { HostSetup } from '../hostSetup';
import type { CardInfo, Kind } from '../cards';
import type { Speed } from '../playback';
import type { Difficulty, GameEvent, GameView } from '../protocol';
import { CardSets as wailsCardSets, Challenges as wailsChallenges, DeckRatios as wailsDeckRatios } from '../../wailsjs/go/setup/Setup';
import { CheckSeat as wailsCheckSeat, FindGames as wailsFindGames, ServerStatus as wailsServerStatus } from '../../wailsjs/go/join/Join';
import {
  Close as wailsCloseRecord,
  Delete as wailsDeleteRecord,
  Export as wailsExportRecord,
  List as wailsListRecords,
  Open as wailsOpenRecord,
  PickFile as wailsPickRecord,
  SaveRecord as wailsSaveRecord,
  Step as wailsRecordStep,
} from '../../wailsjs/go/records/Records';
import {
  Backs as wailsBacks,
  Cards as wailsCards,
  Dice as wailsDice,
  Fonts as wailsFonts,
  Icons as wailsIcons,
  Mats as wailsMats,
  Sounds as wailsSounds,
} from '../../wailsjs/go/assets/Assets';
import { Notice as wailsNotice, Versions as wailsVersions } from '../../wailsjs/go/about/About';
import { SaveSettings as wailsSaveSettings, Settings as wailsSettings } from '../../wailsjs/go/prefs/Prefs';
import { diag, settings } from '../../wailsjs/go/models';
import { Report as wailsProbeReport, Variant as wailsProbeVariant } from '../../wailsjs/go/probe/Probe';
import {
  Info as hostInfo,
  OthersPlaying as hostOthersPlaying,
  Start as hostStart,
  StartTutorial as hostStartTutorial,
  Stop as hostStop,
  StopTutorial as hostStopTutorial,
} from '../../wailsjs/go/host/Host';
import {
  ApplyAndQuit as wailsApplyAndQuit,
  Cancel as wailsCancelUpdate,
  Check as wailsCheckUpdate,
  Download as wailsDownloadUpdate,
  OpenReleases as wailsOpenReleases,
} from '../../wailsjs/go/updater/Updater';
import { BrowserOpenURL, EventsOn, LogError, Quit, WindowFullscreen, WindowUnfullscreen } from '../../wailsjs/runtime/runtime';

export interface Versions {
  app: string;
  engine: string;
}

export interface NoticePart {
  text: string;
  url?: string;
}

export type NoticeLine = NoticePart[];

// Settings are kept by Go in the user's config folder.
export interface Settings {
  nickname: string;
  // recent are the last servers joined, newest first.
  recent: RecentServer[];
  // animation is the animation speed (ST-05).
  animation: Speed;
  fullscreen: boolean; // ST-01
  mat: string; // ST-03, V-24: a MatInfo or color mat id, '' for the default; Go checks it
  dice: string; // V-19, a DiceSkin id; Go checks it
  // no_end_turn_ask ends the turn without asking while plays are left (V-46).
  no_end_turn_ask: boolean;
  // rejoin is the last game joined, so a restarted app takes its seat
  // back (N-08).
  rejoin: Rejoin;
  // host is the last hosted setup, for the next host screen; no password.
  host: HostSetup;
  // lan_address is the address last typed on the LAN screen (15.97).
  lan_address: string;
  // language is the interface language (ADR 021); '' follows the OS.
  language: string;
  // volume is the sound volume in percent, 0 to 100 (ST-09); 0 is mute.
  volume: number;
  // scale is the interface scale in percent, 75 to 200 (ST-10).
  scale: number;
  // tutorial_offered: the first start offered the controls tutorial
  // (ADR 043, Decision 6); it never asks again.
  tutorial_offered: boolean;
}

// RecentServer is a server joined lately; name is the one it gave in
// its welcome, '' to show the address (N-18).
export interface RecentServer {
  address: string;
  name: string;
}

export interface Rejoin {
  address: string;
  token: string;
  game: string;
  // via is the Play path it was joined by (15.99); '' from an older app.
  via: '' | 'lan' | 'online';
}

// Plain is a Go value as it comes and goes, plain JSON: a generated
// class without its methods, and a nil list as null.
export type Plain<T> = T extends (infer E)[]
  ? Plain<E>[] | null
  : T extends object
    ? { [K in keyof T as K extends 'convertValues' ? never : K]: Plain<T[K]> }
    : T;

// fromGo reads Go's settings; Go checks the choices, so anything else is
// only possible from an older app. A field of the app that Go lacks does
// not compile here, one of Go that the app lacks not in saveSettings:
// the next save would erase it (FR-80).
function fromGo(s: Plain<settings.Settings>): Settings {
  return {
    nickname: s.nickname,
    recent: (s.recent ?? []).map((r) => ({ address: r.address, name: r.name })),
    animation: speed(s.animation),
    fullscreen: s.fullscreen,
    mat: s.mat,
    dice: s.dice,
    no_end_turn_ask: s.no_end_turn_ask,
    rejoin: { address: s.rejoin.address, token: s.rejoin.token, game: s.rejoin.game, via: via(s.rejoin.via) },
    host: s.host,
    lan_address: s.lan_address,
    language: s.language,
    volume: s.volume,
    scale: s.scale,
    tutorial_offered: s.tutorial_offered,
  };
}

// HostInfo tells the host how friends reach the hosted game.
export interface HostInfo {
  port: number;
  addresses: string[];
}

export async function getVersions(): Promise<Versions> {
  const v = await wailsVersions();
  return { app: v.app, engine: v.engine };
}

export async function getNotice(): Promise<NoticeLine[]> {
  const lines = await wailsNotice();
  return lines.map((line) => line.parts.map((p) => ({ text: p.text, url: p.url })));
}

function via(s: string): Rejoin['via'] {
  return s === 'lan' || s === 'online' ? s : '';
}

function speed(s: string): Speed {
  return s === 'fast' || s === 'slow' || s === 'off' ? s : 'normal';
}

export async function getSettings(): Promise<Settings> {
  return fromGo(await wailsSettings());
}

// Go checks and cleans the settings; the result is what it stored.
// A rejection carries Go's message for the player.
export async function saveSettings(s: Settings): Promise<Settings> {
  return fromGo(await wailsSaveSettings(settings.Settings.createFrom(s satisfies Plain<settings.Settings>)));
}

// getCardSets lists the card set codes this app has (CD-03).
export function getCardSets(): Promise<string[]> {
  return wailsCardSets();
}

// ChallengeInfo is a challenge the app knows: its ID and difficulties,
// easiest first (ADR 028, Decision 10.7).
export interface ChallengeInfo {
  id: string;
  difficulties: Difficulty[];
}

// getChallenges lists the challenges this app knows, for the host screen.
export async function getChallenges(): Promise<ChallengeInfo[]> {
  const list = await wailsChallenges();
  return list.map((c) => ({ id: c.id, difficulties: c.difficulties as Difficulty[] }));
}

// deckRatiosBlocked says why a game with these sets and players can't
// use the deck ratios, or '' when it can (GS-07).
export function deckRatiosBlocked(sets: string[], players: number): Promise<string> {
  return wailsDeckRatios(sets, players);
}

// getCards returns every card the app knows (7.4).
export function getCards(): Promise<CardInfo[]> {
  return wailsCards();
}

// DiceSkin is one look of the six-sided die (V-19).
export interface DiceSkin {
  id: string;
  name: string;
  set: string; // "Holy" or "Unholy", for the settings menu
  // image is the texture URL (see Die); '' when missing: a plain die.
  image: string;
}

// getDice returns every dice look the app knows.
export function getDice(): Promise<DiceSkin[]> {
  return wailsDice();
}

// CardBack is the back image of one deck (V-26).
export interface CardBack {
  kind: Kind;
  image: string; // URL; '' when missing: a plain back
}

// getBacks returns the deck backs; images are '' without the private images.
export async function getBacks(): Promise<CardBack[]> {
  // Go sends only deck kinds, so the cast is safe.
  return (await wailsBacks()) as CardBack[];
}

// Icons are the game's own small images (15.38); each URL is '' without
// the private images, and the app draws its own.
export interface Icons {
  coin: string;
  sword: string;
  banner: string;
  // sky is the menu background (15.42): the sky, then its star layers,
  // far to near; empty without the images.
  sky: string[];
}

// getIcons returns the icon URLs.
export function getIcons(): Promise<Icons> {
  return wailsIcons();
}

// Fonts are the game's own fonts (15.20); each URL is '' without the
// private images, and the app uses the system font.
export interface Fonts {
  title: string;
  body: string;
  cyrillic: string;
}

// getFonts returns the font URLs.
export function getFonts(): Promise<Fonts> {
  return wailsFonts();
}

// Sounds are the sound URLs, a list per sound: the damage sounds (15.50),
// the dice sound (15.69), the loot draw sound (18.7), the player death
// sound (18.8), the treasure gain sound (18.9), the soul gain sound, and
// the reference client's sounds of step 20 (20.17). A sound with several
// files plays one at random. Each list is empty without the private
// images, and that sound stays silent.
export interface Sounds {
  attackHit: string[];
  effectCast: string[];
  effectImpact: string[];
  diceRoll: string[];
  lootDraw: string[];
  playerDied: string[];
  treasureGain: string[];
  soulGain: string[];
  attackHit2: string[];
  attackHit3: string[];
  lootLand: string[];
  lootDrawOther: string[];
  dragBed: string[];
  dragAir: string[];
  turnStart: string[];
  cardPlayOther: string[];
  endTurnCue: string[];
  timerTick: string[];
  timerLast: string[];
  choiceDeal: string[];
  choicePick: string[];
  cardGrab: string[];
  aimCancel: string[];
  playRefused: string[];
  historyHover: string[];
  choiceUnpick: string[];
  choiceConfirm: string[];
}

// getSounds returns the sound URLs.
export function getSounds(): Promise<Sounds> {
  return wailsSounds();
}

// MatInfo is one game mat image (ST-03, V-24).
export interface MatInfo {
  id: string;
  name: string;
  image: string; // URL; '' for a color mat
}

// getMats returns the mat images; empty without the private images.
export function getMats(): Promise<MatInfo[]> {
  return wailsMats();
}

// startHosting runs the game server inside the app. If it runs already,
// its info is returned.
export async function startHosting(): Promise<HostInfo> {
  try {
    return hostingAt(await hostStart());
  } catch (e) {
    const info = await hostInfo();
    if (!info.running) {
      throw e;
    }
    return hostingAt(info);
  }
}

// hostingAt reads Go's host info. A missing or null address list (no
// network, an older Go side) is an empty one (19.248).
function hostingAt(info: { port: number; addresses?: string[] | null }): HostInfo {
  return { port: info.port, addresses: info.addresses ?? [] };
}

export function stopHosting(): Promise<void> {
  return hostStop();
}

// othersPlaying tells whether friends play the game this app hosts;
// closing the app then asks first (35.15).
export function othersPlaying(): Promise<boolean> {
  return hostOthersPlaying();
}

// onCloseAsk calls back when Go asks whether to close the app (35.15):
// the window was closed while friends play the hosted game. It returns
// the call that stops listening.
export function onCloseAsk(callback: () => void): () => void {
  return EventsOn('app:close-ask', callback);
}

// startTutorialServer runs the app's tutorial server (ADR 043): on
// 127.0.0.1 only, a free port, no records and no saves. It returns its
// host:port; a create with the option tutorial starts the game there.
// If it runs already, its address is returned.
export async function startTutorialServer(): Promise<string> {
  return (await hostStartTutorial()).address;
}

// stopTutorialServer ends the tutorial server, when the player leaves
// the tutorial.
export function stopTutorialServer(): Promise<void> {
  return hostStopTutorial();
}

// saveRecord asks where to save a finished game's record and downloads
// it; '' means the player cancelled (RP-05).
export function saveRecord(link: string): Promise<string> {
  return wailsSaveRecord(link);
}

// RecordWhy says why a record can't be watched; '' when it can (ADR 031).
export type RecordWhy = '' | 'newer' | 'unreadable';

// RecordEntry is one record in the records folder (M-01).
export interface RecordEntry {
  path: string;
  name: string; // the file name
  started: number; // Unix ms; 0 when unreadable
  players: RecordSeat[];
  finished: boolean;
  winners: number[]; // seats
  steps: number;
  challenge: string;
  // teams is the team, 0 or 1, of each seat of a 2 vs 2 game (ADR
  // 040); none in a free-for-all.
  teams?: number[];
  why: RecordWhy;
}

// RecordSeat is one player of a record: bot is a bot seat's level and
// bot_n its number (ADR 033, 16.5), as in the game's seats.
export interface RecordSeat {
  seat: number;
  name: string;
  bot?: string;
  bot_n?: number;
}

// RecordSummary is an opened record, before its steps (ADR 031).
export interface RecordSummary {
  path: string;
  game: string;
  server: string;
  started: number; // Unix ms
  seats: RecordSeat[];
  sets: string[];
  challenge: string;
  teams?: number[]; // as RecordEntry.teams
  difficulty: string;
  cards: { ref: string; name: string; type: string; effects: string[] }[];
  steps: number;
  // turns: where each turn starts, as an index into the steps.
  turns: { number: number; active: number; step: number }[];
  end?: { ended: number; finished: boolean; winners: number[] };
  // handle names this opening; closeRecord takes it (GR-61).
  handle: number;
}

// listRecords lists the records folder, newest first.
export async function listRecords(): Promise<RecordEntry[]> {
  return (await wailsListRecords()).map((e) => ({
    path: e.path,
    name: e.name,
    started: e.started,
    players: e.players,
    finished: e.finished,
    winners: e.winners,
    steps: e.steps,
    challenge: e.challenge,
    ...(e.teams ? { teams: e.teams } : {}),
    why: recordWhy(e.why),
  }));
}

// recordWhy reads Go's reason; one this app doesn't know is unreadable.
function recordWhy(why: string): RecordWhy {
  return why === '' || why === 'newer' ? why : 'unreadable';
}

// openRecord opens a record for watching; Go keeps it for its steps.
export function openRecord(path: string): Promise<RecordSummary> {
  return wailsOpenRecord(path);
}

// RecordStep is one live step of the open record (ADR 031, 3.3): the
// events it played and the judge view after it.
export interface RecordStep {
  index: number; // in the live steps, from 0
  n: number; // the record's own step number
  events: GameEvent[] | null;
  view: GameView;
}

// recordStep gives live step index of the record openRecord opened.
export async function recordStep(index: number): Promise<RecordStep> {
  const s = await wailsRecordStep(index);
  return { index: s.index, n: s.n, events: s.events as GameEvent[] | null, view: s.view as GameView };
}

// closeRecord lets Go forget the record openRecord opened with this
// handle (GR-61); the player calls it when it leaves the record. A late
// one leaves a record opened after it open.
export function closeRecord(handle: number): Promise<void> {
  return wailsCloseRecord(handle);
}

// deleteRecord deletes a record file; the screen asks first.
export function deleteRecord(path: string): Promise<void> {
  return wailsDeleteRecord(path);
}

// exportRecord saves a copy where the player picks; '' if cancelled.
export function exportRecord(path: string): Promise<string> {
  return wailsExportRecord(path);
}

// pickRecordFile asks for a record anywhere; '' if cancelled.
export function pickRecordFile(): Promise<string> {
  return wailsPickRecord();
}

// LanServer is a hosting app found on the local network, with its games
// (N-13, ADR 009).
export interface LanServer {
  address: string;
  protocol: number;
  app: string;
  games: LanGame[];
}

export interface LanGame {
  id: string;
  host: string;
  seats: number;
  taken: number;
  locked: boolean; // joining needs the password (N-14)
  // started: in progress; only who held a seat can rejoin (15.97).
  started: boolean;
}

// findGames searches the local network for about a second.
export async function findGames(): Promise<LanServer[]> {
  const found = await wailsFindGames();
  return found.map((f) => ({
    address: f.address,
    protocol: f.protocol,
    app: f.app,
    games: f.games.map((g) => ({
      id: g.id,
      host: g.host,
      seats: g.seats,
      taken: g.taken,
      locked: g.locked ?? false,
      started: g.started ?? false,
    })),
  }));
}

// SeatInfo says whether a token still holds a seat on a server (15.99).
export interface SeatInfo {
  live: boolean;
  game: string;
  host: string;
  started: boolean;
}

// checkSeat asks the server at bases (httpBases) whether token still
// holds a seat; it rejects when no base answers.
export async function checkSeat(bases: string[], token: string): Promise<SeatInfo> {
  const s = await wailsCheckSeat(bases, token);
  return { live: s.live, game: s.game ?? '', host: s.host ?? '', started: s.started ?? false };
}

// serverStatus asks the server at bases (httpBases) how many games wait
// for players (15.100); it rejects when no base answers.
export async function serverStatus(bases: string[]): Promise<{ open: number }> {
  const s = await wailsServerStatus(bases);
  return { open: s.open };
}

// setFullscreen switches the window (ST-01).
export function setFullscreen(on: boolean): void {
  if (on) {
    WindowFullscreen();
  } else {
    WindowUnfullscreen();
  }
}

// quitApp closes the app (M-02).
export function quitApp(): void {
  Quit();
}

// logError writes an error to the webview's console and, through Wails'
// logger, to stderr; the app has no log file.
export function logError(message: string): void {
  console.error(message);
  LogError(message);
}

// Opens an https link in the system browser; anything else is ignored.
export function openExternal(url: string): void {
  if (url.startsWith('https://')) {
    BrowserOpenURL(url);
  }
}

// UpdateReason says why the app can't update itself (ADR 029); '' when
// it can. 'other' stands for a reason a newer Go names.
export type UpdateReason = '' | 'not_version' | 'not_newer' | 'no_archive' | 'not_writable' | 'other';

// UpdateStatus is the result of one update check (18.24).
export interface UpdateStatus {
  current: string;
  latest: string; // the release tag, e.g. v0.6.0
  notes: string; // the release text
  canInstall: boolean;
  reason: UpdateReason;
}

// UpdateProgress is how far a download is, in bytes; total is 0 when
// the server did not say.
export interface UpdateProgress {
  done: number;
  total: number;
}

function updateReason(r: string): UpdateReason {
  return r === '' || r === 'not_version' || r === 'not_newer' || r === 'no_archive' || r === 'not_writable' ? r : 'other';
}

// checkUpdate asks GitHub for the latest release; it rejects with Go's
// message for the player when GitHub can't be asked.
export async function checkUpdate(): Promise<UpdateStatus> {
  const s = await wailsCheckUpdate();
  const reason = updateReason(s.reason);
  return { current: s.current, latest: s.latest, notes: s.notes, canInstall: s.canInstall && reason === '', reason };
}

// downloadUpdate fetches and checks the release a check found;
// onUpdateProgress hears how far it is.
export function downloadUpdate(): Promise<void> {
  return wailsDownloadUpdate();
}

// cancelUpdate stops a running download, which then rejects with Go's
// error.update_canceled (GR-96); false when none was running.
export function cancelUpdate(): Promise<boolean> {
  return wailsCancelUpdate();
}

// installUpdate starts the installer and closes the app; the new
// version starts by itself.
export function installUpdate(): Promise<void> {
  return wailsApplyAndQuit();
}

// openReleases opens the release page in the browser, to update by hand.
export function openReleases(): void {
  void wailsOpenReleases();
}

// onUpdateProgress calls back on each progress event of a download;
// it returns the call that stops listening.
export function onUpdateProgress(callback: (p: UpdateProgress) => void): () => void {
  return EventsOn('update:progress', (p: UpdateProgress) => {
    callback({ done: p.done, total: p.total });
  });
}

// ProbeResult is what a `--diagnose` probe window measured (ADR 035).
export type ProbeResult = Omit<diag.Result, 'variant'>;

// probeVariant is the `--diagnose` variant this window measures; '' in a
// normal start.
export function probeVariant(): Promise<string> {
  return wailsProbeVariant();
}

// sendProbe hands the result to Go, which prints it and quits.
export function sendProbe(r: ProbeResult): Promise<void> {
  return wailsProbeReport(diag.Result.createFrom({ ...r, variant: '' }));
}
