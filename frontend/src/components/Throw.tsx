import type { Actions } from '../actions';
import { PromptKind } from '../actions';
import { diceImage } from '../dice';
import { say, t } from '../i18n';
import { useKey } from '../keys';
import type { Prompt } from '../protocol';
import type { Names } from '../stack';
import { useApp } from '../store';
import { playerColor } from '../table';
import { BotText } from './BotIcon';
import { Die } from './Die';
import './Throw.css';

interface Props {
  waiting: Prompt;
  you: number;
  names: Names;
  // action throws, when the engine asks this player now.
  action: Actions['throw'];
  disabled: boolean;
}

// The face a die waiting in the hand shows with a texture.
const handFace = 6;

// Throw shows a roll waiting for its throw (15.61, V-17) where the die
// will land. The roller gets a big glowing Throw button with their die;
// Space presses it. Everyone else sees the roller's name and the die
// shaking in their hand. The die is the roller's look (15.6). It hides while an effect plays, so the die
// that lands is the only one.
export function Throw({ waiting, you, names, action, disabled }: Props) {
  const act = useApp((s) => s.act);
  const effect = useApp((s) => s.playing !== null);
  const image = useApp((s) => diceImage(s.dice, s.game?.seats, waiting.player));
  const lit = action !== null && !disabled;
  const press = () => {
    if (lit) {
      act(action.intent);
    }
  };
  useKey(' ', press);
  if (waiting.kind !== PromptKind.throw || effect) {
    return null;
  }
  const mine = waiting.player === you;
  const label = say(waiting.text, names);
  if (lit) {
    return (
      <div className="throw" role="region" aria-label={t('throw.label')}>
        <button type="button" className="throw-button" title={t('throw.tip')} onClick={press} data-tour="throw">
          <Die value={handFace} image={image} label={t('throw.your_dice')} hidden />
          <span className="throw-word">{t('throw.button')}</span>
        </button>
        {label && <div className="throw-label">{label}</div>}
      </div>
    );
  }
  const player = names.player(waiting.player);
  return (
    <div className="throw" role="region" aria-label={t('throw.label')}>
      <div className="throw-shake" data-tour="throw">
        <Die value={handFace} image={image} label={mine ? t('throw.your_dice') : t('throw.dice_of', { player })} hidden />
      </div>
      <div className="throw-label" style={{ color: playerColor(waiting.player) }}>
        {mine ? t('throw.you_throwing') : <BotText text={t('throw.throwing', { player })} />}
      </div>
    </div>
  );
}
