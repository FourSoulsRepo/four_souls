// The rules website (ADR 026): a header, the view the route names, and
// a footer with the fan-game notice. The engine loads in the background;
// the rules text needs no engine.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { language, setLanguage, shownLanguage, t } from '../src/i18n';
import { BuildView } from './BuildView';
import { CheckView } from './CheckView';
import { LoadError, loadEngine, type Loaded, type NoticeLine } from './engine';
import { hasImages } from './images';
import { buildHash, checkHash, parseRoute, replaceHash, routeHash, rulesHash } from './route';
import { RulesView } from './RulesView';
import { StackView } from './StackView';

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
  };
}

function hashNow(): string {
  return window.location.hash;
}

type Engine = { state: 'loading'; loaded: number; total: number } | { state: 'ready'; loaded: Loaded } | { state: 'failed'; error: LoadError };

const loadingEngine: Engine = { state: 'loading', loaded: 0, total: 0 };

// One engine per page, however often the shell mounts; a failed load is
// dropped, so Retry starts a new one.
let starting: Promise<Loaded> | undefined;

function start(setEngine: (engine: Engine) => void): void {
  starting ??= loadEngine(import.meta.env.BASE_URL, (loaded, total) => {
    setEngine({ state: 'loading', loaded, total });
  });
  starting.then(
    (loaded) => {
      setEngine({ state: 'ready', loaded });
    },
    (e: unknown) => {
      starting = undefined;
      setEngine({ state: 'failed', error: e instanceof LoadError ? e : new LoadError('failed', String(e)) });
    },
  );
}

function noticeKey(line: NoticeLine): string {
  return line.parts.map((p) => p.text).join('');
}

export function Site() {
  const hash = useSyncExternalStore(subscribe, hashNow);
  const { route, canonical } = parseRoute(hash, shownLanguage(''));
  setLanguage(route.lang);
  const [engine, setEngine] = useState<Engine>(loadingEngine);

  useEffect(() => {
    if (!canonical) {
      replaceHash(routeHash(route));
    }
    // The language the texts are in: the link may name one the site lacks.
    document.documentElement.lang = language();
    document.title = t('site.title');
  });

  useEffect(() => {
    start(setEngine);
  }, []);

  const loaded = engine.state === 'ready' ? engine.loaded : undefined;
  const loading = engine.state === 'loading';

  return (
    <div className="site">
      <header className="site-header">
        <a className="site-name" href={checkHash(route.lang, '')}>
          {t('site.title')}
        </a>
        <nav>
          <a href={checkHash(route.lang, '')} aria-current={route.view === 'check' ? 'page' : undefined}>
            {t('site.nav.check')}
          </a>
          <a href={rulesHash(route.lang, '')} aria-current={route.view === 'rules' ? 'page' : undefined}>
            {t('site.nav.rules')}
          </a>
          <a href={buildHash(route.lang, 'players', '')} aria-current={route.view === 'build' ? 'page' : undefined}>
            {t('site.nav.build')}
          </a>
        </nav>
      </header>
      <main>
        {engine.state === 'failed' && (
          <div className="note warn load-failed" role="alert">
            <span>{engine.error.reason === 'no_decompression' ? t('site.load.no_decompression') : t('site.load.failed', { error: engine.error.message })}</span>
            {/* An old browser stays old: only a failed load gets a Retry. */}
            {engine.error.reason === 'failed' && (
              <button
                type="button"
                onClick={() => {
                  setEngine(loadingEngine);
                  start(setEngine);
                }}
              >
                {t('site.load.retry')}
              </button>
            )}
          </div>
        )}
        {route.view === 'check' && <CheckView lang={route.lang} data={route.data} loaded={loaded} loading={loading} />}
        {route.view === 'rules' && <RulesView lang={route.lang} rule={route.rule} />}
        {route.view === 'build' && <BuildView lang={route.lang} step={route.step} data={route.data} loaded={loaded} loading={loading} />}
        {route.view === 'stack' && <StackView lang={route.lang} data={route.data} loaded={loaded} loading={loading} />}
        {/* Under the check view: above it, its end moved the examples
            under the pointer, and a click missed (19.119). */}
        {route.view === 'check' && engine.state === 'loading' && (
          <div className="loading" role="status">
            <span>{t('site.load.loading')}</span>
            <progress value={engine.total > 0 ? engine.loaded : undefined} max={engine.total > 0 ? engine.total : undefined} />
          </div>
        )}
      </main>
      <footer className="site-footer">
        {loaded && (
          <>
            <div className="notice">
              {loaded.notice.map((line) => (
                <p key={noticeKey(line)}>
                  {line.parts.map((p) =>
                    p.url ? (
                      <a key={p.text} href={p.url} target="_blank" rel="noopener noreferrer">
                        {p.text}
                      </a>
                    ) : (
                      <span key={p.text}>{p.text}</span>
                    ),
                  )}
                </p>
              ))}
            </div>
            <p className="version">{t('site.footer.version', { engine: loaded.version.engine, app: loaded.version.app })}</p>
            <p className="images">{hasImages(loaded.cards) ? t('site.footer.images') : t('site.footer.no_images')}</p>
          </>
        )}
      </footer>
    </div>
  );
}
