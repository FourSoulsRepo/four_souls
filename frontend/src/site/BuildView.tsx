// The situation constructor (ADR 038, 6–9): a wizard of eight steps,
// each its own URL, with the whole draft in the route's <data>. A step
// back keeps every later answer; a reload or a shared link keeps all.
import { useEffect, useMemo, useRef, useState } from 'react';
import { inLanguage } from '../cards';
import { language, t } from '../i18n';
import { CardPicker } from './CardPicker';
import {
  decodeDraft,
  encodeDraft,
  maxPlayers,
  minPlayers,
  removeItem,
  seatOf,
  setCharacter,
  stepOpen,
  steps,
  takenCharacters,
  twiceAt,
  type Draft,
  type StepId,
} from './draft';
import type { Loaded } from './engine';
import { thumbnailURL } from './images';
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
            if (!draft || !stepOpen(s, draft)) {
              return (
                <li key={s}>
                  <span className="closed" aria-disabled="true" aria-current={current}>
                    {name}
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

// Later stands for a step a later version of the site builds (26.5 –
// 26.9); each replaces its case in StepBody.
function Later() {
  return <p className="note">{t('site.build.later')}</p>;
}
