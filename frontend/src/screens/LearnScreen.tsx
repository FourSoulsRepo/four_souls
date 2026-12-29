import { t } from '../i18n';
import { useEscape } from '../keys';
import { useApp } from '../store';
import { tutorials } from '../tutorial/tutorials';
import './screens.css';

// LearnScreen is "Learn to play": the tutorials, one line each (ADR 043,
// Decision 6). An entry starts its game on the app's tutorial server;
// the table opens with its guide.
export function LearnScreen() {
  const show = useApp((s) => s.show);
  const startTutorial = useApp((s) => s.startTutorial);
  const starting = useApp((s) => s.tutorial !== '');
  const error = useApp((s) => s.error);
  const back = () => {
    show('menu');
  };
  // Esc is Back: the menu (19.249).
  useEscape(back);

  return (
    <div className="screen">
      <h1>{t('learn.heading')}</h1>
      <section className="panel learn-panel">
        <ul className="list" aria-label={t('learn.heading')}>
          {tutorials.map((tut) => (
            <li key={tut.id}>
              <div className="learn-entry">
                <span className="learn-name">{tut.name()}</span>
                <span className="muted">{tut.about()}</span>
              </div>
              <button
                type="button"
                className="cut-button primary"
                disabled={starting}
                aria-label={t('learn.start_label', { name: tut.name() })}
                onClick={() => {
                  void startTutorial(tut.id);
                }}
              >
                {t('learn.start')}
              </button>
            </li>
          ))}
        </ul>
      </section>
      <div className="row">
        <button type="button" className="cut-button" onClick={back}>
          {t('learn.back')}
        </button>
      </div>
      <p className="status" role="status">
        {error}
      </p>
    </div>
  );
}
