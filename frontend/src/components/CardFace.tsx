// A card drawn without its image: its text, or its deck's word on the
// back (A-11).
import { iconText, textParts, type CardInfo, type Kind } from '../cards';
import { t } from '../i18n';

// backWord names a deck on a card back drawn without its image.
export function backWord(kind: Kind): string {
  switch (kind) {
    case 'character':
      return t('deck.back.character');
    case 'treasure':
      return t('deck.back.treasure');
    case 'monster':
      return t('deck.back.monster');
    case 'soul':
      return t('deck.back.soul');
    case 'room':
      return t('deck.back.room');
    default:
      return t('deck.back.loot');
  }
}

// faceDown is a card back's screen-reader name.
export function faceDown(kind: Kind): string {
  switch (kind) {
    case 'character':
      return t('deck.face_down.character');
    case 'treasure':
      return t('deck.face_down.treasure');
    case 'monster':
      return t('deck.face_down.monster');
    case 'soul':
      return t('deck.face_down.soul');
    case 'room':
      return t('deck.face_down.room');
    default:
      return t('deck.face_down.loot');
  }
}

// BlankFace shows a card's text; full adds the effects. The zoom shows
// the keywords beside the card (15.27).
export function BlankFace({ card, full }: { card: CardInfo; full: boolean }) {
  return (
    <div className="card-blank">
      <div className="card-name">{card.name}</div>
      <div className="card-type">{card.type}</div>
      {full && (
        <div className="card-text">
          {card.effects.map((effect) => (
            <p key={effect}>
              <CardText text={effect} />
            </p>
          ))}
        </div>
      )}
      {card.rewards.length > 0 && (
        <div className="card-rewards">{card.rewards.map((r) => `${r.count} ${r.kind}`).join(' · ')}</div>
      )}
      {card.stats.length > 0 && (
        <div className="card-stats">
          {card.stats.map((s) => (
            <span key={s.name}>
              {s.name} {s.value}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function CardText({ text }: { text: string }) {
  return (
    <>
      {textParts(text).map((p, i) =>
        'icon' in p ? (
          // The parts of one text never change order, so the index is a stable key.
          // eslint-disable-next-line @eslint-react/no-array-index-key
          <span key={i} className="card-icon" title={p.icon}>
            {iconText(p.icon)}
          </span>
        ) : (
          // eslint-disable-next-line @eslint-react/no-array-index-key
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}
