// testGuide is a three-step list for the e2e test of the guide (30.3):
// a text step, an action step and the last text step. Dev only: main.tsx
// exposes it with the fake bindings. Its texts borrow table lines; the
// real tutorials have their own (30.5 – 30.7).
import { t } from '../i18n';
import { turnAtLeast } from './checks';
import type { Step } from './guide';

export const testGuide: readonly Step[] = [
  { id: 'coins', text: () => t('table.coins'), target: 'coins' },
  // Ending the turn may put "at the end of your turn" items on the
  // stack: Pass stays usable until the next turn starts.
  { id: 'end-turn', text: () => t('turn.end_tip'), target: 'end-turn', also: ['pass'], keys: ['e', ' '], done: turnAtLeast(2) },
  { id: 'stack', text: () => t('stack.title'), target: 'stack' },
];
