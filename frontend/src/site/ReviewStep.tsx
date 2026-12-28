// The Review step (ADR 038, 8.8, 11.2 and 12; 26.9): the payload the
// draft makes, read-only; the engine's answer to it; links to copy; and
// Run, which opens the check view with this payload. An engine error
// links to the step its field belongs to (errorStep).
import { useMemo, useState } from 'react';
import { t } from '../i18n';
import type { Draft } from './draft/model';
import { buildPayload } from './draft/payload';
import type { StepId } from './draft/steps';
import { checkPayload, type Loaded } from './engine';
import { errorStep } from './errorStep';
import { encodePayload, linkWarnAt } from './link';
import { buildHash, checkHash, linkOf, rulesHash } from './route';

interface Props {
  lang: string;
  draft: Draft;
  // encoded is the draft's data, for the constructor link.
  encoded: string;
  loaded: Loaded | undefined;
  // loading is false once the engine is ready or its load failed.
  loading: boolean;
  // go opens a step of the wizard.
  go: (step: StepId) => void;
  // stepName names a step.
  stepName: (step: StepId) => string;
}

export function ReviewStep({ lang, draft, encoded, loaded, loading, go, stepName }: Props) {
  const payload = useMemo(() => buildPayload(draft), [draft]);
  // compact is what the links carry; shown is what the page shows.
  const compact = JSON.stringify(payload);
  const shown = JSON.stringify(payload, null, 2);
  const checked = useMemo(() => (loaded ? checkPayload(loaded.engine, compact) : undefined), [loaded, compact]);
  const [status, setStatus] = useState('');
  const [link, setLink] = useState('');

  const copy = async (what: string, done: string) => {
    try {
      await navigator.clipboard.writeText(what);
      setStatus(done);
    } catch {
      setStatus(t('site.check.copy_failed'));
    }
  };
  // copyLink shows a link in the field, then copies it.
  const copyLink = async (url: string, done: string) => {
    setLink(url);
    await copy(url, done);
  };
  const checkLink = async () => linkOf(checkHash(lang, await encodePayload(compact)));
  const step = checked && 'error' in checked ? errorStep(checked.error) : undefined;

  return (
    <>
      <p className="hint">{t('site.build.review.hint')}</p>
      <label className="field">
        <span>{t('site.build.review.payload')}</span>
        <textarea readOnly value={shown} spellCheck={false} rows={12} />
      </label>
      <div className="buttons">
        <button
          type="button"
          className="primary"
          onClick={() => {
            void encodePayload(compact).then((d) => {
              window.location.hash = checkHash(lang, d);
            });
          }}
        >
          {t('site.build.review.run')}
        </button>
        <button type="button" onClick={() => void checkLink().then((url) => copyLink(url, t('site.check.copied_link')))}>
          {t('site.check.copy_link')}
        </button>
        <button type="button" onClick={() => void copy(shown, t('site.check.copied_payload'))}>
          {t('site.check.copy_payload')}
        </button>
        <button type="button" onClick={() => void copyLink(linkOf(buildHash(lang, 'review', encoded)), t('site.build.review.copied_build'))}>
          {t('site.build.review.copy_build')}
        </button>
      </div>
      {status !== '' && (
        <p className="note" role="status">
          {status}
        </p>
      )}
      {link !== '' && (
        <div className="link">
          <input
            readOnly
            value={link}
            aria-label={t('site.build.review.link')}
            onFocus={(e) => {
              e.target.select();
            }}
          />
          {link.length > linkWarnAt && <p className="note warn">{t('site.check.long_link', { n: link.length })}</p>}
        </div>
      )}
      {loading && <p className="note">{t('site.build.loading')}</p>}
      {checked && 'error' in checked && (
        <section className="answer error" aria-live="polite">
          <h3>{t('site.check.error')}</h3>
          <p>
            <code>{checked.error}</code>
          </p>
          {step ? (
            <p>
              <a
                href={buildHash(lang, step, encoded)}
                onClick={(e) => {
                  e.preventDefault();
                  go(step);
                }}
              >
                {t('site.build.review.fix', { step: stepName(step) })}
              </a>
            </p>
          ) : (
            <p className="hint">{t('site.build.review.no_step')}</p>
          )}
        </section>
      )}
      {checked && 'answer' in checked && (
        <section className={checked.answer.allowed ? 'answer ok' : 'answer no'} aria-live="polite">
          <h3>{checked.answer.allowed ? t('site.check.allowed') : t('site.check.refused')}</h3>
          {checked.answer.rule && (
            <p className="rule-line">
              {t('site.check.rule')}{' '}
              <a className="rule-ref" href={rulesHash(lang, checked.answer.rule)}>
                {checked.answer.rule}
              </a>
            </p>
          )}
          {checked.answer.matches !== undefined && (
            <div className={checked.answer.matches ? 'expect ok' : 'expect no'}>
              <p>{checked.answer.matches ? t('site.check.matches') : t('site.check.mismatch')}</p>
              {(checked.answer.mismatch ?? []).length > 0 && (
                <ul>
                  {(checked.answer.mismatch ?? []).map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <p className="hint">{t('site.build.review.run_hint')}</p>
        </section>
      )}
    </>
  );
}
