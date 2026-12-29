// The move editor: what a player does, its card, ability and choices.
// The constructor's Goal step (26.9) and the stack view's "Add a
// response" (26.10, ADR 039 item 6.3) both use it.
import { abilityWords, t } from '../src/i18n';
import { ChoicesEditor } from './buildParts';
import type { ActionKind } from './draft/model';
import { needsCard } from './draft/payload';
import { abilitiesOf, type SiteCard } from './engine';

function kindName(k: ActionKind): string {
  switch (k) {
    case 'play':
      return t('site.build.goal.kind.play');
    case 'activate':
      return t('site.build.goal.kind.activate');
    case 'attack':
      return t('site.build.goal.kind.attack');
    case 'purchase':
      return t('site.build.goal.kind.purchase');
    case 'end_turn':
      return t('site.build.goal.kind.end_turn');
    case 'pass':
      return t('site.build.goal.kind.pass');
  }
}

function kindHint(k: ActionKind): string {
  switch (k) {
    case 'play':
      return t('site.build.goal.kind.play_hint');
    case 'activate':
      return t('site.build.goal.kind.activate_hint');
    case 'attack':
      return t('site.build.goal.kind.attack_hint');
    case 'purchase':
      return t('site.build.goal.kind.purchase_hint');
    case 'end_turn':
      return t('site.build.goal.kind.end_turn_hint');
    case 'pass':
      return t('site.build.goal.kind.pass_hint');
  }
}

// MovePatch is a change to the move; a field set to undefined is
// cleared.
export interface MovePatch {
  kind?: ActionKind;
  card?: string;
  ability?: number;
  choices?: string[];
}

interface Props {
  // kinds are the moves offered, in order.
  kinds: readonly ActionKind[];
  kind: ActionKind | undefined;
  card: string | undefined;
  ability: number | undefined;
  choices: readonly string[];
  // cards are the cards the move may name: a card in hand to play, a
  // card in play with an activated ability to activate.
  cards: readonly string[];
  // noCards says why cards is empty.
  noCards: string;
  byRef: Map<string, SiteCard>;
  nameOf: (ref: string) => string;
  // name is the radio group's name; suggest the id of a datalist of
  // option labels.
  name: string;
  suggest: string;
  change: (patch: MovePatch) => void;
}

export function MoveEditor({ kinds, kind, card, ability, choices, cards, noCards, byRef, nameOf, name, suggest, change }: Props) {
  const abilities = kind === 'activate' && card ? abilitiesOf(byRef.get(card), 'activated') : [];
  return (
    <>
      <fieldset className="choice windows">
        <legend>{t('site.build.goal.kind.question')}</legend>
        {kinds.map((k) => (
          <label key={k}>
            <input
              type="radio"
              name={name}
              checked={kind === k}
              onChange={() => {
                change({ kind: k });
              }}
            />
            <span>
              {kindName(k)}
              <span className="option-hint">{kindHint(k)}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {needsCard(kind) && (
        <label>
          {t('site.build.goal.card')}
          <select
            value={card ?? ''}
            onChange={(e) => {
              const ref = e.target.value;
              const first = abilitiesOf(byRef.get(ref), 'activated').at(0)?.index;
              change({ card: ref === '' ? undefined : ref, ability: kind === 'activate' && first ? first : undefined });
            }}
          >
            <option value="">{t('site.build.stack.pick_card')}</option>
            {[...cards, ...(card && !cards.includes(card) ? [card] : [])].map((ref) => (
              <option key={ref} value={ref}>
                {nameOf(ref)}
              </option>
            ))}
          </select>
        </label>
      )}
      {needsCard(kind) && cards.length === 0 && <p className="hint">{noCards}</p>}
      {abilities.length > 0 && (
        <label>
          {t('site.build.stack.ability')}
          <select
            value={ability ?? 0}
            onChange={(e) => {
              change({ ability: Number(e.target.value) || undefined });
            }}
          >
            {abilities.map((a) => (
              <option key={a.index} value={a.index}>
                {abilityWords(a.text, card)}
              </option>
            ))}
          </select>
        </label>
      )}
      <ChoicesEditor
        label={t('site.build.goal.choices')}
        choices={choices}
        suggest={suggest}
        set={(list) => {
          change({ choices: list.length ? list : undefined });
        }}
      />
    </>
  );
}
