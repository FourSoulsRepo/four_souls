// The Characters step (ADR 038, 8.2; 26.5).
import { useMemo, useState } from 'react';
import { inLanguage } from '../cards';
import { language, t } from '../i18n';
import { SeatItems } from './buildParts';
import { CardPicker } from './CardPicker';
import { removeItem, setCharacter } from './draft/edit';
import { seatOf, takenCharacters, twiceAt, type Draft } from './draft/model';
import type { Loaded } from './engine';
import { thumbnailURL } from './images';

const characterTypes = ['Character Card'];

// CharactersStep gives each seat within the count a character (ADR 038,
// 8.2), picked from the card picker; a character sits at one seat only.
// Its starting item comes with it as an eternal item, which the user
// may remove. One seat's picker is open at a time, under that seat.
export function CharactersStep({ draft, change, loaded }: { draft: Draft; change: (next: Draft) => void; loaded: Loaded }) {
  const count = draft.players ?? 0;
  const byRef = useMemo(() => new Map(loaded.cards.map((c) => [c.ref, c])), [loaded]);
  const startingItemOf = (ref: string) => byRef.get(ref)?.startingItem;
  const nameOf = (ref: string) => {
    const card = byRef.get(ref);
    return card ? inLanguage(card, language()).name : ref;
  };
  const empty = (d: Draft, from: number) => {
    const seats = Array.from({ length: count }, (_, i) => (from + i) % count);
    return seats.find((i) => !seatOf(d, i).character);
  };
  // open is the seat whose picker shows: at first the first without a
  // character.
  const [open, setOpen] = useState<number | undefined>(() => empty(draft, 0));

  const pick = (i: number, ref: string) => {
    const next = setCharacter(draft, i, ref, startingItemOf);
    change(next);
    setOpen(empty(next, i + 1));
  };

  return (
    <>
      <p className="hint">{t('site.build.characters.hint')}</p>
      <ol className="seats">
        {Array.from({ length: count }, (_, i) => {
          const seat = seatOf(draft, i);
          const n = i + 1;
          const thumb = seat.character ? thumbnailURL(loaded.engine, byRef.get(seat.character)?.image ?? '') : null;
          const taken = new Map([...takenCharacters(draft, i)].map(([ref, j]) => [ref, t('site.build.picker.taken', { n: j + 1 })]));
          return (
            <li key={n} className="seat">
              <h3>{t('site.build.seat', { n })}</h3>
              <div className="seat-character">
                {thumb && <img className="seat-thumb" src={thumb} alt="" />}
                <span>{seat.character ? nameOf(seat.character) : t('site.build.characters.none')}</span>
                <button
                  type="button"
                  aria-expanded={open === i}
                  onClick={() => {
                    setOpen(open === i ? undefined : i);
                  }}
                >
                  {seat.character ? t('site.build.characters.change') : t('site.build.characters.pick')}
                </button>
              </div>
              {twiceAt(draft, i) && <p className="note warn">{t('site.build.characters.twice')}</p>}
              <SeatItems
                seat={i}
                items={seat.items ?? []}
                eternal={seat.eternal ?? []}
                nameOf={nameOf}
                remove={(ref) => {
                  change(removeItem(draft, i, ref));
                }}
              />
              {open === i && (
                <CardPicker
                  loaded={loaded}
                  types={characterTypes}
                  label={t('site.build.characters.picker', { n })}
                  picked={seat.character}
                  taken={taken}
                  onPick={(ref) => {
                    pick(i, ref);
                  }}
                />
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}
