import { useEffect, useState } from 'react';
import { deckRatiosBlocked, getCardSets, getChallenges } from '../bridge';
import { allSets, challengeSeats, createOptions, formOf, hostMode, hostPlan, setupOf, teamSeats, tickedSets, type ChallengeChoice, type HostForm } from '../hostSetup';
import { useHere } from '../here';
import { t } from '../i18n';
import { useEscape } from '../keys';
import { challengeName, difficultyName } from '../lobby';
import type { Options } from '../protocol';
import { baseGame, requiem, setName, sortSets } from '../sets';
import { useApp } from '../store';
import { HostOptions } from './HostOptions';
import './screens.css';

// Host: a simple setup, with "Detailed" for the rest (GS-10). It starts
// from the last hosted setup; the first time every card set is ticked.
// LAN's Host a game hosts in this app; Create a game in a server's
// Games list creates it on that server (N-17, 15.98). The game mode is
// a regular game, a co-op challenge (ADR 028) or 2 vs 2 (ADR 040): a
// challenge has 2 seats, no bonus souls and no giving ¢; 2 vs 2 has 4 seats.
export function HostScreen() {
  const settings = useApp((s) => s.settings);
  const patchSettings = useApp((s) => s.patchSettings);
  const last = settings.host;
  const error = useApp((s) => s.error);
  const host = useApp((s) => s.host);
  const createGame = useApp((s) => s.createGame);
  const remote = useApp((s) => s.connected && !s.hosting);
  const address = useApp((s) => s.address);
  const saveNickname = useApp((s) => s.saveNickname);
  const show = useApp((s) => s.show);
  const [nickname, setNickname] = useState(settings.nickname);
  const [form, setForm] = useState(() => formOf(last));
  const change = (part: Partial<HostForm>) => {
    setForm({ ...form, ...part });
  };
  // The challenges this app knows (ADR 028).
  const [challenges, setChallenges] = useState<ChallengeChoice[]>([]);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const here = useHere();
  // available are the sets this app has; chosen always holds the Base Game.
  const [available, setAvailable] = useState<string[]>([baseGame]);
  const [chosen, setChosen] = useState<string[]>([baseGame]);
  // blocked says why the deck ratios can't be used; null while unknown.
  const [blocked, setBlocked] = useState<string | null>(null);
  // One level up: the LAN screen, or the server's games.
  useEscape(() => {
    show('join');
  });

  useEffect(() => {
    void getCardSets().then((sets) => {
      const all = allSets(sets);
      setAvailable(all);
      setChosen(tickedSets(all, last.sets));
    });
  }, [last.sets]);

  useEffect(() => {
    void getChallenges().then(setChallenges);
  }, []);

  const { detailed, options } = form;
  const { known, pick, teams, shown, playing, levels } = hostPlan(form, challenges);

  // The deck ratios need enough cards in each group (GS-07).
  useEffect(() => {
    let live = true;
    void deckRatiosBlocked(chosen, playing).then((why) => {
      if (live) {
        setBlocked(why);
      }
    });
    return () => {
      live = false;
    };
  }, [chosen, playing]);

  // Only Requiem has rooms: the room deck shows with it (14.13).
  const rooms = chosen.includes(requiem);

  const option = (o: Options) => {
    change({ options: { ...options, ...o } });
  };

  return (
    <div className="screen">
      <h1>{remote ? t('host.title_create') : t('host.title_host')}</h1>
      {remote && <p className="muted">{t('host.on_server', { address })}</p>}
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          setBusy(true);
          void (async () => {
            if (await saveNickname(nickname)) {
              // Remember the setup for the next host; never the password.
              await patchSettings({ host: setupOf(form, chosen, known) }, { form: true });
              const game = { seats: playing, sets: chosen, options: createOptions(detailed, options, rooms, pick, teams), password: password || undefined };
              if (!here()) {
                return;
              }
              if (remote) {
                createGame(game);
              } else {
                await host(game);
              }
            }
            setBusy(false);
          })();
        }}
      >
        {/* On a server the nickname went with hello already. */}
        {!remote && (
          <label className="field">
            {t('lobby.nickname')}
            <input
              value={nickname}
              onChange={(e) => {
                setNickname(e.target.value);
              }}
            />
          </label>
        )}
        {/* A challenge: which one and how hard, beside the mode. The
            aria-labels keep each name exact: "Challenge" is also a mode.
            2 vs 2 is a mode of the same select, so it never goes with a
            challenge (ADR 040, item 1.2). */}
        <div className="row">
          <label className="field">
            {t('host.mode')}
            <select
              aria-label={t('host.mode')}
              value={shown}
              onChange={(e) => {
                change({ mode: hostMode(e.target.value) });
              }}
            >
              <option value="regular">{t('host.mode_regular')}</option>
              <option value="aabb">{t('host.mode_aabb')}</option>
              <option value="abab">{t('host.mode_abab')}</option>
              <option value="challenge" disabled={known === null}>
                {t('host.mode_challenge')}
              </option>
            </select>
          </label>
          {pick && (
            <>
              <label className="field">
                {t('host.challenge')}
                <select
                  aria-label={t('host.challenge')}
                  value={pick.challenge}
                  onChange={(e) => {
                    change({ challenge: e.target.value });
                  }}
                >
                  {challenges.map((c) => (
                    <option key={c.id} value={c.id}>
                      {challengeName(c.id)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                {t('host.difficulty')}
                <select
                  aria-label={t('host.difficulty')}
                  value={pick.difficulty}
                  onChange={(e) => {
                    change({ difficulty: e.target.value });
                  }}
                >
                  {levels.map((d) => (
                    <option key={d} value={d}>
                      {difficultyName(d)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>
        {/* A challenge is played by exactly 2 (R-COOP, ADR 028), 2 vs 2
            by exactly 4 (ADR 040). */}
        <label className="field">
          {t('host.players')}
          <select
            value={playing}
            disabled={pick !== null || teams !== null}
            aria-describedby={pick ? 'challenge-seats' : teams ? 'team-seats' : undefined}
            onChange={(e) => {
              change({ seats: Number(e.target.value) });
            }}
          >
            <option value={2}>2</option>
            <option value={3}>3</option>
            <option value={4}>4</option>
          </select>
        </label>
        {pick && (
          <p id="challenge-seats" className="muted hint">
            {t('host.challenge_seats', { n: challengeSeats })}
          </p>
        )}
        {teams && (
          <p id="team-seats" className="muted hint">
            {t('host.team_seats', { n: teamSeats })}
          </p>
        )}
        <fieldset className="sets">
          <legend>{t('host.sets')}</legend>
          {available.map((code) => (
            <label key={code} className="check">
              <input
                type="checkbox"
                checked={chosen.includes(code)}
                disabled={code === baseGame}
                onChange={(e) => {
                  setChosen(e.target.checked ? sortSets([...chosen, code]) : chosen.filter((c) => c !== code));
                }}
              />
              {setName(code)}
            </label>
          ))}
        </fieldset>
        <label className="field">
          {t('host.password')}
          <input
            type="password"
            autoComplete="off"
            maxLength={64}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
            }}
          />
        </label>
        {/* A line between the simple setup and the detailed one (18.25). */}
        <hr className="divider" />
        <label className="check">
          <input
            type="checkbox"
            checked={detailed}
            onChange={(e) => {
              change({ detailed: e.target.checked });
            }}
          />
          {t('host.detailed')}
        </label>
        {detailed && (
          <HostOptions options={options} option={option} pick={pick} teams={teams} rooms={rooms} blocked={blocked} />
        )}
        <button type="submit" className="cut-button primary" disabled={busy}>
          {remote ? t('host.create') : t('host.host')}
        </button>
      </form>
      <p className="status" role="status">
        {error}
      </p>
      <button
        type="button"
        className="cut-button"
        onClick={() => {
          show('join');
        }}
      >
        {t('lobby.back')}
      </button>
    </div>
  );
}
