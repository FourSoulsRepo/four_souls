// The tutorials "Learn to play" lists (ADR 043, Decision 6), in order.
// Each one is a game on the app's tutorial server (its id is the
// server's tutorial, pkg/server/internal/tutorial) with a step list over the
// table. Later tutorials teach the rules to new players (11.6).
import { t } from '../i18n';
import { controlsSteps } from './controls';
import type { Step } from './guide';

// Tutorial is one entry of the list.
export interface Tutorial {
  // id is the server's tutorial: the create option tutorial.
  id: string;
  // seats is the tutorial game's seat count; the server sets it anyway.
  seats: number;
  name: () => string;
  about: () => string;
  steps: readonly Step[];
}

export const tutorials: readonly Tutorial[] = [
  {
    id: 'controls',
    seats: 2,
    name: () => t('learn.controls'),
    about: () => t('learn.controls_about'),
    steps: controlsSteps,
  },
];

// findTutorial is the tutorial with id; undefined: none.
export function findTutorial(id: string): Tutorial | undefined {
  return tutorials.find((tut) => tut.id === id);
}
