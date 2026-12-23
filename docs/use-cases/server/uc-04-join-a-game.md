# UC-04: Join a game

**Module:** `internal/server`, `frontend`
**Status:** In progress
**Actors:** Player
**Goal:** The player sits at a friend's game and plays
**Preconditions:** The player knows the server's address

## Main scenario (happy path)

1. The player enters the address and connects.
2. The app says hello: protocol version, nickname, card sets.
3. The server welcomes the player and lists its games.
4. The player picks a game that has a free seat.
5. The server seats the player and shows the table to everyone at it.
6. The player marks ready; the game starts when everyone is ready.

## Alternative scenarios and errors

* **2a. Different protocol version:** `client_outdated` or `server_outdated`, then the connection closes.
* **2b. Empty or too long nickname:** refused with `bad_name`.
* **4a. The game is full:** refused with `room_full`.
* **4b. The game has started:** refused with `started`.
* **4c. The player lacks a card set of the game:** refused with `missing_sets` (CD-03).
* **5a. The nickname is taken at this table:** the server adds " (2)".
* **6a. The connection drops during the game:** the player says hello again with their token and gets the seat back (N-08).
  * In the app, a "Connection lost" dialog offers Reconnect (UC-07).
* **1a. In the app:** Main menu, **Play**, **Online**, nickname and server address (15.98).
  * A bare address uses port 4774.
  * The last 5 servers show as buttons under **Recent**.
* **1b. Not an address:** the app says how one looks and does not connect.
* **1c. Nobody answers:** "Could not connect to the server.".
* **3a. The game list:** each game shows its host, taken and free seats.
  * Saved games show who played and when, with **Continue** (UC-09).
* **1d. A game on the LAN:** **Play**, **LAN** lists it; no typing (UC-17).
* **4d. A locked game (N-14):** its row shows a lock and a password field.
  * No password: "this game needs a password".
  * A wrong one: "wrong password"; the player may try again.
* **1e. A named server (N-18):** its welcome gives the name.
  * The **Recent** button shows the name; hovering shows the address.
  * The Games list shows the name under its heading.
  * A server without a name shows its address.
* **1f. Remove from Recent:** the × next to an entry removes it for good.
* **1g. A domain or a typed scheme (8.18):** see UC-27.
* **1h. Back or Esc (15.98):** one level up each time.
  * The Games list goes back to the Online screen; it goes back to the menu.
  * The Online screen lists no LAN games; those are on the LAN screen.
* **1i. Recent shows live status (15.100):** the rows show at once.
  * Then each server is asked once; its row fills in when it answers.
  * Up: a green dot and "2 open games": tables with a free seat.
  * No answer: a red dot and "Down"; the button still tries to connect.
  * The check runs each time the Online screen opens.
* **4e. Many wrong passwords (35.8, GR-06):** after 5 wrong ones from one address, each try waits 5 s.
  * After 20, a minute; a try too soon reads "Too many wrong passwords. Try again in N s."
  * Another player with the right password joins at once.

## Postconditions

* The player has a seat and sees the game from it.
