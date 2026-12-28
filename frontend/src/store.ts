// The app's one store (ADR 008). Screens read it; only bridge results
// and server messages write it.
import { create } from 'zustand';
import { shownByChoices } from './actions';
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
  type HostInfo,
  type Rejoin,
  type Settings,
} from './bridge';
import { landsOn } from './hold';
import { noHostSetup } from './hostSetup';
import { deckKinds, inLanguage, type CardInfo } from './cards';
import { loadFonts } from './fonts';
import { language, languages, setCardLanguages, setLanguage, t } from './i18n';
import { setWordCards } from './words';
import { cardLanguagesOf } from './locale';
import { entriesFor, linkMarks, lookedAt, moveOf, restartCut, rolledBack, voteEnded } from './history';
import { seenOf } from './tutorial/checks';
import { advance, next as nextStep, skip as skipSteps, start as startSteps } from './tutorial/guide';
import { findTutorial } from './tutorial/tutorials';
import { autoJoinStep, emptyLobby, forgotten, leftTable, lost, onMessage, remember, renamed, seatNameOf, type ServerUp } from './lobby';
import { createAttempts, type Attempt } from './store/attempts';
import { waitForAnswer, type HelloWait } from './store/hello';
import { createSettingsQueue } from './store/settingsQueue';
import { Cancelled, connectFirst, disconnect, drop, send } from './net';
import { claim, claimEffect, claimed, forgetClaims, nextBeat } from './animations';
import { stopMarks } from './components/lunge';
import { lastRollAfter } from './dice';
import { bonusSlot, chargedIn, createPlayback, effectsFor, hpOf, playedEnds, seenBefore, shopSlot, slotZone, type Death } from './playback';
import { empty } from './presence';
import { animates, autoplayPause, clampStep, hideHands, replayUpdate, withoutRecordCards, withRecordCards } from './replay';
import { messageOf } from './messageOf';
import { loadSounds, playSound, setSoundVolume } from './sounds';
import { endsGame } from './reconnect';
import { report } from './report';
import { createRetry } from './store/retry';
import { freshScreen, freshStep, freshTable, seatOf, viewerOf, type AppState } from './store/state';
import { share } from './store/share';
import {
  httpBases,
  protocolVersion,
  recordURL,
  wsURLs,
  type Hello,
  type Notice,
  type Update,
} from './protocol';
import { setUiScale } from './uiScale';

export type { Screen } from './lobby';
export { seatOf } from './store/state';
export type { Aiming, Big, Dropped, Flight, Kept, Playing, Zoom, ZoomEffects } from './ui';

// noSeat is a forgotten saved seat.
const noSeat: Rejoin = { address: '', token: '', game: '', via: '' };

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
