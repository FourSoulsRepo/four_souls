// The Stage step (ADR 038, 8.3; 26.6).
import { useMemo } from 'react';
import { inLanguage } from '../cards';
import { language, t } from '../i18n';
import { withCount } from './draft/edit';
import {
  activeBeyondCount,
  canDeclare,
  countOf,
  counts as stageCounts,
  declarations,
  declaredOf,
  hasCounts,
  maxCount,
  minCount,
  phaseOf,
  phases,
  seatOf,
  type CountId,
  type Declared,
  type Draft,
  type Phase,
} from './draft/model';
import type { Loaded } from './engine';
import { thumbnailURL } from './images';

// phaseName and phaseHint name a window and say what it is (wiki
// https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, Windows).
function phaseName(p: Phase): string {
  switch (p) {
    case 'start':
      return t('site.build.stage.phase.start');
    case 'loot':
      return t('site.build.stage.phase.loot');
    case 'action':
      return t('site.build.stage.phase.action');
    case 'end':
      return t('site.build.stage.phase.end');
  }
}

function phaseHint(p: Phase): string {
  switch (p) {
    case 'start':
      return t('site.build.stage.phase.start_hint');
    case 'loot':
      return t('site.build.stage.phase.loot_hint');
    case 'action':
      return t('site.build.stage.phase.action_hint');
    case 'end':
      return t('site.build.stage.phase.end_hint');
  }
}

function declaredName(x: Declared | undefined): string {
  switch (x) {
    case undefined:
      return t('site.build.stage.declared.none');
    case 'attack':
      return t('site.build.stage.declared.attack');
    case 'purchase':
      return t('site.build.stage.declared.purchase');
  }
}

function declaredHint(x: Declared | undefined): string {
  switch (x) {
    case undefined:
      return t('site.build.stage.declared.none_hint');
    case 'attack':
      return t('site.build.stage.declared.attack_hint');
    case 'purchase':
      return t('site.build.stage.declared.purchase_hint');
  }
}

function countName(c: CountId): string {
  switch (c) {
    case 'lootPlays':
      return t('site.build.stage.counts.loot_plays');
    case 'attacks':
      return t('site.build.stage.counts.attacks');
    case 'purchases':
      return t('site.build.stage.counts.purchases');
  }
}

const declaredOptions = [undefined, ...declarations];

// StageStep sets the active player and the turn's window (ADR 038, 8.3):
// the phase, a declaration and the counts left. Only the combinations
// the payload allows are offered (wiki https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md, Windows); the
// draft keeps an answer the window makes void, and the payload leaves
// it out.
export function StageStep({ draft, change, loaded }: { draft: Draft; change: (next: Draft) => void; loaded: Loaded | undefined }) {
  const count = draft.players ?? 0;
  const byRef = useMemo(() => new Map((loaded?.cards ?? []).map((c) => [c.ref, c])), [loaded]);
  const phase = phaseOf(draft);
  const declared = declaredOf(draft);
  const active = activeBeyondCount(draft) ? undefined : (draft.active ?? 0);
  return (
    <>
      <fieldset className="choice">
        <legend>{t('site.build.stage.active.question')}</legend>
        {activeBeyondCount(draft) && <p className="note warn">{t('site.build.stage.active.beyond', { n: (draft.active ?? 0) + 1 })}</p>}
        {Array.from({ length: count }, (_, i) => {
          const ref = seatOf(draft, i).character ?? '';
          const card = byRef.get(ref);
          const thumb = loaded && card ? thumbnailURL(loaded.engine, card.image) : null;
          return (
            <label key={i}>
              <input
                type="radio"
                name="active"
                checked={active === i}
                onChange={() => {
                  change({ ...draft, active: i });
                }}
              />
              {thumb && <img className="active-thumb" src={thumb} alt="" />}
              {t('site.build.stage.active.option', { n: i + 1, character: card ? inLanguage(card, language()).name : ref })}
            </label>
          );
        })}
        <p className="hint">{t('site.build.stage.active.hint')}</p>
      </fieldset>
      <fieldset className="choice windows">
        <legend>{t('site.build.stage.phase.question')}</legend>
        {phases.map((p) => (
          <label key={p}>
            <input
              type="radio"
              name="phase"
              checked={phase === p}
              onChange={() => {
                change({ ...draft, phase: p });
              }}
            />
            <span>
              {phaseName(p)}
              <span className="option-hint">{phaseHint(p)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="choice windows" disabled={phase !== 'action'}>
        <legend>{t('site.build.stage.declared.question')}</legend>
        {phase !== 'action' && <p className="hint">{t('site.build.stage.declared.only_action')}</p>}
        {declaredOptions.map((x) => (
          <label key={x ?? 'none'}>
            <input
              type="radio"
              name="declared"
              checked={declared === x}
              disabled={x !== undefined && !canDeclare(draft, x)}
              onChange={() => {
                const next = { ...draft, declared: x };
                if (x === undefined) {
                  delete next.declared;
                }
                change(next);
              }}
            />
            <span>
              {declaredName(x)}
              <span className="option-hint">{declaredHint(x)}</span>
              {x !== undefined && !canDeclare(draft, x) && <span className="option-hint">{x === 'attack' ? t('site.build.stage.declared.no_attack') : t('site.build.stage.declared.no_purchase')}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      <fieldset className="choice" disabled={!hasCounts(draft)}>
        <legend>{t('site.build.stage.counts.question')}</legend>
        {stageCounts.map((c) => {
          const values = Array.from({ length: maxCount - minCount(draft, c) + 1 }, (_, i) => minCount(draft, c) + i);
          return (
            <label key={c}>
              {countName(c)}
              <select
                value={hasCounts(draft) ? countOf(draft, c) : 0}
                onChange={(e) => {
                  change(withCount(draft, c, Number(e.target.value)));
                }}
              >
                {(hasCounts(draft) ? values : [0]).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
        <p className="hint">{hasCounts(draft) ? t('site.build.stage.counts.hint') : t('site.build.stage.counts.none')}</p>
      </fieldset>
    </>
  );
}
