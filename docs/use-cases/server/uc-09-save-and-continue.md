# UC-09: Save and continue a game

**Module:** `internal/server`, `pkg/record`, `bindings/host`, `frontend`
**Status:** In progress
**Actors:** Host; the other players
**Goal:** Friends finish a game on another day (N-11)
**Preconditions:** A game is running (UC-03)

## Main scenario (happy path)

1. The host saves the game, at any moment, even with the stack open.
2. The server writes the save; every player gets "saved" and is back in the lobby.
3. Another day, the lobby lists the save with its players' nicknames, to its players.
4. One of its players loads it; a table opens with the saved seats.
5. Each player takes their seat back by token; on the app's host also by nickname.
6. When every seat is back and ready, the game goes on exactly as saved.
7. The match record goes on in the same file.

## Alternative scenarios and errors

* **1a. A player who is not the host saves:** refused with `not_host`.
* **4a. The save is from another rules engine version:** refused with `save_version`.
* **4b. Someone who did not play loads or joins it:** refused with `not_in_save`.
* **5a. A player leaves the table before the start:** the seat waits for them.
* **1b. In the app:** the host opens **Menu** in the game, then **Save and leave**.
  * Others see only **Leave game** in their menu.
  * Everyone lands on the game list with "The game was saved.".
* **4c. Continue in the app:** **Play**, **LAN**, then **Continue a saved game** (19.250).
  * The game list shows saved games: who played and when, with **Continue**.
* **5b. Who is back:** the saved game's table marks seats "back" or "not back yet".
  * Everyone presses Ready; the game goes on where it stopped.
* **4d. The LAN screen's nickname:** saved first, as **Host a game** does (19.250).
  * An empty or bad nickname: the LAN screen shows why and stays.
* **4e. Back or Esc from the saved games list:** the LAN screen (19.250).
* **6a. Random seats or 2 vs 2:** the saved seats stay (19.253).
  * No new shuffle, no new team order.
  * Each player gets back their own seat, hand and team.
* **3a. On a dedicated server (GR-02):** a client lists only saves it holds a seat token in.
  * A loaded save's table is listed only to its players too.
  * The app's host lists every save to everyone (N-11).
* **5c. On a dedicated server, a nickname alone:** refused with `not_in_save`.
  * Only the seat's token claims it; anyone may open a save there.
  * On the app's host only the host opens a save; friends may come back by nickname.
* **4f. A table or game here has the save's id already:** refused with `started` (GR-23).
* **2a. Game ids (GR-23):** a new game never takes an earlier run's id.
  * So a save never overwrites another game's save.
* **4g. A saved password table:** the save keeps no password.
  * On a dedicated server only its players' tokens claim its seats.
* **2b. The save cannot be written (GR-28):** the host gets an error; the game goes on.
  * Its record goes on in the same file, after a `resume` line.
* **3b. A save file is cut or broken (GR-26):** it is listed nowhere.
  * It becomes `.bad` and is logged once; the operator keeps it.
* **3c. A save's record is older than the retention (GR-31):** it is kept while the save is there.
* **3d. A save older than `save_days` on a dedicated server (owner answer 5 of step 35):** it is deleted.
  * 30 days by default; 0 keeps saves; the log names each deleted save.
  * A save whose table is open, or whose game goes on, stays.
  * The app's host keeps its saves.
* **2c. A player's 11th save on a dedicated server:** their oldest save is deleted.
  * A save counts for each player in it; a shared one goes for all of them.
  * The new save always stays.

## Postconditions

* The game is the same as when saved; the save file is removed once it goes on.
* Players never get the save; it holds every hand (RP-05).
