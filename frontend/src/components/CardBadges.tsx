// What stands on a card on the table: its numbers, dice, copy marks and
// effect icons. The zoomed card shows none of them.
import { AnimatePresence, motion, useIsPresent } from 'motion/react';
import { useState, type CSSProperties, type PointerEvent } from 'react';
import type { CardStats } from '../cardLines';
import { counterColor, ghostPath } from '../counters';
import { diceImage } from '../dice';
import { feel } from '../feel';
import { t } from '../i18n';
import { motionOff, reducedMotion, viewScale } from '../motionPref';
import type { CounterView, MonsterStats, StatSource } from '../protocol';
import { chipText, damageTaken, rewardsLine, rewardsText, shownIcons, sumOf, trend, type EffectIcon, type Name, type Trend } from '../stats';
import { useApp } from '../store';
import { Count } from './Count';
import { Die } from './Die';
import { useZoom } from './useZoom';

interface CardBadgesProps {
  counters: CounterView[];
  fear?: number;
  copies: string[];
  dice?: number[];
  owner?: number;
  damage?: number;
  stats?: CardStats;
  monster?: MonsterStats;
  // icons are the effects shown as icons (effectIcons).
  icons: EffectIcon[];
  name: Name;
  // onLeave: the pointer left an icon, maybe for the card itself.
  onLeave: (e: PointerEvent<HTMLElement>) => void;
}

// CardBadges are all of a card's marks. The parts say what each means
// (Card's props).
export function CardBadges({ counters, fear = 0, copies, dice, owner = -1, damage = 0, stats, monster, icons, name, onLeave }: CardBadgesProps) {
  return (
    <>
      <CounterBadges counters={counters} />
      {fear > 0 && <Badge kind="fear" value={fear} label={t('table.fear_title', { n: fear })} />}
      {copies.map((c, i) => <CopyBadge key={`${String(i)}-${c}`} cardRef={c} name={name(c)} place={i} onLeave={onLeave} />)}
      {dice && dice.length > 0 && <DieBadges values={dice} owner={owner} />}
      {/* Damage shows as the lower, red health; the mark is for the rest. */}
      {damage > 0 && !monster && !stats && <Badge kind="damage" value={damage} label={t('badge.damage', { n: damage })} />}
      {stats && <CharacterBadges stats={stats} hurt={damage > 0} />}
      {monster && <MonsterBadges stats={monster} hurt={damage > 0} />}
      <RewardsMark monster={monster} />
      <SourceIcons list={icons} name={name} onLeave={onLeave} />
    </>
  );
}

// CounterBadges are a card's counters by kind (7.9, 18.15). A face-down
// card shows them too, e.g. a present's (14.25).
export function CounterBadges({ counters }: { counters: CounterView[] }) {
  return counters.map((c, i) => (
    <Badge
      key={c.name ?? ''}
      kind="counters"
      value={c.count}
      label={c.name ? t('badge.counters_named', { n: c.count, name: c.name }) : t('badge.counters', { n: c.count })}
      style={{ '--fill': counterColor(c.name), '--i': i }}
    />
  ));
}

// CharacterBadges are a character's health and attack, always shown
// (H-15), and the damage it takes more.
function CharacterBadges({ stats, hurt }: { stats: CardStats; hurt: boolean }) {
  return (
    <>
      <Badge kind="hp" value={stats.hp} label={t('badge.hp', { n: stats.hp })} title={t('badge.hp_title')} hurt={hurt} trend={trend(sumOf(stats.sources, 'hp'), 0)} />
      <Badge kind="atk" value={stats.atk} label={t('badge.atk', { n: stats.atk })} title={t('badge.atk_title')} trend={stats.printed_atk === undefined ? undefined : trend(stats.atk, stats.printed_atk)} />
      <TakenBadge sources={stats.sources} />
    </>
  );
}

// RewardsMark: a monster's rewards changed this turn (14.33).
function RewardsMark({ monster }: { monster: MonsterStats | undefined }) {
  const line = rewardsLine(monster?.rewards);
  return (
    line !== '' && (
      <span className="card-rewards-now" role="img" aria-label={line} title={line}>
        {rewardsText(monster?.rewards)}
      </span>
    )
  );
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
  const zoom = useZoom(source.card, { zoomable: present, words: { stats: source.lines } });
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
  const zoom = useZoom(cardRef);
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
