# 53. Hub and room handoff

* **Status:** Accepted
* **Date:** 2026-12-23
* **Authors:** @HardDie

---

## Context

1. The hub and each room own their state on one goroutine each.
2. They talk through requests; both had a 64-slot channel.
3. The hub sent a hello's attach to a room and blocked on a full queue.
4. A room sent its end to the hub and blocked on a full queue.
5. Both full at once: the whole lobby stopped (GR-16).
6. A leave read the client's room once, before the hub set it.
   1. A client that dropped while its game started kept its seat (GR-15).
   2. So did one that dropped while its reconnect hello waited.

## Considered options

1. **A mailbox each way**
   1. Won. Neither owner ever blocks; order holds per sender.
2. **Only room to hub non-blocking**
   1. Lost. The lobby still waits on one busy room.
3. **A goroutine per send**
   1. Lost. Order is lost: a leave could overtake its attach.
4. **Bigger channels**
   1. Lost. The cycle stays; it only needs more traffic.

## Decision

Use option 1.

1. `mailbox` (`internal/server/mailbox.go`): a queue with no limit.
   1. `put` never blocks; `take` returns all, oldest first.
   2. `close` refuses later puts and returns what waits.
2. Hub to room: `Room.post`, for attaches and leaves.
3. Room to hub: `Hub.post`, for the end, the lost notices, the game list.
4. Clients and timers still use the channels: they are not owners.
5. A leave goes two ways.
   1. `Client.Leave` sends it to the room it reads, after its messages.
   2. The hub's `disconnect` posts it to the room it reads then.
   3. It comes after any attach the hub posted for that client.
   4. A room drops a client once; the second leave changes nothing.
6. A room that stopped refuses posts.
   1. A refused or left-over attach closes the client's connection.
   2. The app reconnects and finds the lobby.
7. HTTP and LAN callers ask the hub through `ask`, with a timeout.
   1. `/record`, `/seat`, `/status`, `/healthz` and LAN probes (GR-19).
   2. An HTTP caller also stops when its request ends.
   3. A stopped hub answers "server stopping" at once (19.314).
8. A client is in one place: a lobby table or a room (19.313).
   1. A message the hub gets for a client in a room goes to that room.
   2. E.g. one queued behind the hello that took a game seat back.
   3. `Room.post`, as `Receive` would send it now.

## Consequences

### Positive

1. No wait cycle between the hub and a room.
2. A dropped player always shows away; pauses and limits work.
3. A stalled lobby pins no HTTP or LAN goroutine.

### Negative and risks

1. A mailbox has no limit.
   1. Only owners put; a few items per client or game event.
2. A client's messages and the hub's leave may swap order in the room.
   1. The direct leave keeps the client's own order.

### Neutral

1. Tests: `handoff_test.go`, `mailbox_test.go`.
