# 39. Step-by-step stack on the website

* **Status:** Accepted
* **Date:** 2026-12-03
* **Authors:** @HardDie

---

## Context

1. LR-10: the user resolves the stack one step at a time.
   1. Each step shows what happened and why, with rule links.
   2. Players may respond between steps.
   3. A step back is possible.
2. Roadmap 26.10 (was 12.4); the wizard's second ending is 26.11.
3. ADR 026 reserves `#/<lang>/stack/<data>` and a `step` function.
4. What exists:
   1. `engine.RunSituation` runs `action` or `steps`.
   2. After each step it settles: every question answered, every roll thrown.
   3. Settling passes for everyone until the action phase is open again.
   4. So one `steps` entry can resolve a whole stack; too coarse here.
   5. `Game.Apply(Intent)` runs one intent; `Game.View` shows the stack, priority, the open question.
   6. `ViewJudge` sees every hand, never deck order or the RNG.
   7. `Game.Clone` copies a game.
   8. A refusal carries a rule ID; an event does not.
   9. Dice after `setup.rolls` come from `seed`; without one, from seed 0.

## Considered options

1. **State: the payload plus a list of moves, replayed on each call**
   1. Won. A link or a reload gives the same table.
   2. Back drops the last move; no snapshot to keep.
   3. Nothing hidden (deck order) goes into the link.
2. **State: a game kept in wasm memory between calls**
   1. Lost. A reload or a shared link loses it.
3. **State: the serialized game sent to the page**
   1. Lost. A new, large format; it would carry deck order.
4. **Moves as `steps` entries in the payload**
   1. Lost. `steps` settle after each entry; their meaning must not change (ADR 034).
5. **Why: a map from event kind to rule ID, in Go**
   1. Won. One place; a test checks every ID is in the rules text.
6. **Why: rule IDs carried on every engine event**
   1. Lost. Touches every event in the engine for one page.

## Decision

Use options 1 and 5.

1. Link data
   1. Route `#/<lang>/stack/<data>` (ADR 026 item 6.4).
   2. `<data>`: `{"payload": …, "moves": […]}`, encoded as ADR 026 item 7.
   3. The payload is a normal situation; its `action`, `steps`, `expect` are ignored here.
   4. Without a `seed`, the page adds one when the view opens; the link keeps it.
2. Moves
   1. `resolve`: players pass in turn order, from the priority holder.
   2. It stops when the top item has left the stack.
   3. Or earlier: a question opens, a roll waits, or the game ends.
   4. `pass`: the priority holder passes once.
   5. `throw`: throws the roll that waits.
   6. `choose`: answers the open question by option label, as `choices`.
   7. A response: `play` or `activate` by the priority holder, with `card`, `ability`, `choices`.
   8. A move never settles on its own beyond what its kind says.
   9. A refused move stays in the list with its refusal and changes nothing.
   10. At most 100 moves; more is an error that says so.
3. Engine
   1. New function `engine.Explore(payload, moves, sets)`.
   2. It builds the table as `RunSituation` does, then runs each move.
   3. It reuses the label lookup of `steps`; no game rule changes.
4. Wasm function `stack(data)`
   1. Per move: `allowed`, `rule`, `say`, `events`.
   2. The state after the last move, as the judge sees it.
   3. State: stack items top first (kind, card, owner), priority holder.
   4. State: the open question (player, options), a waiting roll, the turn and phase.
   5. State: per player cents, HP, damage, items, hand count.
   6. Errors as `{"error": …}`, as the other functions.
   7. Each player's hand cards too: the response editor offers the holder's (26.10).
   8. Each item's roll, its ability's words and what it aims at (26.10).
5. Why
   1. A refusal links its own rule.
   2. An event links the rule of its kind, from one map in `internal/website`.
   3. A Go test checks every mapped ID exists in the rules text.
   4. An event kind with no rule shows no link.
6. Page
   1. The stack, top first, with owners; who holds priority.
   2. Buttons: Resolve the top item, Pass, Throw, the question's options.
   3. Add a response: the Goal step's move editor, for the priority holder.
   4. A list of moves, each with what happened and why.
   5. Back drops the last move; Start over drops them all.
   6. Each move is a history entry, so the browser's back works.
   7. With an empty stack, Resolve is off; Pass stays.
   8. A move the engine can't make is no refusal: the page says why.
      1. The link keeps the moves before it (26.10).
   9. A link with no data offers the site's stacked example (26.10).

## Consequences

### Positive

1. Links reproduce a step exactly, on any machine.
2. The payload format and test files do not change.
3. The page never copies a game rule; the engine decides each move.

### Negative and risks

1. Each call replays every move; slow only near the 100-move cap.
2. The event-to-rule map must grow with new event kinds.
3. A map gives a kind's usual rule, not the exact one for that case.

### Neutral

1. The app's sandbox (LR-01) could use `Explore` later.
2. A sandbox for whole turns needs more move kinds; not now.
