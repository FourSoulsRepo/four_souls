package protocol

import (
	"encoding/json"
	"fmt"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	engine "github.com/FourSoulsRepo/rules_engine"
)

// Version is the protocol version (ADR 006). Adding a field keeps it;
// renaming or removing a field of any message, or of the engine's view,
// event or intent JSON, or changing its meaning, bumps it.
// 2: the order prompt (19.16); an older client cannot answer it.
// 3: the throw prompt and intent (15.60).
// 4: no "skip all" message or field (15.84).
// 5: rollback (ADR 020); an older client would show a rolled back
// table as if the undone steps still stood.
// 6: texts are messages, a key and its values (ADR 021, 16.4): prompt
// questions and options, stack labels, reasons, errors.
// 7: bots (ADR 033, Decision 10): bot seats, the bot message and the
// levels the server allows; an older client would take a bot's seat
// for a free one. Also the event deck_order and Event.Deck (ADR 033,
// Decision 19.16). v7: bot seats, deck_order.
const Version = 7

// DefaultPort is the server's TCP port unless configured.
const DefaultPort = 4774

// MaxClientMessage is the largest message a client may send.
const MaxClientMessage = 64 << 10

// Message types.
const (
	TypeHello   = "hello"   // client → server, first message
	TypeWelcome = "welcome" // server → client, answer to hello
	TypeIntent  = "intent"  // client → server: something to do
	TypeResync  = "resync"  // client → server: send me a fresh update
	TypeUpdate  = "update"  // server → client, after every applied step
	TypeError   = "error"   // server → client

	// Lobby (6.5).
	TypeList   = "list"   // client → server: which games are there?
	TypeGames  = "games"  // server → client: the games on this server
	TypeCreate = "create" // client → server: open a new game and sit down
	TypeJoin   = "join"   // client → server: sit down at a game
	TypeReady  = "ready"  // client → server: ready, or not
	TypeLeave  = "leave"  // client → server: leave the table before it starts
	TypeTable  = "table"  // server → client: the table you sit at

	// Match setup (6.6).
	TypeSetup = "setup" // server → client: bans and picks before the game
	TypeBan   = "ban"   // client → server: ban a character on your turn
	TypePick  = "pick"  // client → server: pick one of your offered characters

	// Turn flow (6.7).
	TypeWaitTurn  = "wait_turn" // client → server: pass until the turn before mine ends (N-16)
	TypeExplain   = "explain"   // client → server: why a card can't be used now (15.29)
	TypeExplained = "explained" // server → client: the reasons for the card asked about

	// Disconnects (6.8).
	TypeVote = "vote" // client → server: wait for the missing player, or kick them

	// Save and continue later (6.11).
	TypeSave  = "save"  // client → server: the host saves the game; it stops
	TypeSaved = "saved" // server → client: the game was saved under this ID
	TypeLoad  = "load"  // client → server: open a saved game's table again

	// Live aiming and hover (15.35, N-15): never an intent or an event.
	TypePresence = "presence" // client → server → the other players

	// Server restarts and game ends (N-20). An older client ignores them.
	TypeRestarting = "restarting" // server → client: back in a moment; reconnect
	TypeNotice     = "notice"     // server → client: something to tell the player

	// Rollback (ADR 020).
	TypeRollback = "rollback" // client → server: undo a step and every step after it
	// The Soft vote (ADR 020, item 5; 17.4).
	TypeRollbackVote   = "rollback_vote"   // client → server: yes or no on the open vote
	TypeRollbackCancel = "rollback_cancel" // client → server: the opener ends the vote

	// The host ends a game for everyone (19.84). An older server refuses it.
	TypeEnd = "end" // client → server: the game stops unfinished

	// Bots (ADR 033, Decision 10).
	TypeBot = "bot" // client → server: the host seats, changes or removes a bot

	// Two vs two (ADR 040, item 2.3).
	TypeSwap = "swap" // client → server: the host swaps two of lobby seats 1–3
)

// Bot levels a player meets (ADR 033, Decision 1). The server allows
// some or all of them (Welcome.Bots); pkg/server/internal/bot names the same
// strings.
const (
	BotStandard = "standard"
	BotHard     = "hard"
)

// BotScript is the level of a tutorial's scripted seat (ADR 043,
// Decision 4): only a tutorial seats it, so it is not in BotLevels and
// no host may pick it.
const BotScript = "script"

// BotLevels lists the levels a player meets, easiest first.
func BotLevels() []string { return []string{BotStandard, BotHard} }

// Bot seats a bot of Level at Seat, changes its level, or takes it away
// when Level is "" (ADR 033, Decision 10.4). Only the host sends it,
// only for a free seat or a bot's seat.
type Bot struct {
	Seat  int    `json:"seat"`
	Level string `json:"level"`
}

// Swap swaps lobby seats A and B of a team table before the start (ADR
// 040, item 2): people, bots and free seats alike. Only the host sends
// it, for two of seats 1 to 3.
type Swap struct {
	A int `json:"a"`
	B int `json:"b"`
}

// Envelope wraps every message. ID is set by the client on requests;
// the server copies it into replies.
type Envelope struct {
	Type string          `json:"type"`
	ID   int             `json:"id,omitempty"`
	Data json.RawMessage `json:"data,omitempty"`
}

// Role is how a client takes part.
type Role string

// The roles; spectators come with step 9.
const (
	RolePlayer    Role = "player"
	RoleSpectator Role = "spectator"
	RoleJudge     Role = "judge"
)

// Hello opens a connection. Token is set when reconnecting (N-08).
type Hello struct {
	Protocol int      `json:"protocol"`
	App      string   `json:"app"`
	Name     string   `json:"name"`
	Role     Role     `json:"role"`
	Sets     []string `json:"sets"`            // card set codes the client has (CD-03)
	Token    string   `json:"token,omitempty"` // to reclaim a seat
	Dice     string   `json:"dice,omitempty"`  // the player's dice look (V-19)
}

// Welcome accepts a client.
type Welcome struct {
	Protocol int    `json:"protocol"`
	App      string `json:"app"`
	Engine   string `json:"engine"`
	Token    string `json:"token"`
	Seat     int    `json:"seat"` // -1 when not seated
	// Create is set when this client may open a game here: always on a
	// dedicated server, only for the host's own app on a hosted one (N-17).
	Create bool `json:"create,omitempty"`
	// Presence is set when the server relays live aiming and hover; a
	// client sends none otherwise (15.35, ADR 016).
	Presence bool `json:"presence,omitempty"`
	// Name is the server's name, set by its operator; the app shows it
	// instead of the address (N-18). Empty on an app's own host.
	Name string `json:"name,omitempty"`
	// Bots lists the bot levels a host may seat here (ADR 033,
	// Decision 17); empty: none. The app hides the others.
	Bots []string `json:"bots,omitempty"`
}

// Intent asks the server to do something; the server fills in the
// player from the connection's seat.
type Intent struct {
	Intent engine.Intent `json:"intent"`
}

// Update is the state for one client after a step (N-04): the new
// events, the full view and what this client may do now.
type Update struct {
	Step    int             `json:"step"`
	Events  []engine.Event  `json:"events"`
	View    engine.GameView `json:"view"`
	Allowed []engine.Intent `json:"allowed"`
	// Aims are the targets an allowed play or use asks first, by its
	// index in Allowed, to light while a card is dragged (15.25).
	Aims []engine.Aim `json:"aims,omitempty"`
	// Blocked says why this player's other cards and turn actions can't
	// be used now (15.29).
	Blocked []engine.Block `json:"blocked,omitempty"`
	Seats   []Seat         `json:"seats"`
	// Deadline is when the response timer answers for the waiting player,
	// Unix ms; 0: no timer (N-07).
	Deadline int64 `json:"deadline,omitempty"`
	// WaitTurn is set while this player waits for their turn (N-16).
	WaitTurn bool `json:"wait_turn,omitempty"`
	// Pause is set while the game waits for a disconnected player (N-08).
	Pause *Pause `json:"pause,omitempty"`
	// RollbackMode is the game's rollback mode (ADR 020); "": none.
	RollbackMode string `json:"rollback_mode,omitempty"`
	// RollbackFrom is the first step a rollback may target: the first
	// since the base state (ADR 020, item 7). 0 while none may.
	RollbackFrom int `json:"rollback_from,omitempty"`
	// Rollback is set on the update a rollback made: the table is the
	// one from before step To. Step is the rollback's own number.
	Rollback *Rollback `json:"rollback,omitempty"`
	// RollbackLast is the latest step a rollback may target now, with its
	// author (ADR 020, item 3; 17.4); in Godmode too since 17.7. The app's
	// Undo button undoes it. Nil: no step may be undone.
	RollbackLast *RollbackStep `json:"rollback_last,omitempty"`
	// RollbackVote is the open Soft vote; the game waits (item 5.8).
	RollbackVote *RollbackVote `json:"rollback_vote,omitempty"`
	// RollbackEnd is set on the update a vote ended with no rollback.
	RollbackEnd *RollbackEnd `json:"rollback_end,omitempty"`
	// RollbackCut is the step where a server restart cut the history:
	// nothing up to it can be rolled back (ADR 020, item 10.6; 17.5).
	RollbackCut int `json:"rollback_cut,omitempty"`
	// You is this client's game seat: Random seats and the 2 vs 2 order
	// move it from the lobby seat (19.254; UC-37, ADR 040 item 3).
	You int `json:"you"`
}

// Rollback tells who rolled the game back to before step To, and how
// many live steps that undid (ADR 020, item 8).
type Rollback struct {
	Seat  int `json:"seat"`
	To    int `json:"to"`
	Undid int `json:"undid"`
}

// RollbackTo asks to undo step Step and every live step after it. In
// Soft another player's request opens a vote with their yes; the
// target's author sets Ask, which opens it with no vote yet (ADR 020,
// items 5.1 to 5.3).
type RollbackTo struct {
	Step int  `json:"step"`
	Ask  bool `json:"ask,omitempty"`
}

// RollbackStep is a step a Soft rollback may target, and its author.
// Last is the move's last step when the answers its play asks follow
// it (17.7, 17.8): the app names the move from those updates too. 0:
// the move is the step alone.
type RollbackStep struct {
	Step int `json:"step"`
	Seat int `json:"seat"`
	Last int `json:"last,omitempty"`
}

// RollbackVote is an open Soft vote (ADR 020, item 5): Seat opened it
// to undo step Step of Author's, and Undo steps with it. Voters are
// the connected seats other than the author; Need of them must say
// yes. Deadline is when it runs out, Unix ms; 0: no timer.
type RollbackVote struct {
	Step int `json:"step"`
	// Last is the target's last step, as in RollbackStep (17.8).
	Last     int              `json:"last,omitempty"`
	Seat     int              `json:"seat"`
	Author   int              `json:"author"`
	Undo     int              `json:"undo"`
	Voters   []int            `json:"voters"`
	Votes    []RollbackBallot `json:"votes"`
	Need     int              `json:"need"`
	Deadline int64            `json:"deadline,omitempty"`
}

// RollbackBallot is one voter's answer; a voter may change it.
type RollbackBallot struct {
	Seat int  `json:"seat"`
	Yes  bool `json:"yes"`
}

// RollbackVoteAnswer is a voter's yes or no on the open vote.
type RollbackVoteAnswer struct {
	Yes bool `json:"yes"`
}

// RollbackEnd tells that the vote Seat opened on step Step ended with
// no rollback, and why.
type RollbackEnd struct {
	Step int    `json:"step"`
	Seat int    `json:"seat"`
	Why  string `json:"why"`
}

// Why a Soft vote ended with no rollback.
const (
	VoteDeclined  = "declined"  // the majority is out of reach
	VoteCancelled = "cancelled" // its opener cancelled it
	VoteTimeout   = "timeout"   // the response timer ran out (item 5.11)
	VoteLeft      = "left"      // a player left; the game pauses
	VoteFailed    = "failed"    // the replay differed; the game goes on (item 7.4)
)

// Pause is a game waiting for disconnected players, and the vote.
type Pause struct {
	Away  []int  `json:"away"`  // seats whose player is gone
	Votes []Vote `json:"votes"` // the connected players' votes so far
	// Grace is when a kick vote opens, Unix ms, after a server restart:
	// the players are still reconnecting (N-20). 0: open now.
	Grace int64 `json:"grace,omitempty"`
}

// Vote is one player's vote while the game is paused: Kick true kicks
// the missing players, false waits longer.
type Vote struct {
	Seat int  `json:"seat"`
	Kick bool `json:"kick"`
}

// Explain asks why the card Object can't be used now.
type Explain struct {
	Object int `json:"object"`
}

// Explained answers Explain: Blocked holds the card's reasons, empty when
// the card is usable or not in play for the player.
type Explained struct {
	Object  int            `json:"object"`
	Blocked []engine.Block `json:"blocked"`
}

// WaitTurn turns "wait for my turn" on or off (N-16).
type WaitTurn struct {
	On bool `json:"on"`
}

// Seat is one seat at the table: who sits there and whether they are
// connected now.
type Seat struct {
	Seat      int    `json:"seat"`
	Name      string `json:"name"`
	Connected bool   `json:"connected"`
	Ready     bool   `json:"ready,omitempty"`  // in the lobby
	Kicked    bool   `json:"kicked,omitempty"` // the seat is empty for good (N-08)
	// Dice is the seat's dice look (V-19); "" draws the default one.
	Dice string `json:"dice,omitempty"`
	// Bot is the level of a bot's seat; "": a human's or a free one
	// (ADR 033, Decision 10.1). Name is then "Bot N", N being BotN.
	Bot  string `json:"bot,omitempty"`
	BotN int    `json:"bot_n,omitempty"`
}

// Presence is what a player points at now (N-15): the card they aim
// from or hold, and the card or spot the arrow or pointer is over. The engine
// never sees it and records never keep it. Each one replaces the
// sender's last; an empty one means nothing. The server fills in Seat,
// keeps only spots every player can see, and drops the rest.
type Presence struct {
	Seat  int    `json:"seat"`            // the sender; set by the server
	From  *Spot  `json:"from,omitempty"`  // what aims; nil: not aiming
	At    *Spot  `json:"at,omitempty"`    // what the arrow or pointer is over
	Point *Point `json:"point,omitempty"` // the pointer, while over no spot
	Held  *Spot  `json:"held,omitempty"`  // a card dragged to be played (20.13)
}

// Spot is one thing on the table a player points at; exactly one field
// is set. A card in the sender's hand is its slot, never its object, so
// the others learn nothing about it (A-16).
type Spot struct {
	Object  engine.ObjectID  `json:"object,omitempty"`   // a card every player can see
	Hand    int              `json:"hand,omitempty"`     // the sender's hand slot, from 1
	Player  *engine.PlayerID `json:"player,omitempty"`   // a player
	Deck    *engine.DeckKind `json:"deck,omitempty"`     // a deck
	StackID int              `json:"stack_id,omitempty"` // a stack item
}

// Point is a spot on the board frame, 0 to 1 from its top left corner.
type Point struct {
	X float64 `json:"x"`
	Y float64 `json:"y"`
}

// PresenceGap is the least time between two presence messages of one
// player, and PresenceAimGap while they aim (20.13, ADR 027 "Other
// players live"). The server holds one that comes sooner until its gap
// ends; a newer one replaces it, so the last one always goes.
const (
	PresenceGap    = 350 * time.Millisecond
	PresenceAimGap = 250 * time.Millisecond
)

// GameInfo is one game in the lobby list.
type GameInfo struct {
	ID      string   `json:"id"`
	Host    string   `json:"host"` // the nickname of who created it
	Seats   int      `json:"seats"`
	Taken   int      `json:"taken"`
	Sets    []string `json:"sets"`
	Started bool     `json:"started"`
	Locked  bool     `json:"locked,omitempty"` // joining needs the password (N-14)
	// Rollback is the game's rollback mode (ADR 020, item 1.4).
	Rollback string `json:"rollback,omitempty"`
	// Challenge and Difficulty name a challenge game (ADR 028).
	Challenge  string `json:"challenge,omitempty"`
	Difficulty string `json:"difficulty,omitempty"`
	// Teams is the game's team mode (ADR 040, item 1.3); "": free-for-all.
	Teams string `json:"teams,omitempty"`
}

// SeatInfo answers GET /seat?token=… (15.99): whether the token still
// holds a seat at a table or in a game that has not finished, so a
// restarted app offers Rejoin. Only the token's holder knows it.
type SeatInfo struct {
	Live    bool   `json:"live"`
	Game    string `json:"game,omitempty"`
	Host    string `json:"host,omitempty"` // the nickname of who created it
	Started bool   `json:"started,omitempty"`
}

// ServerStatus answers GET /status (15.100): how many games wait for
// players, so the Online screen's Recent list shows the server is up.
// Any lobby client sees as much.
type ServerStatus struct {
	Open int `json:"open"`
}

// Games lists the games on the server, and the saved ones.
type Games struct {
	Games []GameInfo `json:"games"`
	Saves []SaveInfo `json:"saves,omitempty"`
}

// SaveInfo is one saved game (N-11): who played, when it was saved.
type SaveInfo struct {
	ID     string   `json:"id"`
	Host   string   `json:"host"`
	Seats  []string `json:"seats"` // nicknames
	Saved  int64    `json:"saved"` // Unix ms
	Engine string   `json:"engine"`
}

// Saved tells the players their game was saved and stopped.
type Saved struct {
	Save string `json:"save"`
}

// Notice kinds (N-20).
const (
	// NoticeEngine: the game went on after a restart on a newer engine.
	NoticeEngine = "engine_updated"
	// NoticeLost: the new server could not read the game; it ended.
	NoticeLost = "game_lost"
	// NoticeIdle: the game ran into an idle limit and ended.
	NoticeIdle = "game_idle"
	// NoticeEnded: the host ended the game (19.84).
	NoticeEnded = "game_ended"
	// NoticeBroken: an engine bug broke the game; it ended (ADR 048, Decision 4).
	NoticeBroken = "game_broken"
)

// Why a game ran into an idle limit (NoticeIdle).
const (
	IdleEmpty = "empty" // nobody was connected for too long
	IdleLong  = "long"  // the game ran for the longest time allowed
	// IdleLobby: a table's game did not start in time (GR-07). An app
	// that does not know it shows the "empty" words.
	IdleLobby = "lobby"
)

// Notice tells the player something the game screen does not show.
type Notice struct {
	Kind   string `json:"kind"`
	Game   string `json:"game,omitempty"`
	Reason string `json:"reason,omitempty"` // of NoticeIdle: IdleEmpty or IdleLong
}

// Load opens a saved game's table; its players take their seats back.
type Load struct {
	Save string `json:"save"`
}

// Create opens a game with 2 to 4 seats and the given card sets.
// Options are the detailed setup; leaving them out is the simple one
// (GS-10).
type Create struct {
	Seats   int      `json:"seats"`
	Sets    []string `json:"sets"`
	Options *Options `json:"options,omitempty"`
	// Password, if set, is needed to join (N-14). It is not an option,
	// so tables, records and saves never carry it.
	Password string `json:"password,omitempty"`
}

// MaxPassword is the longest game password, in bytes.
const MaxPassword = 64

// MaxSets is the most set codes a hello or a create may list. The
// server refuses more before it loops over them (GR-03); the app knows
// far fewer sets.
const MaxSets = 64

// Picking modes (GS-01).
const (
	PickRandom = "random" // each player gets a random character
	PickDraft  = "draft"  // each player is offered DraftSize and picks one
)

// Options is the detailed match setup (GS-01 to GS-04, GS-10).
type Options struct {
	Picking   string           `json:"picking,omitempty"`    // PickRandom (default) or PickDraft
	DraftSize int              `json:"draft_size,omitempty"` // characters offered in a draft; default 3
	BanRounds int              `json:"ban_rounds,omitempty"` // each player bans one character per round
	BanTimer  int              `json:"ban_timer,omitempty"`  // seconds per ban; 0: no timer
	HostBans  []engine.CardRef `json:"host_bans,omitempty"`  // any card; never in the game (GS-02, GS-13)
	// NoBonusSouls plays without the 3 bonus souls (R-SETUP-06).
	NoBonusSouls bool `json:"no_bonus_souls,omitempty"`
	// NoGiveCents forbids giving ¢ between players (R-BARTER-10, ADR
	// 041); left out, giving is on. A challenge always sets it.
	NoGiveCents bool `json:"no_give_cents,omitempty"`
	// NoDeckRatios plays with whole decks instead of the deck ratios
	// (R-SETUP-17, GS-07). The server sets it when the chosen sets have
	// too few cards for the ratios.
	NoDeckRatios bool `json:"no_deck_ratios,omitempty"`
	// RoomDeck plays with the room deck (R-SETUP-16, 14.13); off by
	// default. The server turns it off when the sets have no rooms.
	RoomDeck bool `json:"room_deck,omitempty"`
	// RandomSeats seats the players in a random order when the game
	// starts; false: in the order they joined.
	RandomSeats bool `json:"random_seats,omitempty"`
	// ResponseTimer is seconds to answer a prompt: 0 is off, else at
	// least 60; an allowance for animations is added (N-07).
	ResponseTimer int `json:"response_timer,omitempty"`
	// Rollback is the rollback mode (ADR 020): "" is Disabled, else
	// RollbackSoft or RollbackGod.
	Rollback string `json:"rollback,omitempty"`
	// Challenge is the ID of the co-op challenge, e.g. "krampus"; ""
	// is a regular game (ADR 028). A challenge has exactly 2 seats and
	// no bonus souls; the server adds its card set.
	Challenge string `json:"challenge,omitempty"`
	// Difficulty is the challenge's difficulty: "normal", "hard" or
	// "ultra" (engine.DifficultyNormal …).
	Difficulty string `json:"difficulty,omitempty"`
	// Teams makes a 2 vs 2 game (ADR 040, item 1): "" is free-for-all,
	// else TeamsAABB or TeamsABAB. It needs 4 seats and no challenge.
	// Lobby seats 0 and 1 are team A, seats 2 and 3 team B.
	Teams string `json:"teams,omitempty"`
	// Seed, if not 0, is the game's seed: the same seed deals the same
	// game. Only a server started with -test_seeds takes it; others
	// refuse the create (ADR 032).
	Seed uint64 `json:"seed,omitempty"`
	// Tutorial is the ID of a tutorial game, e.g. "controls" (ADR 043,
	// Decision 1.5): the tutorial sets the seats, sets and options, and
	// the game starts at once. Only the app's tutorial server takes it;
	// others refuse the create.
	Tutorial string `json:"tutorial,omitempty"`
}

// Team modes (ADR 040, item 3): the turn order of the two teams.
const (
	TeamsAABB = "aabb" // A A B B: lobby seats 0, 1, 2, 3 in that order
	TeamsABAB = "abab" // A B A B: lobby seats 0, 2, 1, 3
)

// TeamSeats is the number of seats of a team game (ADR 040, item 1.2).
const TeamSeats = 4

// TeamsOf is the team of each game seat in a team mode (ADR 040, item
// 3.5); nil is free-for-all or an unknown mode. Game seats are lobby
// seats in TeamOrder, so they always have these teams.
func TeamsOf(mode string) []int {
	switch mode {
	case TeamsAABB:
		return []int{0, 0, 1, 1}
	case TeamsABAB:
		return []int{0, 1, 0, 1}
	}
	return nil
}

// TeamOrder is the lobby seat of each game seat in a team mode (ADR
// 040, item 3): lobby seats 0 and 1 are team A, 2 and 3 team B; A A B B
// keeps them, A B A B plays 0, 2, 1, 3. Nil is free-for-all or an
// unknown mode. The server and the bot arena both seat by it (GR-64).
func TeamOrder(mode string) []int {
	switch mode {
	case TeamsAABB:
		return []int{0, 1, 2, 3}
	case TeamsABAB:
		return []int{0, 2, 1, 3}
	}
	return nil
}

// Rollback modes (ADR 020, item 1).
const (
	RollbackSoft = "soft" // the other players vote; barriers stop it
	RollbackGod  = "god"  // Godmode: anyone, any step since the base, no vote
)

// Ban is one banned character; Seat is -1 for the host's list.
type Ban struct {
	Seat int            `json:"seat"`
	Card engine.CardRef `json:"card"`
}

// Setup phases.
const (
	PhaseBan  = "ban"
	PhasePick = "pick"
)

// Setup is the ban and pick phase before the game, sent to each seat
// after every change. Bans are public; offers only go to their player.
type Setup struct {
	Phase    string           `json:"phase"`
	Round    int              `json:"round,omitempty"`    // ban round, from 1
	Turn     int              `json:"turn"`               // the seat that bans now; -1 when everyone picks
	Pool     []engine.CardRef `json:"pool"`               // characters still in the game
	Banned   []Ban            `json:"banned"`             // in order
	Offers   []engine.CardRef `json:"offers,omitempty"`   // your draft choices
	Items    []engine.CardRef `json:"items,omitempty"`    // the offers' starting items; "": Eden's choice (R-SETUP-09)
	Picked   []bool           `json:"picked,omitempty"`   // who has picked, per seat
	Deadline int64            `json:"deadline,omitempty"` // Unix ms when the ban turn ends; 0: no timer
	Seats    []Seat           `json:"seats"`
	You      int              `json:"you"` // your game seat, as in Update (19.254)
}

// BanCard bans a character on the player's ban turn.
type BanCard struct {
	Card engine.CardRef `json:"card"`
}

// PickCard picks one of the player's offered characters.
type PickCard struct {
	Card engine.CardRef `json:"card"`
}

// Join sits down at a game.
type Join struct {
	Game     string `json:"game"`
	Password string `json:"password,omitempty"` // for a locked game (N-14)
}

// Ready marks the player ready to start, or not.
type Ready struct {
	Ready bool `json:"ready"`
}

// Table is the table a player sits at, before the game starts. The
// game starts by itself when every seat is taken and every human is
// ready. Seat 0 is the host's; when the host leaves, the next human
// moves there (ADR 033, Decision 10).
type Table struct {
	Game    string   `json:"game"`
	You     int      `json:"you"` // your seat
	Seats   []Seat   `json:"seats"`
	Sets    []string `json:"sets"`
	Options *Options `json:"options,omitempty"`
	// Loaded is the save the table continues; its seats wait for their
	// players (N-11).
	Loaded string `json:"loaded,omitempty"`
}

// Error codes.
const (
	ErrClientOutdated = "client_outdated"
	ErrServerOutdated = "server_outdated"
	ErrBadMessage     = "bad_message"
	ErrRefused        = "refused" // the engine refused an intent; Rule says why
	ErrNotSeated      = "not_seated"
	ErrRoomFull       = "room_full"
	ErrBadName        = "bad_name"
	ErrNoHello        = "no_hello" // the first message must be hello
	ErrNoGame         = "no_game"
	ErrStarted        = "started"      // the game has started already
	ErrMissingSets    = "missing_sets" // the client lacks a card set (CD-03)
	ErrBadSetup       = "bad_setup"
	ErrAtTable        = "at_table" // already sitting at a table
	ErrNotYourTurn    = "not_your_turn"
	ErrPaused         = "paused" // the game waits for a disconnected player
	ErrNotHost        = "not_host"
	ErrNoSave         = "no_save"
	ErrSaveVersion    = "save_version" // the save is from another engine version
	ErrNotInSave      = "not_in_save"  // the player did not play the saved game
	ErrBadCard        = "bad_card"
	ErrPassword       = "password"    // missing or wrong game password (N-14)
	ErrRollback       = "rollback"    // the rollback is not allowed now (ADR 020)
	ErrInternal       = "internal"    // a server or engine bug; the message says no more (ADR 048, Decision 4)
	ErrServerFull     = "server_full" // the server runs as many games as it may (EV-70)
)

// Error reports a problem with a message. Rule is the rules ID when the
// engine refused an intent. Text is what the player reads, in their own
// language (ADR 021); Message is for logs and developers, in English or
// as Text's plain form.
type Error struct {
	Code    string      `json:"code"`
	Message string      `json:"message"`
	Rule    string      `json:"rule,omitempty"`
	Text    *engine.Msg `json:"text,omitempty"`
}

// updateSize is the first buffer of an update: most updates fit in it.
const updateSize = 4 << 10

// Encode wraps data into an envelope of the given type. The data is
// encoded once; marshalling the Envelope would scan it again.
func Encode(typ string, id int, data any) ([]byte, error) {
	if u, ok := data.(Update); ok {
		// The hand-written path (18.17): the envelope and the update in one
		// buffer.
		out := appendEnvelope(make([]byte, 0, updateSize), typ, id)
		out = appendUpdate(out, u)
		return append(out, '}'), nil
	}
	raw, err := json.Marshal(data)
	if err != nil {
		return nil, fmt.Errorf("protocol: encode %s: %w", typ, err)
	}
	head, err := json.Marshal(Envelope{Type: typ, ID: id})
	if err != nil {
		return nil, fmt.Errorf("protocol: encode %s: %w", typ, err)
	}
	// head is {"type":…,"id":…}: put "data" in before its closing brace.
	out := append(head[:len(head)-1], `,"data":`...)
	out = append(out, raw...)
	return append(out, '}'), nil
}

// Decode reads an envelope.
func Decode(msg []byte) (Envelope, error) {
	var e Envelope
	if err := json.Unmarshal(msg, &e); err != nil {
		return Envelope{}, fmt.Errorf("protocol: %w", err)
	}
	if e.Type == "" {
		return Envelope{}, fmt.Errorf("protocol: message without a type")
	}
	return e, nil
}

// Unpack reads an envelope's data into v.
func (e Envelope) Unpack(v any) error {
	if err := json.Unmarshal(e.Data, v); err != nil {
		return fmt.Errorf("protocol: %s: %w", e.Type, err)
	}
	return nil
}

// CheckVersion compares a client's protocol version with ours and
// returns the error code to send, or "".
func CheckVersion(client int) string {
	switch {
	case client < Version:
		return ErrClientOutdated
	case client > Version:
		return ErrServerOutdated
	default:
		return ""
	}
}

// MaxName is the longest nickname, in characters (ST-06).
const MaxName = 20

// MaxServerName is the longest server name, in characters (N-18).
const MaxServerName = 40

// CleanName checks a nickname: trimmed, 1 to MaxName characters, no
// control characters. It returns the cleaned name and whether it is ok.
func CleanName(name string) (string, bool) {
	return cleanText(name, MaxName)
}

// CleanServerName checks a server name as CleanName does a nickname,
// with up to MaxServerName characters (N-18).
func CleanServerName(name string) (string, bool) {
	return cleanText(name, MaxServerName)
}

// cleanText trims name and checks it has 1 to most characters, no
// control characters and no format characters (Cf): those are
// invisible or turn the text around, so "Ann" and "Ann\u200b" would
// look the same (GR-13).
func cleanText(name string, most int) (string, bool) {
	name = strings.TrimSpace(name)
	n := utf8.RuneCountInString(name)
	if n == 0 || n > most || !utf8.ValidString(name) {
		return "", false
	}
	runes := []rune(name)
	for i, r := range runes {
		if unicode.IsControl(r) {
			return "", false
		}
		if unicode.Is(unicode.Cf, r) && !inEmoji(runes, i) {
			return "", false
		}
	}
	return name, true
}

// inEmoji reports whether the format character at runes[i] is part of
// an emoji: a zero-width joiner between two pictographs ("👨‍💻"), or a
// tag character after a pictograph (the flags of England, Scotland,
// Wales). Next to a letter it would only hide, so cleanText refuses it.
func inEmoji(runes []rune, i int) bool {
	if i == 0 || !emojiPart(runes[i-1]) {
		return false
	}
	switch r := runes[i]; {
	case r == '\u200d':
		return i+1 < len(runes) && unicode.Is(unicode.So, runes[i+1])
	case isTag(r):
		return true
	}
	return false
}

// emojiPart: a pictograph, the emoji presentation selector, a skin
// tone or a tag character.
func emojiPart(r rune) bool {
	return unicode.Is(unicode.So, r) || r == '\ufe0f' || (r >= 0x1f3fb && r <= 0x1f3ff) || isTag(r)
}

func isTag(r rune) bool { return r >= 0xe0020 && r <= 0xe007f }

// DropFormat removes the format characters (Cf) that cleanText refuses,
// for a name saved before the rule (GR-13); emoji keep theirs. A drop
// can leave a joiner without its pictograph, so it drops again until
// nothing changes (19.312); each pass is shorter or the last.
func DropFormat(name string) string {
	runes := []rune(name)
	for {
		out := runes[:0:0]
		for i, r := range runes {
			if unicode.Is(unicode.Cf, r) && !inEmoji(runes, i) {
				continue
			}
			out = append(out, r)
		}
		if len(out) == len(runes) {
			return string(out)
		}
		runes = out
	}
}

// MaxDice is the longest dice look ID, in bytes.
const MaxDice = 32

// CleanDice checks a dice look ID from hello: up to MaxDice lowercase
// letters, digits, '_' or '-'. Anything else is "", the default look.
// The server keeps unknown IDs; each client draws them plain (V-19).
func CleanDice(id string) string {
	if len(id) > MaxDice {
		return ""
	}
	for _, r := range id {
		if (r < 'a' || r > 'z') && (r < '0' || r > '9') && r != '_' && r != '-' {
			return ""
		}
	}
	return id
}

// UniqueName makes name differ from the taken ones: "Ann", then "Ann (2)".
// The result stays within MaxName characters: a long name is cut to
// make room for its number (GR-13).
func UniqueName(name string, taken []string) string {
	free := func(s string) bool { return !slices.Contains(taken, s) }
	if free(name) {
		return name
	}
	for i := 2; ; i++ {
		suffix := " (" + strconv.Itoa(i) + ")"
		base := []rune(name)
		if keep := MaxName - len(suffix); len(base) > keep {
			base = base[:max(keep, 0)]
		}
		if s := strings.TrimSpace(string(base)) + suffix; free(s) {
			return s
		}
	}
}
