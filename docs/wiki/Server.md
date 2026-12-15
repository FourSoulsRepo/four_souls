# Server

Notes on `internal/server` and `internal/protocol` as they are now. The decisions are in ADR 006 (protocol) and ADR 007 (records); user guides are [Playing over the internet](Playing-over-the-internet) and [Dedicated server on a VPS](Dedicated-server-on-a-VPS).

## Shape

```
WebSocket (ws.go) ──Conn──▶ Client ──▶ Hub (lobby goroutine)
                                  └──▶ Room (one goroutine per game)
```

* **Conn** is all a transport implements: `Send` and `Close`. The WebSocket adapter adds a send queue of 256 messages and a writer goroutine per client; the writer sends the queued messages in batches. The writer also pings every connection every 30 s (`pingEvery`, 19.148): in the lobby nothing else crosses the socket, and a reverse proxy drops an idle WebSocket (nginx after 60 s, ADR 017). A missing pong drops nobody. A client that falls behind is disconnected and resyncs on reconnect; the log names the cause. Another transport (WebRTC, a relay) only adds a Conn.
* **Hub** owns the lobby: hello, the game list, tables, ready checks, saved games. Only its goroutine touches that state; everything reaches it as a request on a channel.
* **Room** owns one game: the ban and pick phase, then the engine game. Only its goroutine touches the engine.
* **Client.Receive** sends a message to the hub until the client's game starts, then straight to its room.
* **Server** (`server.go`) is the HTTP server with `/ws`, `/record`, `/healthz`, `/seat` and `/status`; `cmd/server` and the app's Host binding both start it.
* **Help page** (`help.go`, `help/`, N-24, UC-52): with `Config.HelpPage`, `/` is a static page for a browser on the server's address: download link, steps, the address to type. Only `cmd/server` sets `HelpPage` (no JSON name); the app's host answers 404. The words are in `help/<lang>.json`, picked by `Accept-Language` (`helpLang`), English when none fits; `TestHelpTexts` checks every file has English's keys. Behind an HTTPS proxy (`X-Forwarded-Proto: https`) the address is the bare domain; else the host, plus the game port when it is not 4774 (ADR 017). `Config.WebPort` opens a second listener that serves only this page, e.g. on 80 (off by default).
* **`/healthz`** (`health.go`, 8.19) answers 200 while the hub goroutine runs a request within two hub seconds, else 503. Docker's healthcheck asks it; it tells nothing about games.
* **`/seat?token=…`** (`seat.go`, 15.99) answers a `protocol.SeatInfo`: whether the token holds a seat at a table or in a game that has not finished, with the game's id and host. A restarted app asks it before the menu offers Rejoin. A malformed token is never looked up. It sends `Access-Control-Allow-Origin: *`: only the token's holder learns anything, and the e2e tests' fake bridge asks it from a browser page.
* **`/status`** (`status.go`, 15.100) answers a `protocol.ServerStatus`: `open`, the tables with a free seat; started games are not counted. The Online screen asks every Recent server when it opens, to show which are up. It tells no more than the lobby's game list and sends `Access-Control-Allow-Origin: *` like `/seat`. Both wait for the hub through `askHub`, which answers 503 when the lobby is stuck or stopping.

## A game's life

Players see the lobby as the Games list. Each row is one table or game:

![The Games list on a server](images/screen-games.png)

1. Hello: protocol version, nickname, card sets, dice look; the server keeps or makes a token. The seat keeps the look (`CleanDice`: a bad ID is the default), even while its player is away, and every table and update lists it (V-19).
2. Lobby: create (seats, sets, options) or join; ready. A full, ready table becomes a Room.
3. Setup: host bans out; ban rounds in snake order with an optional timer; random or draft picks. A draft's `setup` message gives each player their offers and, in `items`, each offer's starting item by index; it is empty for a character that picks one at the start (Eden, R-SETUP-09). The client's pick screen is `PickScreen` (UC-39). Deck ratios are on unless the host turns them off; `checkOptions` turns them off when the sets are too small (GS-07). Random seats shuffle the seats once, when the game starts, with the game's seed (UC-37). A loaded save keeps Random seats in its options but is never shuffled again: `table.gameSeats` returns its saved game seats as they are (19.253). Every `setup` and `update` names the client's game seat in `you` (`Room.update`, `sendSetup`), so an app whose seat moved plays from the new one (19.254).
4. Play starts with the first-player roll; the first update carries only `first_player` and `game_started` of the setup events, for Cain (`startEvents`, 15.43). Each intent is applied for the client's own seat; then `after` runs automatic passes, restarts the response timer, sends every client its update and records the steps.
5. Disconnects pause the game; a vote can kick; a token brings a player back. A finished game never takes a token back: the hello goes to the lobby, so the player can start a new game (19.32).
6. The host may save: the game stops and can be loaded again from the lobby.
7. At the end the record is closed and its players may download it. A finished game leaves the game list at once; the lobby hears it. Its room stays while a player is still connected (the end screen offers the download), then closes on the next limit check; it also closes at the game limit. The record stays on disk, but `/record` then answers 404 (19.166).
8. A dedicated server that stops keeps every table and game in `<saves>/restart/`; the next start brings them back (`restart.go`, ADR 019). A game from another engine must load and save back to the same bytes (`engine.Resume`); else it ends and its players hear why when they return.
9. Idle limits end a game nobody is connected to, or one past its longest time (`limits.go`, 8.25). Each room checks once a minute on the hub's clock; tests pass a fake one.
10. The host may end the game at any moment before it is over (`end`, 19.84). `Room.end` refuses any other seat with `not_host`, then stops the room like an idle limit (`endWith`): connected players get the `game_ended` notice, the others when they come back, and the record ends unfinished. On a dedicated server this is the only way to stop a game at once; leaving only pauses it.
11. A challenge game (ADR 028, 14.23) sets `Options.challenge` (e.g. `krampus`) and `Options.difficulty` (`normal`, `hard`, `ultra`). `checkChallenge` refuses an unknown challenge (`error.no_challenge`), a difficulty it lacks or one without a challenge (`error.no_difficulty`), and any seat count but 2 (`error.challenge_seats`), all as `bad_setup`; it turns bonus souls off. The table, the game list (`GameInfo.challenge`, `difficulty`), saves and restart files keep only the playable set codes; `gameSets` adds the challenge's own set (`cards.ChallengeSet`) last, and `engineSetup` builds every engine setup from the options (start, restart, the option checks). A host ban of a challenge card is refused. A lost challenge is over with no winners: the record ends finished, with no `winners`. The host screen learns the challenges from the app (`Setup.Challenges`), as it learns the card sets.
12. A test server (`-test_seeds`, `Config.TestSeeds`) takes `Options.seed`: a non-zero seed is the game's seed, over the clock and over `Config.Seed` (ADR 032, 22.7). The e2e tests send one per test, so each test gets the same deal every run. Any other server refuses such a create with `error.test_seed` (`bad_setup`): a player could rig their own deal. The app's host never sets it. The seed stays in the table's options, so a restart file, a save and its continued game keep it; the record header names it, as it names any game's seed.
13. Giving ¢ (ADR 041, 28.3) is on unless `Options.no_give_cents` is set; `engineSetup` passes `GiveCents: !NoGiveCents`, and `checkChallenge` always sets it in a challenge (R-COOP-06, R-BARTER-10). The offer (`IntentGive`: `choice` the receiver's seat, `amount` the ¢) and the receiver's answer (a `choose` of 0 Decline or 1 Accept) are ordinary `intent` messages; the engine refuses a bad offer with its R-BARTER rule. The record header says `give_cents` when the game had it on.
14. A 2 vs 2 game (ADR 040, 27.3) sets `Options.teams`: `aabb` or `abab`. `checkTeams` refuses an unknown mode (`error.teams_mode`), a challenge (`error.teams_challenge`) and any seat count but 4 (`error.teams_seats`), all as `bad_setup`. Lobby seats 0 and 1 are team A, 2 and 3 team B. Before the start the host sends `swap` `{a, b}` to swap two of seats 1 to 3: people, bots and free seats move alike, and every player gets the new `table`. `Hub.swap` refuses a client at no table (`error.sit_first`), anyone but the host (`not_host`, `error.host_swaps`), a loaded save's table (`error.swap_saved`), a free-for-all table (`error.swap_teams`), and seat 0, one seat twice or no seat (`error.swap_seat`); the last three are `bad_setup`. A started game's room refuses it as any lobby message. At the start `table.gameSeats` shuffles the seats first when Random seats is on, then `teamOrder` plays `abab` as lobby seats 0, 2, 1, 3; `aabb` keeps them. So `engineSetup` takes the teams from the mode alone (`teamsOf`: `[0,0,1,1]` or `[0,1,0,1]`), at the start, a restart and in the option checks. A loaded save's table skips the shuffle and the team order: its seats are its game seats already (19.253). The game list carries the mode (`GameInfo.teams`).

## Automatic answers

The server answers for a player only in these cases, never choosing among real options otherwise:

* the player can only pass (auto-skip, N-05);
* the player waits for their turn: until the seat before them declares the end of its turn, dies, or reaches its end phase; the end window then asks them (N-16). A stack item of another player that targets them, or their character, items, souls, curses or hand cards, or deals them damage, ends the wait at once, if it came after the press (15.84). So does one whose ability may take from them with no target, e.g. XV. The Devil, which picks the item it steals as it resolves (`Ability.Takes`, 15.85). The engine decides what threatens a player (`Game.Threatens` in `threat.go`); the server only keeps the stack ID of the press (`targeted` in `flow.go`, 15.86);
* the response timer ran out, or the seat was kicked: pass or end the turn, the first cards for a discard, the first option of a choice, a throw for a roll (N-07, N-08, 15.60). A player who owes an attack can neither pass nor end the turn (R-ATK-03, R-KRAMPUS-13, R-TURN-09), so the forced answer is the attack, and its target question takes the first option (19.255). When no forced answer goes, `timeUp` starts the timer again, so it never stays at zero. `TestForcedAnswerEveryStep` plays random games of every set and challenge and checks a forced answer exists at every step.

An offer of ¢ never counts as something to do: a player with ¢ and nothing else is still passed for, and the forced answer never offers (ADR 041, item 4). The receiver's question lists Decline first, so the timer and a kicked seat decline.

"Wait for my turn" only passes: a roll always waits for its own player's throw (ADR 014).

## Presence

`presence.go` (15.35, N-15, ADR 016). A seated player sends `presence` while aiming, hovering or dragging a card: `from` (what aims), `at` (what the arrow or pointer is over), `point` (the pointer on the board frame, 0 to 1), `held` (the card dragged to be played, 20.13). The room fills in `seat` and sends it to every other client of the game, spectators too once step 9 seats them; the sender gets nothing back. Each one replaces the sender's last, so a lost or late one does no harm. When a player's connection drops, the others get an empty presence of that seat, so its arrow goes.

The engine never sees it and no record or save keeps it. It is never answered: a message that does not decode or comes before the game starts is dropped. Each seat's presence goes at most once per `protocol.PresenceGap` (0.35 s), or `PresenceAimGap` (0.25 s) when it has `from` (20.13, ADR 027 "Other players live"). One that comes sooner waits in the seat's `sampler` until the gap ends, and a newer one replaces it, so the last state always arrives (`TestPresenceSamples`).

An operator may turn it off (`Config.Presence`, `-presence=false`): the room then drops every presence and relays none, and `welcome.presence` is unset so clients send none. It is on by default, and always for the app's own host.

A spot names exactly one thing: a card every player can see (`object`), a slot of the sender's own hand (`hand`, from 1), a player, a deck, or a stack item. The room checks it against the table as a spectator sees it, built once per step (`publicTable`). Anything else becomes no spot, so a hand card's object never leaves the server (A-16).

## LAN discovery

`internal/lan` (ADR 009). A joining app sends a UDP probe to port 4774: to 255.255.255.255, to each interface's broadcast address, and to 127.0.0.1 (several copies on one computer, UC-16). A server started with `Config.Discovery` answers the sender by unicast with its games (`lanGames`): every table, full or not, and every started game that has not finished, each with its id and `started` (15.97); with none it stays silent. A started game shows so a player whose app closed finds it again. Only the app's `Host` sets `Discovery`; it has no JSON name, so `cmd/server` never answers. Answers carry a random server ID, so the same server reached over loopback and the LAN shows once, with its LAN address. An answer with no games list is found with an empty one, never `null` for the client (19.248).

## Who opens games

Any client of a dedicated server may create a game or load a saved one. A server started with `Config.HostOnly` lets only clients on its own computer do that (loopback address, `wsConn.Local`); everyone else gets `not_host` and only joins (N-17). Only the app's `Host` sets it, so friends of an app's host never open games on that app. `welcome.create` tells each client which case it is; the app shows **Create a game** only then.

## Bots in the lobby

ADR 033, Decision 10 (23.7). The host seats bots at a table with `bot` `{seat, level}`; an empty level takes the bot away. `Hub.bot` refuses, each with a translated message: a client at no table (`not_seated`), anyone but the host (`not_host`, `error.host_bots`), a loaded save's table (`error.bot_saved`), seat 0, a player's seat or no seat (`error.bot_seat`), and a level the server does not allow (`error.bot_level`; `error.bots_off` when it allows none); the last four are `bad_setup`. Taking away a bot that is not there does nothing.

A bot seat (`tableSeat.bot`, `botN`) has no token and no client, and is always ready. It is named `Bot N` in English for records and logs, N being the smallest number no seat uses as a number or as a name; a new level keeps the number. `taken` counts it, so the game list, `/status` and a join see it as taken: a joining player gets a free seat only. `startIfReady` starts a table when every seat is taken and every human is ready; the room then plays the bots (below).

The host is seat 0. When the host leaves a table with bots, `promoteHost` moves the next human in seat order into seat 0 and the game list names them; bots keep their seats. A table with no human left closes, bots and all. A table without bots keeps seat 0 free for the next player to join, as before bots; the first `bot` message there moves the next human into seat 0 first. A loaded save's table takes no new bot: its seats wait for its players (N-11). A lobby table's restart file keeps its bots (`savedSeat.Bot`, `BotN`); a restarted server that no longer allows a level leaves that seat free.

The levels a host may seat come from `Config.Bots`, the dedicated server's `-bots` flag: `off`, `standard` or `all` (the default); `Config.Check` refuses any other value. `welcome` → `bots` lists them, so the app shows only those. The app's own `Host` keeps `all`. The level names are `protocol.BotStandard` and `protocol.BotHard` (`protocol.BotLevels`); `internal/bot` names the same strings.

## Bots in the room

ADR 033, Decisions 11 – 14 (23.8). `roomSeat.bot` and `botN` carry the seat's level and number into the room, and every update's seats name them. A bot seat has no client and no token. It is never away, so it never pauses the game; kick votes and Soft rollback votes count clients, so bots never vote.

The driver is `internal/server/bots.go`. After every broadcast of a running game, `drive` looks at the seats the prompt waits for. It notes each such bot seat with something allowed, unless a thinker is open for the same step; once the request is handled, `Run` starts one thinker for each (`startThinkers`), under its own `ctx`, so the room's end ends them too. `think` copies the game on the room goroutine with `world.For` (the seat's `known` goes in) and hands the thinker only the worlds, a random source of its own and the budget: hard thinks for `Room.botThink` (`-bot_think`, `Config.BotThink`, 1.5 s by default, 100 ms to 10 s), standard needs none. Hard thinkers of every room share the hub's `thinkSlots`, `max(1, GOMAXPROCS/2)` of them (`thinkLimit`, Decision 17.2): a hard thinker takes a slot before `bot.Choose` and gives it back after; one that gets none within `botThink` plays that move as standard, which needs no slot, so it still answers in about twice the budget (`thinkSlot`, `TestThinkSlot`). The thinker runs `bot.Choose` on its own goroutine, waits out the pace, and sends its answer as a room request with its number and the step it was for.

The room applies the answer like a client's intent (`botMove`): record, rollback history, automatic passes. An answer whose thinker was dropped is ignored. A newer step, a rollback (a new step), a pause, an open Soft vote and the game end drop the open thinkers and cancel their `ctx`; the next broadcast starts them again. A bot with no move, or an intent the engine refuses, gets its fallback move (`botFallbacks`), and the log says so: the forced answer of the response timer (an owed attack too, 19.255), else any allowed intent. The response timer may be off, so the bot never waits for it (`TestBotsMustAttackFallback`). An allowed intent the engine refuses is logged as an engine bug, with seed, step and intent.

Pace (Decision 13): a pass or an answer to a prompt comes 0.7 of the room's `second` after the prompt; an action in the bot's own turn 1 to 2. Thinking time counts inside it. Tests shorten `second`.

Bans and picks (Decision 14): on a bot's ban turn the room bans a random character of the pool 0.7 `second` later; in a draft each bot picks one of its offer at random as the offers go out. Start-of-game choices are prompts, answered by `bot.Choose`.

`Room.botWork` keeps the longest time the driver, with its copies for the thinkers, held the room: the work only bots cost it. A bot's move then costs the room what a player's intent does; one that holds it over the stall limit is logged as "a bot's move". `TestBotsGame` plays seeded games of one player and three bots, standard and hard, four at a time, to their end, and checks the driver stays under the limit: four in `go test`, all 20 in `make bots` (`FOUR_SOULS_BOT_GAMES=1`), two under `-race` or `-short`.

Saves and restarts (Decision 16, 23.9): `savedSeat` keeps a bot's `bot` and `bot_n`, with no token, in a save and in a game's restart file. A loaded save's table seats its bots at once, ready; `claim` never gives a player a bot's seat, not even one called "Bot 1", so the game starts when its players are back. A save with a level the server does not allow is not loaded (`error.bot_level`, `error.bots_off`, `bad_setup`). A kept game keeps its bots whatever `-bots` says now; it waits paused for its players, and once they are back the bots think again from the kept step, with no notice on the same engine (`TestBotsRestartMidTurn`). Memory is not saved. The idle limit's "no player connected" counts players only, and an idle end or a lost game tells only players. Each match record's seat names a bot's `bot` and `bot_n` (ADR 007, item 2.20).

`botLevel` maps the protocol's levels to `internal/bot`'s; any other level is an error, so the seat gets its fallback move. `remember` feeds each hard seat's memory after every applied step (ADR 033, Decision 12.13); `known` hands it to `world.For`. The levels, the arena and the card values are in [Bots](Bots).

## Server name

An operator may name the server (`Config.Name`, `-name`, N-18). `Config.Check` refuses a name that `protocol.CleanServerName` rejects: empty after trimming, over `protocol.MaxServerName` (40) characters, or with control characters. Every `welcome` carries it in `name`; the app shows it instead of the address. Each match record's header keeps it in `server` too. The app's own host has none.

## Leak audit (A-16)

Step 8.12 checked every message the server sends for hidden cards. Hidden means: in a deck, in another player's hand, or seen only by another player.

| Message | What it carries | Verdict |
|---|---|---|
| `welcome` | versions, your token, your seat | Tokens never reach other clients; `Seat` has no token. |
| `games` | host nickname, seats, set codes; saves with nicknames | No cards. |
| `table` | seats, set codes, options | Host bans are public by design (GS-02, GS-13). |
| `setup` | pool, bans, who picked | `Offers` go only to their own seat. |
| `update` → `view` | `engine.View` for the seat | Other hands are sizes only; deck contents and order never leave; choice labels, `Options` and `Activating` only for the chooser; the top treasure only for a player who may peek. |
| `update` → `events` | `engine.FilterEvents` | Private events keep `Card` and `Object` only for `Player` and `SeenBy`. Every non-private event with a card was checked: each moves a card from or to a public place (stack, slot, discard, play), or is a public reveal. |
| `update` → `allowed` | this seat's intents | Only the seat's own objects and choice indexes. |
| `update` → `aims` | first targets of allowed plays and uses, and a `reason` saying what they may be | Targets are public objects, players and stack items; a "your hand card" target goes only to its own seat. |
| `update` → `blocked` | why the seat can't use a card or turn action now: kind, object, `reason` (15.29) | Only the seat's own hand cards, its own cards in play, and rooms. Reasons are fixed words; none names a card. |
| `presence` | another seat's aim and hover (15.35) | Spots are public cards, players, decks, stack items, or the sender's hand slot; a hidden object is dropped by the server (`TestPresenceHidesHandCards`). |
| `error` | code, message, rule | Engine refusals name only cards in play; an activation checks the zone before it names the card. |
| `/seat` | whether a token holds a live seat, its game and host (15.99) | Only the token's holder knows the token; any other token is "not live". |
| `/status` | how many tables have a free seat (15.100) | A number only; any lobby client sees the games themselves. |
| `/record` | the match record (all hidden info) | Only to the game's players, only after the game is over (RP-05), and only until its room closes (19.166); `TestDownloadRecord`. |

Rules that keep it so:

* A random pick over hidden cards (Boomerang, Ring of Flies) leaves its option labels empty; `EvRandomPick` sends the label to everyone.
* Questions (`Prompt.Text`) are fixed keys of card text, so they are public; a value that names a card is that question's own card.
* The collection check compares whole set codes, never the dealt decks (CD-03).
* Card text for outdated clients (CD-09) is not built yet; when it is, it must answer only for cards the client may see.
* The fuzz check `checkNoLeaks` fails when any view names an object that sits in a deck, or a stack item from a deck.

Found and fixed: an `activate` intent with an unknown object ID made the engine panic, which stopped the whole server. It is now refused (`TestUnknownObjectsAreRefused`).

## Records

`records.go` (ADR 007, ADR 031). `openRecord` starts a game's `.fsrec` with the header; `apply` writes one `step` line per applied intent: the intent, every event, the checksum and, from record format 2, `view`, the judge view after the step (`engine.ViewJudge`: every hand, never deck order). The view is the protocol's hand-written encoder (`protocol.ViewJSON`), the same JSON clients read, so the record needs no second `json.Marshal`. It costs one more view per applied step. A saved or restarted game appends a new part (`record.Append`) through the same `apply`, so its steps have views too. `internal/replay` reads such a record for the replay player without the engine: the header and the live steps with their views; it refuses format 1 (`ErrBeforeReplays`) and newer formats (`ErrNewer`). `Replay.Turns` lists where each turn starts, read from the views' `turn.number`. `record.ReadBrief` reads a record without decoding its steps (only each step's number), for the Records screen's list ([Client](Client#records)).

## Rollback

`rollback.go` (ADR 020, 17.3). A game whose `Options.Rollback` is set keeps a base state (`Room.base`, the engine's `Save`; at a nested question, the last clean state and the steps to replay, 19.177) and the live steps since it (`Room.live`: step number, intent and checksum; no events). The base is the game's start, a loaded save, or the state a restart kept when the history did not survive it (`setBase`, below). A game without the mode keeps nothing.

A seated player sends `rollback` with a step number. In Godmode (`god`) any player may, the author too, for any live step, until the game is over; not while the game is paused. The room rebuilds the game with `engine.ReplayFrom(base, steps before the target)`; a checksum that differs refuses the rollback and the game goes on. The steps from the target on leave the live list. Refusals are error `rollback`.

The rollback takes the next step number itself (`Room.step` and `Room.steps` both count it), so step numbers never repeat and the server's numbers stay the record's. Every client gets one update with `rollback` (who, the target, how many live steps it undid) and no events; the app jumps to it. "Wait for my turn" is turned off for everyone, since it would pass the restored prompt away. Passes the server makes for a player who can only pass come after, as new steps in their own update. Each update of such a game carries `rollback_mode` and `rollback_from`, the first step a rollback may target.

The record keeps every step; a `rollback` line follows (`record.Writer.Rollback`). `record.Record.Live` drops the undone steps, so a replay from the setup with them rebuilds the game (`TestGodmodeRollback`). The game list (`GameInfo.rollback`), the table's options, saves and restart files carry the mode. Soft is below.

Soft (`soft`, 17.4) adds barriers and a vote. Each live step keeps whether one of its events is a barrier (`engine.Barrier`, ADR 020, item 4). `rollbackFrom` is then the first step after the last barrier, and a target must also not be a lone pass or throw (`isTarget`). Each update names the latest target with its author (`rollback_last`, `lastTarget`), in Godmode too since 17.7: the app's one Undo button undoes it. The open Soft vote carries that target's last step too (`RollbackVote.last`), so the vote names its move. A play and the answers it asks first are one move (17.7): a live step keeps `asks` when the game then waits for its author to answer what a loot play or an activation asks before the card goes on the stack (`asksFirst`: a mode, a target, or the ability a loot card copies), and the next step is then an `answer`, which is no target. A target's `last` is its last answer, so the app can name the move from that update (17.8). An attack's target is asked after a priority window, so it stays a move of its own. A restart's replay finds the answers again. The target's author never rolls back alone: a `rollback` from them is refused unless it sets `ask`. Another player's `rollback`, or the author's ask, opens a vote (`softVote`); an opener who is not the author votes yes at once. Voters are the connected seats other than the author; more than half must say yes (`need`). `tally` ends the vote as soon as the majority is reached (the rollback runs as in Godmode, `rollBackTo`) or out of reach (`declined`). While a vote is open the game waits: intents are refused, no automatic passes run, and the response timer stops. With the response timer on, the vote gets the same seconds (`voteUp`) and running out declines it. The opener may cancel it (`rollback_cancel`); a player who leaves pauses the game, and the pause ends the vote. A vote that ends with no rollback sends `rollback_end` with why, then the held passes and a fresh response timer. Nothing about a vote goes into the record; a passed vote writes the usual `rollback` line.

A server restart (17.5, ADR 020, item 10) keeps the history when it can. `keepHistory` writes the base, its step number and the live steps (number, intent, checksum, barrier flag) into the restart file (`base`, `base_step`, `live`, all `omitempty`; a Disabled game writes none). On load `restoreHistory` first makes the kept state the base, then `replayKept` resumes the old base with `engine.Resume`, applies the live steps with `Step` and saves: the same bytes as the kept state keep the old base and live steps, so a rollback reaches past the restart. The old per-step checksums are not compared, since a new engine may sum otherwise; the live steps take the new engine's checksums for later rollbacks, and a step stays a Soft barrier if it was one or is one now. A base that does not resume, an intent the engine cannot read or refuses, other final bytes, or a file without the history (written before 17.5) leave the kept state as the base: the restart is a barrier. Then `Room.cut` is the restart's step, and every update carries it as `rollback_cut`; the app adds one row "The server restarted; no rollback before this" for it. An open Soft vote is not kept.

## Tests

* `hub_test.go`, `setup_test.go`, `challenge_test.go`, `flow_test.go`, `pause_test.go`, `records_test.go`, `saves_test.go`, `presence_test.go`, `rollback_test.go`, `soft_test.go`, `restart_rollback_test.go`: in-memory connections.
* `integration_test.go`: whole games of bots over real WebSockets, a drop and a reconnect, a save and a load; every record must replay in the engine, and each step's view must equal the engine's judge view after it (`replayViews`). Under `-race` only the 2-player game runs.
* `internal/protocol/testdata/golden.jsonl` pins the JSON of every message: rename or remove a field, bump `protocol.Version`; then `go test ./internal/protocol -update`.
* Timers count `Hub.second`, so tests make a second one millisecond.
