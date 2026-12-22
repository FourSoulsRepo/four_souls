// The step-by-step stack (26.10, ADR 039): a situation's stack resolved
// one move at a time. The link holds the payload and the moves; the
// engine replays them on each change (fourSouls.stack), so the page
// never decides a rule. Each move is a history entry: the browser's
// back button and the page's Back both drop the last move.
import { useEffect, useMemo, useState } from 'react';
import example from '../../../internal/website/testdata/stacked-bomb-and-lucky-foot.json?raw';
import { abilityWords, say, t } from '../i18n';
import { Suggestions } from './buildParts';
import { cardLookup } from './buildUtil';
import type { ActionKind } from './draft';
import { abilitiesOf, stackOf, type Loaded, type StackAnswer, type StackEvent, type StackItem, type StackMoveResult, type StackState } from './engine';
import { thumbnailURL } from './images';
import { MoveEditor, type MovePatch } from './MoveEditor';
import { rulesHash, stackHash } from './route';
import { decodeStackData, encodeStackData, fromStart, hasSeed, newSeed, stackDataOf, withMove, withoutLast, withSeed, type Move, type StackData } from './stackLink';

// responseKinds are the responses a priority holder adds (ADR 039, 2.7).
const responseKinds: readonly ActionKind[] = ['play', 'activate'];

interface Props {
  lang: string;
  // data is the link's <data>; '' for none.
  data: string;
  loaded: Loaded | undefined;
}

// Decoded is the link's data once read: for the route's data, the
// stack data (with a seed added), or that the link is broken.
type Decoded = { for: string; stack: StackData } | { for: string; bad: true };

export function StackView({ lang, data, loaded }: Props) {
  const [decoded, setDecoded] = useState<Decoded>();
  const [moveError, setMoveError] = useState('');

  useEffect(() => {
    if (data === '') {
      return;
    }
    let live = true;
    decodeStackData(data).then(
      (d) => {
        if (!live) {
          return;
        }
        // Without a seed each run would deal other decks and dice; the
        // page adds one and the link keeps it (ADR 039, 1.4).
        const seeded = withSeed(d, newSeed());
        setDecoded({ for: data, stack: seeded });
        if (!hasSeed(d)) {
          void encodeStackData(seeded).then((next) => {
            if (live) {
              window.history.replaceState(null, '', stackHash(lang, next));
            }
          });
        }
      },
      () => {
        if (live) {
          setDecoded({ for: data, bad: true });
        }
      },
    );
    return () => {
      live = false;
    };
  }, [data, lang]);

  const current = decoded?.for === data ? decoded : undefined;
  const stack = current && 'stack' in current ? current.stack : undefined;
  const result = useMemo(() => (loaded && stack ? stackOf(loaded.engine, JSON.stringify(stack)) : undefined), [loaded, stack]);

  // go opens stack data as a new history entry.
  const go = (next: StackData) => {
    setMoveError('');
    void encodeStackData(next).then((d) => {
      window.location.hash = stackHash(lang, d);
    });
  };
  // move adds a move, unless the engine can't make it: then the page
  // says why and the link stays as it is.
  const move = (m: Move) => {
    if (!loaded || !stack) {
      return;
    }
    const next = withMove(stack, m);
    const tried = stackOf(loaded.engine, JSON.stringify(next));
    if ('error' in tried) {
      setMoveError(tried.error);
      return;
    }
    go(next);
  };

  if (data === '') {
    return (
      <div className="stack-view">
        <p className="intro">{t('site.stack.intro')}</p>
        <p className="hint">{t('site.stack.empty')}</p>
        <div className="buttons">
          <button
            type="button"
            className="primary"
            onClick={() => {
              go(stackDataOf(example));
            }}
          >
            {t('site.stack.example')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="stack-view">
      <p className="intro">{t('site.stack.intro')}</p>
      {current && 'bad' in current && <p className="note warn">{t('site.stack.bad_link')}</p>}
      {stack && !result && <p className="note">{t('site.stack.waiting')}</p>}
      {stack && result && 'error' in result && (
        <section className="answer error" aria-live="polite">
          <h2>{t('site.stack.error')}</h2>
          <p>
            <code>{result.error}</code>
          </p>
          <History stack={stack} go={go} />
        </section>
      )}
      {stack && loaded && result && 'answer' in result && (
        <Table lang={lang} stack={stack} answer={result.answer} loaded={loaded} move={move} go={go} moveError={moveError} />
      )}
    </div>
  );
}

// History is Back and Start over.
function History({ stack, go }: { stack: StackData; go: (next: StackData) => void }) {
  const none = stack.moves.length === 0;
  return (
    <div className="buttons">
      <button
        type="button"
        disabled={none}
        onClick={() => {
          go(withoutLast(stack));
        }}
      >
        {t('site.stack.back')}
      </button>
      <button
        type="button"
        disabled={none}
        onClick={() => {
          go(fromStart(stack));
        }}
      >
        {t('site.stack.start_over')}
      </button>
    </div>
  );
}

interface TableProps {
  lang: string;
  stack: StackData;
  answer: StackAnswer;
  loaded: Loaded;
  move: (m: Move) => void;
  go: (next: StackData) => void;
  moveError: string;
}

function Table({ lang, stack, answer, loaded, move, go, moveError }: TableProps) {
  const { byRef, nameOf } = useMemo(() => cardLookup(loaded.cards), [loaded]);
  const state = answer.state;
  const playerName = (p: number) => t('site.stack.player', { n: p + 1, character: nameOf(state.players.at(p)?.character ?? '') });
  const names = { player: playerName, card: nameOf };
  const thumb = (ref: string | undefined) => {
    const card = ref ? byRef.get(ref) : undefined;
    return card ? thumbnailURL(loaded.engine, card.image) : null;
  };
  const title = typeof stack.payload.title === 'string' ? stack.payload.title : '';
  const holder = state.priority;

  return (
    <>
      {title !== '' && <p className="situation">{title}</p>}
      <p className="turn-line">{t('site.stack.turn', { player: playerName(state.active), phase: phaseName(state.phase) })}</p>
      <section className="stack-now" aria-label={t('site.stack.title')}>
        <h2>{t('site.stack.title')}</h2>
        {state.stack.length === 0 ? (
          <p className="hint">{t('site.stack.none')}</p>
        ) : (
          <ol className="stack-list">
            {state.stack.map((it, i) => (
              // Items have no id here; their place, top first, is the key.
              // eslint-disable-next-line @eslint-react/no-array-index-key
              <li key={i} className={i === 0 ? 'top' : undefined}>
                <Item item={it} names={names} url={thumb(it.card)} />
              </li>
            ))}
          </ol>
        )}
      </section>
      <section className="stack-act" aria-label={t('site.stack.act')}>
        <Waiting state={state} names={names} />
        <div className="buttons">
          <button
            type="button"
            className="primary"
            disabled={holder === undefined || state.stack.length === 0}
            onClick={() => {
              move({ kind: 'resolve' });
            }}
          >
            {t('site.stack.resolve')}
          </button>
          <button
            type="button"
            disabled={holder === undefined}
            onClick={() => {
              move({ kind: 'pass' });
            }}
          >
            {t('site.stack.pass')}
          </button>
          {state.throw !== undefined && (
            <button
              type="button"
              className="primary"
              onClick={() => {
                move({ kind: 'throw' });
              }}
            >
              {t('site.stack.throw')}
            </button>
          )}
          {state.question?.options.map((o) => (
            <button
              key={o.label}
              type="button"
              className="option"
              onClick={() => {
                move({ kind: 'choose', choices: [o.label] });
              }}
            >
              {say(o.say, names) || o.label}
            </button>
          ))}
        </div>
        {holder !== undefined && state.stack.length === 0 && <p className="hint">{t('site.stack.resolve_off')}</p>}
        {moveError !== '' && (
          <p className="note warn" role="alert">
            {t('site.stack.move_error', { error: moveError })}
          </p>
        )}
        <History stack={stack} go={go} />
      </section>
      {holder !== undefined && <Response key={stack.moves.length} state={state} holder={holder} loaded={loaded} playerName={playerName} move={move} />}
      <Moves lang={lang} stack={stack} answer={answer} names={names} thumb={thumb} />
      <Players state={state} names={names} />
    </>
  );
}

function phaseName(phase: string): string {
  switch (phase) {
    case 'start':
      return t('site.stack.phase.start');
    case 'loot':
      return t('site.stack.phase.loot');
    case 'action':
      return t('site.stack.phase.action');
    default:
      return t('site.stack.phase.end');
  }
}

function kindName(kind: string): string {
  switch (kind) {
    case 'loot':
      return t('site.stack.kind.loot');
    case 'ability':
      return t('site.stack.kind.ability');
    case 'trigger':
      return t('site.stack.kind.trigger');
    case 'roll':
      return t('site.stack.kind.roll');
    case 'attack_roll':
      return t('site.stack.kind.attack_roll');
    case 'damage':
      return t('site.stack.kind.damage');
    case 'death':
      return t('site.stack.kind.death');
    case 'death_penalty':
      return t('site.stack.kind.death_penalty');
    default:
      return t('site.stack.kind.death_step');
  }
}

interface Names {
  player: (p: number) => string;
  card: (ref: string) => string;
}

// Item is one stack item: kind, card, owner; a roll's value; the words
// of its ability; what it aims at.
function Item({ item, names, url }: { item: StackItem; names: Names; url: string | null }) {
  const aims = (item.aims ?? []).map((a) => {
    if (a.player !== undefined) {
      return names.player(a.player);
    }
    if (a.item) {
      return a.card ? `${kindName(a.item)}: ${names.card(a.card)}` : kindName(a.item);
    }
    return names.card(a.card ?? '');
  });
  return (
    <div className="stack-entry">
      <p>
        <strong>{item.card ? names.card(item.card) : kindName(item.kind)}</strong>
        {item.card ? ` · ${kindName(item.kind)}` : ''}
        {item.roll ? ` · ${t('site.stack.rolled', { n: item.roll })}` : ''}
        {` · ${names.player(item.owner)}`}
      </p>
      {item.text && <p className="hint">{abilityWords(item.text, item.card)}</p>}
      {aims.length > 0 && <p className="hint">{t('site.stack.aims', { targets: aims.join(', ') })}</p>}
      {url && <img className="event-thumb" src={url} alt="" />}
    </div>
  );
}

// Waiting says what the game waits for: a priority action, an answer,
// a throw, or nothing once the game is over.
function Waiting({ state, names }: { state: StackState; names: Names }) {
  if (state.over) {
    return <p className="waiting">{t('site.stack.over')}</p>;
  }
  if (state.priority !== undefined) {
    return <p className="waiting">{t('site.stack.priority', { player: names.player(state.priority) })}</p>;
  }
  if (state.throw !== undefined) {
    return <p className="waiting">{t('site.stack.throw_waits', { player: names.player(state.throw) })}</p>;
  }
  if (state.question) {
    const text = say(state.question.text, names);
    return (
      <p className="waiting">
        {t('site.stack.question', { player: names.player(state.question.player) })}
        {text !== '' && ` ${text}`}
      </p>
    );
  }
  return null;
}

interface ResponseProps {
  state: StackState;
  holder: number;
  loaded: Loaded;
  playerName: (p: number) => string;
  move: (m: Move) => void;
}

// Response adds a loot card or an ability of the priority holder: the
// Goal step's move editor (ADR 039, 6.3).
function Response({ state, holder, loaded, playerName, move }: ResponseProps) {
  const { byRef, nameOf } = useMemo(() => cardLookup(loaded.cards), [loaded]);
  const [m, setM] = useState<MovePatch>({ kind: 'play' });
  const seat = state.players.at(holder);
  const inPlay = seat ? [seat.character, ...(seat.items ?? []), ...(seat.souls ?? [])] : [];
  const cards =
    m.kind === 'activate' ? [...new Set(inPlay)].filter((ref) => abilitiesOf(byRef.get(ref), 'activated').length > 0) : [...new Set(seat?.hand ?? [])];
  const ready = (m.kind === 'play' || m.kind === 'activate') && m.card !== undefined;
  return (
    <section className="seat seat-cards stack-response" aria-label={t('site.stack.response')}>
      <h3>{t('site.stack.response')}</h3>
      <p className="hint">{t('site.stack.response_hint', { player: playerName(holder) })}</p>
      <Suggestions id="stack-labels" labels={labelsOf(state)} />
      <MoveEditor
        kinds={responseKinds}
        kind={m.kind}
        card={m.card}
        ability={m.ability}
        choices={m.choices ?? []}
        cards={cards}
        noCards={m.kind === 'play' ? t('site.stack.no_hand') : t('site.stack.no_abilities')}
        byRef={byRef}
        nameOf={nameOf}
        name="response-kind"
        suggest="stack-labels"
        change={(patch) => {
          setM({ ...m, ...patch });
        }}
      />
      <div className="buttons">
        <button
          type="button"
          disabled={!ready}
          onClick={() => {
            if (m.kind === 'play' || m.kind === 'activate') {
              const next: Move = { kind: m.kind };
              if (m.card) {
                next.card = m.card;
              }
              if (m.ability) {
                next.ability = m.ability;
              }
              if (m.choices?.length) {
                next.choices = m.choices.filter((c) => c !== '');
              }
              move(next);
            }
          }}
        >
          {t('site.stack.add')}
        </button>
      </div>
    </section>
  );
}

// labelsOf are option labels a response's choices often take: each
// player, each card in play or in a hand, each roll on the stack. They
// only help typing; the page never predicts a prompt.
function labelsOf(state: StackState): string[] {
  const players = state.players.map((p, i) => `player ${String(i + 1)} (${p.character})`);
  const rolls = state.stack.flatMap((it) => (it.roll ? [`ask.roll_of ${String(it.roll)}`] : []));
  const cards = state.players.flatMap((p) => [p.character, ...(p.items ?? []), ...(p.souls ?? []), ...(p.hand ?? [])]);
  return [...new Set([...players, ...rolls, ...cards, ...state.stack.flatMap((it) => (it.card ? [it.card] : []))])];
}

function moveName(m: Move, names: Names): string {
  switch (m.kind) {
    case 'resolve':
      return t('site.stack.move.resolve');
    case 'pass':
      return t('site.stack.move.pass');
    case 'throw':
      return t('site.stack.move.throw');
    case 'choose':
      return t('site.stack.move.choose', { choices: (m.choices ?? []).join(', ') });
    case 'play':
      return t('site.stack.move.play', { card: names.card(m.card ?? '') });
    case 'activate':
      return t('site.stack.move.activate', { card: names.card(m.card ?? '') });
  }
}

interface MovesProps {
  lang: string;
  stack: StackData;
  answer: StackAnswer;
  names: Names;
  thumb: (ref: string | undefined) => string | null;
}

// Moves lists each move with what happened and why: a refusal's rule,
// and each event with the rule of its kind.
function Moves({ lang, stack, answer, names, thumb }: MovesProps) {
  return (
    <section className="stack-moves" aria-label={t('site.stack.moves')}>
      <h2>{t('site.stack.moves')}</h2>
      {stack.moves.length === 0 ? (
        <p className="hint">{t('site.stack.no_moves')}</p>
      ) : (
        <ol>
          {stack.moves.map((m, i) => {
            const r: StackMoveResult = answer.moves.at(i) ?? { allowed: false };
            return (
              // Moves never reorder: their place is their key.
              // eslint-disable-next-line @eslint-react/no-array-index-key
              <li key={i} className={r.allowed ? 'move ok' : 'move no'}>
                <p>
                  <strong>{moveName(m, names)}</strong>
                  {!r.allowed && ` · ${t('site.stack.refused')}`}
                </p>
                {!r.allowed && (
                  <p className="reason">
                    {say(r.say, names) || r.reason}
                    {r.rule && (
                      <>
                        {' '}
                        <a className="rule-ref" href={rulesHash(lang, r.rule)}>
                          {r.rule}
                        </a>
                      </>
                    )}
                  </p>
                )}
                {(r.events ?? []).length > 0 && (
                  <ol className="move-events">
                    {(r.events ?? []).map((e, j) => (
                      // Events never reorder: their place is their key.
                      // eslint-disable-next-line @eslint-react/no-array-index-key
                      <li key={j}>
                        <EventLine lang={lang} e={e} names={names} url={thumb(e.card)} />
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

// EventLine is one event, as the check view shows it, with the rule of
// its kind as a link (ADR 039, 5).
function EventLine({ lang, e, names, url }: { lang: string; e: StackEvent; names: Names; url: string | null }) {
  return (
    <>
      {e.player >= 0 ? `${names.player(e.player)} · ` : ''}
      <code>{e.kind}</code>
      {e.item ? ` · ${kindName(e.item)}` : ''}
      {e.label?.key ? ` · ${say(e.label, names)}` : ''}
      {e.card ? ` · ${names.card(e.card)}` : ''}
      {e.amount ? ` · ${String(e.amount)}` : ''}
      {e.rule && (
        <>
          {' · '}
          <a className="rule-ref" href={rulesHash(lang, e.rule)}>
            {e.rule}
          </a>
        </>
      )}
      {url && <img className="event-thumb" src={url} alt="" />}
    </>
  );
}

// Players is each seat's cents, HP, damage, items and hand size.
function Players({ state, names }: { state: StackState; names: Names }) {
  return (
    <section className="stack-players" aria-label={t('site.stack.players')}>
      <h2>{t('site.stack.players')}</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>{t('site.stack.col.player')}</th>
              <th>{t('site.stack.col.cents')}</th>
              <th>{t('site.stack.col.hp')}</th>
              <th>{t('site.stack.col.damage')}</th>
              <th>{t('site.stack.col.items')}</th>
              <th>{t('site.stack.col.hand')}</th>
            </tr>
          </thead>
          <tbody>
            {state.players.map((p, i) => (
              // Seats never reorder: their place is their key.
              // eslint-disable-next-line @eslint-react/no-array-index-key
              <tr key={i}>
                <td>
                  {names.player(i)}
                  {p.dead ? ` · ${t('site.stack.dead')}` : ''}
                </td>
                <td>{p.cents}</td>
                <td>{p.hp}</td>
                <td>{p.damage}</td>
                <td>{[...(p.items ?? []), ...(p.souls ?? [])].map(names.card).join(', ')}</td>
                <td>{(p.hand ?? []).length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
