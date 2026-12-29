import { AnimatePresence, motion, useIsPresent, type HTMLMotionProps } from 'motion/react';
import type { ReactNode } from 'react';
import { feel } from '../feel';
import { calmAt, motionOff, viewScale } from '../motionPref';
import { useApp } from '../store';

// useRowScale is how long row moves take, as a factor of their normal
// time; 0 when animations are off (ST-05), or for a rollback's table.
function useRowScale(): number {
  return useApp(viewScale);
}

// Rows holds the moving rows of the stack panel (15.51, V-39). A
// leaving row stays until it has faded out. With animations off, rows
// come and go at once. A rollback keeps the list as it is, so its rows
// only jump: they do not mount again.
export function Rows({ children }: { children: ReactNode }) {
  const on = !useApp(motionOff);
  return on ? <AnimatePresence initial={false}>{children}</AnimatePresence> : children;
}

// Row is one row in Rows, under a stable key: a new row fades in, the
// others slide to their new place, and a leaving row fades out before
// the rest close the gap. A leaving row is no place for effects or a
// drop (data-zone, data-stack), and screen readers skip it. With less
// motion the others are at their new place at once.
export function Row(props: HTMLMotionProps<'li'>) {
  const scale = useRowScale();
  const present = useIsPresent();
  const gone = present ? {} : { 'data-zone': undefined, 'data-stack': undefined, 'aria-hidden': true, style: { ...props.style, pointerEvents: 'none' as const } };
  return (
    // anim: row-move
    <motion.li
      {...props}
      {...gone}
      layout={calmAt(scale) ? false : 'position'}
      initial={scale > 0 ? { opacity: 0 } : false}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: feel.row.fade * scale, layout: { duration: feel.row.move * scale } }}
    />
  );
}
