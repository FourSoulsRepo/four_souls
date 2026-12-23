# UC-57: A busy server stays up

**Module:** `internal/server`, `cmd/server`, `frontend`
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

## Postconditions

* The server and its games keep running.
* Memory stays within the setup's limit (ADR 018, item 7).
