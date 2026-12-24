# 19. Seamless server restart

* **Status:** Accepted
* **Date:** 2026-10-21
* **Authors:** @HardDie

---

## Context

1. A server update or restart ended every game (N-20).
2. Games can last an hour; some are left open and never end.
3. Players should notice a restart only as a short pause.
4. The engine already saves and loads a whole game (N-11).
5. A seat answers to its token; reconnecting takes it back (N-08).

## Considered options

1. **Restart files written on stop**
   1. Won. The N-11 save, written for every table and game.
   2. The next start loads them; players reconnect by token.
2. **Drain: no new games, restart when the last one ends**
   1. Lost. Long and abandoned games would hold an update for hours.
3. **Pass the listening socket to the new process**
   1. Lost. The state must move anyway; it saves only a second or two.
4. **Replay the record on the new engine**
   1. Lost. A rules change makes the replay differ from what was played.

## Decision

Use option 1.

1. Only the dedicated server keeps games.
   1. `Config.App.KeepGames`; `pkg/server/cmd/server` sets it.
   2. An app's own host ends its games when it stops.
2. On stop
   1. HTTP stops taking connections.
   2. Every client gets `restarting`; 300 ms later the rooms stop.
   3. Each table and game goes to `<saves>/restart/<game>.fsrestart`.
   4. A game's record gets no `end` line (`record.Writer.Stop`).
   5. A finished game and a saved game's table are not kept.
3. A restart file
   1. The save file fields, plus kind, number, host, start time.
   2. Kinds: `table`, `setup`, `game`.
   3. Seats keep name, token, kicked, dice.
   4. A table keeps its password; the file is deleted on load.
   5. A game keeps the engine state and `engine.StateMeaning`.
   6. A rollback game also keeps its base state and live steps (ADR 020).
   7. Each live step: number, intent, checksum, Soft barrier flag.
   8. All `omitempty`: a file without them loads with no history.
4. On start
   1. Tables and rooms come back before the hub takes requests.
   2. Game numbers go on after the highest kept one.
   3. A game waits paused until every seat is back (N-08).
   4. Its record goes on with a `resume` part (ADR 007).
   5. Bans and picks start over once every player is back.
   6. They use the same seed, so a draft offers the same cards.
   7. A loaded restart file becomes the room's crash checkpoint (item 10).
   8. A rollback game's history must replay (ADR 020, item 10).
   9. Resume the base, apply the live steps, compare to the kept state.
   10. Same bytes: the history goes on; else the restart cuts it.
5. A game the new server cannot go on with
   1. It ends; its record gets `end` with finished false.
   2. Its file is renamed to `.fsrestart.lost` for the operator.
   3. Its players get `notice` `game_lost` once, within 30 minutes.
6. The protocol version stays.
   1. `restarting` and `notice` are new messages.
   2. An older app ignores them.
7. Another engine version (`engine.Resume`)
   1. Load the state, then save it again.
   2. The bytes must be equal; the same idea as the step checksum.
   3. A renamed, removed, or retyped field fails.
   4. A new field fails unless it has `omitempty` (`omitzero` for a struct).
   5. `StateMeaning` must match; raise it when a field changes meaning.
   6. A test lists every field without `omitempty`; new ones must not join.
   7. A game that goes on: each player gets `notice` `engine_updated` once.
8. The app (8.24)
   1. A dropped game connection reconnects by itself, with backoff.
   2. A badge first; the "Connection lost" dialog after 30 seconds.
   3. A kept game takes no kick vote for 60 seconds (`pause.grace`).
   4. `pkg/server/cmd/server` starts the server without the signal's context.
   5. So SIGTERM reaches `Shutdown`, which warns before the rooms stop.
9. Idle limits (8.25)
   1. Kept games would otherwise live on, even if nobody plays them.
   2. No player connected for `empty_minutes` (30): the game ends.
   3. `game_hours` (24) after it started: the game ends, even if played.
   4. The downtime of a restart counts toward the empty limit.
   5. A kept table nobody comes back to closes after the empty limit.
   6. Players get `notice` `game_idle` with reason `empty` or `long`.
   7. Players away then hear it when they come back, within 30 minutes.
   8. 0 turns a limit off; flags, ENV, and the config file set them.
10. Game ids over restarts (35.2, GR-23)
   1. Ids are `g<n>`; `n` goes on after the highest one on disk.
   2. The hub reads the names of saves, restart files and `.lost` files.
   3. So a new game never takes the id of an earlier run's save.
   4. A save whose id a table or game here holds does not load: `started`.
11. Crash checkpoint (35.5, GR-27, owner 2026-12-23)
   1. A crash, OOM kill or power loss would lose every running game.
   2. Each room writes its restart file about once a minute.
   3. Only when the game moved on since the last write.
   4. Every write is atomic: temp file, fsync, rename, folder fsync.
   5. `pkg/server/atomicfile` does it; saves use it too.
   6. The file stays while the game runs; a clean end deletes it.
   7. Clean ends: a save, the game's end, an idle limit, the host's end.
   8. A start after a crash restores these files as after a stop.
   9. A resumed or loaded game writes its checkpoint at once.
   10. So a crash right after the start keeps it; a loaded save is deleted after.
   11. A checkpoint flushes and syncs the record first (`record.Writer.Mark`).
   12. It keeps the record's mark: size and the open gzip part's sums.
   13. On start, `record.Cut` drops the bytes after the mark and ends that part.
   14. Then the `resume` part follows as before; the record reads whole.
   15. The steps after the checkpoint died with the crash; the record drops them.
   16. A record shorter than its mark: the game goes on without it.
   17. A stop's restart file has no mark: `Writer.Stop` ended the part.
   18. Lobby tables and bans and picks before a checkpoint are not kept.
   19. Cost of one write at 1,335 steps (57.6 KB save, M4): 0.33 ms CPU.
   20. With the three fsyncs it holds the room about 8 ms on macOS.
12. Stop order (35.5, GR-24, GR-25, GR-18, GR-20)
   1. A stalled HTTP request must not use up the stop's time.
   2. `Shutdown` closes the listeners and gives requests 2 s (`httpGrace`).
   3. Meanwhile it warns the clients and keeps the games at once.
   4. After the grace open requests are closed.
   5. `Shutdown` returns when its ctx ends, and logs the games still running.
   6. A room's end waits for its bots' thinkers.
   7. `pkg/server/cmd/server`: a second Ctrl-C or SIGTERM quits at once.
   8. The app's quit stops its two servers side by side, 10 s each.
13. Lost and cut files (35.6, GR-26, GR-28, GR-31)
   1. A restart file the start cannot read becomes `.lost` at once.
      1. Cut, another format, no game or seats.
      2. Logged once; never tried again.
      3. Its players get the "lost" notice when its seats read.
      4. Its record is left as it is: the file cannot say where it stood.
   2. `NewRoom` refusing a file, or an unknown kind, loses the game too (item 5).
   3. A save that is not JSON becomes `.bad` at the first list; it is listed nowhere.
      1. A save of another format stays as it is, for that server.
   4. `.lost` and `.bad` names keep their game ids taken (item 10).
   5. A stop stops the record before it writes the restart file (GR-28).
      1. A file with no mark must never name a record whose part is open.
      2. A kill between the two leaves the last checkpoint; its mark cuts the record.
      3. A failed `Stop` or a failed writer: the file names no record.
   6. Pruning never deletes the record of a running, saved or kept game (GR-31).
   7. Limits after a restart still compare wall clocks (GR-31).
      1. A clock that jumps ahead during the downtime can end a game early.
      2. No simple fix: the downtime counts (item 9), and only wall time spans it.
14. Room memory after a resume (35.12, GR-47)
   1. A resumed room lets go of its restart file once it runs.
   2. A loaded room lets go of its save the same way.
   3. The game, its history and the notice flags stay; nothing reads the file later.
   4. A Godmode restart file keeps at most about 2,256 live steps (ADR 020, item 14).

## Consequences

### Positive

1. An update keeps every game; players wait a few seconds.
2. No new storage: the saves folder and the N-11 save format.

### Negative and risks

1. The saves folder must survive the restart (a Docker volume).
2. A response timer starts again in full after the pause.
3. Bans and picks made before the restart are lost.
4. A crash or `kill -9` loses up to a minute of each game (item 10).

### Neutral

1. The protocol bump rules decide which apps can rejoin.
2. A crash checkpoint costs one save and three fsyncs per room a minute.
