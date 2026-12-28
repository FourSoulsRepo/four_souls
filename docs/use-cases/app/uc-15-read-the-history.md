# UC-15: Read the history

**Module:** `frontend/src/history.ts`, `frontend/src/components/InfoPanels.tsx`, `frontend/src/components/HistoryStrip.tsx`
**Status:** Implemented
**Actors:** Player
**Goal:** The player never gets lost (V-03, V-05, V-06)
**Preconditions:** The game runs (UC-12)

## Main scenario (happy path)

1. The history panel sits in the board's info column, under the stack.
2. Each resolved stack item adds one entry, with an icon.
3. Each turn starts with a "Turn N: <name>" line.
4. The newest entry is at the bottom; the list scrolls.
5. Hovering an entry with a card zooms that card.
6. The turn badge shows the turn number, the active player and the step.
7. The active player's area shows the loot plays, attacks and buys left.
8. The strip shows resolved stack items as icons, newest on top.
   1. The icons are the stack panel's: card art, a die, a blood drop, a skull.
   2. A sword badge marks an attack; a bolt marks a played loot card.
   3. A line marks the first item of each turn.
   4. Hovering an icon shows the card large, the used ability, and the owner.
   5. Only the newest 40 icons show; the History panel keeps every line (19.138).
   6. Rolls and damage are half height; the rest full (20.21).
   7. A thin frame shows the owner's player color.
   8. A new icon slides in from the left; the rest move down.
   9. Nothing moves while the pointer is on the strip.
   10. New icons come in when the pointer leaves.
   11. The foot fades when more icons are below; the strip scrolls.
   12. The strip is one hit area: the nearest icon shows.
   13. Each newly hovered icon plays a soft sound; the board dims.
   14. A play's card shows the damage and death its own items caused.
   15. An attack's roll, damage and kill show swords, not an arrow.
   16. An attack roll shows the attacker large, then the monster.
   17. Targets stand in one row up to four, then two rows.
9. The strip runs along the board's left edge (15.22).
   1. Its History button opens the full history panel.
   2. The panel starts hidden, so the stack has the room.
10. Each strip icon says only what that item did.
   1. A card that rolls shows twice: the play, then its result.
   2. The play says "Roll."; the result says the rolled line.
   3. Attack rolls and damage name the monster and who dealt it.

## Alternative scenarios and errors

* **2a. Hidden cards:** another player's loot reads "Bo loots a card".
  * The viewer's own loot names the card.
* **1a. Hide:** the Hide button, or History again, closes the panel.
* **5a. Touch:** tapping an entry zooms its card; the next tap closes it.
* **7a. Counters:** a card with counters shows their number.
* **4a. Copy:** history text can be selected and copied (V-10).
* **2b. A card changes hands (V-14):** a steal or a give adds a line.
  * The taker reads "You get Bomb from Bo".
  * The giver reads "Ann gets your Bomb".
  * Everyone else reads "Ann gets a card from Bo".
* **2c. A changed roll (19.1):** the entry shows the die and the result.
  * Polycephalus's -2: "Roll — attack roll (rolled 6 → 4)".
  * The strip's die and line show the result: "Ann rolls 4 against Fly".
  * An unchanged roll shows one number: "(rolled 6)".
* **2d. A rollback (UC-30):** undone rows turn grey; a row says who rolled back.
* **2e. A play (17.7):** a played loot card or a used item has no line of its own.
  * Its result is the resolved line, in the History and the strip.
  * In a game with rollback, the Undo button names the play (UC-30).
* **2f. A shuffle (19.178):** a line names the deck.
  * "The monster deck is shuffled"; a card's shuffle and a deck refill too.
  * The deal's shuffles at the game's start have no line.
* **2g. An item becomes a soul (37.9):** "Lost Soul becomes a soul".
  * Nobody gained a soul, so the line names no player (Q-60).
* **2h. A look at a deck's top card (19.90, 37.9):** the line names the deck.
  * It says top or bottom: "Bo puts the top room card on the bottom".
  * Only the player who looked reads the card's name.
* **6a. The room step (37.9):** the turn badge reads "Room".

## Postconditions

* The history holds what this player saw since joining the table.
* Planned: the whole match after a reconnect, with replays (step 10).
