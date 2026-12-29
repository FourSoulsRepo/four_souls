import { useRef, type ReactNode } from 'react';
import { useWindow, type Keys, type Layer } from '../modal';
import './Overlays.css';

// Overlay is the shell of every dialog over the table (37.4): its name,
// its layer, the dimmed backdrop, and what an open window does with the
// keyboard (modal.ts). keys are its own keys, Esc among them. outside is
// a click on the backdrop.
export function Overlay({
  label,
  layer = 'overlay',
  className = '',
  keys,
  outside,
  children,
}: {
  label: string;
  layer?: 'close-ask' | 'game-menu' | 'overlay';
  className?: string;
  keys?: Keys | undefined;
  outside?: (() => void) | undefined;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useWindow(ref, layer, { ...(keys && { keys }) });
  return (
    <div
      ref={ref}
      className={['overlay', layer === 'overlay' ? '' : `${layer}-overlay`, className].filter(Boolean).join(' ')}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          outside?.();
        }
      }}
    >
      {children}
    </div>
  );
}

// AskButton is one answer. look: the main answer, or the one chosen
// already. focus: it has the focus when the question opens.
export interface AskButton {
  text: string;
  act: () => void;
  look?: 'primary' | 'chosen' | undefined;
  disabled?: boolean;
  focus?: boolean;
}

interface AskProps {
  title: ReactNode;
  // children is the text between the title and the buttons.
  children?: ReactNode;
  buttons: AskButton[];
  // status is the line under the buttons.
  status?: ReactNode;
}

// Ask is a question in an overlay: a title, a text and the buttons.
export function Ask({
  label,
  layer,
  className,
  keys,
  outside,
  ...rest
}: AskProps & { label: string; layer?: Layer & ('close-ask' | 'game-menu'); className?: string; keys?: Keys; outside?: () => void }) {
  return (
    <Overlay label={label} layer={layer ?? 'overlay'} className={className ?? ''} keys={keys} outside={outside}>
      <div className="overlay-box">
        <AskBody {...rest} />
      </div>
    </Overlay>
  );
}

// AskBeside is a question beside the table, which stays in use under it
// (the rollback vote): no backdrop, and it takes neither the focus nor
// the table's keys.
export function AskBeside({ label, layer, className, ...rest }: AskProps & { label: string; layer: 'vote'; className: string }) {
  const ref = useRef<HTMLElement>(null);
  useWindow(ref, layer, { blocks: false });
  return (
    <section ref={ref} className={`overlay-box ${className}`} role="dialog" aria-label={label}>
      <AskBody {...rest} />
    </section>
  );
}

function AskBody({ title, children, buttons, status }: AskProps) {
  return (
    <>
      <h2>{title}</h2>
      {children}
      {buttons.length > 0 && (
        <div className="overlay-buttons">
          {buttons.map((b) => (
            <button key={b.text} type="button" className={`cut-button${b.look ? ` ${b.look}` : ''}`} disabled={b.disabled} data-focus={b.focus ? '' : undefined} onClick={b.act}>
              {b.text}
            </button>
          ))}
        </div>
      )}
      {status !== undefined && (
        <p className="overlay-status" role="status">
          {status}
        </p>
      )}
    </>
  );
}
