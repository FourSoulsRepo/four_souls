import { motion } from 'motion/react';
import { memo, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { claimed } from '../animations';
import { kindOf, landscape, unknownCard, type Kind } from '../cards';
import { drew } from '../draws';
import { feel } from '../feel';
import { seatNameOf } from '../lobby';
import { t } from '../i18n';
import { reducedMotion, viewScale } from '../motionPref';
import { fighters, mustTargets } from '../prompt';
import { counterColor } from '../counters';
import type { CounterView, MonsterStats, StatSource } from '../protocol';
import { effectIcons, effectList, rewardsLine, rewardsText, statLines, sumOf, trend, type Name } from '../stats';
import { useApp } from '../store';
import { objectZone } from '../zones';
import { Badge, CopyBadge, DieBadges, MonsterBadges, SourceIcons, TakenBadge } from './CardBadges';
import { backWord, BlankFace, faceDown } from './CardFace';
import { halfFlip, useCardFlip } from './useCardFlip';
import { useZoom } from './useZoom';
import './Card.css';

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
  const flip = useCardFlip(cardRef, objectId, scale);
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

// printedOf and liveOf are a character's or monster's stats for its sums.
function printedOf(stats: Props['stats'], monster: MonsterStats | undefined) {
  if (monster) return { hp: monster.printed_hp, atk: monster.printed_atk, dc: monster.printed_dc };
  return { hp: stats?.printed_hp ?? stats?.hp ?? 0, atk: stats?.printed_atk ?? stats?.atk ?? 0 };
}

function liveOf(stats: Props['stats'], monster: MonsterStats | undefined) {
  if (monster) return { atk: monster.atk, dc: monster.dc };
  return { atk: stats?.atk ?? 0 };
}
