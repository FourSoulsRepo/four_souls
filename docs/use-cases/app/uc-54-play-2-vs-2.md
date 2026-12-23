# UC-54: Play 2 vs 2

**Module:** `frontend`, `internal/settings`, `internal/server`, `bindings/records`
**Status:** Implemented
**Actors:** Host (a player), other players
**Goal:** Two teams of two play; a player's win is the team's win
**Preconditions:** The host screen is open (UC-03)

## Main scenario (happy path)

1. The host picks a 2 vs 2 entry in "Game mode" (ADR 040, item 8.1).
   1. "2 vs 2 (A A B B)": turns go A, A, B, B.
   2. "2 vs 2 (A B A B)": turns go A, B, A, B.
   3. Same select as Challenge, so the two never mix.
2. The players are fixed at 4; the select is locked.
   1. A line under it says 2 vs 2 is for exactly 4 players.
3. The host hosts; the table shows two groups.
   1. "Team A": the host and the seat under it.
   2. "Team B": the last two seats.
   3. The setup line names the mode, e.g. "2 vs 2 (A B A B)".
4. Friends join or the host adds bots (UC-04, UC-47).
5. The host picks the teammate.
   1. Each Team B seat has "Move to Team A".
   2. It trades places with the host's teammate's seat.
   3. It moves people, bots and free seats alike.
6. Everyone is ready; the game starts with 4 players.
   1. A A B B plays lobby seats 1, 2, 3, 4 in that order.
   2. A B A B plays them as 1, 3, 2, 4.
7. A player with 4 souls wins; the teammate wins too (R-WIN-07).
8. At the table each player area has a team tag (ADR 040, item 8.3).
   1. "Team A" or "Team B", in words; each team its own tint.
   2. The viewer's teammate's tag reads "Team A · teammate", filled.
9. The end screen names the winning team (item 8.4).
   1. A winner: "You win with Bo!"
   2. The other team: "Team A wins: Ann and Bo!"
10. The Records screen names the team: "Won by Team A: Ann, Bo".
    1. A replay's seat line adds that seat's team.

## Alternative scenarios and errors

* **1a. The game list:** each 2 vs 2 game names its mode.
* **1b. The last setup:** the host screen starts in the last mode (UC-03).
* **5a. A player who is not the host:** sees the teams, no buttons.
* **5b. A saved game's table:** no teams shown, no buttons; its teams are saved.
* **5c. The server refuses a swap:** the table shows its error.
* **6a. Random seats (UC-37):** the shuffle also mixes the teams.
  * The host screen says so under the box.
* **1c. Back to "Regular game":** the chosen player count comes back.
* **9a. Players of both teams win at once (R-WIN-03):** all four tie.
  * The end screen says "A tie: both teams win!"
  * The Records screen says "A tie: Ann, Bo, Cid, Dee".
* **8a. A replay:** the tags show; no seat is marked "teammate".
* **6b. A B A B moves the players in lobby seats 2 and 3:** each app plays the new seat (19.254).

## Postconditions

* The game runs with two teams; the e2e test is `e2e/tests/teams.spec.ts`.
* The record keeps the teams; the Records screen and replays show them.
* `mise run e2e-games` plays whole 2 vs 2 games with bots.
