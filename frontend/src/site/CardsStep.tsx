// The Players' cards step (ADR 038, 8.4; 26.7, 26.13).
import { useMemo, useState } from 'react';
import { inLanguage } from '../cards';
import { language, t } from '../i18n';
import { CounterRow } from './buildParts';
import { countHP, takenNotes, whole } from './buildUtil';
import { CardPicker } from './CardPicker';
import { addCard, addCounter, fitDamage, removeCard, removeCounter, setCents, setCounter, setDamage, setDead, setDeactivated } from './draft/edit';
import {
  characterCard,
  maxAmount,
  maxDamage,
  onSeat,
  overCopies,
  playerCard,
  seatCards,
  seatOf,
  zoneOf,
  zones,
  type Draft,
  type Zone,
} from './draft/model';
import { tablePayloadOnly } from './draft/payload';
import { damageOver } from './draft/steps';
import type { Loaded, SiteCard } from './engine';
import { thumbnailURL } from './images';
import { printedHP, zoneTypes } from './picker';

// zoneName, zoneAdd, zonePicker and zoneList name a seat's zone, its
// add button, its picker and its list (26.7).
function zoneName(z: Zone): string {
  switch (z) {
    case 'items':
      return t('site.build.cards.items');
    case 'hand':
      return t('site.build.cards.hand');
    case 'souls':
      return t('site.build.cards.souls');
  }
}

function zoneAdd(z: Zone): string {
  switch (z) {
    case 'items':
      return t('site.build.cards.items_add');
    case 'hand':
      return t('site.build.cards.hand_add');
    case 'souls':
      return t('site.build.cards.souls_add');
  }
}

function zonePicker(z: Zone, n: number): string {
  switch (z) {
    case 'items':
      return t('site.build.cards.items_picker', { n });
    case 'hand':
      return t('site.build.cards.hand_picker', { n });
    case 'souls':
      return t('site.build.cards.souls_picker', { n });
  }
}

function zoneList(z: Zone, n: number): string {
  switch (z) {
    case 'items':
      return t('site.build.items.title', { n });
    case 'hand':
      return t('site.build.cards.hand_title', { n });
    case 'souls':
      return t('site.build.cards.souls_title', { n });
  }
}

// CardsStep sets what each player has (ADR 038, 8.4; 26.7): items,
// hand and souls from the card picker, cents, damage, dead, deactivated
// cards and counters. One seat shows at a time, picked above it. A card
// is in one place only, unless its set has more copies.
export function CardsStep({ draft, change: changeDraft, loaded }: { draft: Draft; change: (next: Draft) => void; loaded: Loaded }) {
  const count = draft.players ?? 0;
  const byRef = useMemo(() => new Map(loaded.cards.map((c) => [c.ref, c])), [loaded]);
  const copiesOf = (ref: string) => byRef.get(ref)?.copies ?? 1;
  const nameOf = (ref: string) => {
    const card = byRef.get(ref);
    return card ? inLanguage(card, language()).name : ref;
  };
  // seatPrintedHP is seat j's character's printed HP, the limit when
  // the engine counts none.
  const seatPrintedHP = (d: Draft, j: number) => {
    const ref = seatOf(d, j).character;
    const card = ref ? byRef.get(ref) : undefined;
    return (card && printedHP(card)) ?? maxAmount;
  };
  // The engine counts each seat's HP with the cards in play (26.13);
  // the page never copies a card's effect. It answers at once, so the
  // page asks it again only when the payload changes.
  const payload = JSON.stringify(tablePayloadOnly(draft));
  const counted = useMemo(() => countHP(loaded, payload), [loaded, payload]);
  // change fits each seat's damage to its HP after the change: an item
  // that gave HP may be gone (as setDead does, 26.7). Only with the
  // engine's HP; without it the draft keeps the damage.
  const change = (next: Draft) => {
    const hps = countHP(loaded, JSON.stringify(tablePayloadOnly(next))).hp;
    changeDraft(hps ? hps.reduce((d, hp, j) => fitDamage(d, j, hp), next) : next);
  };
  const [shown, setShown] = useState(0);
  // open is the zone whose picker shows.
  const [open, setOpen] = useState<Zone>();
  const i = Math.min(shown, count - 1);
  const n = i + 1;
  const seat = seatOf(draft, i);
  const character: SiteCard | undefined = seat.character ? byRef.get(seat.character) : undefined;
  const hp = counted.hp?.at(i) ?? seatPrintedHP(draft, i);
  const dead = seat.dead ?? false;
  const deactivated = seat.deactivated ?? [];

  const taken = takenNotes(draft, copiesOf);
  // dying are the living seats with damage at or above their HP, e.g.
  // after a new character with less HP (26.9 task 6).
  const dying = damageOver(draft, counted.hp);
  const held = seatCards(draft);
  const over = overCopies(draft, copiesOf).filter((ref) => held.includes(ref));
  // targets are what counters can sit on: the character, each item and
  // soul once, and the player.
  const targets = [characterCard, ...new Set([...(seat.items ?? []), ...(seat.souls ?? [])]), playerCard];
  const targetName = (card: string) => {
    switch (card) {
      case characterCard:
        return t('site.build.cards.counter_character', { card: seat.character ? nameOf(seat.character) : '' });
      case playerCard:
        return t('site.build.cards.counter_player');
      default:
        return nameOf(card);
    }
  };
  const thumb = character ? thumbnailURL(loaded.engine, character.image) : null;

  return (
    <>
      <p className="hint">{t('site.build.cards.hint')}</p>
      {over.length > 0 && <p className="note warn">{t('site.build.cards.too_many', { cards: over.map(nameOf).join(', ') })}</p>}
      {dying.length > 0 && <p className="note warn">{t('site.build.cards.damage_over', { players: dying.map((j) => String(j + 1)).join(', ') })}</p>}
      <fieldset className="choice">
        <legend>{t('site.build.cards.seat_question')}</legend>
        {Array.from({ length: count }, (_, j) => (
          <label key={j}>
            <input
              type="radio"
              name="cards-seat"
              checked={i === j}
              onChange={() => {
                setShown(j);
                setOpen(undefined);
              }}
            />
            {t('site.build.cards.seat_option', { n: j + 1, character: nameOf(seatOf(draft, j).character ?? '') })}
          </label>
        ))}
      </fieldset>
      <section className="seat seat-cards" aria-label={t('site.build.seat', { n })}>
        <h3>{t('site.build.seat', { n })}</h3>
        <div className="seat-character">
          {thumb && <img className="seat-thumb" src={thumb} alt="" />}
          <span>{seat.character ? nameOf(seat.character) : ''}</span>
          <label>
            <input
              type="checkbox"
              aria-label={t('site.build.cards.deactivate', { card: seat.character ? nameOf(seat.character) : '' })}
              checked={deactivated.includes(characterCard)}
              onChange={(e) => {
                change(setDeactivated(draft, i, characterCard, e.target.checked));
              }}
            />
            {t('site.build.cards.deactivated')}
          </label>
        </div>
        {zones.map((z) => {
          const list = zoneOf(seat, z);
          return (
            <div key={z} className="zone">
              <h4>{zoneName(z)}</h4>
              {list.length === 0 ? (
                <p className="hint">{t('site.build.cards.empty')}</p>
              ) : (
                <ul className="seat-items" aria-label={zoneList(z, n)}>
                  {list.map((ref, at) => (
                    <li key={`${ref}-${String(at)}`}>
                      <span>{nameOf(ref)}</span>
                      {z === 'items' && (seat.eternal ?? []).includes(ref) && <span className="tag">{t('site.build.items.eternal')}</span>}
                      {z === 'items' && (
                        <label>
                          <input
                            type="checkbox"
                            aria-label={t('site.build.cards.deactivate', { card: nameOf(ref) })}
                            checked={deactivated.includes(ref)}
                            onChange={(e) => {
                              change(setDeactivated(draft, i, ref, e.target.checked));
                            }}
                          />
                          {t('site.build.cards.deactivated')}
                        </label>
                      )}
                      <button
                        type="button"
                        className="link-button"
                        aria-label={t('site.build.items.remove', { card: nameOf(ref) })}
                        onClick={() => {
                          change(removeCard(draft, i, z, at));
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
                aria-expanded={open === z}
                onClick={() => {
                  setOpen(open === z ? undefined : z);
                }}
              >
                {open === z ? t('site.build.cards.done') : zoneAdd(z)}
              </button>
              {open === z && (
                <CardPicker
                  loaded={loaded}
                  types={zoneTypes(loaded.cards, z)}
                  label={zonePicker(z, n)}
                  taken={taken}
                  onPick={(ref) => {
                    change(addCard(draft, i, z, ref));
                  }}
                />
              )}
            </div>
          );
        })}
        <fieldset className="choice">
          <legend>{t('site.build.cards.numbers')}</legend>
          <label>
            {t('site.build.cards.cents')}
            <input
              type="number"
              min={0}
              max={maxAmount}
              value={seat.cents ?? 0}
              onChange={(e) => {
                const v = whole(e.target.value, 0, maxAmount);
                change(setCents(draft, i, v ?? 0));
              }}
            />
          </label>
          <label>
            {t('site.build.cards.damage')}
            <select
              value={Math.min(seat.damage ?? 0, maxDamage(hp, dead))}
              onChange={(e) => {
                change(setDamage(draft, i, Number(e.target.value)));
              }}
            >
              {Array.from({ length: maxDamage(hp, dead) + 1 }, (_, k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={dead}
              onChange={(e) => {
                change(setDead(draft, i, e.target.checked, hp));
              }}
            />
            {t('site.build.cards.dead')}
          </label>
          <p className="hint">
            {counted.hp ? t('site.build.cards.damage_hint', { hp }) : t('site.build.cards.damage_hint_printed', { hp, reason: counted.error ?? '' })}
          </p>
        </fieldset>
        <div className="zone">
          <h4>{t('site.build.cards.counters')}</h4>
          <p className="hint">{t('site.build.cards.counters_hint')}</p>
          {(seat.counters ?? []).length > 0 && (
            <ul className="counters" aria-label={t('site.build.cards.counters_title', { n })}>
              {(seat.counters ?? []).map((c, at) => (
                <CounterRow
                  // An entry is only its place in the list, so the index
                  // is its key.
                  // eslint-disable-next-line @eslint-react/no-array-index-key
                  key={at}
                  counter={c}
                  n={at + 1}
                  targets={targets.includes(c.card) ? targets : [...targets, c.card]}
                  targetName={targetName}
                  gone={onSeat(seat, c.card) ? undefined : t('site.build.cards.counter_gone')}
                  set={(next) => {
                    change(setCounter(draft, i, at, next));
                  }}
                  remove={() => {
                    change(removeCounter(draft, i, at));
                  }}
                />
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => {
              change(addCounter(draft, i, { card: characterCard, count: 1 }));
            }}
          >
            {t('site.build.cards.counter_add')}
          </button>
        </div>
      </section>
    </>
  );
}
