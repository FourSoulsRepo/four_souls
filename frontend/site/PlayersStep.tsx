// The Players step (ADR 038, 8.1; 26.4).
import { t } from '../src/i18n';
import { maxPlayers, minPlayers, type Draft } from './draft/model';

const counts = Array.from({ length: maxPlayers - minPlayers + 1 }, (_, i) => minPlayers + i);

// PlayersStep asks how many players sit at the table (ADR 038, 8.1). A
// smaller count keeps the other seats' answers in the draft.
export function PlayersStep({ draft, change }: { draft: Draft; change: (next: Draft) => void }) {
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
