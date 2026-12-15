# 40. Two vs two games

* **Status:** Accepted
* **Date:** 2026-12-04
* **Authors:** @HardDie

---

## Context

1. GS-05: play modes free-for-all and two vs two.
2. Q-03 had been parked since 2026-10-09; the owner settled it on 2026-12-04.
   1. Turn order: A A B B or A B A B, by seat; the host picks.
   2. Win: a player with 4 souls wins; the teammate wins too.
   3. Card text unchanged; teammates share nothing.
      1. Except ¢, since 2026-12-14: [ADR 041](041-giving-cents.md).
   4. Teams: the host sets them, or random seats as today.
   5. Rules: R-WIN-05 to R-WIN-09.
3. What exists:
   1. A seat index is the player ID; turn order is seat + 1 (`Game.next`).
   2. Seats come from the lobby's join order; `RandomSeats` shuffles them.
   3. A bot never sits in seat 0, the host's.
   4. `checkWin` and `WinGame` name the winners; challenges have their own.
   5. Bots score a challenge as one team (`teamScore`).
   6. Situation files refuse `game.type` `team` (Q-03).

## Considered options

1. **Turn order from the seats; the engine knows only the team per seat**
   1. Won.
   2. `next`, left and right stay as they are; no card changes.
   3. The server puts the players in the seats the order needs.
2. **A turn-order table in the engine**
   1. Lost.
   2. About 36 call sites and many cards use the seat-plus-one order.
   3. A second order would split "left" from "next" for no gain.
3. **Lobby seats are the game seats**
   1. Lost.
   2. In A B A B the host would have to build the order by hand.
   3. Two team groups in the lobby are easier to read.

## Decision

Use option 1.

1. Protocol
   1. `Options.Teams`: `""` free-for-all, `"aabb"` or `"abab"`.
   2. It needs 4 seats and no challenge; the server refuses other cases.
   3. `GameInfo` carries it, for the lobby list.
2. Lobby
   1. Lobby seats 0 and 1 are team A; seats 2 and 3 are team B.
   2. The host is seat 0, so in team A.
   3. A new message `swap`: the host swaps two of seats 1–3.
   4. It moves people, bots and empty seats alike.
   5. Not in a loaded game: its teams are saved.
3. Start
   1. Random seats shuffles the lobby seats first, as today.
   2. Seat 0 stays a human (ADR 033, 10.12).
   3. Then the order: `aabb` keeps lobby seats 0, 1, 2, 3.
   4. `abab` seats them as 0, 2, 1, 3.
   5. Teams per game seat: `aabb` is `[0,0,1,1]`; `abab` is `[0,1,0,1]`.
   6. A loaded save skips the shuffle and the order (19.253).
      1. Its seats are the saved game seats; its teams stay.
   7. Each client learns its game seat from `you` (19.254).
      1. Every `setup` and `update` carries it.
4. Engine
   1. `Setup.Teams []int`: the team (0 or 1) of each seat; nil is free-for-all.
   2. Valid: 4 players, two in each team, no challenge.
   3. `Game.Teams` keeps it, so saves and rollback keep it.
   4. `Game.Teammate(p)` gives the other seat of p's team.
   5. `checkWin` and `WinGame` add each winner's teammate (R-WIN-07).
   6. Nothing else changes (R-WIN-08, R-WIN-09).
   7. `GameView.Teams` shows it to every player.
5. Situation files
   1. `game.type` `team` with `game.teams`, one team per seat.
   2. 4 seats; the same checks as `Setup.Teams`.
6. Records
   1. `record.Setup.Teams []int`; engine replay rebuilds the game from it.
   2. Readers that do not know it skip it: `Format` stays.
7. Bots
   1. A team game scores the bot's team against the other team.
   2. A bot never picks its teammate as the soul leader to hurt.
8. Client
   1. Host screen: "Game mode" gets two 2 vs 2 entries; 2 vs 2 sets 4 seats.
   2. Lobby: seats in two team groups; the host's swap buttons.
   3. Table: a team mark on each player area.
   4. End screen and records: the winning team and both names.

## Consequences

### Positive

1. No card or turn-order code changes.
2. Saves, rollback and records keep the teams with no extra work.
3. Bots reuse the challenge team score.

### Negative and risks

1. A card that says "player to your left" may hit the teammate; by design (R-WIN-08).
2. Seat numbers in the game differ from the lobby in `abab`, as with random seats.

### Neutral

1. Challenges stay 2-seat co-op; teams and challenges never mix.
2. Tournaments (TR-05) can later reuse `Options.Teams`.
