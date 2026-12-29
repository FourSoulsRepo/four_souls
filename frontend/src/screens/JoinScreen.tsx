import { useEffect, useState } from 'react';
import { useHere } from '../here';
import { dateText, t } from '../i18n';
import { useEscape } from '../keys';
import { canCreate, challengeText, lanRows, rollbackText, serverLabel, teamsText, upText } from '../lobby';
import { protocolVersion } from '../protocol';
import { setList } from '../sets';
import { useApp } from '../store';
import './screens.css';

// lanEvery is the pause in ms between two LAN searches: the LAN screen
// searches all the time (15.97).
const lanEvery = 2000;

// Join: how the player came from Play (M-03), then the server's games
// and saved games.
export function JoinScreen() {
  const connected = useApp((s) => s.connected);
  const path = useApp((s) => s.path);
  // A LAN Join on its way keeps the LAN screen until the seat (19.149).
  const joining = useApp((s) => s.autoJoin !== null);
  if (connected && !joining) {
    return <GameList />;
  }
  return path === 'lan' ? <LanConnect /> : <OnlineConnect />;
}

// LanConnect: host a game in this app, continue one saved here
// (19.250), or join one on this network (15.97). The list fills by
// itself; a started game this app held a seat in offers Rejoin. Join
// sits at the row's game; a typed address takes its one open game
// (19.149). The address field keeps only the last address typed, and
// nothing goes to Recent.
function LanConnect() {
  const settings = useApp((s) => s.settings);
  const error = useApp((s) => s.error);
  const joinServer = useApp((s) => s.joinServer);
  const hostSaved = useApp((s) => s.hostSaved);
  const saveNickname = useApp((s) => s.saveNickname);
  const patchSettings = useApp((s) => s.patchSettings);
  const show = useApp((s) => s.show);
  const quit = useApp((s) => s.quit);
  const connected = useApp((s) => s.connected);
  const joining = useApp((s) => s.autoJoin !== null);
  const [nickname, setNickname] = useState(settings.nickname);
  const [address, setAddress] = useState(settings.lan_address);
  const [passwords, setPasswords] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const here = useHere();
  const wait = busy || joining;
  const lan = useApp((s) => s.lan);
  const rows = lanRows(lan.found, protocolVersion, settings.rejoin);
  useLanSearch();
  // Back during a Join on its way leaves that server too.
  const back = () => {
    if (connected) {
      void quit('menu');
    } else {
      show('menu');
    }
  };
  useEscape(back);

  // go joins to; a typed address is kept, a rejoin sends the seat, and
  // join names the game to sit at ('' for the one open game).
  const go = (to: string, opts: { typed?: boolean; rejoin?: boolean; join?: { game: string; password?: string } }) => {
    setBusy(true);
    void (async () => {
      if (await saveNickname(nickname)) {
        if (opts.typed) {
          await patchSettings((s) => (s.lan_address === to.trim() ? null : { lan_address: to }), { form: true });
        }
        if (here()) {
          await joinServer(to, { recent: false, token: opts.rejoin ? useApp.getState().settings.rejoin.token : undefined, join: opts.join });
        }
      }
      setBusy(false);
    })();
  };

  return (
    <div className="screen">
      <h1>{t('menu.lan')}</h1>
      {/* A saved game is continued here, beside Host a game (19.250). */}
      <div className="row">
        <button
          type="button"
          className="cut-button primary"
          onClick={() => {
            show('host');
          }}
        >
          {t('host.title_host')}
        </button>
        <button
          type="button"
          className="cut-button"
          disabled={wait}
          onClick={() => {
            setBusy(true);
            void (async () => {
              if ((await saveNickname(nickname)) && here()) {
                await hostSaved();
              }
              setBusy(false);
            })();
          }}
        >
          {t('host.continue_saved')}
        </button>
      </div>
      <section className="panel" aria-label={t('lobby.lan.on_network')}>
        <label className="field">
          {t('lobby.nickname')}
          <input
            value={nickname}
            onChange={(e) => {
              setNickname(e.target.value);
            }}
          />
        </label>
        <span className="muted">{t('lobby.lan.on_network')}</span>
        {rows.length === 0 && (
          <span className="muted selectable">{lan.error || t('lobby.lan.none')}</span>
        )}
        <ul className="list">
          {rows.map((r) => (
            <li key={r.key}>
              <span className="selectable">{r.text}</span>
              {r.locked && r.joinable && !r.rejoin && (
                <input
                  type="password"
                  className="game-password"
                  aria-label={t('lobby.games.password_label', { host: r.host })}
                  placeholder={t('lobby.games.password')}
                  autoComplete="off"
                  value={passwords[r.key] ?? ''}
                  onChange={(e) => {
                    setPasswords({ ...passwords, [r.key]: e.target.value });
                  }}
                />
              )}
              <button
                type="button"
                className={`cut-button${r.rejoin ? ' primary' : ''}`}
                disabled={wait || !r.joinable}
                onClick={() => {
                  go(r.address, r.rejoin ? { rejoin: true } : { join: { game: r.game, password: passwords[r.key] } });
                }}
              >
                {r.rejoin ? t('lobby.rejoin') : t('lobby.join')}
              </button>
            </li>
          ))}
        </ul>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            go(address, { typed: true, join: { game: '' } });
          }}
        >
          <label className="field grow">
            {t('lobby.lan.address')}
            <input
              value={address}
              placeholder="192.168.1.5"
              onChange={(e) => {
                setAddress(e.target.value);
              }}
            />
          </label>
          <button type="submit" className="cut-button" disabled={wait}>
            {t('lobby.connect')}
          </button>
        </form>
      </section>
      <p className="status" role="status">
        {error}
      </p>
      <button type="button" className="cut-button" onClick={back}>
        {t('lobby.back')}
      </button>
    </div>
  );
}

// useLanSearch searches the LAN again and again while the screen shows.
function useLanSearch() {
  const findLanGames = useApp((s) => s.findLanGames);
  useEffect(() => {
    let live = true;
    let timer = 0;
    const loop = async () => {
      await findLanGames();
      if (live) {
        timer = window.setTimeout(() => void loop(), lanEvery);
      }
    };
    void loop();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [findLanGames]);
}

// OnlineConnect: a server's address, typed or picked from Recent
// (15.98, N-18). Games there are created on the server (N-17). Each
// Recent server is asked whether it is up when the screen opens (15.100).
function OnlineConnect() {
  const settings = useApp((s) => s.settings);
  const recentStatus = useApp((s) => s.recentStatus);
  const checkRecent = useApp((s) => s.checkRecent);
  const recentKey = settings.recent.map((r) => r.address).join('\n');
  const error = useApp((s) => s.error);
  const joinServer = useApp((s) => s.joinServer);
  const saveNickname = useApp((s) => s.saveNickname);
  const forgetServer = useApp((s) => s.forgetServer);
  const show = useApp((s) => s.show);
  const [nickname, setNickname] = useState(settings.nickname);
  const [address, setAddress] = useState(settings.recent[0]?.address ?? '');
  const [busy, setBusy] = useState(false);
  const here = useHere();
  useEscape(() => {
    show('menu');
  });
  useEffect(() => {
    void checkRecent();
  }, [checkRecent, recentKey]);

  const go = (to: string) => {
    setBusy(true);
    void (async () => {
      if ((await saveNickname(nickname)) && here()) {
        await joinServer(to);
      }
      setBusy(false);
    })();
  };

  return (
    <div className="screen">
      <h1>{t('menu.online')}</h1>
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          go(address);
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
        <label className="field">
          {t('lobby.online.address')}
          <input
            value={address}
            placeholder={t('lobby.online.address_example')}
            onChange={(e) => {
              setAddress(e.target.value);
            }}
          />
        </label>
        <button type="submit" className="cut-button primary" disabled={busy}>
          {t('lobby.connect')}
        </button>
        {settings.recent.length > 0 && (
          <>
            <span className="muted">{t('lobby.online.recent')}</span>
            {/* A server shows by its name, the address on hover (N-18),
                then whether it is up (15.100). */}
            <ul className="row recent" aria-label={t('lobby.online.recent')}>
              {settings.recent.map((r) => {
                const up = recentStatus[r.address];
                return (
                  <li key={r.address}>
                    <button
                      type="button"
                      className="cut-button"
                      title={r.address}
                      disabled={busy}
                      onClick={() => {
                        setAddress(r.address);
                        go(r.address);
                      }}
                    >
                      {serverLabel(r)}
                    </button>
                    <span className={`server-up ${up === undefined ? 'checking' : up === 'down' ? 'down' : 'up'}`}>
                      {upText(up)}
                    </span>
                    <button
                      type="button"
                      className="cut-button forget"
                      aria-label={t('lobby.online.forget_label', { server: serverLabel(r) })}
                      title={t('lobby.online.forget')}
                      disabled={busy}
                      onClick={() => {
                        void forgetServer(r.address);
                      }}
                    >
                      ×
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </form>
      <p className="status" role="status">
        {error}
      </p>
      <button
        type="button"
        className="cut-button"
        onClick={() => {
          show('menu');
        }}
      >
        {t('lobby.back')}
      </button>
    </div>
  );
}

function GameList() {
  const [passwords, setPasswords] = useState<Record<string, string>>({});
  const lobby = useApp((s) => s.lobby);
  const error = useApp((s) => s.error);
  const joinGame = useApp((s) => s.joinGame);
  const loadSave = useApp((s) => s.loadSave);
  const quit = useApp((s) => s.quit);
  const show = useApp((s) => s.show);
  const create = useApp((s) => canCreate(s.lobby, s.hosting !== null));
  const server = useApp((s) => s.lobby.welcome?.name ?? '');
  useEscape(() => {
    void quit('join');
  });

  return (
    <div className="screen games">
      <h1>{t('lobby.games.title')}</h1>
      {server && <p className="server-name">{server}</p>}
      {lobby.saved && <p className="muted">{t('lobby.games.saved')}</p>}
      {/* Above the games: their list changes while the player reads, and
          would move Continue from under the pointer (19.280). */}
      {lobby.saves.length > 0 && (
        <div className="panel saves">
          <h2>{t('lobby.games.saves')}</h2>
          <ul className="list">
            {lobby.saves.map((s) => (
              <li key={s.id} data-save={s.id}>
                <span>
                  {(s.seats ?? []).join(', ')} · {dateText(s.saved)}
                </span>
                <button
                  type="button"
                  className="cut-button"
                  onClick={() => {
                    loadSave(s.id);
                  }}
                >
                  {t('lobby.games.continue')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="panel">
        {lobby.games.length === 0 && (
          <span className="muted">{create ? t('lobby.games.none_create') : t('lobby.games.none')}</span>
        )}
        <ul className="list">
          {lobby.games.map((g) => (
            <li key={g.id} data-game={g.id}>
              <span>
                {g.locked && <span aria-label={t('lobby.games.locked')}>🔒 </span>}
                {t('lobby.game_row', { host: g.host, taken: g.taken, n: g.seats })}
                {g.started ? ` · ${t('lobby.games.playing')}` : ''}
                {g.challenge && <span className="muted"> · {challengeText(g.challenge, g.difficulty)}</span>}
                {g.teams && <span className="muted"> · {teamsText(g.teams)}</span>}
                {g.sets && g.sets.length > 0 && <span className="muted"> · {setList(g.sets)}</span>}
                {g.rollback && <span className="muted"> · {rollbackText(g.rollback)}</span>}
              </span>
              {g.locked && !g.started && g.taken < g.seats && (
                <input
                  type="password"
                  className="game-password"
                  aria-label={t('lobby.games.password_label', { host: g.host })}
                  placeholder={t('lobby.games.password')}
                  autoComplete="off"
                  value={passwords[g.id] ?? ''}
                  onChange={(e) => {
                    setPasswords({ ...passwords, [g.id]: e.target.value });
                  }}
                />
              )}
              <button
                type="button"
                className="cut-button"
                disabled={g.started || g.taken >= g.seats}
                onClick={() => {
                  joinGame(g.id, passwords[g.id]);
                }}
              >
                {t('lobby.join')}
              </button>
            </li>
          ))}
        </ul>
        {create && (
          <button
            type="button"
            className="cut-button primary"
            onClick={() => {
              show('host');
            }}
          >
            {t('host.title_create')}
          </button>
        )}
      </div>
      <p className="status" role="status">
        {error}
      </p>
      <button
        type="button"
        className="cut-button"
        onClick={() => {
          void quit('join');
        }}
      >
        {t('lobby.back')}
      </button>
    </div>
  );
}
