// The draw counter (37.19, FR-29): how often the parts a player sees many
// of are drawn. e2e/tests/draws.spec.ts limits it: an update draws the
// table once, and only the cards and rows that changed. A test hook (ADR
// 044): a release build counts nothing.

// Counted is a part whose draws are counted.
type Counted = 'table' | 'card' | 'row';

// draws are the draws so far, by part.
export const draws = new Map<Counted, number>();

// drew counts one draw; a counted component calls it as it draws.
export function drew(part: Counted): void {
  if (__TEST_HOOKS__) {
    draws.set(part, (draws.get(part) ?? 0) + 1);
  }
}
