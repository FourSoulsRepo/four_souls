# UC-03: Host a game

**Module:** `pkg/server`, `bindings/host`, `frontend`
**Status:** In progress
**Actors:** Host (a player)
**Goal:** A game waits in the lobby for friends to join
**Preconditions:** The app runs; or a dedicated server is reachable

## Main scenario (happy path)

1. The host starts hosting in the app.
2. The app runs the server and shows its LAN and virtual LAN addresses.
3. The host connects to it like any client and says hello with a nickname.
4. The host creates a game: 2–4 seats and the card sets to play with.
5. The server opens a table and seats the host at seat 1.
6. Friends join (UC-04); the host sees their nicknames appear.
7. Everyone marks ready; the game starts when every seat is taken.

## Alternative scenarios and errors

* **4a. Seats outside 2–4:** the server refuses with `bad_setup`.
* **4b. Unknown card set:** the server refuses with `bad_setup`.
* **4c. The host lacks a card set:** refused with `missing_sets` (CD-03).
* **7a. Someone leaves before the start:** their seat is free again.
* **7b. The host leaves:** the table stays while anyone sits at it.
* **1a. In the app:** Main menu, **Play**, **LAN**, **Host a game** (15.97).
  * Nickname and players (2–4); "Detailed setup" shows the rest (GS-10).
  * Detailed: response timer, bonus souls.
  * Detailed: random seats, the players sit in a random order (UC-37).
  * Draft and bans wait for the tournament tools (roadmap, Future).
  * Host bans need the card list; they come with the card component.
  * Detailed also has deck ratios, on by default (UC-20).
* **2a. The port is taken:** the app shows the error and stays on the host screen.
  * The error names the port, in the player's language (GR-59).
* **6a. The table screen:** the host sees "Friends join at" and the addresses.
* **6b. Copy an address:** the addresses can be selected and copied (V-10).
* **6c. LAN players:** the app answers LAN searches until the game ends (UC-17).
* **1b. Password (N-14):** the host may set one, up to 64 characters.
  * Friends need it to join; the game list shows a lock.
  * It is never shown again, logged, recorded or saved.
* **7c. The host leaves in the app:** the app stops its server; friends lose the connection.
  * Closing the app while friends play asks first (UC-62).
* **1c. Card sets (CD-02):** the host ticks the sets, oldest first.
  * The Base Game is always in; its box can't be unticked.
  * The server adds the Base Game if a client leaves it out.
  * The game list shows each game's sets, e.g. "Base Game, Gold Box".
  * Gold Box and Four Souls+ are core sets: ticked by default, optional.
* **1d. The last setup:** the host screen starts from the last hosted game.
  * Players, card sets, detailed setup, response timer, bonus souls.
  * Kept in the app settings; the password is never kept (N-14).
  * The deck ratios box too (UC-20).
  * The game mode, challenge and difficulty too (UC-41).
  * The 2 vs 2 modes too (UC-54).
* **1e. On a dedicated server:** the player creates the game there (UC-19).
* **4d. A friend creates on the host's app:** refused with `not_host` (N-17).
  * The friend's app offers no "Create a game" there.
* **1f. Back or Esc on the host screen:** the LAN screen (15.97).
* **4e. A challenge (ADR 028):** the options name it and its difficulty.
  * Exactly 2 seats; else refused with `bad_setup` (`error.challenge_seats`).
  * Unknown challenge: `bad_setup` (`error.no_challenge`).
  * A difficulty it lacks: `bad_setup` (`error.no_difficulty`).
  * The game list shows the challenge and its difficulty.
  * The host screen picks it: "Game mode", challenge, difficulty (UC-41).
* **1g. Continue a saved game:** on the LAN screen, beside **Host a game** (19.250).
  * The host screen has no such button; see UC-09.
* **2b. No network (e.g. Wi-Fi off):** the app still hosts, on 127.0.0.1 (19.248).
  * The table screen shows one line in place of the addresses.
  * It says friends cannot join now; the host and bots can play.
  * Bots take the free seats; the game starts as usual (UC-47).
* **4f. 2 vs 2 (ADR 040):** the options name the turn order, `aabb` or `abab`.
  * Exactly 4 seats and no challenge; else refused with `bad_setup`.
  * The game list and the table name the mode.
  * The host screen picks it in "Game mode"; teams in the lobby (UC-54).
* **2c. The system refuses the port, or the address is not this computer's:** its own line (GR-95).
  * Any other start error: "Could not start hosting the game"; the cause goes to the log.

## Postconditions

* The game runs; every seat gets its own view (ADR 006).
