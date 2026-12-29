# UC-62: Close the app while hosting

**Module:** `main.go`, `bindings/host`, `pkg/server`, `frontend`
**Status:** Implemented
**Actors:** Host (a player)
**Goal:** Friends' game never ends without the host knowing
**Preconditions:** The app hosts a game (UC-03); friends play in it

## Main scenario (happy path)

1. The host closes the window, or presses **Quit** in the main menu.
2. The app sees friends connected to a running game it hosts.
   1. The host's own player does not count.
   2. A second copy of the app on this computer counts.
   3. Bots do not count.
3. The window stays; a question covers every screen.
   1. "Close the app?"
   2. Friends play the game you host; closing ends it for them.
4. The host presses **Keep playing**.
   1. The question goes; nothing changes.

## Alternative scenarios and errors

* **2a. Nobody else plays:** the app closes at once, as before.
  * No game, only the host, only bots, or a finished game.
  * Friends at a table that has not started yet do not count.
* **2b. The lobby does not answer within 2 s:** the app closes as in 2a.
* **4a. Close anyway:** the app stops hosting, then closes.
  * Friends lose the connection, as when the host leaves (UC-03, 7c).
  * A failed stop still closes the app.
* **4b. Esc (37.4):** the same as **Keep playing**.

## Postconditions

* Either the app runs on as before, or it is closed and hosts nothing.
