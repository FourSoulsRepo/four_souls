import { useEffect, useInsertionEffect, useMemo, useRef, useState } from 'react';
import { actionsFor, IntentKind, Purpose, type Actions } from '../actions';
import { cardName } from '../cards';
import { ActionBar } from '../components/ActionBar';
import { ActionMenu } from '../components/ActionMenu';
import { DropLayer } from '../components/HandCard';
import { t } from '../i18n';
import { AimLayer, AttackAim } from '../components/Aim';
import { Board } from '../components/Board';
import { ChoiceBack } from '../components/ChoiceBack';
import { ChoiceDialog, DiscardDialog, LookDialog, ModeDialog, OrderDialog } from '../components/ChoiceDialog';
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
import type { Block, PlayerView, Update } from '../protocol';
import { seatOf, useApp } from '../store';
import { PickScreen } from './PickScreen';
import { activity, askedSeat, mustAttackTip, myMove, picking, promptBanner, stackPrompt } from '../prompt';
import { helpLine, seatNames, waitTurn, type Names } from '../stack';
import { playerOf, seatPositions, shapeOf } from '../table';
import { choiceDialog, tableState, type Cover } from '../tableState';
import { teamOf } from '../teams';
import type { Aiming } from '../ui';
import { menuShape, setTable } from '../uiScale';
import { objectZone, zoneSelector } from '../zones';
import { useAims } from './useAims';
import { useOffers } from './useOffers';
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

// Table draws the update. you is the seat at the bottom; replaying: a
// record plays, so nobody acts and the words name every player.
// eslint-disable-next-line complexity -- markup: a list of what is on the table, each shown by one flag; a split would only pass the flags on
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
  const looking = useApp((s) => s.looking);
  const aiming = useApp((s) => s.aiming);
  const guide = useApp((s) => s.guide);
  // The full history opens from the strip; the stack has its room (15.22).
  const [historyOpen, setHistoryOpen] = useState(false);
  // The step the Give ¢ dialog was opened at (28.4): a new step closes it.
  const [givingAt, setGivingAt] = useState<number | null>(null);
  const names: Names = seatNames(game.seats, (ref) => cardName(cards, ref));
  const name = names.player;
  // The server's lines are drawn in the chosen language (ADR 021): a
  // new language draws them again.
  const lang = useApp((s) => s.settings.language);
  const explained = useApp((s) => s.explained);
  const actions = useMemo(
    () => actionsFor(game, seatNames(game.seats, (ref) => cardName(cards, ref)), explained),
    // eslint-disable-next-line react-hooks/exhaustive-deps, @eslint-react/exhaustive-deps
    [game, cards, lang, explained],
  );
  useExplained(explained, actions);
  // The banner and the stack say what the game waits for (15.28).
  const banner = promptBanner(view, viewer, names, actions, aiming);
  const picks = picking(actions, aiming);
  const { canAct, voting, paused, started, live, dim, glow, cover } = tableState(game, { replaying, behind, sent, connected, quiet, picks, asked: myMove(banner, picks) });
  const ui = useOffers({ game, you, actions, canAct, replaying, name });
  const attack = useAims(game, you, actions, canAct);
  const offered = canAct ? actions : noActions;
  const me = playerOf(view, you);
  // The hand's cards in order: a hand card is shared as its slot (A-16).
  // Another list for each update, as what lies under a resting pointer
  // may be another card then: PresenceSender looks again.
  const hand = useMemo(() => (playerOf(game.view, you)?.hand ?? []).map((c) => c.id), [game, you]);
  // Every seat marks whom the game waits for (15.95, V-52).
  const asked = askedSeat(view);
  // What the active player does, on their seat for everyone else (15.30).
  const doing = activity(view, names);
  // The turn's buttons: only in a turn of a game one plays.
  const turns = live && started;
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
                p.id === you && turns ? (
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
          me && turns ? (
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
      {attack && <AttackAim source={attack.source} targets={attack.targets} />}
      {!replaying && <DropLayer you={you} />}
      {me && live && <PresenceSender active={started && view.turn.active === you} hand={hand} attack={attack?.source} />}
      <PresenceLayer you={you} />
      <WhyNote />
      <Dialogs game={game} offered={offered} aiming={aiming} me={me} />
      <ChoiceBack />
      {looking.length > 0 && <LookDialog cards={looking} you={viewer} name={name} />}
      {voting && <RollbackVotePanel game={game} you={you} name={name} />}
      {connected && live && <GameMenu host={you === 0} />}
      {guide && !replaying && <Guide run={guide} />}
      <CoverOf cover={cover} game={game} you={you} name={name} />
    </main>
  );
}

// useExplained shows the reasons for a card asked about at the card, as
// a click on an unusable card does (15.29). Each answer shows once.
function useExplained(explained: Block[], actions: Actions): void {
  const showWhy = useApp((s) => s.showWhy);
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
}

// Dialogs ask what the table cannot: a choice off the table, a discard,
// an order.
function Dialogs({ game, offered, aiming, me }: { game: Update; offered: Actions; aiming: Aiming | null; me: PlayerView | undefined }) {
  const { step, view } = game;
  const { choice, discard, order } = offered;
  const dialog = choiceDialog(choice, view.modes, aiming);
  return (
    <>
      {choice && dialog === 'mode' && <ModeDialog key={step} choice={choice} card={view.subject?.card} modes={view.modes ?? []} />}
      {choice && dialog === 'list' && (
        <ChoiceDialog
          // A start-of-game choice stays as it is while another player's
          // pick comes in: they choose at the same time (20.22).
          key={choice.purpose === Purpose.startingItem ? 'start' : step}
          choice={choice}
          subject={choice.purpose === Purpose.monsterSlot ? view.revealed?.card : view.subject?.card}
        />
      )}
      {discard && me && <DiscardDialog key={step} discard={discard} hand={me.hand ?? []} />}
      {order && <OrderDialog key={step} order={order} cards={view.ordering ?? []} />}
    </>
  );
}

// CoverOf draws what lies over the table; the pause overlay draws
// nothing while the game goes on.
function CoverOf({ cover, game, you, name }: { cover: Cover; game: Update; you: number; name: (seat: number) => string }) {
  switch (cover) {
    case 'replay':
      return <ReplayBar />;
    case 'reconnecting':
      return <ReconnectBadge />;
    case 'lost':
      return <LostOverlay />;
    case 'end':
      return <EndOverlay game={game} you={you} name={name} />;
    case 'pause':
      return <PauseOverlay game={game} you={you} name={name} />;
  }
}
