// The controls tutorial's steps (ADR 043, "Script (30.1)" in
// docs/roadmap/30-controls-tutorial.md). For now one welcome step; the
// table tour and the turn come in 30.5 – 30.7.
import { t } from '../i18n';
import type { Step } from './guide';

export const controlsSteps: readonly Step[] = [{ id: 'welcome', text: () => t('tutorial.controls.welcome') }];
