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

### [x] 27.4 Bots

1. Goal: bots play for their team (ADR 040, item 7).
2. Tasks:
   1. Score: the team's sides against the other team's.
   2. Curse and "hurt the leader" choices skip the teammate.
3. Done when:
   1. Bot tests: a team score; no curse on the teammate.
   2. `make bots` runs a 2 vs 2 game to the end; result in this file.
4. Result (2026-12-14)
   1. `allied(g, p, q)` in `score.go`: the seat itself or its teammate.
   2. Score: the allies' sums less the opponents' average, once per ally.
      1. Free-for-all: one ally, so the score is unchanged.
      2. 2 vs 2: the team's sums less the other team's.
   3. Hard: `leadScore` adds the teammate; the other team by strength.
   4. `lead` looks at opponents only; the teammate is no threat.
   5. Policy: a curse weighs the teammate as the seat itself.
   6. Bot places checked:
      1. `scoreAs` win and loss: the engine names the teammate; unchanged.
      2. `scoreAs` average: changed (5.2).
      3. `teamScore`: challenges only; unchanged.
      4. `leadScore`, `lead`: changed (4.3, 4.4).
      5. `held`, `answers`: the seat's own cards; unchanged.
      6. `side`: the teammate's hand counts its kind's mean (R-WIN-09).
      7. Policy curse (`ChooseCursed`, `ChoosePassCurse`): changed.
      8. Policy `ChooseTarget`, modes, copies: no seat preferred; unchanged.
      9. Attack targets: monsters only; unchanged.
      10. Damage, steal and player targets in standard and hard: by the score.
      11. `outcome.see`: dig value for the seat's own kills only; unchanged.
      12. `measure.go`: free-for-all games of `make bot-values`; unchanged.
   7. Tests: `internal/bot/teams_test.go`.
      1. `TestTeamGameScore`: teammate ahead beats opponent ahead (R-WIN-07).
      2. `TestNoCurseOnTeammate`: the leading teammate is never cursed.
      3. `TestHardSparesTeammate`: Razor Blade hits the opponent.
      4. All three fail with the teammate taken as an opponent.
   8. Arena: `Match.Teams`, `-teams aabb|abab`, `make bots BOT_TEAMS=aabb`.
      1. Seats as the server does (ADR 040 item 3); odd games swap the teams.
      2. Wins by team; finish gate kept; no win gate.
      3. Tests: `TestTeams` (`internal/arena`), `TestRunTeams`.
   9. 2 vs 2 arena run: `bot_arena -games 20 -teams aabb`, then `abab`.
      1. Seeds 1 to 20; 150 playouts a hard move; about 40 minutes.
      2. Only the arena part of `make bots`; the loop and server tests not rerun.
      3. aabb, hard-hard against standard-standard: 14 to 6.
      4. aabb, standard×4: 9 to 11.
      5. abab, hard-hard against standard-standard: 16 to 4.
      6. abab, standard×4: 10 to 10.
      7. Every game ended with a winner; no refused intent, no guard.
      8. Median game: 37 to 57 turns; max 115.
   10. `values.json` unchanged: no new cards.
   11. Docs: ADR 033 items 7.10 and 18.11; wiki `Bots.md`.

### [x] 27.5 Client: host screen and lobby

1. Goal: the host picks 2 vs 2 and sets the teams (ADR 040, items 2 and 8).
2. Tasks:
   1. Host screen: play mode select: Free-for-all, 2 vs 2 (A A B B), 2 vs 2 (A B A B).
   2. 2 vs 2 sets 4 seats; saved with the host settings.
   3. Lobby: seats in Team A and Team B groups; the host's swap buttons.
   4. Lobby list shows the mode.
   5. English and Russian texts; `make i18n`.
   6. Use case UC-54 "Play 2 vs 2" (UC-52 went to 18.39, UC-53 to step 28); row in `docs/use-cases/INDEX.md`.
3. Done when:
   1. e2e: create a 2 vs 2 table, swap a bot into team A, start.
   2. Screenshots of the host screen and the lobby.
4. Result (2026-12-14)
   1. "Game mode" got two entries: 2 vs 2 (A A B B), 2 vs 2 (A B A B).
      1. One select, so a challenge and 2 vs 2 never go together.
      2. `HostMode`, `hostMode`, `savedMode`, `teamsOf` in `hostSetup.ts`.
      3. `createOptions` always sends `teams`, as it does a challenge.
   2. 2 vs 2 locks Players at 4, with a line under it.
      1. Back to "Regular game", the chosen count comes back.
      2. Random seats gets a line in 2 vs 2: it also mixes the teams.
   3. Host settings keep the mode; `internal/settings` takes `aabb`, `abab`.
   4. Table: Team A and Team B lists inside the Seats list (`teamGroups`).
      1. A free-for-all or loaded table shows the plain list.
      2. The panel is wider at a team table.
   5. Swap: "Move to Team A" on each Team B seat, for the host.
      1. It trades places with seat 1: who sits with the host is the team.
      2. People, bots and free seats alike; `swapWith` in `lobby.ts`.
      3. Its screen-reader name: "Move to Team A: {name}".
      4. `store.swapSeats` sends `swap`.
   6. Game list and table line name the mode first (`teamsText`).
   7. Texts: 12 keys in English and Russian; glossary term "team".
   8. Tests
      1. Vitest: `hostSetup.test.ts`, `lobby.test.ts`, `store.test.ts`.
      2. Go: `TestHostGameModeRemembered` keeps both modes.
      3. e2e `teams.spec.ts`: host, 3 bots, swap, A B A B start.
      4. e2e: a guest sees the A A B B teams and no buttons.
   9. `GameView.teams` left the `unread` list.
      1. The name check now counts `options.teams` as its read.
      2. 27.6 must draw it without that reminder.
   10. Found: 19.254, a moved human plays another's seat.
      1. The guest e2e test uses A A B B, where no human moves.
   11. Screenshots (`.cache/screenshots/`)
      1. `screen-host-teams.png`, `screen-host-teams-detailed.png`.
      2. `screen-table-teams-host.png`, `screen-table-teams-swapped.png`.
      3. `screen-table-teams-guest.png`.
   12. Docs: UC-54; UC-03 (1d, 4f); UC-37 (5a); wiki `Client.md`; ADR 040 8.1.

### [x] 27.6 Client: table, end screen, records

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
4. Result (2026-12-14)
   1. `teams.ts`: `teamOf`, `teamName`, `teamWin`, `teamEndTitle`.
   2. Table: a `TeamMark` tag in each player area, after the coins.
      1. "Team A" or "Team B" in words; gold and blue tints.
      2. The viewer's teammate: "Team A · teammate", filled.
      3. A replay shows the tags, no "teammate".
   3. End screen: `teamEndTitle` before the free-for-all `winTitle`.
      1. A winner: "You win with Bo!"
      2. The other team: "Team A wins: Ann and Bo!"
      3. Winners of both teams (R-WIN-03): "A tie: both teams win!"
   4. Records: `Entry.Teams`, `Summary.Teams` in `bindings/records`.
      1. From `record.Setup.Teams`; omitted in a free-for-all.
      2. `models.ts` edited by hand for the two fields.
      3. `resultText`: "Won by Team A: Ann, Bo" or "A tie: …".
      4. Replay bar: `seatLine` adds the seat's team.
   5. Places that name a player, checked (CLAUDE.md 5.26):
      1. `OwnArea`, `OpponentArea`: the tag.
      2. `EndOverlay`: the team title.
      3. `RecordsScreen` (`entryLine`), `ReplayBar` (`seatLine`): the team.
      4. Replay seat picker (`seatPicks`): the areas' tags; unchanged.
      5. Pick buttons ("Choose Ann"): in the area by the tag; unchanged.
      6. `StackPanel`, `HistoryStrip`, `HistoryPanel`: names only; unchanged.
      7. `TurnBadge`, `ActionBar`, `Throw`, `StartWait`: unchanged.
      8. `PauseOverlay`, `RollbackVotePanel`, `LookDialog`: unchanged.
      9. `ChoiceDialog`: no player names of its own; unchanged.
      10. Winner banners and history: one per winner; unchanged.
   6. `GameView.teams` is read now (`view.teams`); no `unread` entry.
   7. Texts: 9 keys in English and Russian.
   8. Tests
      1. Vitest: `teams.test.ts`; `records.test.ts`, `replay.test.ts` cases.
      2. Go: `TestTeams` in `bindings/records`.
      3. e2e `teams.spec.ts`: host and 3 bots, A B A B; tags, then the end.
      4. The end is a faked last update, as `pause.spec.ts` does.
      5. It goes in while the game waits for Ann, so no bot update follows.
   9. `make e2e-games`: two 2 vs 2 games, A A B B and A B A B (`teamOver`).
      1. Run once, only these two (`-g "2 vs 2"`), random seeds.
      2. A A B B, seed 49438: Team B won; 35 turns, 11 minutes.
      3. A B A B, seed 712296: Team B won; 44 turns, 19 minutes.
   10. Screenshots (`.cache/screenshots/`)
       1. `screen-game-teams.png`: the table with the tags.
       2. `screen-game-over-teams.png`: "You win with Bot 1 (Standard)!"
       3. `screen-game-over-teams-other.png`: "Team B wins: …".
   11. Docs: UC-54 Implemented, steps 8 to 10.
       1. Wiki: `Playing-with-bots.md` (2 vs 2), its `Home.md` line.
       2. Wiki: `Client.md`, `Frontend-tests.md`.
