import { useLayoutEffect, useRef, useState } from 'react';
import { language, t } from '../i18n';
import { useApp, type Zoom, type ZoomEffects } from '../store';
import { feel } from '../feel';
import { isCalm } from '../motionPref';
import { keyword, placeZoom, type Place } from '../zoom';
import type { Outcome } from '../history/entry';
import { outcomeGrid } from '../history/strip';
import { shownEffects } from '../stats';
import { artistsOf, translatorsOf } from '../cards';
import { counterColor } from '../counters';
import type { CounterView } from '../protocol';
import { BotText } from './BotIcon';
import { Card } from './Card';
import { CardText } from './CardFace';
import { Ghost } from './Ghost';
import { starPolygon } from './lunge';
import { skullPath, swordsPath } from './marks';
import { Part } from './StackPanel';
import './Card.css';

// CardZoom shows the zoomed card. A mouse zoom opens right beside the
// hovered card, or rises from a hand card, and lets clicks through
// (15.27); a touch zoom stays centered until the next tap. A caption
// names the owner and highlights the used ability (S-06, S-07); the
// card's keywords stand beside it (H-13). A card the player can't use
// now says why under it (15.29, F-17, C-06). A history headline's zoom
// shows what it did beside the card, after an arrow (15.90). A changed
// stat's sum goes under the card (15.92); a character's effects stand
// beside it (18.32). Under it, its artists (CD-14,
// 20.24) and, for a translated card, its translators (CD-06, 16.5), in
// outlined game letters like the reference's credit (ADR 027 "Credits"
// 13). A two-sided card shows its other side beside it, smaller
// (ADR 023); so does a card with cards under it, each of them (19.244).
// eslint-disable-next-line complexity -- markup: a list of what may stand beside the card, each shown by one condition
export function CardZoom() {
  const zoom = useApp((s) => s.zoom);
  const setZoom = useApp((s) => s.setZoom);
  const info = useApp((s) => (zoom ? s.cards.get(zoom.ref) : undefined));
  const footnotes = info?.footnotes;
  const otherSide = info?.back ?? info?.front;
  // Who translated the card's name into the shown language (CD-06).
  const translators = info ? translatorsOf(info, language()) : [];
  // Who drew this face, in every language (CD-14).
  const artists = info ? artistsOf(info) : [];
  const bodyRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Place | null>(null);
  // The zoom is measured before it paints, then placed by its size.
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!zoom || zoom.touch || !el) {
      setPlace(null);
      return;
    }
    const size = { width: el.offsetWidth, height: el.offsetHeight };
    setPlace(placeZoom(zoom.at, size, { width: window.innerWidth, height: window.innerHeight }, zoom.rise ?? false));
  }, [zoom]);
  // A table card's zoom grows out of the card once it is placed (20.5).
  const grownRef = useRef<Zoom | null>(null);
  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!zoom?.grow || !place || !el || grownRef.current === zoom) {
      return;
    }
    grownRef.current = zoom;
    if (isCalm(useApp.getState())) {
      return;
    }
    const { at } = zoom;
    const from = Math.min(1, (at.right - at.left) / Math.max(el.offsetWidth, 1));
    const origin = `${String((at.left + at.right) / 2 - place.x)}px ${String((at.top + at.bottom) / 2 - place.y)}px`;
    // anim: zoom-grow
    el.animate(
      [
        { transform: `translate(${String(place.x)}px, ${String(place.y)}px) scale(${String(from)})`, transformOrigin: origin },
        { transform: `translate(${String(place.x)}px, ${String(place.y)}px) scale(1)`, transformOrigin: origin },
      ],
      { duration: feel.zoom.grow * 1000, easing: feel.zoom.growCurve },
    );
  }, [zoom, place]);
  if (!zoom) {
    return null;
  }
  const placed = !zoom.touch && place;
  return (
    <div
      className={`card-zoom${zoom.touch ? ' card-zoom-touch' : ''}`}
      data-testid="card-zoom"
      onPointerDown={() => {
        setZoom(null);
      }}
    >
      <div
        ref={bodyRef}
        className={`card-zoom-body tips-${place?.tips ?? 'right'}`}
        style={
          zoom.touch
            ? undefined
            : { transform: placed ? `translate(${String(place.x)}px, ${String(place.y)}px)` : undefined, visibility: placed ? undefined : 'hidden' }
        }
      >
        <figure className="card-zoom-figure">
          <Card cardRef={zoom.ref} size="zoom" />
          {zoom.why && (
            <p className="card-zoom-why" role="note">
              {zoom.why}
            </p>
          )}
          {zoom.stats && zoom.stats.length > 0 && (
            <ul className="card-zoom-stats" aria-label={t('zoom.stats')}>
              {zoom.stats.map((line, i) => (
                // Two shields of one card say the same (18.34); the
                // lines' order is stable.
                // eslint-disable-next-line @eslint-react/no-array-index-key
                <li key={i}>{line}</li>
              ))}
            </ul>
          )}
          {zoom.counters && (
            <ul className="card-zoom-counters" aria-label={t('zoom.counters')}>
              {zoom.counters.map((c) => (
                <li key={c.name ?? ''}>
                  {c.name === 'fear' ? <Ghost className="card-zoom-dot ghost" /> : <span className="card-zoom-dot" style={{ background: counterColor(c.name) }} aria-hidden="true" />}
                  {counterLine(c)}
                </li>
              ))}
            </ul>
          )}
          {(artists.length > 0 || translators.length > 0) && (
            <div className="card-zoom-credits">
              {artists.length > 0 && <p className="card-zoom-credit">{t('zoom.artists', { names: artists.join(', ') })}</p>}
              {translators.length > 0 && <p className="card-zoom-credit">{t('zoom.translators', { names: translators.join(', ') })}</p>}
            </div>
          )}
          {zoom.caption && (
            <figcaption className="card-zoom-caption">
              {zoom.caption.ability && <p className="card-zoom-ability">{zoom.caption.ability}</p>}
              {zoom.caption.line && (
                <p className="card-zoom-ability card-zoom-line">
                  {zoom.caption.line.map((p, i) => (
                    // A line's parts never change order, so the index is a stable key.
                    // eslint-disable-next-line @eslint-react/no-array-index-key
                    <Part key={i} part={p} />
                  ))}
                </p>
              )}
              {zoom.caption.owner && (
                <p className="card-zoom-owner" style={{ color: zoom.caption.color }}>
                  <BotText text={zoom.caption.owner} />
                </p>
              )}
            </figcaption>
          )}
        </figure>
        {otherSide && (
          <figure className="card-zoom-side">
            <Card cardRef={otherSide} size="hand" noZoom />
            <figcaption>{t('zoom.other_side')}</figcaption>
          </figure>
        )}
        {zoom.under?.map((c, i) => (
          // The cards under a card keep their order.
          // eslint-disable-next-line @eslint-react/no-array-index-key
          <figure key={i} className="card-zoom-side card-zoom-under">
            <Card cardRef={c} size="hand" noZoom />
            <figcaption>{t('zoom.under')}</figcaption>
          </figure>
        ))}
        {zoom.outcome && zoom.outcome.length > 0 && <Outcomes list={zoom.outcome} swords={zoom.swords ?? false} />}
        {(zoom.effects !== undefined || (footnotes?.length ?? 0) > 0) && (
          <div className="card-zoom-notes">
            {zoom.effects && <Effects list={zoom.effects} />}
            {footnotes && footnotes.length > 0 && (
              <aside className="card-zoom-tips" role="note" aria-label={t('zoom.keywords')}>
                {footnotes.map((f) => (
                  <p key={f.title} className="card-zoom-tip">
                    <b>{keyword(f.title)}</b>
                    {/* A Russian card prints the keyword only (29.2). */}
                    {f.text !== '' && <CardText text={f.text} />}
                  </p>
                ))}
              </aside>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// Effects is a zoomed character's list of the hidden effects on its
// player (ADR 037 item 4, 18.32): beside the card, above its keyword
// notes, so the zoom keeps the card's height. This turn's effects, then
// "Until used" for the ones that may outlast it (18.37): a lasting
// one's card lies on the table (item 4.1, 18.34). Above
// MAX_EFFECT_LINES a last line counts the rest (shownEffects).
function Effects({ list }: { list: ZoomEffects }) {
  const { turn, later, more } = shownEffects(list);
  const group = (title: string, lines: string[]) =>
    lines.length > 0 && (
      <li className="card-zoom-effects-group">
        <b>{title}</b>
        <ul aria-label={title}>
          {lines.map((line, i) => (
            // Two sources may say the same; a list's order is stable.
            // eslint-disable-next-line @eslint-react/no-array-index-key
            <li key={i}>{line}</li>
          ))}
        </ul>
      </li>
    );
  return (
    <section className="card-zoom-effects">
      <h3>
        <BotText text={list.title} />
      </h3>
      <ul aria-label={list.title}>
        {group(t('zoom.effects_turn'), turn)}
        {group(t('zoom.effects_later'), later)}
        {more > 0 && <li className="card-zoom-effects-more">{t('zoom.effects_more', { n: more })}</li>}
      </ul>
    </section>
  );
}

// Outcomes is what a play did (15.90, V-51): an arrow, or swords for an
// attack's (20.21), then each card it hit or gave, with a starburst and
// the damage, or a skull; cents are a plain coin with the amount. Cards
// stand in one row up to four, then in two rows, smaller (outcomeGrid).
function Outcomes({ list, swords }: { list: Outcome[]; swords: boolean }) {
  const grid = outcomeGrid(list.length);
  return (
    <div className="card-zoom-outcome" role="list" aria-label={t('zoom.outcome')}>
      {swords ? (
        <svg className="card-zoom-arrow card-zoom-swords" viewBox="0 0 24 24" aria-hidden="true" data-testid="zoom-swords">
          <path d={swordsPath} />
        </svg>
      ) : (
        <svg className="card-zoom-arrow" viewBox="0 0 24 24" aria-hidden="true" data-testid="zoom-arrow">
          <path d="M3 10h12V5l7 7-7 7v-5H3Z" />
        </svg>
      )}
      <div className="card-zoom-results" style={{ '--cols': grid.columns, '--k': grid.scale }}>
        {list.map((o, i) => (
          // A popout's results never change order, so the index is a stable key.
          // eslint-disable-next-line @eslint-react/no-array-index-key
          <figure key={i} className={`card-zoom-result${o.mark ? ` result-${o.mark}` : ''}`} role="listitem" aria-label={resultLabel(o)}>
            {o.card ? (
              <Card cardRef={o.card} size="hand" noZoom />
            ) : o.mark === 'cents' ? (
              <span className="result-coin" aria-hidden="true">
                {o.text}
              </span>
            ) : (
              <span className="result-text">{o.text}</span>
            )}
            {o.mark === 'damage' && (
              <span className="result-burst" aria-hidden="true">
                <svg viewBox="0 0 100 100">
                  <polygon points={starPolygon()} />
                </svg>
                <b>−{o.amount}</b>
              </span>
            )}
            {o.mark === 'death' && (
              <span className="result-skull" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d={skullPath} />
                </svg>
              </span>
            )}
          </figure>
        ))}
      </div>
    </div>
  );
}

// resultLabel names one result: "Gaper: 2 damage", "Gaper dies", "+3¢".
// counterLine names one kind of counter under a zoomed card (18.15).
// Fear is the player's, on their character: it says what it does (18.26).
function counterLine(c: CounterView): string {
  if (c.name === 'fear') {
    return t('table.fear_title', { n: c.count });
  }
  return c.name ? t('badge.counters_named', { n: c.count, name: c.name }) : t('badge.counters', { n: c.count });
}

function resultLabel(o: Outcome): string {
  if (o.mark === 'damage') return t('zoom.result_damage', { target: o.text, n: o.amount ?? 0 });
  if (o.mark === 'death') return t('zoom.result_death', { target: o.text });
  return o.text;
}
