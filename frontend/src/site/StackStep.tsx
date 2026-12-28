// The Stack step (ADR 038, 8.6; 26.9): the items already on the stack,
// bottom first, and the seat that holds priority. Each item offers only
// what the draft has: an ability of a card its owner has in play, an
// attack roll on a monster in a slot (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, Stacked
// items and Priority).
import { useMemo, useState } from 'react';
import { abilityWords, t } from '../i18n';
import { ChoicesEditor, Suggestions } from './buildParts';
import { cardLookup, labelSuggestions, takenNotes } from './buildUtil';
import { CardPicker } from './CardPicker';
import { addStackItem, moveStackItem, removeStackItem, setStackItem } from './draft/edit';
import {
  activeSeat,
  maxRoll,
  minRoll,
  overCopies,
  seatOf,
  stackCards,
  stackKinds,
  stackOf,
  type Draft,
  type StackDraft,
  type StackKind,
} from './draft/model';
import { prioritySeats, priorityHolder, priorityVoid, stackCardsOf, stackGap, stackOwner, type StackGap } from './draft/payload';
import { abilitiesOf, type AbilityKind, type Loaded, type SiteCard } from './engine';
import { zoneTypes } from './picker';

// stackKindName and stackKindAdd name an item's kind and its add button.
function stackKindName(k: StackKind): string {
  switch (k) {
    case 'roll':
      return t('site.build.stack.kind.roll');
    case 'play':
      return t('site.build.stack.kind.play');
    case 'activate':
      return t('site.build.stack.kind.activate');
    case 'trigger':
      return t('site.build.stack.kind.trigger');
    case 'attack_roll':
      return t('site.build.stack.kind.attack_roll');
  }
}

function stackKindAdd(k: StackKind): string {
  switch (k) {
    case 'roll':
      return t('site.build.stack.add.roll');
    case 'play':
      return t('site.build.stack.add.play');
    case 'activate':
      return t('site.build.stack.add.activate');
    case 'trigger':
      return t('site.build.stack.add.trigger');
    case 'attack_roll':
      return t('site.build.stack.add.attack_roll');
  }
}

function gapNote(g: StackGap): string {
  switch (g) {
    case 'owner':
      return t('site.build.stack.gap.owner');
    case 'card':
      return t('site.build.stack.gap.card');
    case 'gone':
      return t('site.build.stack.gap.gone');
  }
}

// abilityKindOf is the kind of ability an item uses: an activation's
// activated one, a trigger's triggered one.
function abilityKindOf(k: StackKind): AbilityKind | undefined {
  switch (k) {
    case 'activate':
      return 'activated';
    case 'trigger':
      return 'triggered';
    default:
      return undefined;
  }
}

const rollValues = Array.from({ length: maxRoll - minRoll + 1 }, (_, i) => minRoll + i);

export function StackStep({ draft, change, loaded }: { draft: Draft; change: (next: Draft) => void; loaded: Loaded }) {
  const { byRef, nameOf, copiesOf } = useMemo(() => cardLookup(loaded.cards), [loaded]);
  // picking is the loot item whose card picker shows.
  const [picking, setPicking] = useState<number>();
  const count = draft.players ?? 0;
  const items = stackOf(draft);
  const taken = takenNotes(draft, copiesOf);
  const onStack = stackCards(draft);
  const over = overCopies(draft, copiesOf).filter((ref) => onStack.includes(ref));
  const seatName = (i: number) => t('site.build.cards.seat_option', { n: i + 1, character: nameOf(seatOf(draft, i).character ?? '') });
  const set = (at: number, item: StackDraft) => {
    change(setStackItem(draft, at, item));
  };
  const allowed = prioritySeats(draft);
  const byDefault = priorityHolder({ ...draft, priority: undefined });

  return (
    <>
      <p className="hint">{t('site.build.stack.hint')}</p>
      {over.length > 0 && <p className="note warn">{t('site.build.cards.too_many', { cards: over.map(nameOf).join(', ') })}</p>}
      <Suggestions id="stack-labels" labels={labelSuggestions(draft)} />
      <section className="seat seat-cards" aria-label={t('site.build.stack.title')}>
        <h3>{t('site.build.stack.title')}</h3>
        {items.length === 0 ? (
          <p className="hint">{t('site.build.stack.empty')}</p>
        ) : (
          <ol className="stack-items" aria-label={t('site.build.stack.list')}>
            {/* eslint-disable-next-line complexity -- markup: one form row, each field shown by the item's kind */}
            {items.map((item, at) => {
              const owner = stackOwner(draft, item);
              const gap = stackGap(draft, item);
              const kindName = stackKindName(item.kind);
              const abilityKind = abilityKindOf(item.kind);
              const cards = stackCardsOf(draft, item.kind, owner).filter((ref) => !abilityKind || abilitiesOf(byRef.get(ref), abilityKind).length > 0);
              const card: SiteCard | undefined = item.card ? byRef.get(item.card) : undefined;
              const abilities = abilityKind ? abilitiesOf(card, abilityKind) : [];
              const position = at === 0 ? t('site.build.stack.bottom') : at === items.length - 1 ? t('site.build.stack.top') : '';
              return (
                // An item is only its place on the stack, so the index is
                // its key.
                // eslint-disable-next-line @eslint-react/no-array-index-key
                <li key={at} className="zone stack-item" aria-label={t('site.build.stack.item', { n: at + 1, kind: kindName })}>
                  <h4>
                    {t('site.build.stack.item', { n: at + 1, kind: kindName })}
                    {position !== '' && <span className="tag">{position}</span>}
                  </h4>
                  <span className="deck-row">
                    <button
                      type="button"
                      className="link-button"
                      disabled={at === items.length - 1}
                      aria-label={t('site.build.stack.higher_label', { n: at + 1 })}
                      onClick={() => {
                        change(moveStackItem(draft, at, 1));
                      }}
                    >
                      {t('site.build.stack.higher')}
                    </button>
                    <button
                      type="button"
                      className="link-button"
                      disabled={at === 0}
                      aria-label={t('site.build.stack.lower_label', { n: at + 1 })}
                      onClick={() => {
                        change(moveStackItem(draft, at, -1));
                      }}
                    >
                      {t('site.build.stack.lower')}
                    </button>
                    <button
                      type="button"
                      className="link-button"
                      aria-label={t('site.build.stack.remove', { n: at + 1 })}
                      onClick={() => {
                        setPicking(undefined);
                        change(removeStackItem(draft, at));
                      }}
                    >
                      {t('site.build.items.remove_short')}
                    </button>
                  </span>
                  {item.kind === 'attack_roll' ? (
                    <p className="hint">{t('site.build.stack.attack_owner', { player: seatName(activeSeat(draft)) })}</p>
                  ) : (
                    <label>
                      {t('site.build.stack.owner')}
                      <select
                        value={owner}
                        onChange={(e) => {
                          set(at, { ...item, owner: Number(e.target.value) });
                        }}
                      >
                        {Array.from({ length: Math.max(count, owner + 1) }, (_, i) => (
                          <option key={i} value={i}>
                            {seatName(i)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {(item.kind === 'roll' || item.kind === 'attack_roll') && (
                    <label>
                      {t('site.build.stack.roll')}
                      <select
                        value={item.roll ?? minRoll}
                        onChange={(e) => {
                          set(at, { ...item, roll: Number(e.target.value) });
                        }}
                      >
                        {rollValues.map((v) => (
                          <option key={v} value={v}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {item.kind === 'play' && (
                    <div className="seat-character">
                      <span>{item.card ? nameOf(item.card) : t('site.build.stack.no_card')}</span>
                      <button
                        type="button"
                        aria-expanded={picking === at}
                        onClick={() => {
                          setPicking(picking === at ? undefined : at);
                        }}
                      >
                        {picking === at ? t('site.build.cards.done') : item.card ? t('site.build.stack.change_loot') : t('site.build.stack.pick_loot')}
                      </button>
                    </div>
                  )}
                  {item.kind === 'play' && picking === at && (
                    <CardPicker
                      loaded={loaded}
                      types={zoneTypes(loaded.cards, 'hand')}
                      label={t('site.build.stack.loot_picker', { n: at + 1 })}
                      picked={item.card}
                      taken={taken}
                      onPick={(ref) => {
                        set(at, { ...item, card: ref });
                        setPicking(undefined);
                      }}
                    />
                  )}
                  {item.kind !== 'roll' && item.kind !== 'play' && (
                    <label>
                      {item.kind === 'attack_roll' ? t('site.build.stack.monster') : t('site.build.stack.card')}
                      <select
                        value={item.card ?? ''}
                        onChange={(e) => {
                          const ref = e.target.value;
                          const next: StackDraft = { ...item, card: ref === '' ? undefined : ref };
                          delete next.ability;
                          const first = abilityKind ? abilitiesOf(byRef.get(ref), abilityKind).at(0)?.index : undefined;
                          if (first) {
                            next.ability = first;
                          }
                          if (next.card === undefined) {
                            delete next.card;
                          }
                          set(at, next);
                        }}
                      >
                        <option value="">{t('site.build.stack.pick_card')}</option>
                        {[...cards, ...(item.card && !cards.includes(item.card) ? [item.card] : [])].map((ref) => (
                          <option key={ref} value={ref}>
                            {nameOf(ref)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {item.kind !== 'roll' && item.kind !== 'play' && cards.length === 0 && (
                    <p className="hint">{item.kind === 'attack_roll' ? t('site.build.stack.no_monsters') : t('site.build.stack.no_abilities')}</p>
                  )}
                  {abilities.length > 0 && (
                    <label>
                      {t('site.build.stack.ability')}
                      <select
                        value={item.ability ?? 0}
                        onChange={(e) => {
                          set(at, { ...item, ability: Number(e.target.value) });
                        }}
                      >
                        {abilities.map((a) => (
                          <option key={a.index} value={a.index}>
                            {abilityWords(a.text, item.card)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {(item.kind === 'play' || item.kind === 'activate') && (
                    <ChoicesEditor
                      label={t('site.build.stack.choices', { n: at + 1 })}
                      choices={item.choices ?? []}
                      suggest="stack-labels"
                      set={(choices) => {
                        const next: StackDraft = { ...item, choices };
                        if (choices.length === 0) {
                          delete next.choices;
                        }
                        set(at, next);
                      }}
                    />
                  )}
                  {gap && <p className="note warn">{gapNote(gap)}</p>}
                </li>
              );
            })}
          </ol>
        )}
        <div className="buttons">
          {stackKinds.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                const next = addStackItem(draft, k);
                change(next);
                if (k === 'play') {
                  setPicking(stackOf(next).length - 1);
                }
              }}
            >
              {stackKindAdd(k)}
            </button>
          ))}
        </div>
      </section>
      <fieldset className="choice">
        <legend>{t('site.build.stack.priority.question')}</legend>
        {priorityVoid(draft) && <p className="note warn">{t('site.build.stack.priority.void', { n: (draft.priority ?? 0) + 1 })}</p>}
        <label>
          <input
            type="radio"
            name="priority"
            checked={draft.priority === undefined}
            onChange={() => {
              const next = { ...draft };
              delete next.priority;
              change(next);
            }}
          />
          {t('site.build.stack.priority.default', { player: seatName(byDefault) })}
        </label>
        {Array.from({ length: count }, (_, i) => (
          <label key={i}>
            <input
              type="radio"
              name="priority"
              checked={draft.priority === i}
              disabled={!allowed.includes(i)}
              onChange={() => {
                change({ ...draft, priority: i });
              }}
            />
            {seatName(i)}
          </label>
        ))}
        <p className="hint">{allowed.length < count ? t('site.build.stack.priority.only_active') : t('site.build.stack.priority.hint')}</p>
      </fieldset>
    </>
  );
}
