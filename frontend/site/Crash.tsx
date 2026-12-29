import { errorWords } from '../src/errorWords';
import { t } from '../src/i18n';

// Crash shows instead of the site when it fails to draw (37.6).
export function Crash({ error }: { error: unknown }) {
  return (
    <div className="site">
      <main>
        <div className="note warn load-failed" role="alert">
          <span>{t('site.crash.text', { error: errorWords(error) })}</span>
          <button
            type="button"
            onClick={() => {
              window.location.reload();
            }}
          >
            {t('site.crash.reload')}
          </button>
        </div>
      </main>
    </div>
  );
}
