import { useEffect, useState } from 'react';
import { errorWords } from '../errorWords';
import { t } from '../i18n';
import { useApp } from '../store';
import './screens.css';

// CrashScreen shows instead of a screen that failed to draw (37.6,
// UC-63): back to the table, or the main menu. again draws the app
// again. The error's words are on it, as the app has no log file.
export function CrashScreen({ error, again }: { error: unknown; again: () => void }) {
  const screen = useApp((s) => s.screen);
  const game = useApp((s) => s.game);
  const redraw = useApp((s) => s.redraw);
  const crashMenu = useApp((s) => s.crashMenu);
  // from is the update that was on the table as the player pressed Back:
  // the table shows again with another one, as this one may fail again.
  const [from, setFrom] = useState<typeof game>(null);
  useEffect(() => {
    if (from && game !== from) {
      again();
    }
  }, [from, game, again]);
  return (
    <div className="screen crash" role="alert" data-testid="crash">
      <h1>{t('crash.title')}</h1>
      <p>{t('crash.text')}</p>
      <div className="row">
        {(screen === 'game' || screen === 'table') && (
          <button
            type="button"
            className="cut-button primary"
            onClick={() => {
              setFrom(game);
              redraw();
              if (!game) {
                again();
              }
            }}
          >
            {t('crash.table')}
          </button>
        )}
        <button
          type="button"
          className="cut-button"
          onClick={() => {
            crashMenu();
            again();
          }}
        >
          {t('crash.menu')}
        </button>
      </div>
      <p className="muted" role="status">
        {from ? t('crash.waiting') : ''}
      </p>
      <p className="muted">{t('crash.log')}</p>
      <pre className="crash-error selectable">{errorWords(error)}</pre>
    </div>
  );
}
