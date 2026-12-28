import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { memo, useEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { claimed } from '../animations';
import { iconText, kindOf, landscape, textParts, unknownCard, type CardInfo, type Kind } from '../cards';
import { diceImage } from '../dice';
import { drew } from '../draws';
import { feel } from '../feel';
import { seatNameOf } from '../lobby';
import { t } from '../i18n';
import { motionOff, reducedMotion, viewScale } from '../motionPref';
import { fighters, mustTargets } from '../prompt';
import { counterColor, ghostPath } from '../counters';
import type { CounterView, MonsterStats, StatSource } from '../protocol';
import { chipText, damageTaken, effectIcons, effectList, rewardsLine, rewardsText, shownIcons, statLines, sumOf, trend, type EffectIcon, type Name, type Trend } from '../stats';
import { useApp, type ZoomEffects } from '../store';
import { arrowShows } from '../aim';
import { boxOf, restWatch, type RestWatch } from '../zoom';
import { objectZone } from '../zones';
import { Count } from './Count';
import { Die } from './Die';
import './Card.css';

// How long a touch must rest on a card to zoom it (B-06).
const LONG_PRESS_MS = 450;

// halfFlip is half of a card's turn to its other side (ADR 023), in ms.
function halfFlip(scale: number): number {
  return (feel.flip.time * 1000 * scale) / 2;
}

// NO_COUNTERS is a card with none; a shared value, so it is not new each render.
const NO_COUNTERS: CounterView[] = [];
// NO_COPIES is a card that copies nothing; shared for the same reason.
const NO_COPIES: string[] = [];
// NO_UNDER is a card with no cards under it; shared for the same reason.
const NO_UNDER: string[] = [];

export type CardSize = 'hand' | 'table' | 'small' | 'zoom' | 'choice';

interface Props {
  // cardRef is the card to show; undefined shows a face-down card.
  cardRef?: string;
  size: CardSize;
  // back is the deck of a face-down card.
  back?: Kind;
  // damage is shown as a counter on the card.
  damage?: number;
  // spent dims a used (uncharged) card.
  spent?: boolean;
  // objectId is the card's object on the table; effects find it by it,
  // and a new one pops in, unless an effect just brought it (19.6).
  objectId?: number;
  // player marks a character card as its player: aiming at the player
  // picks the character (15.33).
  player?: number;
  // counters are the card's counters by kind; each kind is one badge
  // in its colour (7.9, 18.15).
  counters?: CounterView[];
  // fear is the fear counters of the character's player (18.26): they
  // are on the player (R-TRICK-08), shown on the character as a ghost.
  fear?: number;
  // copies are the cards whose abilities this card uses by copying them,
  // in the order gained: one copy mark each shows its art and zooms it;
  // the card's zoom names them (19.106, 19.111, 19.157).
  copies?: string[];
  // under are the cards under this card, e.g. Friendly Ball's monster:
  // its zoom shows them beside it (19.244).
  under?: string[];
  // dice are the die numbers the card keeps, drawn in owner's dice look
  // (15.67).
  dice?: number[];
  owner?: number;
  // highlight marks a card the player may act on or pick (7.7).
  highlight?: 'act' | 'pick' | 'aim';
  // stats shows live health and attack as big numbers (H-15); the print
  // and the sources say why they changed (15.92, V-41). effectsOn
  // titles the zoom's list of the hidden effects on the player (ADR 037
  // item 4); without it the zoom has no list.
  stats?: { hp: number; atk: number; printed_hp?: number; printed_atk?: number; sources?: StatSource[]; effectsOn?: string };
  // monster shows the stats that differ from the print (C-03).
  monster?: MonsterStats;
  // noZoom: the card does not zoom itself; its row does (15.21).
  noZoom?: boolean;
  // rise: the zoom rises from the card, as from a hand (15.27, H-13).
  rise?: boolean;
  // why says why the player can't use the card now: its zoom says it,
  // and so does a click on it (15.29, F-17, F-18).
  why?: string;
  // cost is a purchase option's price: the own cents counter previews
  // it while the pointer is on the card (20.11).
  cost?: number;
  // label names a face-down card instead of its deck, e.g. a challenge
  // present by its kind (14.25).
  label?: string;
  // hint says what a click on the card does; it shows as its title.
  hint?: string;
  // tour is the card's data-tour id for the tutorial (ADR 043); a card
  // on the table is card-<ref> without it.
  tour?: string;
  onClick?: () => void;
}

// Card is the one card component (7.4): the card image, or a blank card
// with its text when the image is missing (A-11). It is memoised: the
// table draws for every update, a card only when its own props or what
// it reads from the store changed (37.19). So a list or an object among
// its props must stay the same one while nothing in it changed, and a
// click must be a steady one (steadyClicks). A new language draws every
// card: it brings a new card map.
export const Card = memo(function Card({
  cardRef,
  size,
  back = 'loot',
  damage = 0,
  spent = false,
  counters = NO_COUNTERS,
  fear = 0,
  copies = NO_COPIES,
  under = NO_UNDER,
  dice,
  owner = -1,
  objectId,
  player,
  highlight,
  stats,
  monster,
  noZoom = false,
  rise = false,
  why,
  cost,
  label,
  hint,
  tour,
  onClick,
}: Props) {
  drew('card');
  const scale = useApp(viewScale);
  const flip = useFlip(cardRef, objectId, scale);
  const info = useApp((s) => (flip.face ? s.cards.get(flip.face) : undefined));
  const backImage = useApp((s) => s.backs.get(back) ?? '');
  const [brokenImage, setBrokenImage] = useState('');
  const zoomable = size !== 'zoom' && !noZoom;
  const cards = useApp((s) => s.cards);
  const name: Name = (ref) => (ref ? (cards.get(ref)?.name ?? ref) : t('stats.hidden_card'));
  const sources = stats?.sources ?? monster?.sources;
  // Sibling Rivalry's line names the active player (18.38).
  const helps = sources?.some((s) => s.stat === 'next_attack_helper') ?? false;
  const active = useApp((s) => (helps && s.game ? seatNameOf(s.game.seats, s.game.view.turn.active) : ''));
  const sums = sources ? statLines(sources, printedOf(stats, monster), liveOf(stats, monster), name) : [];
  // A monster's rewards changed this turn (14.33): a mark on the card,
  // and a line under its zoom.
  const rewards = rewardsLine(monster?.rewards);
  // The zoom names the copied card first (19.111).
  // A card the active player must attack: a dashed frame for everyone,
  // and a line under its zoom (19.180).
  const must = useApp((s) => objectId !== undefined && !!s.game && mustTargets(s.game.view).includes(objectId));
  const lines = [...copies.map((c) => t('badge.copy', { card: name(c) })), ...sums, ...(rewards ? [rewards] : []), ...(must ? [t('badge.must_attack')] : [])];
  // The zoom names the player's fear with the card's counters (18.26).
  const zoomCounters = [...counters.filter((c) => c.count > 0), ...(fear > 0 ? [{ name: 'fear', count: fear }] : [])];
  // A character's zoom lists the hidden effects on its player (18.32,
  // 18.34).
  const effects = stats?.effectsOn === undefined ? undefined : { title: stats.effectsOn, ...effectList(sources, name, active) };
  const zoomEffects = effects && effects.turn.length + effects.later.length > 0 ? effects : undefined;
  const zoomHandlers = useZoom(cardRef, zoomable, rise, why, lines, zoomCounters, zoomEffects, under);
  const preview = useCostPreview(cost);
  const cardElRef = useRef<HTMLDivElement>(null);
  // Leaving an icon for the card zooms the card again.
  const backToCard = (e: PointerEvent<HTMLElement>) => {
    const el = cardElRef.current;
    if (el && e.relatedTarget instanceof Node && el.contains(e.relatedTarget)) {
      zoomHandlers.onPointerEnter({ ...e, currentTarget: el });
    }
  };
  const showWhy = useApp((s) => s.showWhy);
  // A flight took the card away: its place stays, empty (37.30).
  const lifted = useApp((s) => objectId !== undefined && s.lifted.includes(objectId));
  // A card in a fight has a red frame for everyone (15.31, F-19).
  const fight = useApp((s) => objectId !== undefined && !!s.game && fighters(s.game.view).includes(objectId));
  const click =
    onClick ??
    (why
      ? (e: MouseEvent) => {
          showWhy(why, e.clientX, e.clientY);
        }
      : undefined);

  // A face-down card shows its counters too, e.g. a present's (14.25).
  const shown = counters.filter((c) => c.count > 0);
  const counterBadges =
    size !== 'zoom' &&
    shown.map((c, i) => (
      <Badge
        key={c.name ?? ''}
        kind="counters"
        value={c.count}
        label={c.name ? t('badge.counters_named', { n: c.count, name: c.name }) : t('badge.counters', { n: c.count })}
        style={{ '--fill': counterColor(c.name), '--i': i }}
      />
    ));

  if (cardRef === undefined) {
    return (
      <div
        className={`card size-${size} kind-${back}${shown.length > 0 ? ' has-counters' : ''}${highlight ? ` hl-${highlight}` : ''}`}
        role={onClick ? 'button' : 'img'}
        aria-label={label ?? faceDown(back)}
        onClick={onClick}
        {...preview}
      >
        {backImage !== '' && backImage !== brokenImage ? (
          <img
            src={backImage}
            alt="" // the card itself carries the label
            draggable={false}
            onError={() => {
              setBrokenImage(backImage);
            }}
          />
        ) : (
          <div className="card-back-face">{backWord(back)}</div>
        )}
        {counterBadges}
      </div>
    );
  }

  const card = info ?? unknownCard(flip.face ?? cardRef);
  const image = card.image !== '' && card.image !== brokenImage;
  // The zoomed card shows no badges: its words stay readable.
  const badges = size !== 'zoom';

  const counted = shown.reduce((n, c) => n + c.count, 0);
  const pop = objectId !== undefined && scale > 0 && !claimed(card.ref, 'arrive');
  const small = pop && !reducedMotion() ? { scale: 0.6 } : {};
  return (
    // anim: card-pop
    <motion.div
      ref={cardElRef}
      initial={pop ? { ...small, opacity: 0 } : false}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: feel.pop.time * scale }}
      data-zone={objectId === undefined ? undefined : objectZone(objectId)}
      data-tour={tour ?? (objectId === undefined ? undefined : `card-${cardRef}`)}
      data-player={player}
      className={`card size-${size} kind-${kindOf(card.type) ?? 'none'}${landscape(card.type) ? ' landscape' : ''}${image ? '' : ' blank'}${counted > 0 ? ' has-counters' : ''}${badges && copies.length > 0 ? ' has-copy' : ''}${spent ? ' spent' : ''}${fight ? ' fight' : ''}${must ? ' must-attack' : ''}${lifted ? ' flown' : ''}${highlight ? ` hl-${highlight}` : ''}${flip.turn ? ` flip-${flip.turn}` : ''}`}
      style={flip.turn ? { animationDuration: `${String(halfFlip(scale))}ms` } : undefined}
      role={onClick ? 'button' : 'img'}
      aria-label={card.name}
      title={hint}
      onClick={click}
      {...zoomHandlers}
      onPointerEnter={(e) => {
        preview.onPointerEnter?.();
        zoomHandlers.onPointerEnter(e);
      }}
      onPointerLeave={(e) => {
        preview.onPointerLeave?.();
        zoomHandlers.onPointerLeave(e);
      }}
    >
      {image ? (
        <img
          src={card.image}
          alt="" // the card itself carries the name
          draggable={false}
          onError={() => {
            setBrokenImage(card.image);
          }}
        />
      ) : (
        <BlankFace card={card} full={size === 'zoom'} />
      )}
      {badges && counterBadges}
      {badges && fear > 0 && <Badge kind="fear" value={fear} label={t('table.fear_title', { n: fear })} />}
      {badges && copies.map((c, i) => <CopyBadge key={`${String(i)}-${c}`} cardRef={c} name={name(c)} place={i} onLeave={backToCard} />)}
      {badges && dice && dice.length > 0 && <DieBadges values={dice} owner={owner} />}
      {/* Damage shows as the lower, red health; the mark is for the rest. */}
      {badges && damage > 0 && !monster && !stats && <Badge kind="damage" value={damage} label={t('badge.damage', { n: damage })} />}
      {badges && stats && (
        <>
          <Badge kind="hp" value={stats.hp} label={t('badge.hp', { n: stats.hp })} title={t('badge.hp_title')} hurt={damage > 0} trend={trend(sumOf(stats.sources, 'hp'), 0)} />
          <Badge kind="atk" value={stats.atk} label={t('badge.atk', { n: stats.atk })} title={t('badge.atk_title')} trend={stats.printed_atk === undefined ? undefined : trend(stats.atk, stats.printed_atk)} />
          <TakenBadge sources={stats.sources} />
        </>
      )}
      {badges && monster && <MonsterBadges stats={monster} hurt={damage > 0} />}
      {badges && rewards && (
        <span className="card-rewards-now" role="img" aria-label={rewards} title={rewards}>
          {rewardsText(monster?.rewards)}
        </span>
      )}
      {badges && <SourceIcons list={effectIcons(sources, name, active)} name={name} onLeave={backToCard} />}
    </motion.div>
  );
});

// Flip is a card turning to its other side: from is the face that turns
// away; half is set once it is edge-on and the new face shows.
interface Flip {
  from: string;
  half: boolean;
}

// useFlip turns a table card whose object changed side (ADR 023): the
// old face turns edge-on, then the new face turns to the front. It
// returns the face to draw now, and the half that turns, if any. A
// rollback's table (scale 0) only jumps.
function useFlip(cardRef: string | undefined, objectId: number | undefined, scale: number): { face: string | undefined; turn?: 'out' | 'in' } {
  const sides = useApp((s) => (cardRef ? s.cards.get(cardRef) : undefined));
  const [seen, setSeen] = useState(cardRef);
  const [flip, setFlip] = useState<Flip | null>(null);
  if (seen !== cardRef) {
    setSeen(cardRef);
    const other = seen !== undefined && (sides?.back === seen || sides?.front === seen);
    setFlip(other && objectId !== undefined && scale > 0 ? { from: seen, half: false } : null);
  }
  useEffect(() => {
    if (!flip) {
      return;
    }
    const id = window.setTimeout(
      () => {
        setFlip(flip.half ? null : { ...flip, half: true });
      },
      halfFlip(scale),
    );
    return () => {
      window.clearTimeout(id);
    };
  }, [flip, scale]);
  if (!flip) {
    return { face: cardRef };
  }
  return flip.half ? { face: cardRef, turn: 'in' } : { face: flip.from, turn: 'out' };
}

// warmUntil is when a table card's zoom stops showing at once after
// the last one closed (feel.zoom.grace, 20.5), in ms since the page
// loaded.
let warmUntil = 0;

// useZoom zooms a card from the element it is spread on: on mouse
// hover, beside it or rising from it, or after a long touch (B-06). A
// card and a soul crystal share it (V-43). Nothing zooms without a
// card ref or when zoomable is false. A hand card's (rise) zooms at
// once; any other waits feel.zoom.delay and grows, unless a zoom shows
// or just closed: then it shows at once (20.5, ADR 027 principle 2).
// While the own arrow aims, no card zooms as the arrow passes: one
// zooms once the arrow rests still on it for feel.zoom.rest, and the
// arrow's next move closes it (20.23, ADR 027 "Target arrow").
export function useZoom(
  cardRef: string | undefined,
  zoomable: boolean,
  rise = false,
  why?: string,
  stats: string[] = [],
  counters: CounterView[] = [],
  effects?: ZoomEffects,
  under: string[] = [],
) {
  const setZoom = useApp((s) => s.setZoom);
  const pressRef = useRef(0);
  // waitRef is the pending timer of a table card's zoom.
  const waitRef = useRef(0);
  const downRef = useRef<{ x: number; y: number } | null>(null);
  // restRef waits for the arrow to rest on the card (20.23).
  const restRef = useRef<RestWatch | null>(null);
  const on = zoomable && cardRef !== undefined;
  const unrest = () => {
    restRef.current?.stop();
    restRef.current = null;
  };

  // A card that leaves the screen while hovered gets no pointer-leave:
  // the card that started a mouse zoom ends it then.
  const zoomedRef = useRef(false);
  // Nor does a card whose hovered part was redrawn, such as an image
  // that failed and became a drawn face (19.50): the zoom also ends on
  // the first pointer-over outside the card. unwatch stops that watch.
  const unwatchRef = useRef<(() => void) | null>(null);
  const unwatch = () => {
    unwatchRef.current?.();
    unwatchRef.current = null;
  };
  useEffect(
    () => () => {
      unwatch();
      unrest();
      window.clearTimeout(waitRef.current);
      // Nor does a pressed card get a pointer-up: its long press ends (37.3).
      window.clearTimeout(pressRef.current);
      const { zoom, setZoom: clear } = useApp.getState();
      if (zoomedRef.current && zoom && zoom.ref === cardRef && !zoom.touch) {
        clear(null);
      }
    },
    [cardRef],
  );
  const watch = (el: HTMLElement) => {
    unwatch();
    const over = (e: Event) => {
      if (e.target instanceof Node && el.contains(e.target)) {
        return;
      }
      unwatch();
      window.clearTimeout(waitRef.current);
      zoomedRef.current = false;
      const { zoom, setZoom: clear } = useApp.getState();
      if (zoom && zoom.ref === cardRef && !zoom.touch) {
        clear(null);
      }
    };
    document.addEventListener('pointerover', over, true);
    unwatchRef.current = () => {
      document.removeEventListener('pointerover', over, true);
    };
  };

  const cancelPress = () => {
    window.clearTimeout(pressRef.current);
    downRef.current = null;
  };
  const show = (el: HTMLElement, grow: boolean) => {
    setZoom({
      ref: cardRef ?? '',
      touch: false,
      at: boxOf(el),
      rise,
      ...(grow ? { grow } : {}),
      ...(why ? { why } : {}),
      ...(stats.length > 0 ? { stats } : {}),
      ...(counters.length > 0 ? { counters } : {}),
      ...(effects ? { effects } : {}),
      ...(under.length > 0 ? { under } : {}),
    });
  };
  // rest restarts the wait for the arrow to rest on the card.
  const rest = (el: HTMLElement, x: number, y: number) => {
    restRef.current ??= restWatch(feel.zoom.rest * 1000, () => {
      show(el, true);
    });
    restRef.current.move(x, y);
  };
  return {
    onPointerEnter: (e: PointerEvent<HTMLElement>) => {
      // A held hand card passes over cards without zooming them (20.20).
      if (on && e.pointerType === 'mouse' && useApp.getState().held === null) {
        zoomedRef.current = true;
        const el = e.currentTarget;
        watch(el);
        window.clearTimeout(waitRef.current);
        unrest();
        if (arrowShows()) {
          rest(el, e.clientX, e.clientY);
          return;
        }
        const open = useApp.getState().zoom;
        if (rise || (open && !open.touch) || performance.now() < warmUntil) {
          show(el, false);
          return;
        }
        waitRef.current = window.setTimeout(() => {
          show(el, true);
        }, feel.zoom.delay * 1000);
      }
    },
    onPointerLeave: (e: PointerEvent<HTMLElement>) => {
      cancelPress();
      if (on && e.pointerType === 'mouse') {
        unwatch();
        unrest();
        window.clearTimeout(waitRef.current);
        zoomedRef.current = false;
        const open = useApp.getState().zoom;
        if (open && !open.touch && !open.rise) {
          warmUntil = performance.now() + feel.zoom.grace * 1000;
        }
        setZoom(null);
      }
    },
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (on && e.pointerType !== 'mouse') {
        const at = boxOf(e.currentTarget);
        downRef.current = { x: e.clientX, y: e.clientY };
        pressRef.current = window.setTimeout(() => {
          setZoom({
            ref: cardRef,
            touch: true,
            at,
            ...(why ? { why } : {}),
            ...(stats.length > 0 ? { stats } : {}),
            ...(counters.length > 0 ? { counters } : {}),
            ...(effects ? { effects } : {}),
            ...(under.length > 0 ? { under } : {}),
          });
        }, LONG_PRESS_MS);
      }
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      // While the arrow aims, each move starts the rest again (20.23).
      if (on && e.pointerType === 'mouse' && useApp.getState().held === null) {
        if (arrowShows()) {
          window.clearTimeout(waitRef.current);
          rest(e.currentTarget, e.clientX, e.clientY);
        } else {
          unrest();
        }
      }
      // A finger that moves is dragging, not pressing.
      const d = downRef.current;
      if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) {
        cancelPress();
      }
    },
    onPointerUp: cancelPress,
    onPointerCancel: cancelPress,
    onContextMenu: (e: MouseEvent<HTMLElement>) => {
      e.preventDefault(); // a long press must not open the menu
      // A right click opens the mouse zoom at once, with no wait (20.18).
      if (on && e.button === 2 && downRef.current === null) {
        const el = e.currentTarget;
        zoomedRef.current = true;
        watch(el);
        window.clearTimeout(waitRef.current);
        setZoom({
          ref: cardRef,
          touch: false,
          at: boxOf(el),
          rise,
          ...(why ? { why } : {}),
          ...(stats.length > 0 ? { stats } : {}),
          ...(counters.length > 0 ? { counters } : {}),
          ...(effects ? { effects } : {}),
          ...(under.length > 0 ? { under } : {}),
        });
      }
    },
  };
}

// useCostPreview sets the store's cost while the pointer is on a card
// with a price, for the own cents counter (20.11). No price, no
// handlers.
function useCostPreview(cost: number | undefined): { onPointerEnter?: () => void; onPointerLeave?: () => void } {
  const setCost = useApp((s) => s.setCost);
  if (cost === undefined) {
    return {};
  }
  return {
    onPointerEnter: () => {
      setCost(cost);
    },
    onPointerLeave: () => {
      setCost(null);
    },
  };
}

// MonsterBadges shows a monster's health, dice and attack, each only
// while it differs from the print (C-03): the card shows the rest.
// Health also shows, in red, while the monster is hurt (T-25).
function MonsterBadges({ stats, hurt }: { stats: MonsterStats; hurt: boolean }) {
  return (
    <>
      {(stats.hp !== stats.printed_hp || hurt) && (
        <Badge kind="hp" value={stats.hp} label={t('badge.hp', { n: stats.hp })} title={t('badge.hp_printed', { n: stats.printed_hp })} hurt={hurt} trend={trend(sumOf(stats.sources, 'hp'), 0)} />
      )}
      {stats.dc !== stats.printed_dc && (
        <Badge kind="dc" value={stats.dc} label={t('badge.dc', { n: stats.dc })} title={t('badge.dc_printed', { n: stats.printed_dc })} trend={trend(stats.dc, stats.printed_dc)} />
      )}
      {stats.atk !== stats.printed_atk && (
        <Badge kind="atk" value={stats.atk} label={t('badge.atk', { n: stats.atk })} title={t('badge.atk_printed', { n: stats.printed_atk })} trend={trend(stats.atk, stats.printed_atk)} />
      )}
    </>
  );
}

// DieBadges are the die numbers a card keeps (15.67): a stored roll or
// a chosen number, each a die in its owner's dice look, on the art.
function DieBadges({ values, owner }: { values: number[]; owner: number }) {
  const image = useApp((s) => diceImage(s.dice, s.game?.seats, owner));
  return (
    <span className="card-dice">
      {values.map((v) => (
        <span key={v} className="card-die" title={t('badge.kept_die_title', { n: v })}>
          <Die value={v} image={image} label={t('badge.kept_die', { n: v })} />
        </span>
      ))}
    </span>
  );
}

// printedOf and liveOf are a character's or monster's stats for its sums.
function printedOf(stats: Props['stats'], monster: MonsterStats | undefined) {
  if (monster) return { hp: monster.printed_hp, atk: monster.printed_atk, dc: monster.printed_dc };
  return { hp: stats?.printed_hp ?? stats?.hp ?? 0, atk: stats?.printed_atk ?? stats?.atk ?? 0 };
}

function liveOf(stats: Props['stats'], monster: MonsterStats | undefined) {
  if (monster) return { atk: monster.atk, dc: monster.dc };
  return { atk: stats?.atk ?? 0 };
}

// SourceIcons are the effects on a character or monster (15.92, SB-01,
// ADR 037 item 3): small icons cut from each source card's art, three
// down the card's right edge, then a second column to their left. Above
// 4 icons the fourth is followed by a "⋯ K" chip. A new icon fades in, a
// leaving one fades out (15.93); with animations off they come and go
// at once.
function SourceIcons({ list, name, onLeave }: { list: EffectIcon[]; name: Name; onLeave: (e: PointerEvent<HTMLElement>) => void }) {
  const scale = useApp(viewScale);
  // A rollback's table keeps the icons mounted; they only jump.
  const on = !useApp(motionOff);
  const { shown, more } = shownIcons(list);
  const icons = shown.map((t) => <SourceIcon key={t.key} source={t} name={name(t.card)} onLeave={onLeave} scale={scale} />);
  const chip = more > 0 && <MoreIcons n={more} />;
  if (!on) {
    return list.length === 0 ? null : (
      <span className="card-sources">
        {icons}
        {chip}
      </span>
    );
  }
  return (
    <span className="card-sources">
      <AnimatePresence initial={false}>{icons}</AnimatePresence>
      {chip}
    </span>
  );
}

// MoreIcons is the "⋯ K" chip for the icons past the fourth (ADR 037
// items 3.6, 3.7, 3.9): a pill with no card art, so it never looks like
// an icon's "+N" (item 3.16). It is part of the card, so the pointer on
// it zooms the character, as on the card itself; the zoom lists the
// effects (18.32).
function MoreIcons({ n }: { n: number }) {
  const text = t('badge.more_effects', { n });
  return (
    <span className="card-sources-more" role="img" aria-label={text} title={text}>
      {chipText(n)}
    </span>
  );
}

// SourceIcon is one source's effects: hover zooms its card with what
// they do (SB-03); an icon of one number stat shows its sum in a corner
// (ADR 037 item 3.5), the shields' icon how many (item 3.15). A text card shows its initial; a hidden one a question mark.
// A boost that waits for the next attack roll has a small die; used by
// the roll, it pops and fades; at the end of the turn an icon shrinks
// away (15.93, SB-12, SB-13); with less motion it only fades. A leaving icon takes no pointer and
// screen readers skip it.
function SourceIcon({ source, name, onLeave, scale }: { source: EffectIcon; name: string; onLeave: (e: PointerEvent<HTMLElement>) => void; scale: number }) {
  const image = useApp((s) => (source.card ? (s.cards.get(source.card)?.image ?? '') : ''));
  const [broken, setBroken] = useState(false);
  const present = useIsPresent();
  const calm = reducedMotion();
  const size = (scale: number) => (calm ? {} : { scale });
  const zoom = useZoom(source.card, source.card !== undefined && present, false, undefined, source.lines);
  return (
    // anim: source-icon
    <motion.span
      className={`card-source${source.nextRoll ? ' next-roll' : ''}${source.number !== undefined ? ' has-number' : ''}`}
      role="img"
      aria-label={`${source.title ?? name}: ${source.lines.join(', ')}`}
      aria-hidden={present ? undefined : true}
      style={present ? undefined : { pointerEvents: 'none' }}
      initial={scale > 0 ? { opacity: 0, ...size(0.4) } : false}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, ...size(source.nextRoll ? 1.8 : 0.5) }}
      transition={{ duration: (source.nextRoll ? feel.icon.nextRoll : feel.icon.time) * scale }}
      {...zoom}
      onPointerLeave={(e) => {
        zoom.onPointerLeave(e);
        onLeave(e);
      }}
    >
      {image !== '' && !broken ? (
        <img
          src={image}
          alt=""
          draggable={false}
          onError={() => {
            setBroken(true);
          }}
        />
      ) : (
        <span className="card-source-mark">{source.card ? name.charAt(0) : '?'}</span>
      )}
      {source.number !== undefined && (
        <span className="card-source-number" aria-hidden="true">
          {source.number}
        </span>
      )}
      {source.nextRoll && <span className="card-source-die" aria-hidden="true" />}
    </motion.span>
  );
}

// TakenBadge is the damage the player takes more (18.29, ADR 037): a
// red "+N" above the heart, only while N is above 0. It counts as the
// heart does (count-flip). The words fit any damage, bombs too.
function TakenBadge({ sources }: { sources: StatSource[] | undefined }) {
  const n = damageTaken(sources);
  if (n <= 0) return null;
  const text = t('badge.damage_taken', { n });
  return <Badge kind="taken" value={n} label={text} title={text} />;
}

// Badge shapes, drawn like the game's cut-out art (15.23): a heart for
// health, a die for the dice, a ghost for fear (18.26), and lumpy blobs
// for the rest.
const blob = 'M52 6C78 5 95 24 94 50C93 77 74 95 48 94C22 93 5 76 6 49C7 22 26 7 52 6Z';
type BadgeKind = 'hp' | 'dc' | 'atk' | 'counters' | 'damage' | 'fear' | 'taken';
const shapes = new Map<BadgeKind, string>([
  ['hp', 'M50 92C24 72 5 55 6 33C7 15 22 6 35 7C43 8 48 13 50 20C52 13 57 8 65 7C78 6 93 15 94 33C95 55 76 72 50 92Z'],
  ['fear', ghostPath],
  ['dc', 'M22 8L78 6C88 6 94 12 94 22L93 78C93 88 87 94 77 94L23 93C13 93 7 87 7 77L6 23C6 13 12 8 22 8Z'],
]);

interface BadgeProps {
  kind: BadgeKind;
  value: number;
  // style sets the badge's colour and its place among the counters.
  style?: CSSProperties;
  // label is the screen-reader name: the number and what it counts.
  label: string;
  title?: string;
  hurt?: boolean;
  // trend colors a stat that went up or down from its print (15.92).
  trend?: Trend;
}

// Badge is one number on a card: its shape in ink with a hard shadow,
// the number in the game's hand-drawn letters. A hurt health number is
// red while below full (T-25); a stat above its print is green, below
// it red (15.92).
function Badge({ kind, value, label, title, style, hurt = false, trend: dir }: BadgeProps) {
  return (
    <span className={`card-badge card-${kind}${hurt ? ' hurt' : ''}${dir ? ` ${dir}` : ''}`} title={title} aria-label={label} style={style}>
      <svg className="card-badge-shape" viewBox="0 0 100 100" aria-hidden="true">
        <path d={shapes.get(kind) ?? blob} />
        <path className="card-badge-shine" d="M30 26C36 18 46 16 52 18C44 22 38 28 34 36C31 34 29 30 30 26Z" />
        {/* Fear's ghost has eyes above its number (18.26). */}
        {kind === 'fear' && <path className="card-badge-eyes" d="M33 30a5 7 0 1 0 10 0a5 7 0 1 0-10 0ZM57 30a5 7 0 1 0 10 0a5 7 0 1 0-10 0Z" />}
      </svg>
      {kind === 'hp' || kind === 'fear' || kind === 'taken' ? (
        <Count value={value} className="card-badge-value" prefix={kind === 'taken' ? '+' : ''} />
      ) : (
        <span className="card-badge-value">{value}</span>
      )}
    </span>
  );
}

// CopyBadge marks a card that uses another card's abilities (19.106):
// an icon cut from the copied card's art, as a turn effect's (15.92),
// with a blue two-sheet mark in its corner. A text card shows the
// copied card's initial. Hover or a long press zooms the copied card,
// so the player sees which card it is (19.111). place stacks the marks
// of several copied cards down the card's left edge (19.157).
function CopyBadge({ cardRef, name, place, onLeave }: { cardRef: string; name: string; place: number; onLeave: (e: PointerEvent<HTMLElement>) => void }) {
  const image = useApp((s) => s.cards.get(cardRef)?.image ?? '');
  const [broken, setBroken] = useState('');
  const zoom = useZoom(cardRef, true);
  const label = t('badge.copy', { card: name });
  return (
    <span
      className="card-copy"
      style={{ '--copy-place': place }}
      role="img"
      aria-label={label}
      {...zoom}
      onPointerDown={(e) => {
        zoom.onPointerDown(e);
        // A long press zooms the copied card, not the card under it.
        if (e.pointerType !== 'mouse') {
          e.stopPropagation();
        }
      }}
      onPointerLeave={(e) => {
        zoom.onPointerLeave(e);
        onLeave(e);
      }}
    >
      <span className="card-copy-art">
        {image !== '' && image !== broken ? (
          <img
            src={image}
            alt=""
            draggable={false}
            onError={() => {
              setBroken(image);
            }}
          />
        ) : (
          <span className="card-source-mark">{name.charAt(0)}</span>
        )}
      </span>
      <svg className="card-copy-glyph" viewBox="0 0 24 24" aria-hidden="true">
        <rect x="3" y="3" width="12" height="12" rx="2" />
        <rect x="9" y="9" width="12" height="12" rx="2" />
      </svg>
    </span>
  );
}

// backWord names a deck on a card back drawn without its image.
function backWord(kind: Kind): string {
  switch (kind) {
    case 'character':
      return t('deck.back.character');
    case 'treasure':
      return t('deck.back.treasure');
    case 'monster':
      return t('deck.back.monster');
    case 'soul':
      return t('deck.back.soul');
    case 'room':
      return t('deck.back.room');
    default:
      return t('deck.back.loot');
  }
}

// faceDown is a card back's screen-reader name.
function faceDown(kind: Kind): string {
  switch (kind) {
    case 'character':
      return t('deck.face_down.character');
    case 'treasure':
      return t('deck.face_down.treasure');
    case 'monster':
      return t('deck.face_down.monster');
    case 'soul':
      return t('deck.face_down.soul');
    case 'room':
      return t('deck.face_down.room');
    default:
      return t('deck.face_down.loot');
  }
}

// BlankFace shows a card's text; full adds the effects. The zoom shows
// the keywords beside the card (15.27).
function BlankFace({ card, full }: { card: CardInfo; full: boolean }) {
  return (
    <div className="card-blank">
      <div className="card-name">{card.name}</div>
      <div className="card-type">{card.type}</div>
      {full && (
        <div className="card-text">
          {card.effects.map((effect) => (
            <p key={effect}>
              <CardText text={effect} />
            </p>
          ))}
        </div>
      )}
      {card.rewards.length > 0 && (
        <div className="card-rewards">{card.rewards.map((r) => `${r.count} ${r.kind}`).join(' · ')}</div>
      )}
      {card.stats.length > 0 && (
        <div className="card-stats">
          {card.stats.map((s) => (
            <span key={s.name}>
              {s.name} {s.value}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function CardText({ text }: { text: string }) {
  return (
    <>
      {textParts(text).map((p, i) =>
        'icon' in p ? (
          // The parts of one text never change order, so the index is a stable key.
          // eslint-disable-next-line @eslint-react/no-array-index-key
          <span key={i} className="card-icon" title={p.icon}>
            {iconText(p.icon)}
          </span>
        ) : (
          // eslint-disable-next-line @eslint-react/no-array-index-key
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}
