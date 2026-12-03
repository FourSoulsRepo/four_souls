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
  buildPayload,
  canDeclare,
  cardCounts,
  characterCard,
  countOf,
  counts as stageCounts,
  declarations,
  declaredOf,
  decodeDraft,
  encodeDraft,
  fitDamage,
  hasCounts,
  holderOf,
  maxAmount,
  maxCount,
  maxDamage,
  maxPlayers,
  minCount,
  onSeat,
  overCopies,
  phaseOf,
  phases,
  stepProblem,
  playerCard,
  minPlayers,
  removeCard,
  removeCounter,
  removeItem,
  seatOf,
  setCents,
  setCharacter,
  setCounter,
  setDamage,
  setDead,
  setDeactivated,
  stepOpen,
  steps,
  takenCharacters,
  twiceAt,
  withCount,
  zoneOf,
  zones,
  type CopiesOf,
  type CountId,
  type CounterDraft,
  type Declared,
  type Draft,
  type Phase,
  type StepId,
  type Zone,
} from './draft';
import { seatHPs, type Loaded, type SiteCard } from './engine';
import { thumbnailURL } from './images';
import { characterHP, zoneTypes } from './picker';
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
  // printedHP is seat j's character's printed HP, the limit when the
  // engine counts none.
  const printedHP = (d: Draft, j: number) => {
    const ref = seatOf(d, j).character;
    const card = ref ? byRef.get(ref) : undefined;
    return (card && characterHP(card)) ?? maxAmount;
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
  const hp = counted.hp?.at(i) ?? printedHP(draft, i);
  const dead = seat.dead ?? false;
  const deactivated = seat.deactivated ?? [];

  // taken notes the cards with no copy left: where a single copy is, or
  // that every copy is in use.
  const taken = new Map<string, string>();
  for (const [ref, k] of cardCounts(draft)) {
    if (k >= copiesOf(ref)) {
      const at = holderOf(draft, ref) ?? 0;
      taken.set(ref, copiesOf(ref) === 1 ? t('site.build.picker.taken', { n: at + 1 }) : t('site.build.picker.no_copy'));
    }
  }
  const over = overCopies(draft, copiesOf);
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
                  gone={!onSeat(seat, c.card)}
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
  // gone: the card is no longer at the seat; the payload leaves it out.
  gone: boolean;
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
      {gone && <span className="note warn">{t('site.build.cards.counter_gone')}</span>}
    </li>
  );
}

// Later stands for a step a later version of the site builds (26.8 –
// 26.9); each replaces its case in StepBody.
function Later() {
  return <p className="note">{t('site.build.later')}</p>;
}
