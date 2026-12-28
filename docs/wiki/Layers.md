# Layers

Which window draws over which. The decision behind these rules is ADR 015; the numbers live in `frontend/src/layers.css`, and the Vitest test `layer inventory` (`layers.test.ts`) checks them against this page.

## The rules

1. **One list, top first.** Every layer is a CSS variable `--z-<id>` in `layers.css`. Only that file holds z-index numbers. The table below lists the same ids in the same order; the first row is drawn on top.
2. **Code names a layer, never a number.** A `z-index` elsewhere is `var(--z-<id>)`. The one exception is a number that only orders the parts of one element (a glow behind its card, a badge on its button); it carries `/* layer: local */` on its line, is between -3 and 3, and its element isolates it (`isolation: isolate`), so it never joins the window's order.
3. **Every layer has a reason.** Its row says what it must cover, and why. A new window gets a row before it gets a number.
4. **The test fails** when a bare z-index turns up, when the numbers are out of order, when a layer is unused, or when this table and `layers.css` disagree. A z-index is exactly `var(--z-<id>)`: no sum, no fallback number. Code (`.ts`, `.tsx`) sets none.
5. **The pairs a player meets get an e2e test.** `e2e/tests/layers.spec.ts` checks which one is drawn on top where two overlap.
6. **Every e2e test ends with an audit** of what the browser really stacks (37.17). `stackingFaults` in `e2e/tests/stacking.ts` walks every element with a z-index on each open page, and the fixture fails the test on:
   * a layer *trapped* in a parent, with the parent and the property that traps it;
   * a local number that *joins the window's layers*, as no parent isolates it;
   * a z-index that *does nothing*, on an element with no position.

   It sees the page as the test leaves it. A state that is gone by then (a drag, a flight) needs its own `expect(await stackingFaults(page)).toEqual([])` while it shows.

A layer only counts in the window's own stacking. A parent that starts a stacking context traps the layers inside it: they then order nothing but their siblings. Opacity below 1, a transform, a filter, a fixed position, a z-index of its own, `will-change` and more each start one. So nothing between the app root and a layer may have them: not `.game`, not the board, not a player's seat. To fade or move such a parent, fade or move its parts, as a dead or kicked player's seat does (`.player.dead` in `Table.css`). The layer's own element may have all of them.

## Inventory

A target prompt dims the board, and only the answers glow:

![Picking a target: answers glow, the rest dims](images/screen-prompt-pick.png)

A choice shows its options over the dimmed board:

![A choice over the dimmed board](images/screen-choice-big.png)

| ID | What | Above everything below because | Code |
|----|------|--------------------------------|------|
| `close-ask` | The question before closing the app while friends play the game it hosts (35.15, owner answer 13). | The window is going away: the player answers it before anything else, over every window, the zoom, the effects and the aiming arrow. | `components/Overlays.css` |
| `aim-why` | The note why a click did nothing: an aim at no target, or a card or turn icon not usable now (15.29). | It answers the pointer, right under it; it covers its own arrow. | `components/Table.css` |
| `aim` | The aiming arrow, also an attack's pick (20.23). | It is the pointer while aiming (the system pointer hides); the target under it may be any window's card. Over the zoom a rest opens, so its head stays in view. | `components/Table.css` |
| `game-menu` | The game menu, its end question and its settings (19.230). | The player opened it on purpose: a hovered card's zoom, a flying card, a die or a lunge must not cover it. The aiming arrow stays above: it is the pointer. | `components/Overlays.css` |
| `trail` | The attack lunge (the attacker's copy) and its starburst; the shots of damage and of a changed roll. | It plays over the effects of the same hit. | `components/Effects.css` |
| `effects` | Event effects: flying cards, reveal, dice, banner, popups. | A game event must be seen, even over a zoom or an overlay. It never catches the pointer. | `components/Effects.css` |
| `zoom` | The large copy of a hovered or held card. | The player reads a card from any window: discard, choice, look, order, a dialog (19.26). A mouse zoom lets the pointer through. | `components/Card.css` |
| `overlay` | Connection lost, paused, game over, the End turn question (V-46), the reconnecting badge and server notices (N-20). | Modal: the table and its windows wait under it. | `components/Overlays.css` |
| `vote` | The Soft rollback vote (ADR 020, 17.4); no backdrop, so the table and the history stay in view. | The game waits on it, over any prompt window or the throw; a dialog of the `overlay` row (connection lost) and the game menu cover it. | `components/Overlays.css` |
| `drag` | A hand card being dragged to play, or picked up by a click (20.20); one stopped at the board's edge while it aims; a played one waiting where it was let go, and its shrink into the stack row. | It follows the pointer over the table and its windows; a played one stays in view until the server answers. | `components/Table.css` |
| `tutorial` | The tutorial guide (30.3, ADR 043): the dim with the step's elements cut out, the ring on the target, the text bubble, and the corner bar with Skip tutorial and Exit (30.9; inside the layer, after its catch layer, so it takes the pointer; the bubble keeps clear of it). | It dims the table and every window the game opens under it, and only its cut-outs let the pointer through, so the player does only the asked action (a throw, a card's menu, a choice is used through a cut-out). A dragged card stays above it, so it is seen while it is carried; the overlays (the End turn question, connection lost), the zoom, the effects and the aiming arrow stay above, as they answer the asked action. | `components/Guide.css` |
| `throw` | The roll waiting for its throw, with its button; others' "Bo is choosing" during the start-of-game choices (20.22). | The thrown die lands here; only the button catches clicks. | `components/Throw.css` |
| `menu` | A card's action menu and the ability dialog, with their backdrop; the Give ¢ dialog (28.4, ADR 041). | The player opened it on purpose, over any prompt. | `components/Actions.css` |
| `look` | The "you look at" window in the middle. | It may come with a choice; the cards to look at come first. | `components/Actions.css` |
| `replay` | The replay bar: a record's controls, bottom left (10.2, ADR 031); hidden, only its small show button (10.7). | It is the only way to move through a record or leave it, so the table and its hand never cover it; like the Menu button, every window covers it, and a hovered card's zoom reads over it. | `components/Replay.css` |
| `menu-button` | The Menu button. | Over the table and a choice's backdrop: the player can always leave or save (15.29). Under every other window. | `components/Overlays.css` |
| `deal` | A choice's cards flying back onto their deck after the pick (20.18). | The window is gone by then; they cross the table and its cards to the deck. The Menu button and every window cover them. | `components/Actions.css` |
| `choice` | Choice, discard, order and mode windows with their backdrop (the mode window since 15.58); the bar back to a hidden one (15.29). | A prompt the game waits on; it dims and covers the whole table, the hand and the action bar (H-11). "View board" hides it. | `components/Actions.css` |
| `presence` | Another player's aiming arrow (15.36). | It points at the table and the hands; windows, the zoom, and the own arrow cover it, so a prompt stays readable. | `components/Table.css` |
| `hand` | A hovered, aiming or tapped hand card, and one flying home (20.20). | It comes to the front of the fan, but never over a prompt's buttons. | `components/Table.css` |
| `strip` | The history strip at the board's left edge (20.21). | It stays bright over the board's dim while the pointer is on it. Every window and the hand cover it. | `components/InfoPanels.css` |
| `strip-dim` | The board's light dim while the pointer is on the history strip (20.21, ADR 027 "History"). | It covers the board's cards and their local layers, so the hovered tile's popout stands out. It never catches the pointer. | `components/InfoPanels.css` |
| `action-bar` | The status, timer and skip buttons, bottom right. | Over the table, under every window. Only its buttons take the pointer: hand cards may lie under its prompt (37.5). | `components/Actions.css` |
| `tip` | The note under the small last-roll die (15.63): who rolled it and what for. | It opens over the stack panel's own lines. Every window covers it. | `components/Actions.css` |
| `under` | An item or curse with cards under it, and their bands above it (19.244). | A band rises above its row and may reach onto the board, which is drawn later. The holder stacks its own cards: the item on top of its bands. Every window, a raised hand card and the strip cover it. | `components/Table.css` |
| `other-hand` | A card back another player hovers, drags or aims with (15.36, 20.13). | It lifts out of their fan over their own character and items, which are drawn later. Windows, the own hand and a card with cards under it cover it. | `components/Table.css` |
| `sky` | The drifting night sky behind the menu screens (15.42). | Nothing: it is under everything, even the screen's own plain blocks. It is not drawn on the game table. | `components/Sky.css` |

An old webview may trap the board's layers (`strip`, `strip-dim`): the board's cell has `container-type: size`, which once started a stacking context. The browsers of the tests do not; `--diagnose` checks the player's own ([Diagnostics](Diagnostics)).

## Windows and the keyboard

An open window that blocks the table owns the keyboard (37.4): the table's hotkeys (Space, A, B, E, and Esc of an aim or a held card) wait under it, Tab stays inside, and it has `aria-modal`. It takes the focus when it opens; when it closes, the focus goes back where it was, or into the window under it. Only the top window gets keys: the one in the highest layer, then the later one in the document. This holds wherever the focus is, also after a click on plain text. How: `modal.ts` and `keys.ts` ([Client](Client)).

| Window | Layer | The table under it | Esc |
|---|---|---|---|
| The close question | `close-ask` | waits | Keep playing |
| The game menu | `game-menu` | waits | closes it |
| Its settings, its end question | `game-menu` | waits | back to the menu |
| Connection lost, paused, game over | `overlay` | waits | nothing |
| A server notice | `overlay` | waits | OK |
| The End turn question | `overlay` | waits; E confirms | Keep playing |
| The rollback vote | `vote` | works: no focus is taken. The game itself waits, so no action is sent (ADR 020, 5.8) | not its key |
| The tutorial guide | `tutorial` | works for the step's own keys; Enter is Next | as the step says |
| The action menu, the ability dialog, Give ¢ | `menu` | waits | Cancel |
| "You look at" | `look` | its hotkeys wait; the pointer still reaches the table around it | OK |
| Choice, discard, order, mode | `choice` | waits | nothing: the game waits for the answer |
| The same, hidden by "View board" | `choice` | works, as before the choice | not its key |

`e2e/tests/windows.spec.ts` presses Space, A, B and E under each window that blocks the table.

The crash screen (UC-63, 37.6) is no window: it is drawn in place of the screen, its effects and its zoom, in no layer. A notice and the close question still show over it.

A window that is not here blocks nothing: the reconnecting badge, the history panel, the replay bar, the throw.

## Adding a layer

1. Pick an id; decide which rows it must cover and which must cover it.
2. Add `--z-<id>` to `layers.css` between them; keep the numbers falling.
3. Add its row to the table above, in the same place.
4. Use `z-index: var(--z-<id>)` in the code.
5. Add a pair to `layers.spec.ts`: the layer over something it must cover, or under what must cover it. Every layer is in at least one.
6. A dialog is an `Ask` or an `Overlay` (`Overlay.tsx`); a window with its own look calls `useWindow`. Add its row to "Windows and the keyboard" and its case to `windows.spec.ts`.
