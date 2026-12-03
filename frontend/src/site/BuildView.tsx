// The situation constructor (ADR 038, 6–9): a wizard of eight steps,
// each its own URL, with the whole draft in the route's <data>. A step
// back keeps every later answer; a reload or a shared link keeps all.
import { useEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { decodeDraft, encodeDraft, maxPlayers, minPlayers, stepOpen, steps, type Draft, type StepId } from './draft';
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
}

export function BuildView({ lang, step, data }: Props) {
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
      {draft && (stepOpen(step, draft) ? <StepBody step={step} draft={draft} change={change} /> : <p className="note">{t('site.build.closed')}</p>)}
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
}

function StepBody({ step, draft, change }: StepProps) {
  switch (step) {
    case 'players':
      return <PlayersStep draft={draft} change={change} />;
    default:
      return <Later />;
  }
}

const counts = Array.from({ length: maxPlayers - minPlayers + 1 }, (_, i) => minPlayers + i);

// PlayersStep asks how many players sit at the table (ADR 038, 8.1). A
// smaller count keeps the other seats' answers in the draft.
function PlayersStep({ draft, change }: Omit<StepProps, 'step'>) {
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

// Later stands for a step a later version of the site builds (26.5 –
// 26.9); each replaces its case in StepBody.
function Later() {
  return <p className="note">{t('site.build.later')}</p>;
}
