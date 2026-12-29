# 6. Network protocol

* **Status:** Accepted
* **Date:** 2026-10-10
* **Authors:** @HardDie

---

## Context

1. The server is authoritative; clients only send intents (N-02).
2. Clients do not depend on the engine version (N-03).
3. Each seat gets its allowed actions after every change (N-04).
4. Clients ship all cards; the wire carries card refs only (CD-01).
5. Hidden information never leaves the server (A-07).
6. Players reconnect into the same seat (N-08).
7. The same server runs dedicated or inside a player's app (N-01).
8. A browser client comes later (step 13); spectators too (step 9).

## Considered options

1. **WebSocket, JSON text messages**
   1. Won. Works from Go and the browser; readable when debugging.
2. **gRPC or a binary format**
   1. Lost. Needs a proxy in the browser; harder to debug; more deps.
3. **gorilla/websocket**
   1. Won. Already in the dependency tree through Wails; BSD-2.
4. **coder/websocket**
   1. Lost. A new dependency for the same result.
5. **Full view after every change**
   1. Won. A lost message can never leave a client wrong; small on LAN.
6. **Deltas only**
   1. Lost for now. Smaller, but needs ordering and replay logic.
7. **Other transports: raw TCP, HTTP with SSE, gRPC, WebTransport**
   1. Lost. No browser support, or more parts, for no gain in a turn-based game.
8. **WebRTC data channels**
   1. Lost for now. Crosses home routers, but needs signaling and TURN servers.
   2. Room is kept: the room never sees how a connection arrives.
9. **Strict versions: any JSON change bumps the protocol**
   1. Lost. Friends rarely update at the same time.
10. **Tolerant versions: adding fields is compatible**
   1. Won. Clients ignore fields they do not know.

## Decision

Use options 1, 3, 5 and 10.

1. Transport
   1. One WebSocket per client at `ws://host:port/ws`; the default port is 4774.
   2. Text frames, one JSON message each.
   3. Client messages are at most 64 KiB.
   4. The game room reads and writes messages through an interface.
   5. Another transport (WebRTC, a relay) only adds an implementation.
2. Envelope
   1. Every message: `{"type": "...", "id": 7, "data": {...}}`.
   2. `id` is set by the client on requests; replies carry it back.
   3. Types live in `pkg/server/protocol`.
3. Handshake
   1. The client sends `hello`: protocol version, app version, name, role, card sets.
   2. On reconnect `hello` also carries the session token.
   3. The server answers `welcome`: versions, a new or kept token, the seat.
   4. `name` is the player's nickname, set in the app settings (ST-06).
   5. Nicknames are 1–20 characters, trimmed; control characters are refused.
   6. Two equal names in one game: the server adds " (2)" to the later one.
   7. `update` lists each seat's nickname, so the table shows names.
   8. `welcome` sets `create` when this client may open games (N-17).
   9. `hello` carries the player's dice look (V-19).
      1. `table` and `update` list each seat's look.
      2. The server only checks its form; each client draws unknown ones plain.
   10. `welcome` carries the server's `name`, set by its operator (N-18).
      1. 1–40 characters, trimmed; control characters are refused at start.
      2. Empty on an app's own host; the app then shows the address.
      3. Added in protocol version 3; older clients ignore it.
   4. A different protocol version gets `error` `client_outdated` or `server_outdated`, then close.
4. Playing
   1. The client sends `intent`: an engine intent; the server fills in the seat.
   2. The server answers a refused intent with `error` `refused`, with the rule and reason.
   3. After every applied step each client gets `update`.
   4. `update` holds a step number, the new events, the full view and the allowed intents.
   5. Views and events are filtered per seat by the engine (A-07).
   6. A client that misses a step number sends `resync` and gets a fresh `update`.
   7. `update` and `setup` carry `you`: the client's game seat (19.254).
      1. Random seats and the 2 vs 2 order move it from the lobby seat.
   8. The client also sends `resync` to a silent server (37.28).
      1. After 5 s without an answer to a move, or 30 s of silence.
      2. At once after a sleep, a new network, or as the window shows again.
      3. Any message is an answer; none in 10 s means a dead connection.
      4. The client then closes it and reconnects with its token.
      5. The server's pings cannot tell: a browser hides them from the page.
      6. Outside a running game it sends `list`, which is always answered.
      7. So a server must answer both within 10 s.
5. Compatibility
   1. The view, event and intent JSON is part of the protocol.
   2. Enum values are numbers and only ever appended, never reordered.
   3. A golden test pins the JSON of each message.
   4. Adding a field keeps the version; clients ignore unknown fields.
   5. Renaming or removing a field, or changing its meaning, bumps it.
   6. A new prompt an older client cannot answer bumps it too.
   7. Version 2: the order prompt (19.16).
   8. Version 3: the throw prompt and intent (15.60).
   9. Version 4: `skip_all` message and field removed (15.84).
   10. Version 5: rollback (ADR 020, 17.3) and the Soft vote (17.4).
   11. Version 5 also: `rollback_steps` → `last`, a play's last answer (17.8).
   12. Version 6: texts are messages, a key and values (ADR 021, 16.4).
   13. Prompt questions and options, stack labels, reasons, `error` → `text`.
   14. Version 7: bots (ADR 033, 23.7); an older client would take a bot's seat for a free one.
   15. Version 7 also: event `deck_order` and `Event.deck` (ADR 033, 23.15); v7: bot seats, deck_order.
   16. A client skips an event kind it does not know: no history line, no animation.
   17. The server's hand-written encoder writes the bytes encoding/json writes (18.17, 35.11).
       1. A reflection test sets every field of an update; a fuzz target compares random ones.
       2. A field the encoder misses fails them (19.311).
6. Cards
   1. Messages carry card refs (`the_d6`, `the_d6@2`), never card text.
   2. A client shows an unknown ref as a blank card with the ref (SP-05).
   3. `hello` lists the client's card sets for the collection check (CD-03).
7. Trust
   1. LAN first: no accounts; the token only proves "same seat as before".
   2. Tokens are 128 random bits.
   3. No encryption in the server; `wss://` through a proxy ([017](017-wss-through-a-proxy.md)).
   4. A dedicated server lets every client create or load games.
   5. A server in a player's app lets only loopback clients do so.
      1. That is the host's own app; friends join.
      2. Others get `error` `not_host` (N-17).
8. Later messages use the same envelope.
   1. Lobby (6.5), match setup (6.6), pause and votes (6.8), saves (6.11).
   2. Spectators send `hello` with role `spectator` or `judge`.
   3. Lobby: `list`, `games`, `create`, `join`, `ready`, `leave`, `table`.
   4. A table starts by itself when every seat is taken and everyone is ready.
   5. Match setup: `create` carries options; then `setup`, `ban`, `pick` (6.6).
   6. Turn flow: `skip_all`; `update` shows the response timer's deadline (6.7).
   7. The server passes for a player who can only pass (N-05).
   8. Disconnects: `update` shows the pause and the votes; clients send `vote` (6.8).
   9. Saves: the host sends `save`; all get `saved`; `games` lists saves; `load` reopens one (6.11).
   10. Passwords: `create` may set one; `join` must match it (N-14).
   11. `games` marks such a game `locked`; a wrong one gets error `password`.
   12. The password is never sent back, logged, recorded or saved; only a restart file keeps it.
   13. Turn flow: `wait_turn`; `update` shows it while on (N-16).
   14. Aiming: `update` → `aims` lists the first targets of allowed plays and uses (15.25).
   15. Each aim has a `reason`: what it may target, for a wrong click (15.33).
   16. `view.activating`: the card whose mode or targets the chooser picks (15.34).
   17. Only the chooser gets it; a client aims from that card.
   18. `update` → `blocked`: why a seat can't use a card or turn action now (15.29).
   19. Each has the intent kind, the card's object, and a short `reason`.
   20. Live aiming and hover: `presence`, relayed, never an intent (ADR 016).
   21. Server restart: `restarting` before it stops; `notice` after (ADR 019).
   22. Mode prompt: `view.subject` is its card; `view.modes` lists every mode (15.58).
   23. Each mode has its `text` and the prompt `option` that picks it, or -1.
   24. Only the chooser gets both.
   25. Rollback: the client sends `rollback` with a step (ADR 020).
   26. `update` → `rollback`: who, the target step, how many undone.
   27. `update` → `rollback_mode` and `rollback_from`: the first target.
   28. A refused rollback gets error `rollback`.
   29. `create` options and `games` carry the mode (`rollback`).
   30. Soft: `update` → `rollback_steps`: each target and its author.
   31. Soft: the author's `rollback` sets `ask`; else it is refused.
   32. `rollback_vote` answers yes or no; `rollback_cancel` ends one's own vote.
   33. `update` → `rollback_vote` while a vote is open; the game waits.
   34. `update` → `rollback_end` when a vote ends with no rollback, and why.
   35. `update` → `rollback_cut`: the step where a server restart cut the history.
   36. The host sends `end`: the game stops unfinished (19.84).
   37. All get `notice` `game_ended`; an away player when they return.
   38. `create` options and `games` carry `challenge` and `difficulty` (ADR 028).
   39. Bots (ADR 033, Decision 10): the host sends `bot` `{seat, level}`; an empty level takes the bot away.
   40. `table` and `update` seats carry `bot` (the level) and `bot_n`; `welcome` → `bots` lists the levels the server allows.
   41. 2 vs 2 (ADR 040): `create` options and `games` carry `teams`, `aabb` or `abab`.
   42. The host sends `swap` `{a, b}`: two of lobby seats 1–3 change places before the start.
   43. A pause gives the response timer no new time (35.22, GR-102, owner answer 25).
       1. The seat that must answer keeps its deadline through its own drop.
       2. A rejoin does not reset it; a deadline that passed answers at once.
       3. Another seat's drop stops the waiting seat's clock; it goes on after the pause.
       4. Each answering seat has its own clock; `update` shows a seat its own deadline.
       5. Only a step starts a fresh timer.
   44. `view.owed`: the attack the active player must still make (37.26).
       1. `targets`, `deck`, `left`, `random`; everyone gets it.
       2. The engine builds it from the checks that refuse the end of the turn.
       3. Empty: a duty that can't be met now, such as a guarded boss.
       4. None: no duty; or an older server, and the client reads `turn` as before.
   45. An option's `outcome` names both answers of an optional effect (37.26).
       1. `offers`: who is asked, and the answer that takes it; `declined`: the outcome without it.
       2. The older fields still take each offer.
       3. `again_by`: another player orders the rest.
   46. `card_revealed` with the text `outside the game`: no deck gave the card (37.26).
       1. `source` is the card it was under, if any.
       2. On `discarded` the same text: no pile took it (37.9).
   47. 44 to 46 only add fields and a text; the version stays 7.
9. Playing over the internet, until a relay exists
   1. A virtual LAN (Tailscale, ZeroTier, Hamachi, Radmin VPN), or port forwarding.
   2. Or a dedicated server on a rented VPS.
   3. Wiki pages: Playing over the internet, Dedicated server on a VPS.

```json
{"type": "hello", "id": 1, "data": {"protocol": 1, "app": "0.1.0", "name": "Oleg", "role": "player", "sets": ["b2"]}}
{"type": "welcome", "id": 1, "data": {"protocol": 1, "app": "0.1.0", "engine": "0.1.0", "token": "…", "seat": 0}}
{"type": "intent", "id": 2, "data": {"intent": {"kind": 3, "objects": [41]}}}
{"type": "update", "data": {"step": 18, "events": […], "view": {…}, "allowed": […]}}
{"type": "error", "id": 2, "data": {"code": "refused", "rule": "R-CARD-08", "message": "no loot play available"}}
```

## Consequences

### Positive

1. Any language with WebSocket and JSON can be a client.
2. Debugging is reading JSON.
3. Resync makes lost or reordered messages harmless.

### Negative and risks

1. Full views cost bandwidth; fine on LAN, may need deltas online.
2. Engine JSON is now a public format; renames need care.
3. Without encryption, traffic over the internet can be read.

### Neutral

1. No accounts until online play (future); encryption by a proxy only (ADR 017).
