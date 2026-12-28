// The check view (12.2): a situation payload, pasted or from a link,
// and the engine's answer with its rule. The refusal is a message key
// with values, shown through say() like the app's server messages.
import { useMemo, useState } from 'react';
import { inLanguage } from '../cards';
import { language, say, t } from '../i18n';
import { plainNames, type MsgNames } from '../protocol';
import { checkPayload, type Checked, type Loaded } from './engine';
import { compact, decodePayload, encodePayload, linkWarnAt } from './link';
import { thumbnailURL } from './images';
import { useLinkData } from './linkData';
import { checkHash, linkOf, rulesHash } from './route';

// examples are the payloads internal/website's tests check, by title.
const exampleFiles = import.meta.glob<string>('../../../internal/website/testdata/*.json', { query: '?raw', import: 'default', eager: true });
const examples = Object.values(exampleFiles).map((text) => ({ text, title: titleOf(text) }));

// titleOf is a payload's title, '' when it has none or is no JSON.
function titleOf(payload: string): string {
  try {
    const v = JSON.parse(payload) as { title?: unknown } | null;
    return typeof v?.title === 'string' ? v.title : '';
  } catch {
    return '';
  }
}

// pretty indents a JSON payload for the text box.
function pretty(payload: string): string {
  try {
    return JSON.stringify(JSON.parse(payload), null, 2);
  } catch {
    return payload;
  }
}

interface Props {
  lang: string;
  // data is the link's <data>; '' for no link.
  data: string;
  loaded: Loaded | undefined;
  // loading is false once the engine is ready or its load failed.
  loading: boolean;
}

export function CheckView({ lang, data, loaded, loading }: Props) {
  const [text, setText] = useState('');
  // checked is the payload the answer is for.
  const [checked, setChecked] = useState<string>();
  const [badLink, setBadLink] = useState(false);
  const [status, setStatus] = useState('');
  const [link, setLink] = useState('');

  // forget takes away the notes about an earlier text or link (FR-104).
  const forget = () => {
    setBadLink(false);
    setLink('');
    setStatus('');
  };

  const writeLink = useLinkData({
    data,
    decode: async (d) => (d === '' ? undefined : decodePayload(d)),
    show: (payload) => {
      forget();
      setText(payload === undefined ? '' : pretty(payload));
      setChecked(payload);
    },
    broken: () => {
      forget();
      setBadLink(true);
      setChecked(undefined);
    },
  });

  const result = useMemo(() => (loaded && checked !== undefined ? checkPayload(loaded.engine, checked) : undefined), [loaded, checked]);

  const names: MsgNames = {
    player: plainNames.player,
    card: (ref) => {
      const card = loaded?.cards.find((c) => c.ref === ref);
      return card ? inLanguage(card, language()).name : ref;
    },
  };

  // thumb is a card's thumbnail URL, null in a build without images.
  const thumb = (ref: string): string | null => {
    const card = loaded?.cards.find((c) => c.ref === ref);
    return loaded && card ? thumbnailURL(loaded.engine, card.image) : null;
  };

  const check = (payload: string) => {
    setChecked(payload);
    forget();
    // The address becomes the situation's link, so a reload keeps it.
    void writeLink(encodePayload(compact(payload)), (d) => checkHash(lang, d));
  };

  const copy = async (what: string, done: string) => {
    try {
      await navigator.clipboard.writeText(what);
      setStatus(done);
    } catch {
      setStatus(t('site.check.copy_failed'));
    }
  };

  const copyLink = async () => {
    const url = linkOf(checkHash(lang, await encodePayload(compact(text))));
    setLink(url);
    await copy(url, t('site.check.copied_link'));
  };

  const title = checked === undefined ? '' : titleOf(checked);

  return (
    <div className="check">
      <p className="intro">{t('site.check.intro')}</p>
      {badLink && <p className="note warn">{t('site.check.bad_link')}</p>}
      <label className="field">
        <span>{t('site.check.payload')}</span>
        <textarea
          value={text}
          spellCheck={false}
          rows={12}
          onChange={(e) => {
            setText(e.target.value);
            setLink('');
            setStatus('');
          }}
        />
      </label>
      <div className="buttons">
        <button
          type="button"
          className="primary"
          disabled={text.trim() === ''}
          onClick={() => {
            check(text);
          }}
        >
          {t('site.check.run')}
        </button>
        <button type="button" disabled={text.trim() === ''} onClick={() => void copyLink()}>
          {t('site.check.copy_link')}
        </button>
        <button type="button" disabled={text.trim() === ''} onClick={() => void copy(text, t('site.check.copied_payload'))}>
          {t('site.check.copy_payload')}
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
            aria-label={t('site.check.link')}
            onFocus={(e) => {
              e.target.select();
            }}
          />
          {link.length > linkWarnAt && <p className="note warn">{t('site.check.long_link', { n: link.length })}</p>}
        </div>
      )}
      {examples.length > 0 && (
        <div className="examples">
          <span>{t('site.check.examples')}</span>
          {examples.map((ex) => (
            <button
              key={ex.title}
              type="button"
              className="example"
              onClick={() => {
                setText(ex.text.trim());
                check(ex.text);
              }}
            >
              {ex.title}
            </button>
          ))}
        </div>
      )}
      {checked !== undefined && loading && <p className="note">{t('site.check.waiting')}</p>}
      {result && <Answered result={result} title={title} lang={lang} names={names} thumb={thumb} />}
    </div>
  );
}

interface AnsweredProps {
  result: Checked;
  title: string;
  lang: string;
  names: MsgNames;
  thumb: (ref: string) => string | null;
}

function Answered({ result, title, lang, names, thumb }: AnsweredProps) {
  if ('error' in result) {
    return (
      <section className="answer error" aria-live="polite">
        <h2>{t('site.check.error')}</h2>
        <p>
          <code>{result.error}</code>
        </p>
      </section>
    );
  }
  const a = result.answer;
  const events = a.events ?? [];
  return (
    <section className={a.allowed ? 'answer ok' : 'answer no'} aria-live="polite">
      {title !== '' && <p className="situation">{title}</p>}
      <h2>{a.allowed ? t('site.check.allowed') : t('site.check.refused')}</h2>
      {!a.allowed && <p className="reason">{say(a.say, names) || a.reason}</p>}
      {a.rule && (
        <p className="rule-line">
          {t('site.check.rule')}{' '}
          <a className="rule-ref" href={rulesHash(lang, a.rule)}>
            {a.rule}
          </a>
        </p>
      )}
      {a.matches !== undefined && (
        <div className={a.matches ? 'expect ok' : 'expect no'}>
          <p>{a.matches ? t('site.check.matches') : t('site.check.mismatch')}</p>
          {(a.mismatch ?? []).length > 0 && (
            <ul>
              {(a.mismatch ?? []).map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {events.length > 0 && (
        <details className="events">
          <summary>{t('site.check.events', { n: events.length })}</summary>
          <ol>
            {events.map((e, i) => (
              // Events never reorder: their place is their key.
              // eslint-disable-next-line @eslint-react/no-array-index-key
              <li key={i}>
                {names.player(e.player)} · <code>{e.kind}</code>
                {e.label?.key ? ` · ${say(e.label, names)}` : ''}
                {e.card ? ` · ${names.card(e.card)}` : ''}
                {e.amount ? ` · ${String(e.amount)}` : ''}
                <Thumb url={e.card ? thumb(e.card) : null} />
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}

// Thumb is a card's thumbnail after its name in an event (ADR 038);
// nothing in a build without images. The name stays as its text.
function Thumb({ url }: { url: string | null }) {
  return url ? <img className="event-thumb" src={url} alt="" /> : null;
}
