# UC-18: See a hidden card

**Module:** `frontend/src`, `rules_engine` (engine repo)
**Status:** Implemented
**Actors:** Player
**Goal:** The player sees the cards an effect lets them look at
**Preconditions:** A game runs; the player uses a "look at" effect

## Main scenario (happy path)

1. The player uses an effect that looks at hidden cards.
   1. Example: Forever Alone, "Look at the top card of a deck".
2. The player picks the deck, if asked.
3. The effect resolves.
4. A "You look at" dialog shows the cards in the middle (V-07).
5. The player may zoom each card as usual (UC-11).
6. The dialog stays through later updates.
7. The player presses OK; the dialog closes.

## Alternative scenarios and errors

* **4a. Other players:** they get no card and no dialog.
  * Their history says "Ann looks at a card".
* **4b. A choice comes with it:** the dialog sits in the middle.
  * The choice stays at the bottom edge, below it.
* **7a. History:** the looker's history keeps "You look at <card>".
  * Its zoom shows the card again.
* **2a. A choice about the card (19.11):** e.g. Cain's Eye, Golden Horseshoe.
  * "Put the top card on the bottom?" shows the card above its buttons.
  * The buttons name the card by its title.
  * Only the chooser sees the card; others see no dialog.
* **2b. Put them back in any order (19.16):** e.g. Sleight of Hand, The Compass.
  * One dialog shows a row of places, "1 · top" first, and the cards.
  * A click on a card puts it in the next free place.
  * A click on a placed card takes it back; later ones move up.
  * "Put back" is enabled once every card has a place.
  * Only the chooser sees the cards; others read "Ann is putting cards back".
  * The cards come from the deck at a choice's size, if they fit one row (20.18).
  * Others see small backs over that deck meanwhile (UC-13 5m).
  * No "You look at" dialog follows; the order dialog showed them.
* **1a. Look at any time (19.30):** e.g. There's Options.
  * On the owner's turn the treasure deck's top card lies face up.
  * Only the owner sees it; others see the card back.
  * A click on the deck still buys from it.
* **4c. A look at hands (19.71):** e.g. XXI. The World, Mom's Eye, X-Ray Vision.
  * The dialog shows one row per hand, in the order the cards came.
  * Each row has its owner's name above it: "Bo's hand".
  * A look at deck cards keeps one row with no name.
  * The history line stays "You look at <card>".
* **2c. Everyone learns the choice (19.90):** after 2a, a history line for all.
  * The chooser: "You put <card> on the bottom" or "You keep <card> on top".
  * Others: "Ann puts the top loot card on the bottom".
  * Or: "Ann keeps the top loot card on top".
  * Others' line names the deck, never the card.
* **2d. Pick one of the cards (19.130):** e.g. XVIII The Moon, IV The Emperor.
  * The choice shows the deck's top cards; the player picks the one on top.
  * No "You look at" dialog follows; the choice showed them.
  * The history keeps "You look at <card>" for each.
  * The same after a question about one card (2a).
* **2e. The board shows top or bottom (19.147):** after 2a, 2c or 2d.
  * Others see a small back over the deck while the player decides.
  * A card kept on top drops onto its deck.
  * A card put on the bottom slides out beside the deck, then under it.
  * A tag on the deck says "Top", "Bottom" or "Bottom ×4".
  * The chooser sees the card's face; others see its back.
  * After The Moon's pick, the chooser's other cards slide under the deck.
  * Also XII. The Hanged Man and Sack Head, one deck at a time.
  * Also effects that reveal cards and put the rest on the bottom.
* **2f. A look and a choice at once (19.306):** e.g. Friendly Sack.
  * The card looks at the cards, then asks about them, in one step.
  * Only the choice shows them; no "You look at" dialog opens.
  * The history keeps "You look at <card>" for each.
* **7b. Esc (37.4):** the same as OK.
  * Until it closes, the table's keys wait; the pointer still works beside it.

## Postconditions

* The cards stay where they were; only the looker saw them.
* After 2b, the deck's top cards are in the order the player set.
