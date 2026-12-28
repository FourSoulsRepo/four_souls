import { motion } from 'motion/react';
import { memo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { claimed } from '../animations';
import { cardLines, shownCounters, sourcesOf, type CardStats } from '../cardLines';
import { cardName, kindOf, landscape, unknownCard, type Kind } from '../cards';
import { drew } from '../draws';
import { feel } from '../feel';
import { seatNameOf } from '../lobby';
import { t } from '../i18n';
import { reducedMotion, viewScale } from '../motionPref';
import { fighters, mustTargets } from '../prompt';
import type { CounterView, MonsterStats, StatSource } from '../protocol';
import { effectIcons, type Name } from '../stats';
import { useApp } from '../store';
import { objectZone } from '../zones';
import { CardBadges, CounterBadges } from './CardBadges';
import { backWord, BlankFace, faceDown } from './CardFace';
import { halfFlip, useCardFlip } from './useCardFlip';
import { useZoom } from './useZoom';
import './Card.css';

// NO_COUNTERS is a card with none; a shared value, so it is not new each render.
const NO_COUNTERS: CounterView[] = [];
// NO_COPIES is a card that copies nothing; shared for the same reason.
const NO_COPIES: string[] = [];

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
  // stats shows live health and attack as big numbers (H-15).
  stats?: CardStats;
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
  damage,
  spent = false,
  counters = NO_COUNTERS,
  fear,
  copies = NO_COPIES,
  under,
  dice,
  owner,
  objectId,
  player,
  highlight,
  stats,
  monster,
  noZoom,
  rise,
  why,
  cost,
  label,
  hint,
  tour,
  onClick,
}: Props) {
  drew('card');
  const scale = useApp(viewScale);
  const flip = useCardFlip(cardRef, objectId, scale);
  const info = useApp((s) => (flip.face ? s.cards.get(flip.face) : undefined));
  const [brokenImage, setBrokenImage] = useState('');
  const cards = useApp((s) => s.cards);
  const name: Name = (ref) => (ref ? cardName(cards, ref) : t('stats.hidden_card'));
  const sources = sourcesOf(stats, monster);
  const active = useHelped(sources);
  // A card the active player must attack: a dashed frame for everyone,
  // and a line under its zoom (19.180).
  const must = useApp((s) => objectId !== undefined && !!s.game && mustTargets(s.game.view).includes(objectId));
  const words = { ...cardLines({ stats, monster, counters, fear, copies, must }, name, active), why, under };
  const zoomHandlers = useZoom(cardRef, { zoomable: size !== 'zoom' && !noZoom, rise, words });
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
  const shown = shownCounters(counters);

  if (cardRef === undefined) {
    return <CardBack size={size} back={back} counters={shown} highlight={highlight} label={label} onClick={onClick} preview={preview} />;
  }

  const card = info ?? unknownCard(flip.face ?? cardRef);
  const image = card.image !== '' && card.image !== brokenImage;
  // The zoomed card shows no badges: its words stay readable.
  const badges = size !== 'zoom';
  const marks = marked({
    'landscape': landscape(card.type),
    'blank': !image,
    'has-counters': shown.length > 0,
    'has-copy': badges && copies.length > 0,
    'spent': spent,
    'fight': fight,
    'must-attack': must,
    'flown': lifted,
    [`hl-${highlight ?? ''}`]: highlight !== undefined,
    [`flip-${flip.turn ?? ''}`]: flip.turn !== undefined,
  });
  return (
    // anim: card-pop
    <motion.div
      ref={cardElRef}
      initial={objectId !== undefined && popIn(card.ref, scale)}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: feel.pop.time * scale }}
      data-zone={objectId === undefined ? undefined : objectZone(objectId)}
      data-tour={tour ?? (objectId === undefined ? undefined : `card-${cardRef}`)}
      data-player={player}
      className={`card size-${size} kind-${kindOf(card.type) ?? 'none'}${marks}`}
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
      {badges && (
        <CardBadges
          counters={shown}
          fear={fear}
          copies={copies}
          dice={dice}
          owner={owner}
          damage={damage}
          stats={stats}
          monster={monster}
          icons={effectIcons(sources, name, active)}
          name={name}
          onLeave={backToCard}
        />
      )}
    </motion.div>
  );
});

// popIn is how a new table card starts (card-pop): small and unseen, or
// as it is when an effect just brought it (19.6) or nothing moves.
function popIn(ref: string, scale: number) {
  if (scale <= 0 || claimed(ref, 'arrive')) {
    return false;
  }
  return reducedMotion() ? { opacity: 0 } : { scale: 0.6, opacity: 0 };
}

// useHelped names the active player for Sibling Rivalry's line (18.38);
// '' for a card without it, which draws for no change of the turn.
function useHelped(sources: StatSource[] | undefined): string {
  const helps = sources?.some((s) => s.stat === 'next_attack_helper') ?? false;
  return useApp((s) => (helps && s.game ? seatNameOf(s.game.seats, s.game.view.turn.active) : ''));
}

// marked are the classes of the marks a card has.
function marked(marks: Record<string, boolean>): string {
  return Object.entries(marks)
    .map(([name, on]) => (on ? ` ${name}` : ''))
    .join('');
}

interface CardBackProps extends Pick<Props, 'size' | 'highlight' | 'label' | 'onClick'> {
  back: Kind;
  counters: CounterView[];
  preview: CostPreview;
}

// CardBack is a face-down card: its deck's back, or the deck's word when
// the image is missing.
function CardBack({ size, back, counters, highlight, label, onClick, preview }: CardBackProps) {
  const image = useApp((s) => s.backs.get(back) ?? '');
  const [brokenImage, setBrokenImage] = useState('');
  return (
    <div
      className={`card size-${size} kind-${back}${counters.length > 0 ? ' has-counters' : ''}${highlight ? ` hl-${highlight}` : ''}`}
      role={onClick ? 'button' : 'img'}
      aria-label={label ?? faceDown(back)}
      onClick={onClick}
      {...preview}
    >
      {image !== '' && image !== brokenImage ? (
        <img
          src={image}
          alt="" // the card itself carries the label
          draggable={false}
          onError={() => {
            setBrokenImage(image);
          }}
        />
      ) : (
        <div className="card-back-face">{backWord(back)}</div>
      )}
      {size !== 'zoom' && <CounterBadges counters={counters} />}
    </div>
  );
}

interface CostPreview {
  onPointerEnter?: () => void;
  onPointerLeave?: () => void;
}

// useCostPreview sets the store's cost while the pointer is on a card
// with a price, for the own cents counter (20.11). No price, no
// handlers.
function useCostPreview(cost: number | undefined): CostPreview {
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
