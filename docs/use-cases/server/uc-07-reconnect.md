# UC-07: Reconnect after a lost connection

**Module:** `pkg/server`, `frontend`
**Status:** In progress
**Actors:** A player who lost the connection; the other players
**Goal:** The player comes back to their seat, or the others go on without them
**Preconditions:** A game is running (UC-04)

## Main scenario (happy path)

1. A player's connection drops.
2. The game pauses for everyone; the others see who is away (N-08).
3. The player's app connects again and says hello with its token.
4. The server gives the seat back and sends the full current view.
5. The pause ends; the game goes on where it stopped.

## Alternative scenarios and errors

* **2a. The others vote:** each connected player votes to wait longer or to kick; a vote can be changed.
* **2b. More than half vote to kick:** the away players are kicked; their seats stay empty, never a bot.
* **2c. A kicked seat's turn:** the server answers its prompts the minimal way (pass or end the turn, first cards, first option).
* **3a. A kicked player comes back:** the server refuses the seat and closes the connection.
* **3b. The connection drops at a table before the start:** the seat is freed (UC-04).
* **1a. In the app:** a "Connection lost" dialog keeps the table on screen.
  * **Reconnect** says hello again with the seat's token.
  * **Leave** goes back to the main menu.
* **2d. The others, in the app:** a "Waiting for <name>" dialog shows the votes.
  * **Wait** or **Go on without them**; a vote can be changed.
* **1b. The app was closed:** the app keeps the last game's server and seat token in its settings.
  * Joining that server again sends the token; the player is back in their seat.
  * The welcome names the seat, so the app knows which player it is.
* **2e. A kicked seat rolls:** the server throws its die at once (15.60).
* **3c. The game is over:** the token takes the player to the lobby, not back (19.32).
  * The player keeps the token.
  * The record download works while a player is still in the game (19.166).
  * A new game with that token is the one a later hello comes back to.
  * Once no player is connected, the finished game closes; its record stays on disk.
* **1c. The app reconnects by itself (N-20):** at once, then after 1, 2, 4, 8, then every 10 seconds.
  * A small "Reconnecting…" badge shows; the table stays in view.
  * The "Connection lost" dialog replaces it after 30 seconds.
  * A failed retry's error shows only in that dialog.
* **1d. The menu offers Rejoin (15.99):** a restarted app asks the saved seat's server.
  * The seat is still on: "Rejoin: Ann's game · LAN" (or Online) in the top corner.
  * One click takes the seat back, by the path it was joined by.
  * The menu never waits for the answer; nothing in it moves.
  * The seat is gone: no button; the app forgets the seat.
  * No answer: no button; the seat is kept for the next check.
* **1e. The seat is forgotten (15.99):** when the game ends, or the player leaves on purpose.
  * **Leave game**, **Leave** in "Connection lost", leaving a table.
  * A crash or a closed window keeps it.
  * A crashed LAN host has nothing to rejoin; it continues from a save (UC-09).
* **4a. A move was sent as the connection dropped (19.86):** it may never have reached the server.
  * The new connection's welcome frees the player's buttons.
  * The full view shows whether the move was played.
  * A move that was lost can be made again.
* **2f. A kicked seat at the table (19.187):** every other seat sees it is gone.
  * "Left for good" by the player's name.
  * The seat fades, as a dead player's does.
  * Its tooltip says a vote kicked them.
* **2g. A kicked seat owes an attack (19.255):** the server attacks for it at once.
  * It can't pass or end the turn then (R-ATK-03).
  * The target question takes its first option; the game goes on.
* **2h. A kick vote right after the drop (35.8, GR-11):** it is refused until every away player has been away 30 s.
  * The player reads "A kick vote opens once the missing player has been away 30 s: in N s."
  * A vote to wait still counts at once.
* **2i. The response timer is on (35.22, GR-102):** a pause gives no new time.
  * The player who must answer and drops keeps their deadline; their time runs while away.
  * Back after it passed: the server answers for them at once.
  * Dropping and coming back again and again cannot hold the game.
  * Another player's drop stops the waiting player's time; it goes on after the pause.
* **3d. In the app, a kicked player comes back (37.2):** a dialog says "You were voted out of this game".
  * The server's game list shows under it.
  * The app does not try again by itself.
  * The same after a restart, by Rejoin.
* **3e. The server no longer has the game (37.2):** a dialog says so; the game list shows.
* **3f. The server refuses the app's version (37.2):** the retries stop.
  * The "Connection lost" dialog shows the reason.
  * **Reconnect** there tries again.
* **3g. The server is full (37.2):** the app keeps trying, with the waits of 1c.
* **1f. The player leaves while the app reconnects (37.2):** the attempt stops.
  * The next game reconnects by itself as always.
* **1g. The connection dies without a word (37.28):** after a sleep or a change of network nothing closes.
  * The app asks the server for the state (`resync`) when it hears nothing:
    * for 5 s after a move, or for 30 s when the player does nothing;
    * at once after a sleep, a new network, or when the window shows again.
  * Any message from the server within 10 s: all is well, and the player sees nothing.
  * No message: the app drops the connection and reconnects, as in 1c.
  * So a lost move costs about 15 s, and a waiting player is back within about 42 s.
  * The server gives a silent seat up after 45 to 75 s, so the others mostly see no pause.
  * The lost move can be made again, as in 4a; the app never sends it again itself.
* **1h. The same in the lobby or at a table (37.28):** the app asks for the game list instead.
  * No answer: the join screen says the connection was lost, as after any drop there.
  * The app does not connect again by itself; the player does.

## Postconditions

* The player plays on from the same seat, or the game goes on without them.
