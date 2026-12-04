// The situation constructor (ADR 038, 6–9): a wizard of eight steps,
// each its own URL, with the whole draft in the route's <data>. A step
// back keeps every later answer; a reload or a shared link keeps all.
// Each step is a file of its own (PlayersStep.tsx and the rest).
import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../i18n';
import { countHP } from './buildUtil';
import { CardsStep } from './CardsStep';
import { CharactersStep } from './CharactersStep';
import { decodeDraft, encodeDraft, stepOpen, stepProblem, steps, tablePayloadOnly, type CopiesOf, type Draft, type StepId } from './draft';
import type { Loaded } from './engine';
import { GoalStep } from './GoalStep';
import { PlayersStep } from './PlayersStep';
import { ReviewStep } from './ReviewStep';
import { buildHash } from './route';
import { StackStep } from './StackStep';
import { StageStep } from './StageStep';
import { TableStep } from './TableStep';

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

  // hps are the seats' max HP as the engine counts them (fourSouls.hp),
  // so the breadcrumbs mark a living seat with damage at or above it.
  const table = draft ? JSON.stringify(tablePayloadOnly(draft)) : '';
  const hps = useMemo(() => (loaded && table !== '' ? countHP(loaded, table).hp : undefined), [loaded, table]);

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
            const mark = draft && stepProblem(s, draft, copiesOf, hps) && (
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
      {draft &&
        (stepOpen(step, draft) ? (
          <StepBody step={step} draft={draft} change={change} loaded={loaded} lang={lang} encoded={encoded} go={go} />
        ) : (
          <p className="note">{t('site.build.closed')}</p>
        ))}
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
  lang: string;
  encoded: string;
  go: (step: StepId) => void;
}

function StepBody({ step, draft, change, loaded, lang, encoded, go }: StepProps) {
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
    case 'stack':
      return loaded ? <StackStep draft={draft} change={change} loaded={loaded} /> : <p className="note">{t('site.build.loading')}</p>;
    case 'goal':
      return loaded ? <GoalStep draft={draft} change={change} loaded={loaded} /> : <p className="note">{t('site.build.loading')}</p>;
    case 'review':
      return <ReviewStep lang={lang} draft={draft} encoded={encoded} loaded={loaded} go={go} stepName={stepName} />;
  }
}
