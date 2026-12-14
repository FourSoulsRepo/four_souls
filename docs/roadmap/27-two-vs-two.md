# Step 27. Two vs two

Goal: 4 players in two teams of two; a player's win is the team's win.

Ideas: GS-05; rules question Q-03.

Order: 27.1 to 27.6.

## Owner request (2026-12-04)

1. Add a 2 vs 2 mode.
2. Two turn orders by seat: A A B B and A B A B.

## Owner answers (2026-12-04)

1. Win: a player with 4 souls wins; the teammate wins too.
2. Card text unchanged: teammates are hit like anyone.
3. No sharing: no ¢, loot or items between teammates.
4. Teams: the host sets them in the lobby.
   1. Or random seats, with the checkbox as today.

## Rules for this step

1. Branch: `step-27-two-vs-two`, from `main`.
2. Design: ADR 040; rules R-WIN-05 to R-WIN-09.
3. Sub-steps run in fresh subagents, one at a time (CLAUDE.md 5.21).
4. Expected values in tests come from R-WIN-05 to R-WIN-09 (CLAUDE.md 5.25).
5. A UI sub-step's report links its screenshots (`make screenshots`).
6. Gates: `make lint test`; client sub-steps also `make frontend e2e`.
7. Every build and test also passes without the private images (CLAUDE.md 6).
8. Never commit files this step did not change (`go.mod`, `wailsjs`, 18.39).

---

### [x] 27.1 Rules and ADR

1. Goal: Q-03 answered; the design written (main conversation, CLAUDE.md 5.21.2).
2. Done when:
   1. R-WIN-05 to R-WIN-09 in `docs/rules/win.md`.
   2. Q-03 Resolved, with a row in "Rulings to revisit".
   3. ADR 040 Accepted, with its row in `INDEX.md`.
3. Result (2026-12-04)
   1. All three done; this file planned.

### [x] 27.2 Engine and records

1. Goal: the engine plays a team game (ADR 040, items 4 to 6).
2. Tasks:
   1. `Setup.Teams`, `Game.Teams`, `Game.Teammate`; setup checks.
   2. `checkWin` and `WinGame` add the teammate (R-WIN-07).
   3. `GameView.Teams`.
   4. Situation `game.type` `team` with `game.teams`.
   5. `record.Setup.Teams`; engine replay rebuilds it.
   6. Docs: `Situation-payload.md`, wiki `Rules-engine.md` if it lists setup fields.
3. Done when:
   1. Situation files: a 4-soul win by each seat wins the teammate too.
   2. Mom's Heart ("that player wins") wins the teammate too.
   3. A dead teammate wins too (R-WIN-07).
   4. Two winners of different teams at once: all four tie (R-WIN-03).
   5. Bad teams are refused: 2 or 3 players, 3 and 1, with a challenge.
   6. A record of a team game replays with the same checksums.
4. Result (2026-12-04)
   1. `Setup.Teams`, `Game.Teams`, `Game.Teammate`; `checkTeams` in `teams.go`.
   2. `checkWin` and `WinGame` add the teammate (`withTeammates`).
   3. `GameView.Teams`; the protocol encoder and `protocol.ts` carry it.
   4. `viewFields.test.ts` lists `GameView.teams` as unread until 27.6.
   5. Situation `game.type` `team`; the dump writes it.
   6. Win files: `testdata/situations/win/`, six of them.
   7. Mom's Heart: `moms_heart/team-game-picked-player-wins-with-teammate.json`.
   8. Go tests: `teams_test.go`, `TestTeams` (record), `TestTeamRecordReplays`.
   9. `record.Setup.Teams`; the server header fills it from `Setup.Teams`.
   10. Wiki: `Rules-engine.md` (Teams), `Situation-payload.md` (Game type).

### [x] 27.3 Server and protocol

1. Goal: the host creates a team table; the game starts in team order (ADR 040, items 1 to 3).
2. Tasks:
   1. `Options.Teams` in Go and `protocol.ts`; checks; `GameInfo`.
   2. Message `swap`: the host swaps two of seats 1–3 before the start.
   3. Start: random seats first, then the order; `Setup.Teams` from it.
   4. Records: `Setup.Teams`.
   5. Server keys in `server-keys.json` for new errors.
3. Done when:
   1. Server tests: `aabb` and `abab` seat lobby seats as ADR 040 item 3.
   2. Random seats: the host stays human in seat 0; teams stay pairs.
   3. `swap` is refused for a guest, seat 0, a started or loaded game.
   4. Teams with 2 or 3 seats, or with a challenge, are refused.
4. Result (2026-12-14)
   1. `Options.Teams`, `GameInfo.Teams`, message `swap`; Go and `protocol.ts`.
   2. `checkTeams` in `setup.go`: unknown mode, challenge, not 4 seats.
   3. `Hub.swap`: host only, seats 1–3, team table, not a loaded save.
   4. `table.gameSeats`: Random seats shuffle, then `teamOrder`.
   5. A loaded save's table skips the team order.
   6. `engineSetup` takes `Setup.Teams` from the mode (`teamsOf`).
   7. Seven server keys; English texts only, as other server errors.
   8. Tests: `internal/server/teams_test.go`; golden lines for `create`, `games`, `swap`.
   9. Random seats make the teams: the host's teammate varies by seed.
   10. Docs: ADR 006 items 41–42; wiki `Server.md` (A game's life, 13).
   11. Not fixed: a loaded save with Random seats is shuffled again at the start.

### [ ] 27.4 Bots

1. Goal: bots play for their team (ADR 040, item 7).
2. Tasks:
   1. Score: the team's sides against the other team's.
   2. Curse and "hurt the leader" choices skip the teammate.
3. Done when:
   1. Bot tests: a team score; no curse on the teammate.
   2. `make bots` runs a 2 vs 2 game to the end; result in this file.

### [ ] 27.5 Client: host screen and lobby

1. Goal: the host picks 2 vs 2 and sets the teams (ADR 040, items 2 and 8).
2. Tasks:
   1. Host screen: play mode select: Free-for-all, 2 vs 2 (A A B B), 2 vs 2 (A B A B).
   2. 2 vs 2 sets 4 seats; saved with the host settings.
   3. Lobby: seats in Team A and Team B groups; the host's swap buttons.
   4. Lobby list shows the mode.
   5. English and Russian texts; `make i18n`.
   6. Use case UC-52 "Play 2 vs 2"; row in `docs/use-cases/INDEX.md`.
3. Done when:
   1. e2e: create a 2 vs 2 table, swap a bot into team A, start.
   2. Screenshots of the host screen and the lobby.

### [ ] 27.6 Client: table, end screen, records

1. Goal: players see the teams during and after the game (ADR 040, item 8).
2. Tasks:
   1. A team mark on each player area; your teammate is clear.
   2. End screen: the winning team and both names.
   3. Records list and replay: the team result.
   4. A whole 2 vs 2 game with bots in `make e2e-games`.
   5. Wiki: a player page note on 2 vs 2 (players group).
3. Done when:
   1. e2e: teams shown on the table; the end screen names the team.
   2. Screenshots of the table and the end screen.
   3. Stop for the owner's review of the step.
