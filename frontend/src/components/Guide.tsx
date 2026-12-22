import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { setKeyGate } from '../keys';
import { useApp } from '../store';
import { asksAction, current, ids, isLast, keyAllowed, type Run, type Step } from '../tutorial/guide';
import { bubbleAt, clipPath, grow, merge, pad, union, type Rect, type Side } from '../tutorial/spotlight';
import { px } from '../uiScale';
import './Guide.css';

// Layout is the spotlight as measured: the view, the holes, the target
// and where the bubble stands.
interface Layout {
  w: number;
  h: number;
  holes: Rect[];
  // blocks are the step's blocked elements: dimmed again, no input.
  blocks: { id: string; r: Rect }[];
  target: Rect | null;
  bubble: { x: number; y: number; side: Side };
}

// tourRect is the box around every element of one data-tour id that
// shows; null when none does.
function tourRect(id: string): Rect | null {
  const rects = [...document.querySelectorAll(`[data-tour="${CSS.escape(id)}"]`)]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.width > 0 && r.height > 0)
    .map((r) => ({ x: r.left, y: r.top, w: r.width, h: r.height }));
  return union(rects);
}

// measure reads the step's elements and the bubble's size.
function measure(step: Step, bubble: HTMLElement | null): Layout {
  const v = { w: window.innerWidth, h: window.innerHeight };
  const room = px(pad);
  const holes = merge(ids(step).flatMap((id) => {
    const r = tourRect(id);
    return r ? [grow(r, room)] : [];
  }));
  const blocks = (step.block ?? []).flatMap((id) => {
    const r = tourRect(id);
    return r ? [{ id, r }] : [];
  });
  const found = step.target ? tourRect(step.target) : null;
  const target = found ? grow(found, room) : null;
  const b = bubble?.getBoundingClientRect();
  return { ...v, holes, blocks, target, bubble: bubbleAt(target, { w: b?.width ?? 0, h: b?.height ?? 0 }, v, holes) };
}

const same = (a: Layout | null, b: Layout) => a !== null && JSON.stringify(a) === JSON.stringify(b);

// inGuide: the event comes from the bubble, or from a window over the
// tutorial layer (the End turn question, the game menu): their own
// keys and buttons work.
function inGuide(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('.tutorial-bubble, .overlay') !== null;
}

// Guide draws the tutorial step over the table (ADR 043, Decision 5):
// the dim with the step's elements cut out, a ring on the target and
// the text bubble with Next, Skip tutorial and Exit. Only an action
// step's cut-outs take the pointer; a text step's only show. Keys
// outside the step's own hotkeys stop here.
export function Guide({ run }: { run: Run }) {
  const step = current(run);
  const action = asksAction(step);
  const last = isLast(run);
  const guideNext = useApp((s) => s.guideNext);
  const guideSkip = useApp((s) => s.guideSkip);
  const guideExit = useApp((s) => s.guideExit);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout | null>(null);

  // The elements move and resize (a card arrives, the window changes):
  // they are measured on every frame; a new box draws again.
  useLayoutEffect(() => {
    let frame = 0;
    const tick = () => {
      const next = measure(step, bubbleRef.current);
      setLayout((prev) => (same(prev, next) ? prev : next));
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [step]);

  // Keys: the step's hotkeys reach the table; the bubble's and a window
  // over it keep theirs; the rest stop before the table sees them.
  useEffect(() => {
    const allowed = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || inGuide(e.target) || keyAllowed(step, e.key);
    setKeyGate(allowed);
    const stop = (e: KeyboardEvent) => {
      if (!allowed(e)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', stop, true);
    window.addEventListener('keyup', stop, true);
    return () => {
      setKeyGate(null);
      window.removeEventListener('keydown', stop, true);
      window.removeEventListener('keyup', stop, true);
    };
  }, [step]);

  // A pressed bubble button keeps no focus: Space then reaches the
  // next step's hotkey, not the button.
  useEffect(() => {
    const el = document.activeElement;
    if (el instanceof HTMLElement && bubbleRef.current?.contains(el)) {
      el.blur();
    }
  }, [step]);

  const clip = layout ? clipPath(layout.w, layout.h, layout.holes) : undefined;
  const n = run.index + 1;
  return (
    <div className={`tutorial${action ? ' tutorial-action' : ''}`} data-step={step.id}>
      <div className="tutorial-shade" style={{ clipPath: clip }} />
      {/* The pointer passes only through an action step's cut-outs. */}
      <div className="tutorial-catch" data-testid="tutorial-catch" style={action ? { clipPath: clip } : undefined} />
      {layout?.blocks.map(({ id, r }) => (
        <div
          key={id}
          className="tutorial-block"
          data-testid="tutorial-block"
          style={{ left: r.x, top: r.y, width: r.w, height: r.h }}
        />
      ))}
      {layout?.target && (
        <div
          className="tutorial-ring"
          style={{ left: layout.target.x, top: layout.target.y, width: layout.target.w, height: layout.target.h }}
        />
      )}
      <div
        ref={bubbleRef}
        className="tutorial-bubble"
        role="dialog"
        aria-label={t('tutorial.label')}
        data-side={layout?.bubble.side}
        style={layout ? { left: layout.bubble.x, top: layout.bubble.y } : { visibility: 'hidden' }}
      >
        <p className="tutorial-count">{t('tutorial.step', { step: n, total: run.steps.length })}</p>
        <p className="tutorial-text">{step.text()}</p>
        <div className="tutorial-buttons">
          {!action && (
            <button type="button" className="tutorial-next primary" onClick={guideNext}>
              {last ? t('tutorial.finish') : t('tutorial.next')}
            </button>
          )}
          {!last && (
            <button type="button" onClick={guideSkip}>
              {t('tutorial.skip')}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              void guideExit();
            }}
          >
            {t('tutorial.exit')}
          </button>
        </div>
      </div>
    </div>
  );
}
