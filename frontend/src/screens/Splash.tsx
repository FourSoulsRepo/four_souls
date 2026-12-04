import { useEffect, useRef, useState } from 'react';
import { getNotice, openExternal, type NoticeLine, type NoticePart } from '../bridge';
import { t } from '../i18n';
import './Splash.css';

// How long the fan-game notice stays on screen (L-01). Tests on the
// dev server skip it with ?nosplash; players always see it. Any key or
// mouse button ends it sooner (19.251).
const SPLASH_MS =
  import.meta.env.DEV && new URLSearchParams(window.location.search).has('nosplash') ? 0 : 5000;

// The notice is static text, so its content makes a stable key.
function partKey(part: NoticePart): string {
  return `${part.text}|${part.url ?? ''}`;
}

function lineKey(line: NoticeLine): string {
  return line.map(partKey).join('');
}

interface Props {
  onDone: () => void;
}

export function Splash({ onDone }: Props) {
  const [notice, setNotice] = useState<NoticeLine[]>([]);
  // The next screen shows once, whether by key, click or timer (19.251).
  const doneRef = useRef(false);

  useEffect(() => {
    getNotice().then(setNotice, () => {
      setNotice([]);
    });
    const finish = () => {
      if (!doneRef.current) {
        doneRef.current = true;
        onDone();
      }
    };
    // A key held from before the notice showed repeats; it does not skip.
    const onKey = (e: KeyboardEvent) => {
      if (!e.repeat) {
        finish();
      }
    };
    // Any mouse button skips, but a link only opens (House, 19.251).
    const onPointer = (e: PointerEvent) => {
      if (!(e.target instanceof Element && e.target.closest('a'))) {
        finish();
      }
    };
    const timer = window.setTimeout(finish, SPLASH_MS);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPointer, true);
    };
  }, [onDone]);

  return (
    <div className="splash">
      <h1>{t('app.title')}</h1>
      <div className="splash-notice">
        {notice.map((line) => (
          <p key={lineKey(line)}>
            {line.map((part) =>
              part.url ? (
                <a
                  key={partKey(part)}
                  href={part.url}
                  onClick={(e) => {
                    e.preventDefault();
                    if (part.url) {
                      openExternal(part.url);
                    }
                  }}
                >
                  {part.text}
                </a>
              ) : (
                <span key={partKey(part)}>{part.text}</span>
              ),
            )}
          </p>
        ))}
      </div>
    </div>
  );
}
