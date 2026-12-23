# UC-56: A game survives an engine bug

**Module:** `internal/server`, `rules_engine`, `frontend`
**Status:** Implemented
**Actors:** A player; the server
**Goal:** A bug in the rules engine costs one move, never the server
**Preconditions:** A game is running on a server

## Main scenario (happy path)

1. A player makes a move.
2. The rules engine hits a bug while it applies the move.
3. The engine puts the game back as it was before the move.
4. The server logs the bug: game, seed, step and stack.
5. The player sees "The server hit an internal error. Please try again."
6. The player sees no details of the bug.
7. The game goes on; the player may make another move.

## Alternative scenarios and errors

* **2a. A bug in the server's own code:** the same.
  * The request is lost; the room goes on.
* **3a. The game cannot be put back:** the game ends.
  * Players see "Sorry, the game ended".
  * The text says an error in the rules engine broke the game.
  * Everyone lands on the server's game list.
  * A player who is away gets the notice when they come back.
  * The record ends unfinished.
* **4a. The bug happens again:** only the first one logs its stack.
  * Later ones log one line each.
* **1a. Another game on the same server:** it plays on.
* **1b. The bug hits in the lobby, as a host creates a game:** the same.
  * The host sees the internal error; no table opens.
  * The lobby goes on; the host may try again.
* **1c. The bug hits as the server brings back a kept game after a restart:**
  * That game ends; its players hear it when they come back.
  * Every other kept game comes back.

## Postconditions

* The server and every other game keep running.
* The bug is in the server log, for a developer to replay.
