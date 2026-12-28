import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { t } from '../i18n';
import { setKeyGate } from '../keys';
import { useWindow, windowOver } from '../modal';
import { useApp } from '../store';
import { asksAction, canNext, current, ids, isLast, keyAllowed, ringIds, type Run, type Step } from '../tutorial/guide';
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

// box is an element's box on screen; null when it is not there.
function box(el: HTMLElement | null): Rect | null {
  const r = el?.getBoundingClientRect();
  return r && r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
}

// measure reads the step's elements and the bubble's size. The ring
// goes around the target and the step's ring ids (30.9); the bubble
// keeps clear of the holes and of the corner bar.
function measure(step: Step, bubble: HTMLElement | null, bar: HTMLElement | null): Layout {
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
  const found = union(ringIds(step).flatMap((id) => {
    const r = tourRect(id);
    return r ? [r] : [];
  }));
  const target = found ? grow(found, room) : null;
  const b = bubble?.getBoundingClientRect();
  const corner = box(bar);
  const avoid = corner ? [...holes, corner] : holes;
  return { ...v, holes, blocks, target, bubble: bubbleAt(target, { w: b?.width ?? 0, h: b?.height ?? 0 }, v, avoid) };
}

const same = (a: Layout | null, b: Layout) => a !== null && JSON.stringify(a) === JSON.stringify(b);

// inGuide: the event comes from the bubble or the corner bar: their own
// buttons work.
function inGuide(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('.tutorial-bubble, .tutorial-bar') !== null;
}

// Guide draws the tutorial step over the table (ADR 043, Decision 5):
// the dim with the step's elements cut out, a ring on the target, the
// text bubble with Next, and the corner bar with Skip tutorial and Exit
// (30.9). Only an action step's cut-outs take the pointer; a text
// step's only show. Keys outside the step's own hotkeys stop here;
// Enter presses Next (37.4).
// While a die rolls on the table the bubble hides, so the throw reads
// clear (30.9); it comes back when the die's effect ends. On a
// hideAfterRoll step it stays hidden until the step ends.
export function Guide({ run }: { run: Run }) {
  const step = current(run);
  const action = asksAction(step);
  const last = isLast(run);
  const guideNext = useApp((s) => s.guideNext);
  const guideSkip = useApp((s) => s.guideSkip);
  const guideExit = useApp((s) => s.guideExit);
  // rolling: a die's effect plays on the table: a throw, or a roll
  // that changes (effects.ts, kind dice).
  const rolling = useApp((s) => s.playing?.effect.kind === 'dice');
  // rolledOn: the hideAfterRoll step a die has rolled on; set while
  // rendering, as React's "adjust state on a change" pattern.
  const [rolledOn, setRolledOn] = useState<string | null>(null);
  if (rolling && step.hideAfterRoll === true && rolledOn !== step.id) {
    setRolledOn(step.id);
  }
  const hidden = rolling || (step.hideAfterRoll === true && rolledOn === step.id);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  useWindow(rootRef, 'tutorial', { blocks: false });
  // nextReady: Next shows and may be pressed.
  const nextReady = !action && !hidden && canNext(run);
  const [layout, setLayout] = useState<Layout | null>(null);

  // The elements move and resize (a card arrives, the window changes):
  // they are measured on every frame; a new box draws again.
  useLayoutEffect(() => {
    let frame = 0;
    const tick = () => {
      const next = measure(step, bubbleRef.current, barRef.current);
      setLayout((prev) => (same(prev, next) ? prev : next));
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [step]);

  // Keys: the step's hotkeys reach the table; the bubble's and a window
  // over it (the End turn question, the game menu) keep theirs; the rest
  // stop before the table sees them. Enter is Next.
  useEffect(() => {
    const allowed = (e: KeyboardEvent) => e.ctrlKey || e.metaKey || inGuide(e.target) || windowOver('tutorial') || keyAllowed(step, e.key);
    setKeyGate(allowed);
    const stop = (e: KeyboardEvent) => {
      if (!allowed(e)) {
        e.preventDefault();
        e.stopPropagation();
        if (e.type === 'keydown' && e.key === 'Enter' && !e.repeat && nextReady) {
          guideNext();
        }
      }
    };
    window.addEventListener('keydown', stop, true);
    window.addEventListener('keyup', stop, true);
    return () => {
      setKeyGate(null);
      window.removeEventListener('keydown', stop, true);
      window.removeEventListener('keyup', stop, true);
    };
  }, [step, nextReady, guideNext]);

  // A pressed bubble or bar button keeps no focus: Space then reaches
  // the next step's hotkey, not the button.
  useEffect(() => {
    const el = document.activeElement;
    if (el instanceof HTMLElement && (bubbleRef.current?.contains(el) || barRef.current?.contains(el))) {
      el.blur();
    }
  }, [step]);

  const clip = layout ? clipPath(layout.w, layout.h, layout.holes) : undefined;
  const n = run.index + 1;
  return (
    <div ref={rootRef} className={`tutorial${action ? ' tutorial-action' : ''}${hidden ? ' tutorial-rolling' : ''}`} data-step={step.id}>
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
        {!action && (
          <div className="tutorial-buttons">
            {/* A hold step's Next works once the app has done it (30.9). */}
            <button type="button" className="cut-button tutorial-next primary" onClick={guideNext} disabled={!canNext(run)}>
              {last ? t('tutorial.finish') : t('tutorial.next')}
            </button>
          </div>
        )}
      </div>
      {/* Skip tutorial and Exit in a corner, on every step (30.9): in the
          bubble they were taken for the step's own buttons. */}
      <div ref={barRef} className="tutorial-bar" role="toolbar" aria-label={t('tutorial.bar')}>
        {!last && (
          <button type="button" className="cut-button" onClick={guideSkip}>
            {t('tutorial.skip')}
          </button>
        )}
        <button
          type="button"
          className="cut-button"
          onClick={() => {
            void guideExit();
          }}
        >
          {t('tutorial.exit')}
        </button>
      </div>
    </div>
  );
}
