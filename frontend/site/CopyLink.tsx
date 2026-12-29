// Copying from the check view and the Review step: a link shows in a
// field too, in case the clipboard refuses, and a note says how it went.
import { useState } from 'react';
import { t } from '../src/i18n';
import { linkWarnAt } from './link';

// Copied is what was copied last: the note about it, and the link; ''
// for none.
export interface Copied {
  status: string;
  link: string;
}

const nothing: Copied = { status: '', link: '' };

// useCopy keeps what CopyLink shows. copy copies a text, and done is
// the note once it is copied; copyLink shows a link first; clear takes
// both away.
export function useCopy() {
  const [copied, setCopied] = useState(nothing);
  const copy = async (what: string, done: string) => {
    let status = done;
    try {
      await navigator.clipboard.writeText(what);
    } catch {
      status = t('site.check.copy_failed');
    }
    setCopied((c) => ({ ...c, status }));
  };
  const copyLink = async (url: string, done: string) => {
    setCopied((c) => ({ ...c, link: url }));
    await copy(url, done);
  };
  const clear = () => {
    setCopied(nothing);
  };
  return { copied, copy, copyLink, clear };
}

// CopyLink shows the note and the link's field, with a warning when the
// link is long. label names the field, for screen readers.
export function CopyLink({ copied: { status, link }, label }: { copied: Copied; label: string }) {
  return (
    <>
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
            aria-label={label}
            onFocus={(e) => {
              e.target.select();
            }}
          />
          {link.length > linkWarnAt && <p className="note warn">{t('site.check.long_link', { n: link.length })}</p>}
        </div>
      )}
    </>
  );
}
