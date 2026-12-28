// The Table step (ADR 038, 8.5; 26.8).
import { useMemo, useState } from 'react';
import { inLanguage } from '../cards';
import { language, t } from '../i18n';
import { CounterRow } from './buildParts';
import { countMonsterHP, takenNotes } from './buildUtil';
import { CardPicker } from './CardPicker';
import {
  addDeckCard,
  addRoll,
  addSlotCard,
  addTableCounter,
  fitMonsterDamage,
  moveDeckCard,
  removeDeckCard,
  removeRoll,
  removeSlotCard,
  removeTableCounter,
  setMonsterDamage,
  setRoll,
  setTableCounter,
} from './draft/edit';
import {
  deckNames,
  deckOf,
  maxMonsterDamage,
  maxRoll,
  maxSlots,
  minRoll,
  monsterDamageOf,
  onTable,
  overCopies,
  slotOf,
  slots,
  tableCards,
  type DeckName,
  type Draft,
  type SlotId,
} from './draft/model';
import { tablePayloadOnly } from './draft/payload';
import type { Loaded } from './engine';
import { deckFits, fitTypes, printedHP, slotFits } from './picker';

// slotName, slotAdd, slotPicker, slotList and slotHint name a Table
// step slot list, its add button, its picker, its list and its hint
// (26.8).
function slotName(s: SlotId): string {
  switch (s) {
    case 'monsters':
      return t('site.build.table.monsters');
    case 'shop':
      return t('site.build.table.shop');
    case 'bonusSouls':
      return t('site.build.table.bonus_souls');
  }
}

function slotAdd(s: SlotId): string {
  switch (s) {
    case 'monsters':
      return t('site.build.table.monsters_add');
    case 'shop':
      return t('site.build.table.shop_add');
    case 'bonusSouls':
      return t('site.build.table.bonus_souls_add');
  }
}

function slotPicker(s: SlotId): string {
  switch (s) {
    case 'monsters':
      return t('site.build.table.monsters_picker');
    case 'shop':
      return t('site.build.table.shop_picker');
    case 'bonusSouls':
      return t('site.build.table.bonus_souls_picker');
  }
}

function slotList(s: SlotId): string {
  switch (s) {
    case 'monsters':
      return t('site.build.table.monsters_list');
    case 'shop':
      return t('site.build.table.shop_list');
    case 'bonusSouls':
      return t('site.build.table.bonus_souls_list');
  }
}

function slotHint(s: SlotId): string {
  const n = maxSlots(s);
  switch (s) {
    case 'monsters':
      return t('site.build.table.monsters_hint', { n });
    case 'shop':
      return t('site.build.table.shop_hint', { n });
    case 'bonusSouls':
      return t('site.build.table.bonus_souls_hint', { n });
  }
}

// deckName names a deck (26.8).
function deckName(d: DeckName): string {
  switch (d) {
    case 'treasure':
      return t('site.build.table.deck.treasure');
    case 'loot':
      return t('site.build.table.deck.loot');
    case 'monster':
      return t('site.build.table.deck.monster');
  }
}

const rollValues = Array.from({ length: maxRoll - minRoll + 1 }, (_, i) => minRoll + i);

// TableStep sets the cards no player controls (ADR 038, 8.5; 26.8): the
// monster and shop slots and the active bonus souls from the card
// picker, damage on monsters, counters on table cards, the top of each
// deck, top first, and the next dice rolls. A card is in one place
// only, unless its set has more copies; the count covers the seats too.
export function TableStep({ draft, change: changeDraft, loaded }: { draft: Draft; change: (next: Draft) => void; loaded: Loaded }) {
  const byRef = useMemo(() => new Map(loaded.cards.map((c) => [c.ref, c])), [loaded]);
  const copiesOf = (ref: string) => byRef.get(ref)?.copies ?? 1;
  const nameOf = (ref: string) => {
    const card = byRef.get(ref);
    return card ? inLanguage(card, language()).name : ref;
  };
  // The engine counts each monster's HP with the cards in play, as it
  // does the players' (26.13); it answers at once, so the page asks it
  // again only when the payload changes.
  const payload = JSON.stringify(tablePayloadOnly(draft));
  const counted = useMemo(() => countMonsterHP(loaded, payload), [loaded, payload]);
  // change fits the damage on each monster to its HP after the change,
  // as the Players' cards step does. Only with the engine's HP; without
  // it the draft keeps the damage.
  const change = (next: Draft) => {
    const hps = countMonsterHP(loaded, JSON.stringify(tablePayloadOnly(next))).hp;
    changeDraft(hps ? fitMonsterDamage(next, (ref) => hps.at(slotOf(next, 'monsters').indexOf(ref))) : next);
  };
  // open is the list whose picker shows: a slot list or a deck.
  const [open, setOpen] = useState<SlotId | DeckName>();
  const taken = takenNotes(draft, copiesOf);
  const onTableNow = tableCards(draft);
  const over = overCopies(draft, copiesOf).filter((ref) => onTableNow.includes(ref));
  const monsters = slotOf(draft, 'monsters');
  // hpAt is the max HP of the monster in slot at: the engine's, else
  // its printed HP.
  const hpAt = (at: number) => {
    const card = byRef.get(monsters.at(at) ?? '');
    return counted.hp?.at(at) ?? (card && printedHP(card)) ?? 1;
  };
  // targets are what counters can sit on: each monster in a slot and
  // each bonus soul once (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, setup.counters).
  const targets = [...new Set([...monsters, ...slotOf(draft, 'bonusSouls')])];
  const counters = draft.tableCounters ?? [];
  const rolls = draft.rolls ?? [];

  const toggle = (list: SlotId | DeckName) => {
    setOpen(open === list ? undefined : list);
  };

  return (
    <>
      <p className="hint">{t('site.build.table.hint')}</p>
      {over.length > 0 && <p className="note warn">{t('site.build.table.too_many', { cards: over.map(nameOf).join(', ') })}</p>}
      <section className="seat seat-cards" aria-label={t('site.build.table.slots')}>
        <h3>{t('site.build.table.slots')}</h3>
        {slots.map((s) => {
          const list = slotOf(draft, s);
          const full = list.length >= maxSlots(s);
          return (
            <div key={s} className="zone">
              <h4>{slotName(s)}</h4>
              <p className="hint">
                {slotHint(s)}
                {s === 'monsters' && ` ${counted.hp ? t('site.build.table.damage_hint') : t('site.build.table.damage_hint_printed', { reason: counted.error ?? '' })}`}
              </p>
              {list.length === 0 ? (
                <p className="hint">{t('site.build.cards.empty')}</p>
              ) : (
                <ul className="seat-items" aria-label={slotList(s)}>
                  {list.map((ref, at) => (
                    <li key={`${ref}-${String(at)}`}>
                      <span>{nameOf(ref)}</span>
                      {s === 'monsters' && monsters.indexOf(ref) === at && (
                        <label>
                          {t('site.build.cards.damage')}
                          <select
                            aria-label={t('site.build.table.damage_of', { card: nameOf(ref) })}
                            value={Math.min(monsterDamageOf(draft, ref), maxMonsterDamage(hpAt(at)))}
                            onChange={(e) => {
                              change(setMonsterDamage(draft, ref, Number(e.target.value)));
                            }}
                          >
                            {Array.from({ length: maxMonsterDamage(hpAt(at)) + 1 }, (_, k) => (
                              <option key={k} value={k}>
                                {k}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <button
                        type="button"
                        className="link-button"
                        aria-label={t('site.build.items.remove', { card: nameOf(ref) })}
                        onClick={() => {
                          change(removeSlotCard(draft, s, at));
                        }}
                      >
                        {t('site.build.items.remove_short')}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                aria-expanded={open === s}
                disabled={full && open !== s}
                onClick={() => {
                  toggle(s);
                }}
              >
                {open === s ? t('site.build.cards.done') : slotAdd(s)}
              </button>
              {open === s && !full && (
                <CardPicker
                  loaded={loaded}
                  types={fitTypes(loaded.cards, slotFits(s))}
                  fits={slotFits(s)}
                  label={slotPicker(s)}
                  taken={taken}
                  onPick={(ref) => {
                    change(addSlotCard(draft, s, ref));
                  }}
                />
              )}
              {open === s && full && <p className="hint">{t('site.build.table.full')}</p>}
            </div>
          );
        })}
        <div className="zone">
          <h4>{t('site.build.cards.counters')}</h4>
          <p className="hint">{t('site.build.table.counters_hint')}</p>
          {counters.length > 0 && (
            <ul className="counters" aria-label={t('site.build.table.counters_title')}>
              {counters.map((c, at) => (
                <CounterRow
                  // An entry is only its place in the list, so the index
                  // is its key.
                  // eslint-disable-next-line @eslint-react/no-array-index-key
                  key={at}
                  counter={c}
                  n={at + 1}
                  targets={targets.includes(c.card) ? targets : [...targets, c.card]}
                  targetName={nameOf}
                  gone={onTable(draft, c.card) ? undefined : t('site.build.table.counter_gone')}
                  set={(next) => {
                    change(setTableCounter(draft, at, next));
                  }}
                  remove={() => {
                    change(removeTableCounter(draft, at));
                  }}
                />
              ))}
            </ul>
          )}
          <button
            type="button"
            disabled={targets.length === 0}
            onClick={() => {
              const first = targets.at(0);
              if (first) {
                change(addTableCounter(draft, { card: first, count: 1 }));
              }
            }}
          >
            {t('site.build.cards.counter_add')}
          </button>
        </div>
      </section>
      <section className="seat seat-cards" aria-label={t('site.build.table.decks')}>
        <h3>{t('site.build.table.decks')}</h3>
        <p className="hint">{t('site.build.table.decks_hint')}</p>
        {deckNames.map((d) => {
          const list = deckOf(draft, d);
          return (
            <div key={d} className="zone">
              <h4>{deckName(d)}</h4>
              {list.length === 0 ? (
                <p className="hint">{t('site.build.table.deck_shuffled')}</p>
              ) : (
                <ol className="deck-top" aria-label={t('site.build.table.deck_list', { deck: deckName(d) })}>
                  {list.map((ref, at) => (
                    <li key={`${ref}-${String(at)}`}>
                      <span className="deck-row">
                        <span>{nameOf(ref)}</span>
                        <button
                          type="button"
                          className="link-button"
                          disabled={at === 0}
                          aria-label={t('site.build.table.up_label', { card: nameOf(ref) })}
                          onClick={() => {
                            change(moveDeckCard(draft, d, at, -1));
                          }}
                        >
                          {t('site.build.table.up')}
                        </button>
                        <button
                          type="button"
                          className="link-button"
                          disabled={at === list.length - 1}
                          aria-label={t('site.build.table.down_label', { card: nameOf(ref) })}
                          onClick={() => {
                            change(moveDeckCard(draft, d, at, 1));
                          }}
                        >
                          {t('site.build.table.down')}
                        </button>
                        <button
                          type="button"
                          className="link-button"
                          aria-label={t('site.build.items.remove', { card: nameOf(ref) })}
                          onClick={() => {
                            change(removeDeckCard(draft, d, at));
                          }}
                        >
                          {t('site.build.items.remove_short')}
                        </button>
                      </span>
                    </li>
                  ))}
                </ol>
              )}
              <button
                type="button"
                aria-expanded={open === d}
                onClick={() => {
                  toggle(d);
                }}
              >
                {open === d ? t('site.build.cards.done') : t('site.build.table.deck_add', { deck: deckName(d) })}
              </button>
              {open === d && (
                <CardPicker
                  loaded={loaded}
                  types={fitTypes(loaded.cards, deckFits(d))}
                  fits={deckFits(d)}
                  label={t('site.build.table.deck_picker', { deck: deckName(d) })}
                  taken={taken}
                  onPick={(ref) => {
                    change(addDeckCard(draft, d, ref));
                  }}
                />
              )}
            </div>
          );
        })}
      </section>
      <section className="seat seat-cards" aria-label={t('site.build.table.rolls')}>
        <h3>{t('site.build.table.rolls')}</h3>
        <p className="hint">{t('site.build.table.rolls_hint')}</p>
        {rolls.length > 0 && (
          <ol className="deck-top" aria-label={t('site.build.table.rolls_list')}>
            {rolls.map((r, at) => (
              // A roll is only its place in the list, so the index is
              // its key.
              // eslint-disable-next-line @eslint-react/no-array-index-key
              <li key={at}>
                <span className="deck-row">
                  <select
                    aria-label={t('site.build.table.roll', { n: at + 1 })}
                    value={r}
                    onChange={(e) => {
                      change(setRoll(draft, at, Number(e.target.value)));
                    }}
                  >
                    {rollValues.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="link-button"
                    aria-label={t('site.build.table.roll_remove', { n: at + 1 })}
                    onClick={() => {
                      change(removeRoll(draft, at));
                    }}
                  >
                    {t('site.build.items.remove_short')}
                  </button>
                </span>
              </li>
            ))}
          </ol>
        )}
        <div className="zone">
          <button
            type="button"
            onClick={() => {
              change(addRoll(draft, minRoll));
            }}
          >
            {t('site.build.table.rolls_add')}
          </button>
        </div>
      </section>
    </>
  );
}
