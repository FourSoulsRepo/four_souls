# 15. Window layers

* **Status:** Accepted
* **Date:** 2026-10-19
* **Authors:** @HardDie

---

## Context

1. 19.26: a zoomed card showed under the discard window.
   1. The zoom had z-index 10; the window had 12.
   2. The player could not read the card they discarded.
2. Each z-index was picked alone, in its own CSS file.
   1. 19 values in 6 files, from 1 to 1001.
   2. Nothing said which window must cover which.
   3. A new window got a number that looked free.
3. Other pairs were wrong too.
   1. The action menu's backdrop was above both prompts by chance.
   2. A dragged hand card was above the modal overlays.
4. The owner asked for a list, like the animation list (ADR 012).

## Considered options

1. **One ordered list of CSS variables, checked by a test**
   1. Won.
   2. One file holds every number; the order reads at a glance.
   3. A test ties it to a wiki table with a reason per layer.
   4. Bare numbers fail the test, so no layer hides elsewhere.
2. **A TypeScript enum, set as inline styles**
   1. Lost.
   2. Most layers are CSS rules; inline styles would move them.
3. **Fix the one pair, add a comment**
   1. Lost.
   2. The next window would pick a number blind again.

## Decision

Use option 1.

1. `frontend/src/layers.css` lists every layer, top first.
   1. One variable per layer: `--z-<id>`.
   2. Numbers fall by 10, so a layer fits between two others.
2. Code uses `z-index: var(--z-<id>)`.
   1. A number that orders parts of one element is allowed.
   2. It carries `/* layer: local */` on its line.
3. `docs/wiki/Layers.md` has one row per layer, same order.
   1. Each row says why it covers the rows below.
4. Vitest `layer inventory` fails on:
   1. A bare z-index.
   2. Numbers out of order.
   3. A layer unused, or not defined.
   4. A wiki table that differs from `layers.css`.
5. Pairs a player meets get e2e tests in `layers.spec.ts`.
6. The order follows what the player is looking at.
   1. Pointer feedback on top: the aim arrow and its note.
   2. Game events next: effects never hide.
   3. Then the card zoom, over every window.
   4. Then modal overlays, then windows, then the table.
7. The game menu and its settings are an exception (19.230).
   1. The player opens them on purpose.
   2. They cover the effects, the zoom and the trail.
   3. Only the aim arrow and its note stay above: the pointer.
8. The browser's real stacking is checked too (37.17).
   1. Every e2e test ends with an audit of each open page.
   2. It fails on a layer trapped in a parent's stacking context.
   3. It fails on a local number that joins the window's order.
   4. It fails on a z-index that does nothing.
   5. Code: `e2e/tests/stacking.ts`.
9. No parent of a layer starts a stacking context.
   1. No opacity, transform or filter on a seat, the board or `.game`.
   2. A dead player's seat fades its parts, not itself.
10. Local numbers are -3 to 3; no layer takes one.
    1. So the audit can tell the two apart.
    2. The parent isolates them (`isolation: isolate`).
11. The Vitest scan reads whole declarations, without comments.
    1. A z-index is exactly `var(--z-<id>)`: no sum, no fallback.
    2. `--z-<id>` is set only in `layers.css`.
    3. TypeScript names no z-index at all.
12. Every layer has a pair in `layers.spec.ts`.
13. `--diagnose` reports a webview that traps the board's layers.
    1. `container-type` started a stacking context in old engines.

## Consequences

### Positive

1. The zoom shows over every window (19.26).
2. A new window must say where it goes and why.
3. Wrong pairs fail a test, not a play test.

### Negative and risks

1. The scan is a small one of its own, not a full CSS parser.
   1. It takes comments out and reads each `z-index` declaration.
   2. No new dependency for one test.
2. Stacking contexts still matter.
   1. A layer inside a positioned parent with a z-index stacks locally.
   2. The audit catches it, in any state a test ends in.
   3. A state no test reaches, or that is gone at the end, is not seen.

### Neutral

1. Effects stay above the overlays, as before.
2. The aim arrow drops from 1000 to the top of a short list.
3. Since 19.230 an effect plays under an open game menu.
