// The situation constructor (ADR 038, 6–9): a wizard of eight steps,
// each its own URL, with the whole draft in the route's <data>. A step
// back keeps every later answer; a reload or a shared link keeps all.
// Each step is a file of its own (PlayersStep.tsx and the rest).
import { useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../i18n';
import { countHP } from './buildUtil';
import { CardsStep } from './CardsStep';
import { CharactersStep } from './CharactersStep';
import { decodeDraft, encodeDraft } from './draft/link';
import type { CopiesOf, Draft } from './draft/model';
import { tablePayloadOnly } from './draft/payload';
import { stepOpen, stepProblem, steps, type StepId } from './draft/steps';
import type { Loaded } from './engine';
import { GoalStep } from './GoalStep';
import { useLinkData } from './linkData';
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
  // loaded is the engine, undefined until it has loaded.
  loaded: Loaded | undefined;
  // loading is false once the engine is ready or its load failed.
  loading: boolean;
}

export function BuildView({ lang, step, data, loaded, loading }: Props) {
  // draft is undefined until the route's data is read.
  const [draft, setDraft] = useState<Draft>();
  // encoded is the draft's data, for the breadcrumb links.
  const [encoded, setEncoded] = useState(data);
  const [badLink, setBadLink] = useState(false);

  const writeLink = useLinkData({
    data,
    decode: decodeDraft,
    show: (d, from) => {
      setBadLink(false);
      setDraft(d);
      setEncoded(from);
    },
    broken: () => {
      setBadLink(true);
      setDraft({});
      setEncoded('');
    },
  });

  // change keeps a new draft and puts it into this step's address.
  const change = (next: Draft) => {
    setBadLink(false);
    setDraft(next);
    void writeLink(encodeDraft(next), (d) => buildHash(lang, step, d)).then((d) => {
      if (d !== undefined) {
        setEncoded(d);
      }
    });
  };

  // go opens another step as a new history entry, so browser back works.
  const go = (to: StepId) => {
    if (draft) {
      void writeLink(encodeDraft(draft), (d) => buildHash(lang, to, d), 'push');
    }
  };

  // Another step starts at its heading (FR-103); the first one shown
  // leaves the page at its top.
  const headingRef = useRef<HTMLHeadingElement>(null);
  const shownRef = useRef(step);
  useEffect(() => {
    if (shownRef.current !== step) {
      shownRef.current = step;
      headingRef.current?.focus({ preventScroll: true });
      headingRef.current?.scrollIntoView({ block: 'start' });
    }
  }, [step]);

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
      <h2 ref={headingRef} tabIndex={-1}>
        {stepName(step)}
      </h2>
      {draft &&
        (stepOpen(step, draft) ? (
          <StepBody step={step} draft={draft} change={change} loaded={loaded} loading={loading} lang={lang} encoded={encoded} go={go} />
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
  loading: boolean;
  lang: string;
  encoded: string;
  go: (step: StepId) => void;
}

function StepBody({ step, draft, change, loaded, loading, lang, encoded, go }: StepProps) {
  const waiting = loading ? <p className="note">{t('site.build.loading')}</p> : null;
  switch (step) {
    case 'players':
      return <PlayersStep draft={draft} change={change} />;
    case 'characters':
      return loaded ? <CharactersStep draft={draft} change={change} loaded={loaded} /> : waiting;
    case 'stage':
      return <StageStep draft={draft} change={change} loaded={loaded} />;
    case 'cards':
      return loaded ? <CardsStep draft={draft} change={change} loaded={loaded} /> : waiting;
    case 'table':
      return loaded ? <TableStep draft={draft} change={change} loaded={loaded} /> : waiting;
    case 'stack':
      return loaded ? <StackStep draft={draft} change={change} loaded={loaded} /> : waiting;
    case 'goal':
      return loaded ? <GoalStep draft={draft} change={change} loaded={loaded} /> : waiting;
    case 'review':
      // The key: a copied link and its note belong to one draft.
      return <ReviewStep key={encoded} lang={lang} draft={draft} encoded={encoded} loaded={loaded} loading={loading} go={go} stepName={stepName} />;
  }
}
