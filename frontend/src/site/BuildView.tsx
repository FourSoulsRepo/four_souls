// The situation constructor (ADR 038, 6–9): a wizard of eight steps,
// each its own URL, with the whole draft in the route's <data>. A step
// back keeps every later answer; a reload or a shared link keeps all.
import { useEffect, useMemo, useRef, useState } from 'react';
import { inLanguage } from '../cards';
import { language, t } from '../i18n';
import { CardPicker } from './CardPicker';
import {
  activeBeyondCount,
  addCard,
  addCounter,
  addDeckCard,
  addRoll,
  addSlotCard,
  addTableCounter,
  buildPayload,
  canDeclare,
  cardCounts,
  characterCard,
  countOf,
  counts as stageCounts,
  declarations,
  declaredOf,
  deckNames,
  deckOf,
  decodeDraft,
  encodeDraft,
  fitDamage,
  fitMonsterDamage,
  hasCounts,
  holderOf,
  maxAmount,
  maxCount,
  maxDamage,
  maxMonsterDamage,
  maxPlayers,
  maxRoll,
  maxSlots,
  minCount,
  minRoll,
  monsterDamageOf,
  moveDeckCard,
  onSeat,
  onTable,
  overCopies,
  phaseOf,
  phases,
  stepProblem,
  playerCard,
  minPlayers,
  removeCard,
  removeCounter,
  removeDeckCard,
  removeItem,
  removeRoll,
  removeSlotCard,
  removeTableCounter,
  seatCards,
  seatOf,
  setCents,
  setCharacter,
  setCounter,
  setDamage,
  setDead,
  setDeactivated,
  setMonsterDamage,
  setRoll,
  setTableCounter,
  slotOf,
  slots,
  stepOpen,
  steps,
  tableCards,
  takenCharacters,
  twiceAt,
  withCount,
  zoneOf,
  zones,
  type CopiesOf,
  type CountId,
  type CounterDraft,
  type DeckName,
  type Declared,
  type Draft,
  type Phase,
  type SlotId,
  type StepId,
  type Zone,
} from './draft';
import { monsterHPs, seatHPs, type Loaded, type SiteCard } from './engine';
import { thumbnailURL } from './images';
import { deckFits, fitTypes, printedHP, slotFits, zoneTypes } from './picker';
import { buildHash } from './route';

// stepName is a step's name in the breadcrumbs and its heading.
function stepName(step: StepId): string {
  switch (step) {
    case 'players':
      return t('site.build.step.players');
    case 'characters':
      return t('site.build.step.characters');
    case 'stage':
      return t('site.build.step.stage');
    case 'cards':
      return t('site.build.step.cards');
    case 'table':
      return t('site.build.step.table');
    case 'stack':
      return t('site.build.step.stack');
    case 'goal':
      return t('site.build.step.goal');
    case 'review':
      return t('site.build.step.review');
  }
}

interface Props {
  lang: string;
  step: StepId;
  // data is the route's draft; '' for an empty draft.
  data: string;
  // loaded is the engine, undefined while it loads.
  loaded: Loaded | undefined;
}

export function BuildView({ lang, step, data, loaded }: Props) {
  // draft is undefined until the route's data is read.
  const [draft, setDraft] = useState<Draft>();
  // encoded is the draft's data, for the breadcrumb links.
  const [encoded, setEncoded] = useState(data);
  const [badLink, setBadLink] = useState(false);
  // written is the data this view last put into the address; a route
  // with it needs no decoding. A new one (browser back, a pasted link)
  // replaces the draft.
  const writtenRef = useRef<string>(undefined);
  // seq orders the encodings, so a slow one never undoes a later change.
  const seqRef = useRef(0);

  useEffect(() => {
    if (data === writtenRef.current) {
      return;
    }
    let live = true;
    decodeDraft(data).then(
      (d) => {
        if (live) {
          writtenRef.current = data;
          setBadLink(false);
          setDraft(d);
          setEncoded(data);
        }
      },
      () => {
        if (live) {
          writtenRef.current = data;
          setBadLink(true);
          setDraft({});
          setEncoded('');
        }
      },
    );
    return () => {
      live = false;
    };
  }, [data]);

  // change keeps a new draft and puts it into this step's address.
  const change = (next: Draft) => {
    setDraft(next);
    const n = ++seqRef.current;
    void encodeDraft(next).then((d) => {
      if (n === seqRef.current) {
        writtenRef.current = d;
        setEncoded(d);
        window.history.replaceState(null, '', buildHash(lang, step, d));
      }
    });
  };

  // go opens another step as a new history entry, so browser back works.
  const go = (to: StepId) => {
    if (!draft) {
      return;
    }
    void encodeDraft(draft).then((d) => {
      writtenRef.current = d;
      window.location.hash = buildHash(lang, to, d);
    });
  };

  const copiesOf = useMemo<CopiesOf | undefined>(() => {
    if (!loaded) {
      return undefined;
    }
    const copies = new Map(loaded.cards.map((c) => [c.ref, c.copies ?? 1]));
    return (ref: string) => copies.get(ref) ?? 1;
  }, [loaded]);

  const at = steps.indexOf(step);
  const prev = at > 0 ? steps[at - 1] : undefined;
  const next = at < steps.length - 1 ? steps[at + 1] : undefined;

  return (
    <div className="build">
      <h1>{t('site.build.title')}</h1>
      <p className="intro">{t('site.build.intro')}</p>
      {badLink && <p className="note warn">{t('site.build.bad_link')}</p>}
      <nav className="crumbs" aria-label={t('site.build.steps')}>
        <ol>
          {steps.map((s) => {
            const name = stepName(s);
            const current = s === step ? 'step' : undefined;
            const mark = draft && stepProblem(s, draft, copiesOf) && (
              <span className="crumb-mark">
                {' '}
                {t('site.build.needs_answer')}
              </span>
            );
            if (!draft || !stepOpen(s, draft)) {
              return (
                <li key={s}>
                  <span className="closed" aria-disabled="true" aria-current={current}>
                    {name}
                    {mark}
                  </span>
                </li>
              );
            }
            return (
              <li key={s}>
                <a
                  href={buildHash(lang, s, encoded)}
                  aria-current={current}
                  onClick={(e) => {
                    e.preventDefault();
                    go(s);
                  }}
                >
                  {name}
                  {mark}
                </a>
              </li>
            );
          })}
        </ol>
      </nav>
      <h2>{stepName(step)}</h2>
      {draft && (stepOpen(step, draft) ? <StepBody step={step} draft={draft} change={change} loaded={loaded} /> : <p className="note">{t('site.build.closed')}</p>)}
      <div className="buttons wizard-nav">
        <button
          type="button"
          disabled={!draft || !prev}
          onClick={() => {
            if (prev) {
              go(prev);
            }
          }}
        >
          {t('site.build.back')}
        </button>
        {next && (
          <button
            type="button"
            className="primary"
            disabled={!draft || !stepOpen(next, draft)}
            onClick={() => {
              go(next);
            }}
          >
            {t('site.build.next')}
          </button>
        )}
      </div>
    </div>
  );
}

interface StepProps {
  step: StepId;
  draft: Draft;
  change: (next: Draft) => void;
  loaded: Loaded | undefined;
}

function StepBody({ step, draft, change, loaded }: StepProps) {
  switch (step) {
    case 'players':
      return <PlayersStep draft={draft} change={change} />;
    case 'characters':
      return loaded ? <CharactersStep draft={draft} change={change} loaded={loaded} /> : <p className="note">{t('site.build.loading')}</p>;
    case 'stage':
      return <StageStep draft={draft} change={change} loaded={loaded} />;
    case 'cards':
      return loaded ? <CardsStep draft={draft} change={change} loaded={loaded} /> : <p className="note">{t('site.build.loading')}</p>;
    case 'table':
      return loaded ? <TableStep draft={draft} change={change} loaded={loaded} /> : <p className="note">{t('site.build.loading')}</p>;
    default:
      return <Later />;
  }
}

const counts = Array.from({ length: maxPlayers - minPlayers + 1 }, (_, i) => minPlayers + i);

// PlayersStep asks how many players sit at the table (ADR 038, 8.1). A
// smaller count keeps the other seats' answers in the draft.
function PlayersStep({ draft, change }: Pick<StepProps, 'draft' | 'change'>) {
  return (
    <fieldset className="choice">
      <legend>{t('site.build.players.question')}</legend>
      {counts.map((n) => (
        <label key={n}>
          <input
            type="radio"
            name="players"
            checked={draft.players === n}
            onChange={() => {
              change({ ...draft, players: n });
            }}
          />
          {t('site.build.players.option', { n })}
        </label>
      ))}
      <p className="hint">{t('site.build.players.hint')}</p>
    </fieldset>
  );
}

const characterTypes = ['Character Card'];

// CharactersStep gives each seat within the count a character (ADR 038,
// 8.2), picked from the card picker; a character sits at one seat only.
// Its starting item comes with it as an eternal item, which the user
// may remove. One seat's picker is open at a time, under that seat.
function CharactersStep({ draft, change, loaded }: { draft: Draft; change: (next: Draft) => void; loaded: Loaded }) {
  const count = draft.players ?? 0;
  const byRef = useMemo(() => new Map(loaded.cards.map((c) => [c.ref, c])), [loaded]);
  const startingItemOf = (ref: string) => byRef.get(ref)?.startingItem;
  const nameOf = (ref: string) => {
    const card = byRef.get(ref);
    return card ? inLanguage(card, language()).name : ref;
  };
  const empty = (d: Draft, from: number) => {
    const seats = Array.from({ length: count }, (_, i) => (from + i) % count);
    return seats.find((i) => !seatOf(d, i).character);
  };
  // open is the seat whose picker shows: at first the first without a
  // character.
  const [open, setOpen] = useState<number | undefined>(() => empty(draft, 0));

  const pick = (i: number, ref: string) => {
    const next = setCharacter(draft, i, ref, startingItemOf);
    change(next);
    setOpen(empty(next, i + 1));
  };

  return (
    <>
      <p className="hint">{t('site.build.characters.hint')}</p>
      <ol className="seats">
        {Array.from({ length: count }, (_, i) => {
          const seat = seatOf(draft, i);
          const n = i + 1;
          const thumb = seat.character ? thumbnailURL(loaded.engine, byRef.get(seat.character)?.image ?? '') : null;
          const taken = new Map([...takenCharacters(draft, i)].map(([ref, j]) => [ref, t('site.build.picker.taken', { n: j + 1 })]));
          return (
            <li key={n} className="seat">
              <h3>{t('site.build.seat', { n })}</h3>
              <div className="seat-character">
                {thumb && <img className="seat-thumb" src={thumb} alt="" />}
                <span>{seat.character ? nameOf(seat.character) : t('site.build.characters.none')}</span>
                <button
                  type="button"
                  aria-expanded={open === i}
                  onClick={() => {
                    setOpen(open === i ? undefined : i);
                  }}
                >
                  {seat.character ? t('site.build.characters.change') : t('site.build.characters.pick')}
                </button>
              </div>
              {twiceAt(draft, i) && <p className="note warn">{t('site.build.characters.twice')}</p>}
              <SeatItems
                seat={i}
                items={seat.items ?? []}
                eternal={seat.eternal ?? []}
                nameOf={nameOf}
                remove={(ref) => {
                  change(removeItem(draft, i, ref));
                }}
              />
              {open === i && (
                <CardPicker
                  loaded={loaded}
                  types={characterTypes}
                  label={t('site.build.characters.picker', { n })}
                  picked={seat.character}
                  taken={taken}
                  onPick={(ref) => {
                    pick(i, ref);
                  }}
                />
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}

interface SeatItemsProps {
  seat: number;
  items: string[];
  eternal: string[];
  nameOf: (ref: string) => string;
  remove: (ref: string) => void;
}

// SeatItems lists a seat's items, eternal ones marked, each with a
// button that removes it.
function SeatItems({ seat, items, eternal, nameOf, remove }: SeatItemsProps) {
  if (items.length === 0) {
    return null;
  }
  return (
    <ul className="seat-items" aria-label={t('site.build.items.title', { n: seat + 1 })}>
      {items.map((ref) => (
        <li key={ref}>
          <span>{nameOf(ref)}</span>
          {eternal.includes(ref) && <span className="tag">{t('site.build.items.eternal')}</span>}
          <button
            type="button"
            className="link-button"
            aria-label={t('site.build.items.remove', { card: nameOf(ref) })}
            onClick={() => {
              remove(ref);
            }}
          >
            {t('site.build.items.remove_short')}
          </button>
        </li>
      ))}
    </ul>
  );
}

// phaseName and phaseHint name a window and say what it is (wiki
// Situation-payload, Windows).
function phaseName(p: Phase): string {
  switch (p) {
    case 'start':
      return t('site.build.stage.phase.start');
    case 'loot':
      return t('site.build.stage.phase.loot');
    case 'action':
      return t('site.build.stage.phase.action');
    case 'end':
      return t('site.build.stage.phase.end');
  }
}

function phaseHint(p: Phase): string {
  switch (p) {
    case 'start':
      return t('site.build.stage.phase.start_hint');
    case 'loot':
      return t('site.build.stage.phase.loot_hint');
    case 'action':
      return t('site.build.stage.phase.action_hint');
    case 'end':
      return t('site.build.stage.phase.end_hint');
  }
}

function declaredName(x: Declared | undefined): string {
  switch (x) {
    case undefined:
      return t('site.build.stage.declared.none');
    case 'attack':
      return t('site.build.stage.declared.attack');
    case 'purchase':
      return t('site.build.stage.declared.purchase');
  }
}

function declaredHint(x: Declared | undefined): string {
  switch (x) {
    case undefined:
      return t('site.build.stage.declared.none_hint');
    case 'attack':
      return t('site.build.stage.declared.attack_hint');
    case 'purchase':
      return t('site.build.stage.declared.purchase_hint');
  }
}

function countName(c: CountId): string {
  switch (c) {
    case 'lootPlays':
      return t('site.build.stage.counts.loot_plays');
    case 'attacks':
      return t('site.build.stage.counts.attacks');
    case 'purchases':
      return t('site.build.stage.counts.purchases');
  }
}

const declaredOptions = [undefined, ...declarations];

// StageStep sets the active player and the turn's window (ADR 038, 8.3):
// the phase, a declaration and the counts left. Only the combinations
// the payload allows are offered (wiki Situation-payload, Windows); the
// draft keeps an answer the window makes void, and the payload leaves
// it out.
function StageStep({ draft, change, loaded }: { draft: Draft; change: (next: Draft) => void; loaded: Loaded | undefined }) {
  const count = draft.players ?? 0;
  const byRef = useMemo(() => new Map((loaded?.cards ?? []).map((c) => [c.ref, c])), [loaded]);
  const phase = phaseOf(draft);
  const declared = declaredOf(draft);
  const active = activeBeyondCount(draft) ? undefined : (draft.active ?? 0);
  return (
    <>
      <fieldset className="choice">
        <legend>{t('site.build.stage.active.question')}</legend>
        {activeBeyondCount(draft) && <p className="note warn">{t('site.build.stage.active.beyond', { n: (draft.active ?? 0) + 1 })}</p>}
        {Array.from({ length: count }, (_, i) => {
          const ref = seatOf(draft, i).character ?? '';
          const card = byRef.get(ref);
          const thumb = loaded && card ? thumbnailURL(loaded.engine, card.image) : null;
          return (
            <label key={i}>
              <input
                type="radio"
                name="active"
                checked={active === i}
                onChange={() => {
                  change({ ...draft, active: i });
                }}
              />
              {thumb && <img className="active-thumb" src={thumb} alt="" />}
              {t('site.build.stage.active.option', { n: i + 1, character: card ? inLanguage(card, language()).name : ref })}
            </label>
          );
        })}
        <p className="hint">{t('site.build.stage.active.hint')}</p>
      </fieldset>
      <fieldset className="choice windows">
        <legend>{t('site.build.stage.phase.question')}</legend>
        {phases.map((p) => (
          <label key={p}>
            <input
              type="radio"
              name="phase"
              checked={phase === p}
              onChange={() => {
                change({ ...draft, phase: p });
              }}
            />
            <span>
              {phaseName(p)}
              <span className="option-hint">{phaseHint(p)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="choice windows" disabled={phase !== 'action'}>
        <legend>{t('site.build.stage.declared.question')}</legend>
        {phase !== 'action' && <p className="hint">{t('site.build.stage.declared.only_action')}</p>}
        {declaredOptions.map((x) => (
          <label key={x ?? 'none'}>
            <input
              type="radio"
              name="declared"
              checked={declared === x}
              disabled={x !== undefined && !canDeclare(draft, x)}
              onChange={() => {
                const next = { ...draft, declared: x };
                if (x === undefined) {
                  delete next.declared;
                }
                change(next);
              }}
            />
            <span>
              {declaredName(x)}
              <span className="option-hint">{declaredHint(x)}</span>
              {x !== undefined && !canDeclare(draft, x) && <span className="option-hint">{x === 'attack' ? t('site.build.stage.declared.no_attack') : t('site.build.stage.declared.no_purchase')}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="choice" disabled={!hasCounts(draft)}>
        <legend>{t('site.build.stage.counts.question')}</legend>
        {stageCounts.map((c) => {
          const values = Array.from({ length: maxCount - minCount(draft, c) + 1 }, (_, i) => minCount(draft, c) + i);
          return (
            <label key={c}>
              {countName(c)}
              <select
                value={hasCounts(draft) ? countOf(draft, c) : 0}
                onChange={(e) => {
                  change(withCount(draft, c, Number(e.target.value)));
                }}
              >
                {(hasCounts(draft) ? values : [0]).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
        <p className="hint">{hasCounts(draft) ? t('site.build.stage.counts.hint') : t('site.build.stage.counts.none')}</p>
      </fieldset>
    </>
  );
}

// zoneName, zoneAdd, zonePicker and zoneList name a seat's zone, its
// add button, its picker and its list (26.7).
function zoneName(z: Zone): string {
  switch (z) {
    case 'items':
      return t('site.build.cards.items');
    case 'hand':
      return t('site.build.cards.hand');
    case 'souls':
      return t('site.build.cards.souls');
  }
}

function zoneAdd(z: Zone): string {
  switch (z) {
    case 'items':
      return t('site.build.cards.items_add');
    case 'hand':
      return t('site.build.cards.hand_add');
    case 'souls':
      return t('site.build.cards.souls_add');
  }
}

function zonePicker(z: Zone, n: number): string {
  switch (z) {
    case 'items':
      return t('site.build.cards.items_picker', { n });
    case 'hand':
      return t('site.build.cards.hand_picker', { n });
    case 'souls':
      return t('site.build.cards.souls_picker', { n });
  }
}

function zoneList(z: Zone, n: number): string {
  switch (z) {
    case 'items':
      return t('site.build.items.title', { n });
    case 'hand':
      return t('site.build.cards.hand_title', { n });
    case 'souls':
      return t('site.build.cards.souls_title', { n });
  }
}

// whole reads a number field: a whole number from min to max, else
// undefined.
function whole(value: string, min: number, max: number): number | undefined {
  const n = Number(value);
  return value !== '' && Number.isInteger(n) ? Math.min(Math.max(n, min), max) : undefined;
}

// takenNotes notes the cards with no copy left (26.7, 26.8): the player
// who has a single copy, or that it is on the table; or that every copy
// is in use. The count covers the seats and the table alike.
function takenNotes(draft: Draft, copiesOf: CopiesOf): Map<string, string> {
  const taken = new Map<string, string>();
  for (const [ref, k] of cardCounts(draft)) {
    if (k < copiesOf(ref)) {
      continue;
    }
    const at = holderOf(draft, ref);
    if (copiesOf(ref) > 1) {
      taken.set(ref, t('site.build.picker.no_copy'));
    } else {
      taken.set(ref, at === undefined ? t('site.build.picker.on_table') : t('site.build.picker.taken', { n: at + 1 }));
    }
  }
  return taken;
}

// countHP asks the engine for each seat's max HP (fourSouls.hp) of a
// payload: hp, or the error that keeps the printed HP.
function countHP(loaded: Loaded, payload: string): { hp?: number[]; error?: string } {
  try {
    return { hp: seatHPs(loaded.engine, payload) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

// CardsStep sets what each player has (ADR 038, 8.4; 26.7): items,
// hand and souls from the card picker, cents, damage, dead, deactivated
// cards and counters. One seat shows at a time, picked above it. A card
// is in one place only, unless its set has more copies.
function CardsStep({ draft, change: changeDraft, loaded }: { draft: Draft; change: (next: Draft) => void; loaded: Loaded }) {
  const count = draft.players ?? 0;
  const byRef = useMemo(() => new Map(loaded.cards.map((c) => [c.ref, c])), [loaded]);
  const copiesOf = (ref: string) => byRef.get(ref)?.copies ?? 1;
  const nameOf = (ref: string) => {
    const card = byRef.get(ref);
    return card ? inLanguage(card, language()).name : ref;
  };
  // seatPrintedHP is seat j's character's printed HP, the limit when
  // the engine counts none.
  const seatPrintedHP = (d: Draft, j: number) => {
    const ref = seatOf(d, j).character;
    const card = ref ? byRef.get(ref) : undefined;
    return (card && printedHP(card)) ?? maxAmount;
  };
  // The engine counts each seat's HP with the cards in play (26.13);
  // the page never copies a card's effect. It answers at once, so the
  // page asks it again only when the payload changes.
  const payload = JSON.stringify(buildPayload(draft));
  const counted = useMemo(() => countHP(loaded, payload), [loaded, payload]);
  // change fits each seat's damage to its HP after the change: an item
  // that gave HP may be gone (as setDead does, 26.7). Only with the
  // engine's HP; without it the draft keeps the damage.
  const change = (next: Draft) => {
    const hps = countHP(loaded, JSON.stringify(buildPayload(next))).hp;
    changeDraft(hps ? hps.reduce((d, hp, j) => fitDamage(d, j, hp), next) : next);
  };
  const [shown, setShown] = useState(0);
  // open is the zone whose picker shows.
  const [open, setOpen] = useState<Zone>();
  const i = Math.min(shown, count - 1);
  const n = i + 1;
  const seat = seatOf(draft, i);
  const character: SiteCard | undefined = seat.character ? byRef.get(seat.character) : undefined;
  const hp = counted.hp?.at(i) ?? seatPrintedHP(draft, i);
  const dead = seat.dead ?? false;
  const deactivated = seat.deactivated ?? [];

  const taken = takenNotes(draft, copiesOf);
  const held = seatCards(draft);
  const over = overCopies(draft, copiesOf).filter((ref) => held.includes(ref));
  // targets are what counters can sit on: the character, each item and
  // soul once, and the player.
  const targets = [characterCard, ...new Set([...(seat.items ?? []), ...(seat.souls ?? [])]), playerCard];
  const targetName = (card: string) => {
    switch (card) {
      case characterCard:
        return t('site.build.cards.counter_character', { card: seat.character ? nameOf(seat.character) : '' });
      case playerCard:
        return t('site.build.cards.counter_player');
      default:
        return nameOf(card);
    }
  };
  const thumb = character ? thumbnailURL(loaded.engine, character.image) : null;

  return (
    <>
      <p className="hint">{t('site.build.cards.hint')}</p>
      {over.length > 0 && <p className="note warn">{t('site.build.cards.too_many', { cards: over.map(nameOf).join(', ') })}</p>}
      <fieldset className="choice">
        <legend>{t('site.build.cards.seat_question')}</legend>
        {Array.from({ length: count }, (_, j) => (
          <label key={j}>
            <input
              type="radio"
              name="cards-seat"
              checked={i === j}
              onChange={() => {
                setShown(j);
                setOpen(undefined);
              }}
            />
            {t('site.build.cards.seat_option', { n: j + 1, character: nameOf(seatOf(draft, j).character ?? '') })}
          </label>
        ))}
      </fieldset>
      <section className="seat seat-cards" aria-label={t('site.build.seat', { n })}>
        <h3>{t('site.build.seat', { n })}</h3>
        <div className="seat-character">
          {thumb && <img className="seat-thumb" src={thumb} alt="" />}
          <span>{seat.character ? nameOf(seat.character) : ''}</span>
          <label>
            <input
              type="checkbox"
              aria-label={t('site.build.cards.deactivate', { card: seat.character ? nameOf(seat.character) : '' })}
              checked={deactivated.includes(characterCard)}
              onChange={(e) => {
                change(setDeactivated(draft, i, characterCard, e.target.checked));
              }}
            />
            {t('site.build.cards.deactivated')}
          </label>
        </div>
        {zones.map((z) => {
          const list = zoneOf(seat, z);
          return (
            <div key={z} className="zone">
              <h4>{zoneName(z)}</h4>
              {list.length === 0 ? (
                <p className="hint">{t('site.build.cards.empty')}</p>
              ) : (
                <ul className="seat-items" aria-label={zoneList(z, n)}>
                  {list.map((ref, at) => (
                    <li key={`${ref}-${String(at)}`}>
                      <span>{nameOf(ref)}</span>
                      {z === 'items' && (seat.eternal ?? []).includes(ref) && <span className="tag">{t('site.build.items.eternal')}</span>}
                      {z === 'items' && (
                        <label>
                          <input
                            type="checkbox"
                            aria-label={t('site.build.cards.deactivate', { card: nameOf(ref) })}
                            checked={deactivated.includes(ref)}
                            onChange={(e) => {
                              change(setDeactivated(draft, i, ref, e.target.checked));
                            }}
                          />
                          {t('site.build.cards.deactivated')}
                        </label>
                      )}
                      <button
                        type="button"
                        className="link-button"
                        aria-label={t('site.build.items.remove', { card: nameOf(ref) })}
                        onClick={() => {
                          change(removeCard(draft, i, z, at));
                        }}
                      >
                        {t('site.build.items.remove_short')}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                aria-expanded={open === z}
                onClick={() => {
                  setOpen(open === z ? undefined : z);
                }}
              >
                {open === z ? t('site.build.cards.done') : zoneAdd(z)}
              </button>
              {open === z && (
                <CardPicker
                  loaded={loaded}
                  types={zoneTypes(loaded.cards, z)}
                  label={zonePicker(z, n)}
                  taken={taken}
                  onPick={(ref) => {
                    change(addCard(draft, i, z, ref));
                  }}
                />
              )}
            </div>
          );
        })}
        <fieldset className="choice">
          <legend>{t('site.build.cards.numbers')}</legend>
          <label>
            {t('site.build.cards.cents')}
            <input
              type="number"
              min={0}
              max={maxAmount}
              value={seat.cents ?? 0}
              onChange={(e) => {
                const v = whole(e.target.value, 0, maxAmount);
                change(setCents(draft, i, v ?? 0));
              }}
            />
          </label>
          <label>
            {t('site.build.cards.damage')}
            <select
              value={Math.min(seat.damage ?? 0, maxDamage(hp, dead))}
              onChange={(e) => {
                change(setDamage(draft, i, Number(e.target.value)));
              }}
            >
              {Array.from({ length: maxDamage(hp, dead) + 1 }, (_, k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={dead}
              onChange={(e) => {
                change(setDead(draft, i, e.target.checked, hp));
              }}
            />
            {t('site.build.cards.dead')}
          </label>
          <p className="hint">
            {counted.hp ? t('site.build.cards.damage_hint', { hp }) : t('site.build.cards.damage_hint_printed', { hp, reason: counted.error ?? '' })}
          </p>
        </fieldset>
        <div className="zone">
          <h4>{t('site.build.cards.counters')}</h4>
          <p className="hint">{t('site.build.cards.counters_hint')}</p>
          {(seat.counters ?? []).length > 0 && (
            <ul className="counters" aria-label={t('site.build.cards.counters_title', { n })}>
              {(seat.counters ?? []).map((c, at) => (
                <CounterRow
                  // An entry is only its place in the list, so the index
                  // is its key.
                  // eslint-disable-next-line @eslint-react/no-array-index-key
                  key={at}
                  counter={c}
                  n={at + 1}
                  targets={targets.includes(c.card) ? targets : [...targets, c.card]}
                  targetName={targetName}
                  gone={onSeat(seat, c.card) ? undefined : t('site.build.cards.counter_gone')}
                  set={(next) => {
                    change(setCounter(draft, i, at, next));
                  }}
                  remove={() => {
                    change(removeCounter(draft, i, at));
                  }}
                />
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => {
              change(addCounter(draft, i, { card: characterCard, count: 1 }));
            }}
          >
            {t('site.build.cards.counter_add')}
          </button>
        </div>
      </section>
    </>
  );
}

interface CounterRowProps {
  counter: CounterDraft;
  // n is the entry's number, from 1, for screen readers.
  n: number;
  targets: string[];
  targetName: (card: string) => string;
  // gone says that the card is no longer there, so the payload leaves
  // the entry out; undefined while it is.
  gone?: string;
  set: (c: CounterDraft) => void;
  remove: () => void;
}

// CounterRow is one counter entry: on which card, its name and count.
function CounterRow({ counter, n, targets, targetName, gone, set, remove }: CounterRowProps) {
  return (
    <li aria-label={t('site.build.cards.counter_entry', { n })}>
      <label>
        {t('site.build.cards.counter_card')}
        <select
          value={counter.card}
          onChange={(e) => {
            set({ ...counter, card: e.target.value });
          }}
        >
          {targets.map((card) => (
            <option key={card} value={card}>
              {targetName(card)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('site.build.cards.counter_name')}
        <input
          type="text"
          value={counter.name ?? ''}
          onChange={(e) => {
            const next: CounterDraft = { card: counter.card, count: counter.count };
            if (e.target.value !== '') {
              next.name = e.target.value;
            }
            set(next);
          }}
        />
      </label>
      <label>
        {t('site.build.cards.counter_count')}
        <input
          type="number"
          min={1}
          max={maxAmount}
          value={counter.count}
          onChange={(e) => {
            set({ ...counter, count: whole(e.target.value, 1, maxAmount) ?? 1 });
          }}
        />
      </label>
      <button type="button" className="link-button" onClick={remove}>
        {t('site.build.items.remove_short')}
      </button>
      {gone && <span className="note warn">{gone}</span>}
    </li>
  );
}

// slotName, slotAdd, slotPicker, slotList and slotHint name a Table
// step slot list, its add button, its picker, its list and its hint
// (26.8).
function slotName(s: SlotId): string {
  switch (s) {
    case 'monsters':
      return t('site.build.table.monsters');
    case 'shop':
      return t('site.build.table.shop');
    case 'bonusSouls':
      return t('site.build.table.bonus_souls');
  }
}

function slotAdd(s: SlotId): string {
  switch (s) {
    case 'monsters':
      return t('site.build.table.monsters_add');
    case 'shop':
      return t('site.build.table.shop_add');
    case 'bonusSouls':
      return t('site.build.table.bonus_souls_add');
  }
}

function slotPicker(s: SlotId): string {
  switch (s) {
    case 'monsters':
      return t('site.build.table.monsters_picker');
    case 'shop':
      return t('site.build.table.shop_picker');
    case 'bonusSouls':
      return t('site.build.table.bonus_souls_picker');
  }
}

function slotList(s: SlotId): string {
  switch (s) {
    case 'monsters':
      return t('site.build.table.monsters_list');
    case 'shop':
      return t('site.build.table.shop_list');
    case 'bonusSouls':
      return t('site.build.table.bonus_souls_list');
  }
}

function slotHint(s: SlotId): string {
  const n = maxSlots(s);
  switch (s) {
    case 'monsters':
      return t('site.build.table.monsters_hint', { n });
    case 'shop':
      return t('site.build.table.shop_hint', { n });
    case 'bonusSouls':
      return t('site.build.table.bonus_souls_hint', { n });
  }
}

// deckName names a deck (26.8).
function deckName(d: DeckName): string {
  switch (d) {
    case 'treasure':
      return t('site.build.table.deck.treasure');
    case 'loot':
      return t('site.build.table.deck.loot');
    case 'monster':
      return t('site.build.table.deck.monster');
  }
}

// countMonsterHP asks the engine for each monster slot card's max HP
// (fourSouls.monsterHP) of a payload: hp, or the error that keeps the
// printed HP.
function countMonsterHP(loaded: Loaded, payload: string): { hp?: number[]; error?: string } {
  try {
    return { hp: monsterHPs(loaded.engine, payload) };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

const rollValues = Array.from({ length: maxRoll - minRoll + 1 }, (_, i) => minRoll + i);

// TableStep sets the cards no player controls (ADR 038, 8.5; 26.8): the
// monster and shop slots and the active bonus souls from the card
// picker, damage on monsters, counters on table cards, the top of each
// deck, top first, and the next dice rolls. A card is in one place
// only, unless its set has more copies; the count covers the seats too.
function TableStep({ draft, change: changeDraft, loaded }: { draft: Draft; change: (next: Draft) => void; loaded: Loaded }) {
  const byRef = useMemo(() => new Map(loaded.cards.map((c) => [c.ref, c])), [loaded]);
  const copiesOf = (ref: string) => byRef.get(ref)?.copies ?? 1;
  const nameOf = (ref: string) => {
    const card = byRef.get(ref);
    return card ? inLanguage(card, language()).name : ref;
  };
  // The engine counts each monster's HP with the cards in play, as it
  // does the players' (26.13); it answers at once, so the page asks it
  // again only when the payload changes.
  const payload = JSON.stringify(buildPayload(draft));
  const counted = useMemo(() => countMonsterHP(loaded, payload), [loaded, payload]);
  // change fits the damage on each monster to its HP after the change,
  // as the Players' cards step does. Only with the engine's HP; without
  // it the draft keeps the damage.
  const change = (next: Draft) => {
    const hps = countMonsterHP(loaded, JSON.stringify(buildPayload(next))).hp;
    changeDraft(hps ? fitMonsterDamage(next, (ref) => hps.at(slotOf(next, 'monsters').indexOf(ref))) : next);
  };
  // open is the list whose picker shows: a slot list or a deck.
  const [open, setOpen] = useState<SlotId | DeckName>();
  const taken = takenNotes(draft, copiesOf);
  const onTableNow = tableCards(draft);
  const over = overCopies(draft, copiesOf).filter((ref) => onTableNow.includes(ref));
  const monsters = slotOf(draft, 'monsters');
  // hpAt is the max HP of the monster in slot at: the engine's, else
  // its printed HP.
  const hpAt = (at: number) => {
    const card = byRef.get(monsters.at(at) ?? '');
    return counted.hp?.at(at) ?? (card && printedHP(card)) ?? 1;
  };
  // targets are what counters can sit on: each monster in a slot and
  // each bonus soul once (wiki Situation-payload, setup.counters).
  const targets = [...new Set([...monsters, ...slotOf(draft, 'bonusSouls')])];
  const counters = draft.tableCounters ?? [];
  const rolls = draft.rolls ?? [];

  const toggle = (list: SlotId | DeckName) => {
    setOpen(open === list ? undefined : list);
  };

  return (
    <>
      <p className="hint">{t('site.build.table.hint')}</p>
      {over.length > 0 && <p className="note warn">{t('site.build.table.too_many', { cards: over.map(nameOf).join(', ') })}</p>}
      <section className="seat seat-cards" aria-label={t('site.build.table.slots')}>
        <h3>{t('site.build.table.slots')}</h3>
        {slots.map((s) => {
          const list = slotOf(draft, s);
          const full = list.length >= maxSlots(s);
          return (
            <div key={s} className="zone">
              <h4>{slotName(s)}</h4>
              <p className="hint">
                {slotHint(s)}
                {s === 'monsters' && ` ${counted.hp ? t('site.build.table.damage_hint') : t('site.build.table.damage_hint_printed', { reason: counted.error ?? '' })}`}
              </p>
              {list.length === 0 ? (
                <p className="hint">{t('site.build.cards.empty')}</p>
              ) : (
                <ul className="seat-items" aria-label={slotList(s)}>
                  {list.map((ref, at) => (
                    <li key={`${ref}-${String(at)}`}>
                      <span>{nameOf(ref)}</span>
                      {s === 'monsters' && monsters.indexOf(ref) === at && (
                        <label>
                          {t('site.build.cards.damage')}
                          <select
                            aria-label={t('site.build.table.damage_of', { card: nameOf(ref) })}
                            value={Math.min(monsterDamageOf(draft, ref), maxMonsterDamage(hpAt(at)))}
                            onChange={(e) => {
                              change(setMonsterDamage(draft, ref, Number(e.target.value)));
                            }}
                          >
                            {Array.from({ length: maxMonsterDamage(hpAt(at)) + 1 }, (_, k) => (
                              <option key={k} value={k}>
                                {k}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <button
                        type="button"
                        className="link-button"
                        aria-label={t('site.build.items.remove', { card: nameOf(ref) })}
                        onClick={() => {
                          change(removeSlotCard(draft, s, at));
                        }}
                      >
                        {t('site.build.items.remove_short')}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                aria-expanded={open === s}
                disabled={full && open !== s}
                onClick={() => {
                  toggle(s);
                }}
              >
                {open === s ? t('site.build.cards.done') : slotAdd(s)}
              </button>
              {open === s && !full && (
                <CardPicker
                  loaded={loaded}
                  types={fitTypes(loaded.cards, slotFits(s))}
                  fits={slotFits(s)}
                  label={slotPicker(s)}
                  taken={taken}
                  onPick={(ref) => {
                    change(addSlotCard(draft, s, ref));
                  }}
                />
              )}
              {open === s && full && <p className="hint">{t('site.build.table.full')}</p>}
            </div>
          );
        })}
        <div className="zone">
          <h4>{t('site.build.cards.counters')}</h4>
          <p className="hint">{t('site.build.table.counters_hint')}</p>
          {counters.length > 0 && (
            <ul className="counters" aria-label={t('site.build.table.counters_title')}>
              {counters.map((c, at) => (
                <CounterRow
                  // An entry is only its place in the list, so the index
                  // is its key.
                  // eslint-disable-next-line @eslint-react/no-array-index-key
                  key={at}
                  counter={c}
                  n={at + 1}
                  targets={targets.includes(c.card) ? targets : [...targets, c.card]}
                  targetName={nameOf}
                  gone={onTable(draft, c.card) ? undefined : t('site.build.table.counter_gone')}
                  set={(next) => {
                    change(setTableCounter(draft, at, next));
                  }}
                  remove={() => {
                    change(removeTableCounter(draft, at));
                  }}
                />
              ))}
            </ul>
          )}
          <button
            type="button"
            disabled={targets.length === 0}
            onClick={() => {
              const first = targets.at(0);
              if (first) {
                change(addTableCounter(draft, { card: first, count: 1 }));
              }
            }}
          >
            {t('site.build.cards.counter_add')}
          </button>
        </div>
      </section>
      <section className="seat seat-cards" aria-label={t('site.build.table.decks')}>
        <h3>{t('site.build.table.decks')}</h3>
        <p className="hint">{t('site.build.table.decks_hint')}</p>
        {deckNames.map((d) => {
          const list = deckOf(draft, d);
          return (
            <div key={d} className="zone">
              <h4>{deckName(d)}</h4>
              {list.length === 0 ? (
                <p className="hint">{t('site.build.table.deck_shuffled')}</p>
              ) : (
                <ol className="deck-top" aria-label={t('site.build.table.deck_list', { deck: deckName(d) })}>
                  {list.map((ref, at) => (
                    <li key={`${ref}-${String(at)}`}>
                      <span className="deck-row">
                        <span>{nameOf(ref)}</span>
                        <button
                          type="button"
                          className="link-button"
                          disabled={at === 0}
                          aria-label={t('site.build.table.up_label', { card: nameOf(ref) })}
                          onClick={() => {
                            change(moveDeckCard(draft, d, at, -1));
                          }}
                        >
                          {t('site.build.table.up')}
                        </button>
                        <button
                          type="button"
                          className="link-button"
                          disabled={at === list.length - 1}
                          aria-label={t('site.build.table.down_label', { card: nameOf(ref) })}
                          onClick={() => {
                            change(moveDeckCard(draft, d, at, 1));
                          }}
                        >
                          {t('site.build.table.down')}
                        </button>
                        <button
                          type="button"
                          className="link-button"
                          aria-label={t('site.build.items.remove', { card: nameOf(ref) })}
                          onClick={() => {
                            change(removeDeckCard(draft, d, at));
                          }}
                        >
                          {t('site.build.items.remove_short')}
                        </button>
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              <button
                type="button"
                aria-expanded={open === d}
                onClick={() => {
                  toggle(d);
                }}
              >
                {open === d ? t('site.build.cards.done') : t('site.build.table.deck_add', { deck: deckName(d) })}
              </button>
              {open === d && (
                <CardPicker
                  loaded={loaded}
                  types={fitTypes(loaded.cards, deckFits(d))}
                  fits={deckFits(d)}
                  label={t('site.build.table.deck_picker', { deck: deckName(d) })}
                  taken={taken}
                  onPick={(ref) => {
                    change(addDeckCard(draft, d, ref));
                  }}
                />
              )}
            </div>
          );
        })}
      </section>
      <section className="seat seat-cards" aria-label={t('site.build.table.rolls')}>
        <h3>{t('site.build.table.rolls')}</h3>
        <p className="hint">{t('site.build.table.rolls_hint')}</p>
        {rolls.length > 0 && (
          <ol className="deck-top" aria-label={t('site.build.table.rolls_list')}>
            {rolls.map((r, at) => (
              // A roll is only its place in the list, so the index is
              // its key.
              // eslint-disable-next-line @eslint-react/no-array-index-key
              <li key={at}>
                <span className="deck-row">
                  <select
                    aria-label={t('site.build.table.roll', { n: at + 1 })}
                    value={r}
                    onChange={(e) => {
                      change(setRoll(draft, at, Number(e.target.value)));
                    }}
                  >
                    {rollValues.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="link-button"
                    aria-label={t('site.build.table.roll_remove', { n: at + 1 })}
                    onClick={() => {
                      change(removeRoll(draft, at));
                    }}
                  >
                    {t('site.build.items.remove_short')}
                  </button>
                </span>
              </li>
            ))}
          </ol>
        )}
        <div className="zone">
          <button
            type="button"
            onClick={() => {
              change(addRoll(draft, minRoll));
            }}
          >
            {t('site.build.table.rolls_add')}
          </button>
        </div>
      </section>
    </>
  );
}

// Later stands for a step a later version of the site builds (26.9);
// each replaces its case in StepBody.
function Later() {
  return <p className="note">{t('site.build.later')}</p>;
}
