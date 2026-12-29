import { useState } from 'react';
import { t } from '../i18n';
import { useApp } from '../store';
import './screens.css';

// WelcomeScreen asks for a nickname on the first start (ST-06), then
// offers the controls tutorial once (ADR 043, Decision 6). A player with
// a nickname but no answer yet (an older app) sees only the offer.
export function WelcomeScreen() {
  const saveNickname = useApp((s) => s.saveNickname);
  const show = useApp((s) => s.show);
  const error = useApp((s) => s.error);
  const [nickname, setNickname] = useState('');
  const [offer, setOffer] = useState(() => useApp.getState().settings.nickname !== '');
  if (offer) {
    return <TutorialOffer />;
  }
  return (
    <div className="screen">
      <h1>{t('welcome.title')}</h1>
      <p className="muted">{t('welcome.hint')}</p>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void saveNickname(nickname).then((ok) => {
            if (!ok) {
              return;
            }
            if (useApp.getState().settings.tutorial_offered) {
              show('menu');
            } else {
              setOffer(true);
            }
          });
        }}
      >
        <label className="field">
          {t('lobby.nickname')}
          <input
            value={nickname}
            onChange={(e) => {
              setNickname(e.target.value);
            }}
          />
        </label>
        <button type="submit" className="cut-button primary">
          {t('welcome.continue')}
        </button>
      </form>
      <p className="status" role="status">
        {error}
      </p>
    </div>
  );
}

// TutorialOffer offers the controls tutorial after the nickname. Either
// answer is kept, so it never asks again; "Learn to play" always has it.
function TutorialOffer() {
  const show = useApp((s) => s.show);
  const tutorialOffered = useApp((s) => s.tutorialOffered);
  const startTutorial = useApp((s) => s.startTutorial);
  const starting = useApp((s) => s.tutorial !== '');
  const error = useApp((s) => s.error);
  return (
    <div className="screen">
      <h1>{t('welcome.offer_title')}</h1>
      <p className="muted welcome-offer">{t('welcome.offer_hint')}</p>
      <div className="row">
        <button
          type="button"
          className="cut-button primary"
          disabled={starting}
          onClick={() => {
            void tutorialOffered().then(() => startTutorial('controls'));
          }}
        >
          {t('welcome.offer_start')}
        </button>
        <button
          type="button"
          className="cut-button"
          disabled={starting}
          onClick={() => {
            void tutorialOffered().then(() => {
              show('menu');
            });
          }}
        >
          {t('welcome.offer_later')}
        </button>
      </div>
      <p className="status" role="status">
        {error}
      </p>
    </div>
  );
}
