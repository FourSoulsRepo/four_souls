import { useRef, useState } from 'react';
import { giveIntent } from '../actions';
import { t } from '../i18n';
import { useWindow } from '../modal';
import type { Intent } from '../protocol';
import { useApp } from '../store';
import './ActionMenu.css';
import './CardDialog.css';
import './GiveCents.css';

// GiveButton opens the Give ¢ dialog (28.4, ADR 041, item 7.2). It
// stands by the own coins while the update allows an offer; while the
// player may not act it stays, disabled, so it does not blink.
export function GiveButton({ disabled, onOpen }: { disabled: boolean; onOpen: () => void }) {
  return (
    <button type="button" className="cut-button give-cents" title={t('give.tip')} disabled={disabled} onClick={onOpen}>
      {t('give.button')}
    </button>
  );
}

// GiveDialog picks the player and the amount of an offer of ¢ (ADR 041,
// item 7.3). offers are the allowed templates, one per other player;
// name names a seat. Give sends the offer; the receiver is asked next.
export function GiveDialog({ offers, name, onClose }: { offers: Intent[]; name: (seat: number) => string; onClose: () => void }) {
  const act = useApp((s) => s.act);
  const [to, setTo] = useState(offers.at(0)?.choice ?? 0);
  const [amount, setAmount] = useState(1);
  const ref = useRef<HTMLFormElement>(null);
  useWindow(ref, 'menu', { keys: { escape: onClose } });
  const offer = offers.find((o) => (o.choice ?? 0) === to) ?? offers.at(0);
  if (!offer) {
    return null;
  }
  const most = offer.amount ?? 0;
  const n = giveIntent(offer, amount).amount ?? 1;
  return (
    <div className="action-backdrop ability-backdrop" onClick={onClose}>
      <form
        ref={ref}
        className="ability-dialog give-dialog"
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label={t('give.title')}
        onClick={(e) => {
          e.stopPropagation();
        }}
        onSubmit={(e) => {
          e.preventDefault();
          act(giveIntent(offer, n));
          onClose();
        }}
      >
        <h2>{t('give.title')}</h2>
        <fieldset className="give-to">
          <legend>{t('give.to')}</legend>
          {offers.map((o) => {
            const seat = o.choice ?? 0;
            return (
              <label key={seat} className="check">
                <input
                  type="radio"
                  name="give-to"
                  checked={seat === to}
                  onChange={() => {
                    setTo(seat);
                  }}
                />
                {name(seat)}
              </label>
            );
          })}
        </fieldset>
        <div className="give-amount">
          <button
            type="button"
            aria-label={t('give.less')}
            disabled={n <= 1}
            onClick={() => {
              setAmount(n - 1);
            }}
          >
            −
          </button>
          <input
            type="number"
            aria-label={t('give.amount', { n: most })}
            min={1}
            max={most}
            value={n}
            onChange={(e) => {
              setAmount(Number(e.target.value) || 1);
            }}
          />
          <span className="give-cent">¢</span>
          <button
            type="button"
            aria-label={t('give.more')}
            disabled={n >= most}
            onClick={() => {
              setAmount(n + 1);
            }}
          >
            +
          </button>
        </div>
        <p className="give-hint">{t('give.hint', { player: name(to) })}</p>
        <div className="ability-buttons">
          <button type="submit" className="cut-button round give-confirm">
            {t('give.confirm', { n, player: name(to) })}
          </button>
          <button type="button" className="cut-button round ability-cancel" onClick={onClose}>
            {t('actions.cancel')}
          </button>
        </div>
      </form>
    </div>
  );
}
