// Ability words the engine shows but no card prints: a mode or a later
// part of an ability (29.11, owner 2026-12-22). Each line's English is
// the engine's words exactly, so abilityWords (i18n.ts) finds the line
// by them. The keys are t() literals here, so the key checks see them.
import type { Key } from './i18n';

export function unprintedWords(t: (key: Key) => string): string[] {
  return [t('words.book_of_belial.add'), t('words.book_of_belial.subtract'), t('words.devil_deal.search')];
}
