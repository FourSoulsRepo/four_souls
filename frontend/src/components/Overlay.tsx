import type { ReactNode } from 'react';
import './Overlays.css';

// AskButton is one answer. look: the main answer, or the one chosen
// already.
export interface AskButton {
  text: string;
  act: () => void;
  look?: 'primary' | 'chosen' | undefined;
  disabled?: boolean;
}

interface AskProps {
  label: string;
  title: ReactNode;
  // children is the text between the title and the buttons.
  children?: ReactNode;
  buttons: AskButton[];
  // status is the line under the buttons.
  status?: ReactNode;
}

// Ask is a question in an overlay: a title, a text and the buttons, on
// the dimmed backdrop of its layer.
export function Ask({ label, layer, ...rest }: AskProps & { layer?: 'close-ask' }) {
  return (
    <div className={layer ? `overlay ${layer}-overlay` : 'overlay'} role="dialog" aria-label={label}>
      <div className="overlay-box">
        <AskBody {...rest} />
      </div>
    </div>
  );
}

// AskBeside is a question beside the table (the rollback vote): no
// backdrop, so the table stays in view.
export function AskBeside({ label, className, ...rest }: AskProps & { className: string }) {
  return (
    <section className={`overlay-box ${className}`} role="dialog" aria-label={label}>
      <AskBody {...rest} />
    </section>
  );
}

function AskBody({ title, children, buttons, status }: Omit<AskProps, 'label'>) {
  return (
    <>
      <h2>{title}</h2>
      {children}
      {buttons.length > 0 && (
        <div className="overlay-buttons">
          {buttons.map((b) => (
            <button key={b.text} type="button" className={b.look} disabled={b.disabled} onClick={b.act}>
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
