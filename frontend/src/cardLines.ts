// What a table card's zoom says beside it, from the card's state. Pure,
// so tests check it without a browser.
import { t } from './i18n';
import type { CounterView, MonsterStats, StatSource } from './protocol';
import { effectList, rewardsLine, statLines, type Live, type Name, type Printed } from './stats';
import type { ZoomWords } from './zoom';

// CardStats are a character's live health and attack (H-15); the print
// and the sources say why they changed (15.92, V-41). effectsOn titles
// the zoom's list of the hidden effects on the player (ADR 037 item 4);
// without it the zoom has no list.
export interface CardStats {
  hp: number;
  atk: number;
  printed_hp?: number;
  printed_atk?: number;
  sources?: StatSource[];
  effectsOn?: string;
}

// CardState is what of a card its zoom tells about (Card's props).
export interface CardState {
  stats?: CardStats;
  monster?: MonsterStats;
  counters?: CounterView[];
  fear?: number;
  copies?: string[];
  // must: the active player must attack the card (19.180).
  must?: boolean;
}

// cardLines are the zoom's words: the copied cards first (19.111), the
// sums of the stats, a monster's changed rewards (14.33) and an owed
// attack; the counters with the player's fear (18.26); and a character's
// hidden effects (18.32, 18.34). active names the active player, for
// Sibling Rivalry's line (18.38).
export function cardLines({ stats, monster, counters = [], fear = 0, copies = [], must = false }: CardState, name: Name, active: string): Pick<ZoomWords, 'stats' | 'counters' | 'effects'> {
  const sources = sourcesOf(stats, monster);
  const rewards = rewardsLine(monster?.rewards);
  const lines = [
    ...copies.map((c) => t('badge.copy', { card: name(c) })),
    ...(sources ? statLines(sources, printedOf(stats, monster), liveOf(stats, monster), name) : []),
    ...(rewards ? [rewards] : []),
    ...(must ? [t('badge.must_attack')] : []),
  ];
  const effects = stats?.effectsOn === undefined ? undefined : { title: stats.effectsOn, ...effectList(sources, name, active) };
  return {
    stats: lines,
    counters: [...shownCounters(counters), ...(fear > 0 ? [{ name: 'fear', count: fear }] : [])],
    ...(effects && effects.turn.length + effects.later.length > 0 ? { effects } : {}),
  };
}

// sourcesOf are what changes a character's or monster's stats now.
export function sourcesOf(stats: CardStats | undefined, monster: MonsterStats | undefined): StatSource[] | undefined {
  return stats?.sources ?? monster?.sources;
}

// shownCounters are the kinds of counters a card has now.
export function shownCounters(counters: CounterView[]): CounterView[] {
  return counters.filter((c) => c.count > 0);
}

// printedOf and liveOf are a character's or monster's stats for its sums.
function printedOf(stats: CardStats | undefined, monster: MonsterStats | undefined): Printed {
  if (monster) return { hp: monster.printed_hp, atk: monster.printed_atk, dc: monster.printed_dc };
  return { hp: stats?.printed_hp ?? stats?.hp ?? 0, atk: stats?.printed_atk ?? stats?.atk ?? 0 };
}

function liveOf(stats: CardStats | undefined, monster: MonsterStats | undefined): Live {
  if (monster) return { atk: monster.atk, dc: monster.dc };
  return { atk: stats?.atk ?? 0 };
}
