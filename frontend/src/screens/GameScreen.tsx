import { useEffect, useInsertionEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { actionsFor, aimedOption, IntentKind, Purpose, type Actions } from '../actions';
import { onScreen, promptAim } from '../aim';
import { ActionBar } from '../components/ActionBar';
import { ActionMenu } from '../components/ActionMenu';
import { DropLayer } from '../components/HandCard';
import { t } from '../i18n';
import { AimLayer, AttackAim } from '../components/Aim';
import { Board } from '../components/Board';
import { ChoiceBack } from '../components/ChoiceBack';
import { ChoiceDialog, DiscardDialog, LookDialog, ModeDialog, OrderDialog } from '../components/ChoiceDialog';
import { interact, noInteract, steadyClicks, type Interact } from '../components/Interact';
import { PlayerArea } from '../components/PlayerArea';
import { PresenceLayer, PresenceSender } from '../components/Presence';
import { HistoryPanel, TurnBadge } from '../components/InfoPanels';
import { GameMenu } from '../components/GameMenu';
import { GiveButton, GiveDialog } from '../components/GiveCents';
import { Guide } from '../components/Guide';
import { HistoryStrip } from '../components/HistoryStrip';
import { EndOverlay, LostOverlay, PauseOverlay, ReconnectBadge } from '../components/Overlays';
import { ReplayBar } from '../components/ReplayBar';
import { RollbackVotePanel } from '../components/RollbackVote';
import { PlayedCard, StackPanel } from '../components/StackPanel';
import { StartWait } from '../components/StartWait';
import { Throw } from '../components/Throw';
import { WhyNote } from '../components/Why';
import { EndTurn, TurnActions } from '../components/TurnActions';
import { drew } from '../draws';
import { matLook } from '../mats';
import type { Block, Update } from '../protocol';
import { seatOf, useApp } from '../store';
import { PickScreen } from './PickScreen';
import { activity, askedSeat, mustAttackTip, myMove, picking, promptBanner, stackPrompt, tablePick } from '../prompt';
import { beforeStart, helpLine, seatNames, waitTurn, type Names } from '../stack';
import { seatPositions, shapeOf } from '../table';
import { teamOf } from '../teams';
import { menuShape, setTable } from '../uiScale';
import { objectZone, zoneSelector } from '../zones';
import '../components/Table.css';
import './screens.css';

const noActions: Actions = { buttons: [], turn: {}, cards: new Map(), blocked: new Map(), choice: null, discard: null, order: null, throw: null, give: [] };

// GameScreen is the game table (7.5), drawn from the update on screen.
// A record plays on it too (10.2): the seat it is seen from sits at the
// bottom (4.10), nothing acts, and the replay bar steps through it.
export function GameScreen() {
  const game = useApp((s) => s.game);
  const replaying = useApp((s) => s.replay !== null);
  const you = useApp((s) => (s.replay ? s.replay.seat : seatOf(s)));
  const quit = useApp((s) => s.quit);
  const leaveReplay = useApp((s) => s.leaveReplay);
  const setup = useApp((s) => s.lobby.setup);
  if (!game && setup?.phase === 'pick') {
    return <PickScreen setup={setup} />;
  }
  if (!game) {
    return (
      <div className="screen">
        <h1>{t('game.setting_up')}</h1>
        <p className="muted">{t('game.setting_up_hint')}</p>
        <button
          type="button"
          className="cut-button"
          onClick={() => {
            if (replaying) {
              leaveReplay();
            } else {
              void quit();
            }
          }}
        >
          {t('game.leave')}
        </button>
      </div>
    );
  }
  return <Table game={game} you={you} replaying={replaying} />;
}

// seatPicks is a replay's table (ADR 031, 4.10): nothing acts, but a
// click on another player's character card shows the table from there.
function seatPicks(bottom: number, pick: (seat: number) => Promise<void>, name: (seat: number) => string): Interact {
  return {
    ...noInteract,
    character: (player) =>
      player === bottom
        ? {}
        : {
            hint: t('replay.seat_pick', { player: name(player) }),
            onClick: () => {
              void pick(player);
            },
          },
  };
}

// Table draws the update. you is the seat at the bottom; replaying: a
// record plays, so nobody acts and the words name every player.
function Table({ game, you, replaying }: { game: Update; you: number; replaying: boolean }) {
  drew('table');
  const { view } = game;
  // viewer is whom the words are told for: nobody in a replay.
  const viewer = replaying ? -1 : you;
  // The interface scale is limited to what this table leaves room for
  // (37.5). It is a style: set before any layout effect measures.
  const { players, rooms, challenge } = shapeOf(view);
  useInsertionEffect(() => {
    setTable({ players, rooms, challenge });
    return () => {
      setTable(menuShape);
    };
  }, [players, rooms, challenge]);
  const cards = useApp((s) => s.cards);
  const mat = useApp((s) => s.settings.mat);
  const mats = useApp((s) => s.mats);
  const look = matLook(mat, mats);
  const connected = useApp((s) => s.connected);
  const quiet = useApp((s) => s.reconnecting && !s.lostLong);
  const behind = useApp((s) => s.behind);
  const sent = useApp((s) => s.sent);
  const act = useApp((s) => s.act);
  const select = useApp((s) => s.select);
  const looking = useApp((s) => s.looking);
  const aiming = useApp((s) => s.aiming);
  const aimed = useApp((s) => s.aimed);
  const takeAimed = useApp((s) => s.takeAimed);
  const guide = useApp((s) => s.guide);
  // The full history opens from the strip; the stack has its room (15.22).
  const [historyOpen, setHistoryOpen] = useState(false);
  // The step the Give ¢ dialog was opened at (28.4): a new step closes it.
  const [givingAt, setGivingAt] = useState<number | null>(null);
  // The player acts only on the latest state, and once per step. While
  // waiting, buttons stay but are disabled, so they do not blink. A
  // Soft rollback vote holds the game (ADR 020, item 5.8).
  const voting = !!game.rollback_vote && !view.over;
  const canAct = !replaying && !behind && sent !== game.step && !voting;
  const names: Names = seatNames(game.seats, (ref) => cards.get(ref)?.name ?? ref);
  const name = names.player;
  // The server's lines are drawn in the chosen language (ADR 021): a
  // new language draws them again.
  const lang = useApp((s) => s.settings.language);
  const explained = useApp((s) => s.explained);
  const explain = useApp((s) => s.explain);
  const actions = useMemo(
    () => actionsFor(game, seatNames(game.seats, (ref) => cards.get(ref)?.name ?? ref), explained),
    // eslint-disable-next-line react-hooks/exhaustive-deps, @eslint-react/exhaustive-deps
    [game, cards, lang, explained],
  );
  const setAiming = useApp((s) => s.setAiming);
  const showWhy = useApp((s) => s.showWhy);
  // The reasons for a card asked about show at the card, as a click on
  // an unusable card does (15.29). Each answer shows once.
  const shownRef = useRef<Block[] | null>(null);
  useEffect(() => {
    if (explained === shownRef.current || explained.length === 0) {
      return;
    }
    shownRef.current = explained;
    const id = explained[0]?.object ?? 0;
    const text = actions.blocked.get(id);
    const el = document.querySelector(`.card${zoneSelector(objectZone(id))}`);
    if (text && el) {
      const box = el.getBoundingClientRect();
      showWhy(text, box.left + box.width / 2, box.top);
    }
  }, [explained, actions, showWhy]);
  // The viewer's own cards: a click on one asks why it can't be used.
  const mine = useMemo(() => {
    const p = game.view.players.find((pl) => pl.id === you);
    return new Set([p?.character.id, ...(p?.in_play ?? []).map((c) => c.id), ...(p?.hand ?? []).map((c) => c.id)]);
  }, [game, you]);
  const replaySeat = useApp((s) => s.replaySeat);
  const offers = canAct
    ? interact(actions, act, select, aiming, setAiming, explain, (id) => mine.has(id))
    : replaying
      ? seatPicks(you, replaySeat, name)
      : noInteract;
  const [clicks] = useState(steadyClicks);
  useLayoutEffect(() => {
    clicks.now(offers);
  });
  const ui = clicks.steady(offers);
  // A new state ends an aim: its targets may be gone (15.25). Before
  // paint, so a placed card's aim below replaces it without a blink.
  useLayoutEffect(() => {
    setAiming(null);
  }, [game.step, setAiming]);
  // A target prompt of the player's own play or use aims from its card,
  // with no dialog (15.34, T-13). A card aimed already gets its pick
  // below; a target off the table keeps the dialog.
  const placed = useMemo(() => promptAim(view.activating, actions.choice), [view.activating, actions.choice]);
  useLayoutEffect(() => {
    if (placed && canAct && !aimed && onScreen(placed)) {
      setAiming(placed);
    }
  }, [placed, canAct, aimed, setAiming]);
  // A card aimed at a target: its target prompt picks that target at
  // once (15.25). Only the first state after the play gets the chance.
  useEffect(() => {
    if (!aimed || !canAct || game.step <= aimed.step) {
      return;
    }
    takeAimed();
    const pick = aimedOption(actions.choice, aimed.target);
    if (pick) {
      act(pick);
    }
  }, [aimed, canAct, game.step, actions, act, takeAimed]);
  const offered = canAct ? actions : noActions;
  const me = view.players.at(you);
  // An attack's pick on the table aims an arrow from the own character
  // (20.23, ADR 027 "Target arrow" 16.14); the others see it as an aim.
  const attackTargets = useMemo(
    () => (offered.choice?.purpose === Purpose.attackTarget && tablePick(offered.choice) ? offered.choice.options.flatMap((o) => (o.target ? [o.target] : [])) : null),
    [offered.choice],
  );
  const attacker = attackTargets && !aiming ? me?.character.id : undefined;
  // The hand's cards in order: a hand card is shared as its slot (A-16).
  // Another list for each update, as what lies under a resting pointer
  // may be another card then: PresenceSender looks again.
  const hand = useMemo(() => (game.view.players.at(you)?.hand ?? []).map((c) => c.id), [game, you]);
  // The banner and the stack say what the game waits for (15.28). While
  // the player picks a target, the cards that answer glow; the rest dim.
  const banner = promptBanner(view, viewer, names, actions, aiming);
  const picks = picking(actions, aiming);
  const dim = canAct && picks;
  // The board glows while the game waits for the player, and every seat
  // marks whom it waits for (15.95, V-52).
  const glow = canAct && !game.pause && myMove(banner, picks);
  const paused = game.pause ? 'paused' : voting ? 'vote' : '';
  const asked = askedSeat(view);
  // What the active player does, on their seat for everyone else (15.30).
  const doing = activity(view, names);
  // Before turn 1, during the start-of-game choices and while the first
  // player is rolled for, nobody has a turn: no active seat, no turn
  // buttons (15.43, 19.142).
  const started = !beforeStart(view);
  // Who helps the next attack, on the active seat for everyone (19.184).
  const nextAttack = helpLine(view.turn.next_helpers, view.turn.next_share, names);
  return (
    <main className={`game ${look.className}${dim ? ' picking' : ''}`} style={look.style} aria-label={t('game.turn', { n: view.turn.number })}>
      {seatPositions(view.players.length, you).map(({ position, player }) => {
        const p = view.players.at(player);
        // A 2 vs 2 game marks each player's team (ADR 040, item 8.3).
        const team = teamOf(view.teams, player);
        return (
          p && (
            <PlayerArea
              key={p.id}
              player={p}
              name={name(p.id)}
              position={position}
              you={p.id === you}
              watched={replaying}
              active={started && view.turn.active === p.id}
              asked={asked === p.id}
              doing={doing}
              kicked={game.seats?.find((s) => s.seat === p.id)?.kicked ?? false}
              deckAttacks={view.turn.deck_attacks ?? 0}
              nextAttack={nextAttack}
              winSouls={view.win_souls ?? 0}
              team={team}
              mate={!replaying && player !== you && team !== null && team === teamOf(view.teams, you)}
              ui={ui}
              give={
                p.id === you && !replaying && actions.give.length > 0 ? (
                  <GiveButton
                    disabled={!canAct}
                    onOpen={() => {
                      setGivingAt(game.step);
                    }}
                  />
                ) : undefined
              }
              tools={
                p.id === you && !view.over && started && !replaying ? (
                  <TurnActions
                    allowed={actions.turn}
                    disabled={!canAct}
                    step={game.step}
                    waiting={view.waiting}
                    you={you}
                    left={view.turn.active === you ? { buy: p.purchases, attack: p.attacks } : undefined}
                    must={mustAttackTip(view, you, names)}
                  />
                ) : undefined
              }
            />
          )
        );
      })}
      <Board
        view={view}
        ui={ui}
        glow={glow}
        name={name}
        strip={
          <HistoryStrip
            view={view}
            names={names}
            open={historyOpen}
            toggle={() => {
              setHistoryOpen(!historyOpen);
            }}
          />
        }
        end={
          me && !view.over && started && !replaying ? (
            <EndTurn
              allowed={actions.turn}
              own={view.turn.active === you}
              disabled={!canAct}
              step={game.step}
              turn={view.turn.number}
            />
          ) : undefined
        }
      >
        <TurnBadge view={view} names={names} />
        <StackPanel
          view={view}
          you={viewer}
          names={names}
          pass={actions.buttons.find((b) => b.intent.kind === IntentKind.pass)?.intent}
          disabled={!canAct}
          prompt={stackPrompt(banner, names)}
          answer={banner?.mine === true && (banner.kind === 'respond' || banner.kind === 'act')}
          watched={replaying}
        />
        <PlayedCard view={view} you={viewer} names={names} />
        {historyOpen && (
          <HistoryPanel
            hide={() => {
              setHistoryOpen(false);
            }}
            name={name}
          />
        )}
      </Board>
      {!view.over && !paused && (
        <Throw waiting={view.waiting} you={viewer} names={names} action={actions.throw} disabled={!canAct} />
      )}
      {!paused && <StartWait view={view} you={viewer} name={name} />}
      <ActionBar
        banner={banner}
        paused={paused}
        name={name}
        deadline={game.deadline ?? 0}
        wait={waitTurn(view, viewer, game.wait_turn ?? false)}
      />
      <ActionMenu actions={offered.cards} />
      {givingAt === game.step && offered.give.length > 0 && (
        <GiveDialog
          offers={offered.give}
          name={name}
          onClose={() => {
            setGivingAt(null);
          }}
        />
      )}
      {canAct && <AimLayer />}
      {attackTargets && attacker !== undefined && <AttackAim source={attacker} targets={attackTargets} />}
      {!replaying && <DropLayer you={you} />}
      {me && !view.over && !replaying && <PresenceSender active={started && view.turn.active === you} hand={hand} attack={attacker} />}
      <PresenceLayer you={you} />
      <WhyNote />
      {offered.choice?.purpose === Purpose.mode && view.modes && !aiming?.choice ? (
        <ModeDialog key={game.step} choice={offered.choice} card={view.subject?.card} modes={view.modes} />
      ) : offered.choice && !aiming?.choice && !tablePick(offered.choice) && (
        <ChoiceDialog
          // A start-of-game choice stays as it is while another player's
          // pick comes in: they choose at the same time (20.22).
          key={offered.choice.purpose === Purpose.startingItem ? 'start' : game.step}
          choice={offered.choice}
          subject={offered.choice.purpose === Purpose.monsterSlot ? view.revealed?.card : view.subject?.card}
        />
      )}
      {offered.discard && me && <DiscardDialog key={game.step} discard={offered.discard} hand={me.hand ?? []} />}
      {offered.order && <OrderDialog key={game.step} order={offered.order} cards={view.ordering ?? []} />}
      <ChoiceBack />
      {looking.length > 0 && <LookDialog cards={looking} you={viewer} name={name} />}
      {voting && <RollbackVotePanel game={game} you={you} name={name} />}
      {connected && !view.over && !replaying && <GameMenu host={you === 0} />}
      {guide && !replaying && <Guide run={guide} />}
      {replaying ? (
        <ReplayBar />
      ) : !connected && quiet ? (
        <ReconnectBadge />
      ) : !connected ? (
        <LostOverlay />
      ) : view.over ? (
        <EndOverlay game={game} you={you} name={name} />
      ) : (
        <PauseOverlay game={game} you={you} name={name} />
      )}
    </main>
  );
}
