# UC-37: Seat the players in a random order

**Module:** `internal/server`, `frontend`
**Status:** Implemented
**Actors:** Host (a player)
**Goal:** Nobody gets a seat by connecting first
**Preconditions:** The host creates a game (UC-03) with the detailed setup

## Main scenario (happy path)

1. The host ticks "Random seats" in the detailed setup.
2. The table's setup summary says "random seats".
3. Friends join and take a free seat, as before.
4. Everyone marks ready.
5. The server shuffles the seats once, when the game starts.
6. The game starts with the players in that random order.

## Alternative scenarios and errors

* **4a. Random seats off:** the players keep the order they joined.
* **1a. The last setup:** the box starts as it was when last hosted (UC-03).
* **5a. 2 vs 2 (UC-54):** the shuffle also mixes the teams.
  * The host screen says so under the box.
* **5b. A saved game goes on (UC-09):** no new shuffle (19.253).
  * Every player keeps their saved seat, hand and team.
* **6a. A player's seat moved:** their app plays from the new seat (19.254).
  * Their own area, hand and prompts are that seat's; so after a rejoin.

## Postconditions

* Every player holds one seat; the seats are in a random order.
