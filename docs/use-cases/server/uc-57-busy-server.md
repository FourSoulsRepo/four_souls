# UC-57: A busy server stays up

**Module:** `pkg/server`, `pkg/server/cmd/server`, `frontend`
**Status:** Implemented
**Actors:** A player; an operator; the server
**Goal:** One client or too many games never take the server down
**Preconditions:** A dedicated server runs (UC-02)

## Main scenario (happy path)

1. The operator starts the server; `-max_games` is 100 by default.
2. A player creates a game while fewer than 100 tables and games run.
3. The table opens as usual (UC-19).
4. Players play; the app sends far below 20 messages a second.
5. Nothing is slowed; nobody notices the limits.

## Alternative scenarios and errors

* **2a. The server already runs as many tables and games as it may:**
  * The player sees "This server already runs as many games as it can (100). Try again later."
  * No table opens; the player stays in the lobby.
  * Loading a saved game is refused the same way.
  * Joining a table that is open already still works.
  * The server log says once that the cap holds.
* **2b. A table or game closes:** the next create works again.
* **1a. The operator sets `-max_games 0`:** there is no cap.
* **4a. A client sends more than 50 messages at once, then over 20 a second:**
  * The server reads its messages more slowly; none is lost.
  * Every other game plays on at full speed.
  * The server log names the client's address once.
* **4b. A client asks for the same view again and again (resync):**
  * While one such request waits, the others are dropped.
* **1b. A restart brings back more kept games than the cap:** all of them come back.
* **1c. The server has as many connections as `-max_conns` (1,000 by default):**
  * A new client sees "This server already has as many players connected as it can (1000). Try again later."
  * The connection closes; everyone connected plays on.
  * The server log says once that the cap holds.
* **1d. A socket says nothing for 10 s after it opens:** the server closes it.
* **4c. A peer goes silent (network gone, no close):**
  * After 75 s without a message or a pong the server closes it.
  * The player's seat waits for their return as after any drop (N-08).
* **4d. A client floods pings:** they are paced like messages; it gets few pongs.
* **4e. A hello or create lists more than 64 card sets:** it is refused.
* **4f. A web page of another site tries the server's WebSocket:** it is refused.
* **4g. An HTTP keep-alive socket stays idle for 60 s:** the server closes it.
* **2c. A nickname holds an invisible or bidi format character:** it is refused as a bad name. Emoji keep theirs; a nickname saved before this rule loses them when the app starts.
* **1e. One address opens more than 32 connections (`-ip_conns`):** the new one hears why and closes.
  * Behind Caddy (compose, `-behind_proxy`) the address is the player's, not Caddy's.
* **2d. One address has 3 open tables (`-ip_tables`):** a fourth create or load is refused.
* **2e. A table's game has not started 30 minutes after it opened (`-table_minutes`):** the table closes.
  * Its players read "The game did not start in time, so its table closed." and see the lobby.
* **4h. One room's hard bots and another's want the one think slot:** the rooms take turns, one move each.
* **4i. A LAN probe from a public address reaches the app's host:** it gets no answer; at most 10 answers go out a second.
* **1f. The server is the app's own (hosting for friends, or the tutorial):** none of the caps above holds.
  * No game, connection, per-address or save cap; no table closes unstarted.
  * Wrong passwords never make a friend wait.
  * The 30 s kick wait and the idle and game-length limits stay.

## Postconditions

* The server and its games keep running.
* Memory stays within the setup's limit (ADR 018, item 7).
