// Parts the constructor's steps share (ADR 038): a seat's item list,
// a counter entry, and a list of option labels.
import { t } from '../src/i18n';
import { whole } from './buildUtil';
import { maxAmount, type CounterDraft } from './draft/model';

interface SeatItemsProps {
  seat: number;
  items: string[];
  eternal: string[];
  nameOf: (ref: string) => string;
  // remove takes out the item at a place in the list.
  remove: (at: number) => void;
}

// SeatItems lists a seat's items, eternal ones marked, each with a
// button that removes it. Two copies of an item are two rows (FR-107).
export function SeatItems({ seat, items, eternal, nameOf, remove }: SeatItemsProps) {
  if (items.length === 0) {
    return null;
  }
  return (
    <ul className="seat-items" aria-label={t('site.build.items.title', { n: seat + 1 })}>
      {items.map((ref, at) => (
        <li key={`${ref}-${String(at)}`}>
          <span>{nameOf(ref)}</span>
          {eternal.includes(ref) && <span className="tag">{t('site.build.items.eternal')}</span>}
          <button
            type="button"
            className="link-button"
            aria-label={t('site.build.items.remove', { card: nameOf(ref) })}
            onClick={() => {
              remove(at);
            }}
          >
            {t('site.build.items.remove_short')}
          </button>
        </li>
      ))}
    </ul>
  );
}

interface CounterRowProps {
  counter: CounterDraft;
  // n is the entry's number, from 1, for screen readers.
  n: number;
  targets: string[];
  targetName: (card: string) => string;
  // gone says that the card is no longer there, so the payload leaves
  // the entry out; undefined while it is.
  gone?: string;
  set: (c: CounterDraft) => void;
  remove: () => void;
}

// CounterRow is one counter entry: on which card, its name and count.
export function CounterRow({ counter, n, targets, targetName, gone, set, remove }: CounterRowProps) {
  return (
    <li aria-label={t('site.build.cards.counter_entry', { n })}>
      <label>
        {t('site.build.cards.counter_card')}
        <select
          value={counter.card}
          onChange={(e) => {
            set({ ...counter, card: e.target.value });
          }}
        >
          {targets.map((card) => (
            <option key={card} value={card}>
              {targetName(card)}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t('site.build.cards.counter_name')}
        <input
          type="text"
          value={counter.name ?? ''}
          onChange={(e) => {
            const next: CounterDraft = { card: counter.card, count: counter.count };
            if (e.target.value !== '') {
              next.name = e.target.value;
            }
            set(next);
          }}
        />
      </label>
      <label>
        {t('site.build.cards.counter_count')}
        <input
          type="number"
          min={1}
          max={maxAmount}
          value={counter.count}
          onChange={(e) => {
            set({ ...counter, count: whole(e.target.value, 1, maxAmount) ?? 1 });
          }}
        />
      </label>
      <button type="button" className="link-button" onClick={remove}>
        {t('site.build.items.remove_short')}
      </button>
      {gone && <span className="note warn">{gone}</span>}
    </li>
  );
}

interface ChoicesProps {
  // label names the list, for screen readers.
  label: string;
  choices: readonly string[];
  // suggest is the id of a datalist of common labels.
  suggest: string;
  set: (choices: string[]) => void;
}

// ChoicesEditor edits a list of option labels, in the order the prompts
// ask them (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, action.choices). It never guesses
// the prompts; a datalist offers the labels of the draft's players and
// cards.
export function ChoicesEditor({ label, choices, suggest, set }: ChoicesProps) {
  return (
    <div className="zone">
      <h4>{t('site.build.choices.title')}</h4>
      <p className="hint">{t('site.build.choices.hint')}</p>
      {choices.length > 0 && (
        <ol className="counters" aria-label={label}>
          {choices.map((c, at) => (
            // A choice is only its place in the list, so the index is
            // its key.
            // eslint-disable-next-line @eslint-react/no-array-index-key
            <li key={at}>
              <label>
                {t('site.build.choices.choice', { n: at + 1 })}
                <input
                  type="text"
                  list={suggest}
                  value={c}
                  onChange={(e) => {
                    set(choices.map((x, j) => (j === at ? e.target.value : x)));
                  }}
                />
              </label>
              <button
                type="button"
                className="link-button"
                aria-label={t('site.build.choices.remove', { n: at + 1 })}
                onClick={() => {
                  set(choices.filter((_, j) => j !== at));
                }}
              >
                {t('site.build.items.remove_short')}
              </button>
            </li>
          ))}
        </ol>
      )}
      <button
        type="button"
        onClick={() => {
          set([...choices, '']);
        }}
      >
        {t('site.build.choices.add')}
      </button>
    </div>
  );
}

// Suggestions is the datalist ChoicesEditor names.
export function Suggestions({ id, labels }: { id: string; labels: readonly string[] }) {
  return (
    <datalist id={id}>
      {labels.map((l) => (
        <option key={l} value={l} />
      ))}
    </datalist>
  );
}
