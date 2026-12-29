# UC-63: Carry on after a crash

**Module:** `frontend`
**Status:** Implemented
**Actors:** Player
**Goal:** An error in the app never leaves an empty window
**Preconditions:** A screen of the app fails to draw

## Main scenario (happy path)

1. The table fails to draw.
2. The crash screen shows instead: "Something went wrong".
   1. It says there is no log file, and that nothing is sent.
   2. It shows the error's own words; they can be selected.
   3. The seat stays connected; the others see no pause.
3. The player presses **Back to the table**.
   1. What played on the table stops.
   2. The app asks the server for the state.
4. The table shows as the server sent it.

## Alternative scenarios and errors

* **3a. Main menu:** the app leaves the game, as Leave in the game menu does.
  * A game hosted here ends for the others too.
* **3b. The app is reconnecting:** the table shows once it is back.
* **3c. The game is over and its server gone:** the last table is drawn again.
* **3d. A record plays (UC-45):** its step is read again.
* **4a. It fails again:** the crash screen shows again.
  * The app never tries again by itself.
* **1a. Another screen fails:** only **Main menu** is offered.
  * The table before the start has both buttons.
* **1b. An effect, the card zoom or the sky fails:** only it is skipped.
* **1c. An update's effects fail:** they are skipped; its table shows.
* **1d. The rules website fails:** it shows the error and **Reload the page**.

## Postconditions

* The player is back at the table, or in the main menu with no game left.
* The terminal the app was started from has the error's details.
