// The Goal step (ADR 038, 8.7 and 11.1; 26.9): the question ending.
// The title, the action with its card, ability and choices, and an
// optional expect the user writes. The page never runs the engine to
// fill expect (ADR 034, CLAUDE.md 5.25). The step-by-step ending comes
// with 26.11.
import { useMemo } from 'react';
import { t } from '../i18n';
import { Suggestions } from './buildParts';
import { MoveEditor } from './MoveEditor';
import { cardLookup, labelSuggestions } from './buildUtil';
import { setGoal } from './draft/edit';
import { actionKinds, afterFields, goalOf, maxAmount, seatOf, type AfterDraft, type AfterField, type Draft } from './draft/model';
import { actionCards, actorOf, goalGap, priorityHolder, type GoalGap } from './draft/payload';
import { abilitiesOf, type Loaded } from './engine';
import { whole } from './buildUtil';

function fieldName(f: AfterField): string {
  switch (f) {
    case 'cents':
      return t('site.build.goal.after.cents');
    case 'damage':
      return t('site.build.goal.after.damage');
    case 'hand':
      return t('site.build.goal.after.hand');
    case 'souls':
      return t('site.build.goal.after.souls');
    case 'dead':
      return t('site.build.goal.after.dead');
  }
}

function gapNote(g: GoalGap): string {
  switch (g) {
    case 'kind':
      return t('site.build.goal.gap.kind');
    case 'player':
      return t('site.build.goal.gap.player');
    case 'card':
      return t('site.build.goal.gap.card');
  }
}

export function GoalStep({ draft, change, loaded }: { draft: Draft; change: (next: Draft) => void; loaded: Loaded }) {
  const { byRef, nameOf } = useMemo(() => cardLookup(loaded.cards), [loaded]);
  const count = draft.players ?? 0;
  const goal = goalOf(draft);
  const actor = actorOf(draft);
  const gap = goalGap(draft);
  const seatName = (i: number) => t('site.build.cards.seat_option', { n: i + 1, character: nameOf(seatOf(draft, i).character ?? '') });
  // An activation names a card with an activated ability.
  const cards = actionCards(draft, goal.kind, actor).filter((ref) => goal.kind !== 'activate' || abilitiesOf(byRef.get(ref), 'activated').length > 0);
  const after = goal.after ?? [];
  const setAfter = (list: AfterDraft[]) => {
    change(setGoal(draft, { after: list.length ? list : undefined }));
  };

  return (
    <>
      <p className="hint">{t('site.build.goal.hint')}</p>
      <Suggestions id="goal-labels" labels={labelSuggestions(draft)} />
      <fieldset className="choice windows">
        <legend>{t('site.build.goal.ending.question')}</legend>
        <label>
          <input type="radio" name="ending" checked readOnly />
          <span>
            {t('site.build.goal.ending.question_one')}
            <span className="option-hint">{t('site.build.goal.ending.question_one_hint')}</span>
          </span>
        </label>
        <label>
          <input type="radio" name="ending" disabled />
          <span>
            {t('site.build.goal.ending.stack')}
            <span className="option-hint">{t('site.build.goal.ending.stack_later')}</span>
          </span>
        </label>
      </fieldset>
      <section className="seat seat-cards" aria-label={t('site.build.goal.question')}>
        <h3>{t('site.build.goal.question')}</h3>
        <label>
          {t('site.build.goal.title')}
          <input
            type="text"
            className="wide"
            value={goal.title ?? ''}
            onChange={(e) => {
              change(setGoal(draft, { title: e.target.value === '' ? undefined : e.target.value }));
            }}
          />
        </label>
        <p className="hint">{t('site.build.goal.title_hint')}</p>
        <fieldset className="choice">
          <legend>{t('site.build.goal.player')}</legend>
          {Array.from({ length: count }, (_, i) => (
            <label key={i}>
              <input
                type="radio"
                name="actor"
                checked={actor === i}
                onChange={() => {
                  change(setGoal(draft, { player: i }));
                }}
              />
              {seatName(i)}
            </label>
          ))}
          <p className="hint">{t('site.build.goal.player_hint', { player: seatName(priorityHolder(draft)) })}</p>
        </fieldset>
        <MoveEditor
          kinds={actionKinds}
          kind={goal.kind}
          card={goal.card}
          ability={goal.ability}
          choices={goal.choices ?? []}
          cards={cards}
          noCards={goal.kind === 'play' ? t('site.build.goal.no_hand') : t('site.build.stack.no_abilities')}
          byRef={byRef}
          nameOf={nameOf}
          name="action-kind"
          suggest="goal-labels"
          change={(patch) => {
            change(setGoal(draft, patch));
          }}
        />
        {gap && <p className="note warn">{gapNote(gap)}</p>}
      </section>
      <section className="seat seat-cards" aria-label={t('site.build.goal.expect.title')}>
        <h3>{t('site.build.goal.expect.title')}</h3>
        <label>
          <input
            type="checkbox"
            checked={goal.expect ?? false}
            onChange={(e) => {
              change(setGoal(draft, { expect: e.target.checked || undefined }));
            }}
          />
          {t('site.build.goal.expect.on')}
        </label>
        <p className="hint">{t('site.build.goal.expect.hint')}</p>
        {goal.expect && (
          <>
            <fieldset className="choice">
              <legend>{t('site.build.goal.expect.allowed')}</legend>
              <label>
                <input
                  type="radio"
                  name="allowed"
                  checked={goal.allowed ?? true}
                  onChange={() => {
                    change(setGoal(draft, { allowed: undefined }));
                  }}
                />
                {t('site.build.goal.expect.yes')}
              </label>
              <label>
                <input
                  type="radio"
                  name="allowed"
                  checked={goal.allowed === false}
                  onChange={() => {
                    change(setGoal(draft, { allowed: false }));
                  }}
                />
                {t('site.build.goal.expect.no')}
              </label>
              {goal.allowed === false && (
                <label>
                  {t('site.build.goal.expect.rule')}
                  <input
                    type="text"
                    value={goal.rule ?? ''}
                    onChange={(e) => {
                      change(setGoal(draft, { rule: e.target.value === '' ? undefined : e.target.value }));
                    }}
                  />
                </label>
              )}
              {goal.allowed === false && <p className="hint">{t('site.build.goal.expect.rule_hint')}</p>}
            </fieldset>
            <div className="zone">
              <h4>{t('site.build.goal.after.title')}</h4>
              {after.length > 0 && (
                <ul className="counters" aria-label={t('site.build.goal.after.list')}>
                  {after.map((a, at) => (
                    // A check is only its place in the list, so the index
                    // is its key.
                    // eslint-disable-next-line @eslint-react/no-array-index-key
                    <li key={at} aria-label={t('site.build.goal.after.entry', { n: at + 1 })}>
                      <label>
                        {t('site.build.goal.after.player')}
                        <select
                          value={a.player}
                          onChange={(e) => {
                            setAfter(after.map((x, j) => (j === at ? { ...a, player: Number(e.target.value) } : x)));
                          }}
                        >
                          {Array.from({ length: Math.max(count, a.player + 1) }, (_, i) => (
                            <option key={i} value={i}>
                              {seatName(i)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {t('site.build.goal.after.field')}
                        <select
                          value={a.field}
                          onChange={(e) => {
                            const field = afterFields.find((f) => f === e.target.value) ?? 'cents';
                            setAfter(after.map((x, j) => (j === at ? { ...a, field, value: field === 'dead' ? Math.min(a.value, 1) : a.value } : x)));
                          }}
                        >
                          {afterFields.map((f) => (
                            <option key={f} value={f}>
                              {fieldName(f)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {a.field === 'dead' ? (
                        <label>
                          {t('site.build.goal.after.value')}
                          <select
                            value={a.value}
                            onChange={(e) => {
                              setAfter(after.map((x, j) => (j === at ? { ...a, value: Number(e.target.value) } : x)));
                            }}
                          >
                            <option value={1}>{t('site.build.goal.expect.dead_yes')}</option>
                            <option value={0}>{t('site.build.goal.expect.dead_no')}</option>
                          </select>
                        </label>
                      ) : (
                        <label>
                          {t('site.build.goal.after.value')}
                          <input
                            type="number"
                            min={0}
                            max={maxAmount}
                            value={a.value}
                            onChange={(e) => {
                              setAfter(after.map((x, j) => (j === at ? { ...a, value: whole(e.target.value, 0, maxAmount) ?? 0 } : x)));
                            }}
                          />
                        </label>
                      )}
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => {
                          setAfter(after.filter((_, j) => j !== at));
                        }}
                      >
                        {t('site.build.items.remove_short')}
                      </button>
                      {a.player >= count && <span className="note warn">{t('site.build.goal.after.gone')}</span>}
                    </li>
                  ))}
                </ul>
              )}
              <button
                type="button"
                onClick={() => {
                  setAfter([...after, { player: actor, field: 'damage', value: 0 }]);
                }}
              >
                {t('site.build.goal.after.add')}
              </button>
            </div>
          </>
        )}
      </section>
    </>
  );
}
