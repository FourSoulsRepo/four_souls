import { BotIcon } from '../components/BotIcon';
import { t } from '../i18n';
import { botLevelName, botLevels, isAway, optionsText, seatName, swapWith, teamGroups } from '../lobby';
import { defaultPort, type Seat, type Table } from '../protocol';
import { useApp } from '../store';
import './screens.css';

// The table before the game: seats, ready, bots, and how friends join.
export function TableScreen() {
  const table = useApp((s) => s.lobby.table);
  const welcome = useApp((s) => s.lobby.welcome);
  const hosting = useApp((s) => s.hosting);
  const error = useApp((s) => s.error);
  const setReady = useApp((s) => s.setReady);
  const leaveTable = useApp((s) => s.leaveTable);
  if (!table) {
    return null;
  }
  const seats = table.seats ?? [];
  const ready = seats[table.you]?.ready ?? false;
  const port = hosting && hosting.port !== defaultPort ? `:${String(hosting.port)}` : '';
  const levels = botLevels(table, welcome);
  // A 2 vs 2 table shows its seats in Team A and Team B (ADR 040).
  const groups = teamGroups(table);
  const row = (s: Seat) => <SeatRow key={s.seat} table={table} seat={s} levels={levels} />;
  // A team table is wider: a Team B seat has one more button.
  const panel = groups ? 'panel team-table' : 'panel';

  return (
    <div className="screen">
      <h1>{table.loaded ? t('lobby.seats.saved_title') : t('lobby.seats.title')}</h1>
      {hosting && (
        <div className={panel}>
          {hosting.addresses.length > 0 ? (
            <>
              <span className="muted">{t('lobby.seats.join_at')}</span>
              <ul className="list selectable" aria-label={t('lobby.seats.addresses')}>
                {hosting.addresses.map((a) => (
                  <li key={a}>{a + port}</li>
                ))}
              </ul>
            </>
          ) : (
            // No network: the game still runs on this computer (19.248).
            <span className="muted">{t('lobby.seats.no_address')}</span>
          )}
        </div>
      )}
      <div className={panel}>
        <ul className="list seats" aria-label={t('lobby.seats.seats')}>
          {groups
            ? groups.map((g) => {
                const name = g.team === 0 ? t('lobby.teams.a') : t('lobby.teams.b');
                return (
                  <li key={g.team} className="team">
                    <span className="team-name" aria-hidden="true">
                      {name}
                    </span>
                    <ul className="list" aria-label={name}>
                      {g.seats.map(row)}
                    </ul>
                  </li>
                );
              })
            : seats.map(row)}
        </ul>
        <span className="muted">{optionsText(table.options)}</span>
        <span className="muted">
          {table.loaded
            ? t('lobby.seats.saved_hint')
            : t('lobby.seats.hint')}
        </span>
      </div>
      <p className="status" role="status">
        {error}
      </p>
      <div className="row">
        <button
          type="button"
          className={`cut-button${ready ? '' : ' primary'}`}
          onClick={() => {
            setReady(!ready);
          }}
        >
          {ready ? t('lobby.seats.not_ready') : t('lobby.seats.ready')}
        </button>
        <button
          type="button"
          className="cut-button"
          onClick={() => {
            void leaveTable();
          }}
        >
          {t('lobby.seats.leave')}
        </button>
      </div>
    </div>
  );
}

// SeatRow is one seat: who sits there, and the host's buttons for it.
function SeatRow({ table, seat: s, levels }: { table: Table; seat: Seat; levels: string[] }) {
  const swapSeats = useApp((st) => st.swapSeats);
  const other = swapWith(table, s.seat);
  const partner = (table.seats ?? []).find((x) => x.seat === other);
  const name = (x: Seat) => (x.bot ? t('bot.number', { n: x.bot_n ?? 0 }) : x.name || t('lobby.teams.free_seat'));
  return (
    <li data-seat={s.seat}>
      {s.bot ? (
        <BotSeat seat={s} levels={levels} />
      ) : (
        <span>
          {s.name || <span className="muted">{t('lobby.seats.waiting')}</span>}
          {s.seat === table.you && <span className="muted"> {t('lobby.seats.you')}</span>}
          {isAway(s) && <span className="muted"> · {table.loaded ? t('lobby.seats.not_back') : t('lobby.seats.away')}</span>}
          {table.loaded && s.connected && s.seat !== table.you && <span className="muted"> · {t('lobby.seats.back')}</span>}
        </span>
      )}
      {other !== null && partner && (
        // The host picks the teammate: a Team B seat trades places with
        // seat 1 (ADR 040, item 2.3).
        <button
          type="button"
          className="cut-button seat-swap"
          aria-label={t('lobby.teams.move_label', { name: name(s) })}
          title={t('lobby.teams.move_title', { name: name(s), other: name(partner) })}
          onClick={() => {
            swapSeats(other, s.seat);
          }}
        >
          {t('lobby.teams.move')}
        </button>
      )}
      {!s.name && levels.length > 0 ? <AddBot seat={s.seat} levels={levels} /> : <span className="seat-state">{s.ready ? t('lobby.seats.is_ready') : ''}</span>}
    </li>
  );
}

// AddBot is a free seat's buttons for the host: one per bot level the
// server allows (ADR 033, Decision 10.10).
function AddBot({ seat, levels }: { seat: number; levels: string[] }) {
  const seatBot = useApp((s) => s.seatBot);
  return (
    <span className="seat-bot" role="group" aria-label={t('lobby.bots.add')}>
      <span className="muted">{t('lobby.bots.add')}</span>
      {levels.map((level) => (
        <button
          key={level}
          type="button"
          className="cut-button"
          aria-label={t('lobby.bots.add_level', { level: botLevelName(level) })}
          onClick={() => {
            seatBot(seat, level);
          }}
        >
          {botLevelName(level)}
        </button>
      ))}
    </span>
  );
}

// BotSeat is a bot's seat: the robot, its name and level. The host also
// changes its level or takes it away; levels is empty for the others.
function BotSeat({ seat, levels }: { seat: Seat; levels: string[] }) {
  const seatBot = useApp((s) => s.seatBot);
  const level = seat.bot ?? '';
  if (levels.length === 0) {
    return (
      <span>
        <BotIcon level={level} />
        {seatName(seat)}
      </span>
    );
  }
  const name = t('bot.number', { n: seat.bot_n ?? 0 });
  // A level the server no longer offers still shows as the bot's own.
  const options = levels.includes(level) ? levels : [...levels, level];
  return (
    <span className="seat-bot">
      <span>
        <BotIcon level={level} />
        {name}
      </span>
      <select
        aria-label={t('lobby.bots.level', { name })}
        value={level}
        onChange={(e) => {
          seatBot(seat.seat, e.target.value);
        }}
      >
        {options.map((l) => (
          <option key={l} value={l}>
            {botLevelName(l)}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="cut-button forget"
        aria-label={t('lobby.bots.remove', { name })}
        title={t('lobby.bots.remove', { name })}
        onClick={() => {
          seatBot(seat.seat, '');
        }}
      >
        ×
      </button>
    </span>
  );
}
