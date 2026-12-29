// The card picker (ADR 038, 10): a grid of the cards a wizard step
// offers, with a type filter and a name search. A card shows as its
// thumbnail when the build has images, else as a text card: its name
// and its text. It sits inline in the step, so it needs no layer.
import { useState } from 'react';
import { iconText, textParts } from '../src/cards';
import { language, t } from '../src/i18n';
import type { Loaded, SiteCard } from './engine';
import { thumbnailURL } from './images';
import { pickable, pickerTypes, type Fits } from './picker';

interface Props {
  loaded: Loaded;
  // types are the card types the step offers, e.g. ["Character Card"].
  types: readonly string[];
  // label names the picker for screen readers.
  label: string;
  // picked is the card the step has now, marked as pressed.
  picked?: string;
  // taken are cards that can't be picked here, each with a short note.
  taken?: ReadonlyMap<string, string>;
  // fits narrows the cards of those types further, e.g. to one deck's.
  fits?: Fits;
  onPick: (ref: string) => void;
}

export function CardPicker({ loaded, types, label, picked, taken, fits, onPick }: Props) {
  const [type, setType] = useState('');
  const [query, setQuery] = useState('');
  const lang = language();
  const shownTypes = pickerTypes(loaded.cards, types, fits);
  const cards = pickable(loaded.cards, types, { type, query }, lang, fits);

  return (
    <section className="picker" aria-label={label}>
      <div className="picker-filter">
        {shownTypes.length > 1 && (
          <label>
            {t('site.build.picker.type')}
            <select
              value={type}
              onChange={(e) => {
                setType(e.target.value);
              }}
            >
              <option value="">{t('site.build.picker.all_types')}</option>
              {shownTypes.map((ty) => (
                <option key={ty} value={ty}>
                  {ty}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          {t('site.build.picker.search')}
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
          />
        </label>
      </div>
      {cards.length === 0 && <p className="note">{t('site.build.picker.none')}</p>}
      <ul className="picker-grid">
        {cards.map((c) => {
          const note = taken?.get(c.ref);
          const url = thumbnailURL(loaded.engine, c.image);
          return (
            <li key={c.ref}>
              <button
                type="button"
                className="pick"
                aria-label={c.name}
                aria-pressed={c.ref === picked}
                disabled={note !== undefined}
                title={note}
                onClick={() => {
                  onPick(c.ref);
                }}
              >
                {url ? <img src={url} alt="" /> : <TextCard card={c} />}
                {url && <span className="pick-name">{c.name}</span>}
                {note && <span className="pick-note">{note}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// TextCard is a card without a thumbnail: its name and its text, icons
// as short labels.
function TextCard({ card }: { card: SiteCard }) {
  return (
    <span className="text-card">
      <strong>{card.name}</strong>
      {card.effects.map((e) => (
        <span key={e} className="text-card-effect">
          {textParts(e)
            .map((p) => ('icon' in p ? iconText(p.icon) : p.text))
            .join('')}
        </span>
      ))}
    </span>
  );
}
