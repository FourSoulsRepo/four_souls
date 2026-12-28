# UC-51: Solve a stack step by step

**Module:** `frontend/src/site`, `internal/website`, `rules_engine`
**Status:** Implemented
**Actors:** Player, rules judge
**Goal:** See how a stack resolves, one item at a time, and why
**Preconditions:** A browser with `DecompressionStream`; the built site

## Main scenario (happy path)

1. The player opens a stack link: `#/en/stack/<data>`.
   1. The data holds a situation payload and the moves made so far.
2. The page loads the rules engine, as for a check link (UC-38).
3. The page shows the table after the moves.
   1. The stack, top first: each item's card, kind and owner.
   2. A roll's value, the ability's words, what the item aims at.
   3. Who holds priority, or the open question, or the roll that waits.
   4. Each player's cents, HP left, damage, items and hand size.
4. The player presses Resolve the top item.
   1. The players pass in turn order until the top item has resolved.
   2. The engine decides; the page copies no rule.
5. The page adds the move to the list of moves.
   1. Each event of the move, with its rule as a link.
6. A card asks a question: the page shows its options as buttons.
   1. The player picks one; the item finishes resolving.
7. A roll waits for its throw: the player presses Throw.
8. The player resolves the next item, and so on.
9. With an empty stack, Resolve is off; Pass stays.

## Alternative scenarios and errors

* **1a. The link has no seed:** the page adds one.
  * The address keeps it; a reload deals the same decks and dice.
* **1b. No data in the link:** the page offers the site's example stack.
* **1c. The link is cut or broken:** the page says so.
* **3a. The engine can't set up the payload:** its reason shows, in English.
  * Back and Start over still work.
* **4a. Pass:** the priority holder passes once; the next player holds it.
* **4b. Add a response:** the priority holder plays a loot card or uses an ability.
  * The Goal step's move editor picks the card, ability and choices.
  * The response goes on top of the stack.
* **4c. The engine refuses the move:** the list shows it as refused.
  * Its reason, and its rule as a link.
  * The table does not change.
* **4d. The engine can't make the move:** the page says why.
  * The move stays out of the link.
* **5a. Back:** the last move is dropped; the table is as before it.
* **5b. Start over:** every move is dropped.
* **5c. The browser's back button:** each move is a history entry.
* **5d. The player clicks a rule ID:** the rules page opens at that rule.
* **2a. The engine does not load:** the page shows why, with Retry.
* **4e. Another move, or Back, after 4d:** the reason goes.

## Postconditions

* The address is a link that opens the same table, with the same moves.
* Nothing was sent to a server.
