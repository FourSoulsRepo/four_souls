package server

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/binary"
	"log"
	"net/netip"
	"path/filepath"
	"runtime/debug"
	"slices"
	"strconv"
	"sync"
	"sync/atomic"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/server/store"
	"github.com/FourSoulsRepo/four_souls/internal/tutorial"
	"github.com/FourSoulsRepo/four_souls/internal/version"
	"github.com/FourSoulsRepo/four_souls/internal/world"
	"github.com/FourSoulsRepo/record"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards"
)

// Conn is one client connection. Send queues a message and reports
// false when the client is gone or too slow; Close ends the connection.
// Transports implement it; the server never sees sockets (ADR 006).
type Conn interface {
	Send(msg []byte) bool
	Close()
}

// localConn is a Conn that knows whether its client runs on this
// computer; a Conn without it is not local.
type localConn interface {
	Local() bool
}

// ipConn is a Conn that knows its client's address (clientIP); a Conn
// without it has none, and no per-IP limit holds for it.
type ipConn interface {
	IP() netip.Addr
}

// Client is a connection's handle on the server. The transport passes
// every message it reads to Receive and calls Leave when the connection
// ends. Messages go to the lobby until the client's game starts, then
// to its room.
type Client struct {
	hub   *Hub
	conn  Conn
	room  atomic.Pointer[Room]
	local bool // the client runs on this computer
	// ip is what per-IP limits count the client as (ipKey); the zero
	// Addr has none.
	ip netip.Addr

	// Owned by the hub goroutine.
	hello bool
	name  string
	token string
	sets  []string
	dice  string // the dice look from hello (V-19)
	table *table

	// Owned by the room goroutine.
	seat int

	// resyncAt is the room a resync of this client waits at, or nil: a
	// resync while one waits is dropped, as it would send the same view
	// (EV-71). The room clears it when it answers.
	resyncAt atomic.Pointer[Room]
}

// Receive hands a message from the client to the lobby or its room.
func (c *Client) Receive(msg []byte) {
	if r := c.room.Load(); r != nil {
		resync := isResync(msg)
		if resync && c.resyncAt.Swap(r) == r {
			return // one is waiting already
		}
		r.send(request{client: c, msg: msg})
		if resync && r.isShut() {
			// Nobody answers it now: the mark must not keep an ended
			// room in memory (GR-22). Room.shut clears its clients'
			// marks after done closes; this covers the rest.
			c.resyncAt.CompareAndSwap(r, nil)
		}
		return
	}
	c.hub.send(hubRequest{client: c, msg: msg})
}

// isResync reports whether msg is a resync request. Most messages never
// get past the quick look for the type's name.
func isResync(msg []byte) bool {
	if !bytes.Contains(msg, []byte(`"`+protocol.TypeResync+`"`)) {
		return false
	}
	env, err := protocol.Decode(msg)
	return err == nil && env.Type == protocol.TypeResync
}

// Leave tells the server the connection is gone. The room it reads
// hears it straight away, after the client's own messages; the hub
// hears it too and passes it on to the room it reads then (disconnect).
// That second leave covers a room the client got after this read: a
// game that started, or a hello's attach the hub had not posted yet
// (GR-15). A room drops a client once; the other leave changes nothing.
func (c *Client) Leave() {
	if r := c.room.Load(); r != nil {
		r.send(request{client: c, leave: true})
	}
	c.hub.send(hubRequest{client: c, leave: true})
}

func (c *Client) send(typ string, id int, data any) {
	c.sendMsg(encode(typ, id, data))
}

// sendMsg sends an encoded message. Many clients may get the same
// bytes: a Conn never changes them (GR-35).
func (c *Client) sendMsg(msg []byte) {
	if !c.conn.Send(msg) {
		c.conn.Close() // too slow: it reconnects and resyncs
	}
}

// encode is one of our own messages on the wire.
func encode(typ string, id int, data any) []byte {
	msg, err := protocol.Encode(typ, id, data)
	if err != nil {
		panic(err) // our own types always encode
	}
	return msg
}

// fail sends an error: m is what the player reads (ADR 021); the
// message keeps it in a plain form for logs and tests.
func (c *Client) fail(id int, code string, m engine.Msg) {
	c.send(protocol.TypeError, id, protocol.Error{Code: code, Message: m.String(), Text: &m})
}

// table is a game in the lobby, before it starts.
type table struct {
	loaded *store.Save // the saved game this table continues (N-11)
	n      int         // the game's number on this server
	id     string
	host   string
	sets   []string
	opts   protocol.Options
	seats  []tableSeat
	// emptySince is when the table last had nobody at it (N-20).
	emptySince time.Time
	// password is needed to join; "" means none (N-14). Never sent,
	// logged, recorded or saved; only a restart file keeps it (N-20).
	password string
	// ip is the address that opened the table, for the per-IP table cap
	// (GR-07); born is when it opened here, for the unready limit.
	ip   netip.Addr
	born time.Time
}

type tableSeat struct {
	name   string
	token  string
	client *Client
	ready  bool
	// bot is the level of a bot's seat, "" for a human's or a free one;
	// botN is its number, from 1 (ADR 033, Decision 10.1). A bot seat
	// has no token and no client, and is always ready.
	bot  string
	botN int
}

// taken reports whether a player or a bot sits here (Decision 10.9).
func (s tableSeat) taken() bool { return s.token != "" || s.bot != "" }

// started is a game that left the lobby.
type started struct {
	info protocol.GameInfo
	room *Room
	// record is the file name of the game's record: pruning keeps it
	// while the game is listed (GR-31).
	record string
}

type hubRequest struct {
	client *Client
	msg    []byte
	join   bool
	leave  bool
	run    func(*Hub) // runs in the hub goroutine
}

// Hub is the lobby: it seats players at tables and starts their games
// (6.5). Only its goroutine (Run) touches its state.
type Hub struct {
	in      chan hubRequest
	done    chan struct{}
	ctx     context.Context //nolint:containedctx // the rooms started by Run live in it
	rooms   sync.WaitGroup
	sets    []engine.CardSet
	clients []*Client
	tables  []*table
	games   []started
	seq     int
	// second is one second of the rooms' timers; tests shorten it.
	second time.Duration
	// records is the folder for match records; "" records nothing.
	records string
	// cards is the text of every known card, for records (RP-10).
	cards []record.Card
	// seed, if not 0, makes game n's seed seed+n.
	seed uint64
	// testSeeds lets a create choose its game's seed (ADR 032).
	testSeeds bool
	// tutorials lets a create ask for a tutorial game (ADR 043).
	tutorials bool
	// saves is the folder for saved games (N-11); "" keeps none.
	saves string
	// hostOnly lets only local clients create or load games (N-17).
	hostOnly bool
	// presence relays live aiming and hover (15.35); off drops it.
	presence bool
	// bots are the bot levels a host may seat (ADR 033, Decision 17).
	bots []string
	// botThink is the hard bot's time budget per move (Decision 9.8);
	// tests shorten it.
	botThink time.Duration
	// botPlayouts caps a hard move's playouts in every room (0: none);
	// tests set it (Room.botPlayouts).
	botPlayouts int
	// thinkSlots lets at most thinkLimit hard bots think at once, in
	// every room, and rooms take turns at it (Decision 17.2; GR-08).
	thinkSlots *thinkShare
	// worldFor stands in for world.For in every room when set: a test
	// checks where the bots think (Room.worldFor; 19.282).
	worldFor func(*engine.Game, engine.PlayerID, engine.Known, uint64) (world.Func, error)
	// name is the server's name for the welcome (N-18).
	name string
	// restart is the folder for restart files (N-20); "" keeps nothing.
	restart string
	// lost are the games that ended while their players were away: they
	// hear why when they come back (N-20).
	lost []lostGame
	// emptyLimit ends a game or table nobody is connected to for that
	// long; gameLimit a game that long after it started. 0: never (N-20).
	emptyLimit time.Duration
	gameLimit  time.Duration
	// now and limitTick drive the limits; tests use a fake clock.
	now       func() time.Time
	limitTick time.Duration
	// maxGames caps the tables and games on this server at once; a create
	// or load over it is refused (EV-70). 0: no cap.
	maxGames int
	// fullLogged is set while the cap holds, so a full server logs it once.
	fullLogged bool
	// stackLogged is set once a panic of the hub logged its stack.
	stackLogged bool

	// mail holds the rooms' requests: a room never blocks on the hub
	// (post; GR-16).
	mail mailbox[hubRequest]

	// maxConns caps the open WebSocket connections; one over it is
	// refused before it says hello (GR-04). 0: no cap. conns counts
	// them; connsLogged is set while the cap holds. The HTTP handler
	// reads these, not the hub goroutine.
	maxConns    int
	conns       atomic.Int64
	connsLogged atomic.Bool

	// crashKeep is how often a room with restart files writes its own
	// while its game changes (GR-27); tests shorten it.
	crashKeep time.Duration
	// running holds the ids of the rooms whose goroutine runs, for a
	// shutdown that runs out of time to name them (GR-25). Any goroutine.
	running sync.Map

	// Per-IP limits (35.8). behindProxy reads the client address from
	// X-Forwarded-For (clientIP). maxIPConns caps one address's open
	// connections (ipConns counts them; the HTTP handler reads these);
	// maxIPTables its open lobby tables. 0: no cap.
	behindProxy bool
	maxIPConns  int
	ipConns     ipCount
	maxIPTables int
	// tableLimit closes a lobby table whose game has not started that
	// long after it opened (GR-07). 0: never.
	tableLimit time.Duration
	// guesses are the wrong passwords per address and table (GR-06).
	guesses guesses
	// kickAway is how long a seat must be away before a kick vote
	// opens (GR-11); tests set 0.
	kickAway time.Duration

	// savedGames is the save index (save_index.go; GR-34): a list
	// reads no file. saveDays deletes saves older than that; 0 keeps
	// them (owner answer 5 of step 35).
	savedGames []listedSave
	saveDays   int
	// lobbyGap is the least time between two lobby broadcasts; within
	// it a change waits (lobbyDirty) for lobbyWait, and the last state
	// goes (GR-35). 0: every change goes at once.
	lobbyGap   time.Duration
	lobbyWait  <-chan time.Time
	lobbyDirty bool
	// statusNow is what /status answers, kept by the hub as its tables
	// change; the HTTP handler reads it without asking the hub.
	statusNow atomic.Pointer[protocol.ServerStatus]
}

// NewHub makes a lobby with the card sets the engine knows.
func NewHub() *Hub {
	return &Hub{in: make(chan hubRequest, 64), done: make(chan struct{}), sets: cards.Sets(), second: time.Second, presence: true, bots: protocol.BotLevels(), botThink: hardThink, thinkSlots: newThinkShare(thinkLimit()), now: time.Now, limitTick: time.Minute, crashKeep: crashKeepEvery, kickAway: kickAwayDefault, lobbyGap: lobbyGap}
}

// Connect adds a connection; its first message must be hello.
func (h *Hub) Connect(conn Conn) *Client {
	c := &Client{hub: h, conn: conn, seat: -1}
	if l, ok := conn.(localConn); ok {
		c.local = l.Local()
	}
	if a, ok := conn.(ipConn); ok {
		c.ip = ipKey(a.IP())
	}
	h.send(hubRequest{client: c, join: true})
	return c
}

func (h *Hub) send(req hubRequest) {
	select {
	case h.in <- req:
	case <-h.done:
	}
}

// post queues a request from a room's goroutine. It never blocks, so a
// room never waits on a full hub queue while the hub waits on it
// (GR-16); a room's requests keep their order. After the hub stops it
// drops them.
func (h *Hub) post(req hubRequest) {
	h.mail.put(req)
}

// Run handles the lobby until ctx ends; then it waits for the rooms and
// closes every connection.
func (h *Hub) Run(ctx context.Context) {
	h.ctx = ctx
	defer func() {
		close(h.done)
		h.mail.close()
		h.rooms.Wait()
		for _, c := range h.clients {
			c.conn.Close()
		}
	}()
	// Game ids go on after the highest one on disk, so a new game never
	// takes the id of a save or a restart file of an earlier run (GR-23).
	h.seq = max(h.seq, store.LastGameN(h.saves), store.LastGameN(h.restart))
	if h.restart != "" {
		h.restore()
	}
	h.indexSaves() // after restore: a kept table may continue a save
	h.storeStatus()
	tick := time.NewTicker(h.limitTick)
	defer tick.Stop()
	// Each piece of work runs safely: a panic costs it, not the server
	// (ADR 048, Decision 4; 34.3).
	for {
		select {
		case <-ctx.Done():
			if h.restart != "" {
				h.safely(nil, "the keep", h.keepTables)
			}
			return
		case req := <-h.in:
			h.safely(req.client, "a request", func() { h.handle(req) })
		case <-h.mail.wait():
			for _, req := range h.mail.take() {
				h.safely(nil, "a room's request", func() { h.handle(req) })
			}
		case <-tick.C:
			h.safely(nil, "the table check", h.checkTables)
			h.safely(nil, "the save check", h.pruneSaves)
		case <-h.lobbyWait:
			h.safely(nil, "the lobby list", h.lobbyTick)
		}
		h.storeStatus()
	}
}

func (h *Hub) handle(req hubRequest) {
	if req.run != nil {
		req.run(h)
		return
	}
	c := req.client
	switch {
	case req.join:
		h.clients = append(h.clients, c)
		return
	case req.leave:
		h.disconnect(c)
		return
	}
	env, err := protocol.Decode(req.msg)
	if err != nil {
		c.fail(0, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
		return
	}
	if !c.hello && env.Type != protocol.TypeHello {
		c.fail(env.ID, protocol.ErrNoHello, errNoHello.Msg())
		return
	}
	switch env.Type {
	case protocol.TypeHello:
		h.hello(c, env)
	case protocol.TypeList:
		c.send(protocol.TypeGames, env.ID, h.listOf(c))
	case protocol.TypeCreate:
		h.create(c, env)
	case protocol.TypeJoin:
		h.join(c, env)
	case protocol.TypeReady:
		h.ready(c, env)
	case protocol.TypeLeave:
		h.leaveTable(c)
		h.lobbyChanged()
	case protocol.TypeLoad:
		h.load(c, env)
	case protocol.TypeBot:
		h.bot(c, env)
	case protocol.TypeSwap:
		h.swap(c, env)
	default:
		c.fail(env.ID, protocol.ErrBadMessage, errNotInGame.Msg(engine.Str("type", env.Type)))
	}
}

// hello checks the version and nickname, then takes the client back to
// its seat (token) or into the lobby.
func (h *Hub) hello(c *Client, env protocol.Envelope) {
	var m protocol.Hello
	if err := env.Unpack(&m); err != nil {
		c.fail(env.ID, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
		return
	}
	if code := protocol.CheckVersion(m.Protocol); code != "" {
		c.fail(env.ID, code, errProtocol.Msg(engine.N("app", m.Protocol), engine.N("server", protocol.Version)))
		c.conn.Close()
		return
	}
	name, ok := protocol.CleanName(m.Name)
	if !ok {
		c.fail(env.ID, protocol.ErrBadName, errBadName.Msg(engine.N("n", protocol.MaxName)))
		return
	}
	if len(m.Sets) > protocol.MaxSets { // before any loop over them (GR-03)
		c.fail(env.ID, protocol.ErrBadMessage, errTooManySets.Msg(engine.N("n", protocol.MaxSets)))
		return
	}
	c.hello, c.name, c.sets, c.dice = true, name, knownSets(m.Sets), protocol.CleanDice(m.Dice)
	v := version.Get()
	welcome := protocol.Welcome{Protocol: protocol.Version, App: v.App, Engine: v.Engine, Seat: -1, Create: h.mayCreate(c), Presence: h.presence, Name: h.name, Bots: h.bots}
	if m.Token != "" {
		if t, i := h.tableSeat(m.Token); t != nil {
			welcome.Token, welcome.Seat = m.Token, i
			c.token, c.table = m.Token, t
			if old := t.seats[i].client; old != nil && old != c {
				old.table = nil
				old.conn.Close()
			}
			t.seats[i].client = c
			c.send(protocol.TypeWelcome, env.ID, welcome)
			h.tableChanged(t)
			return
		}
		for _, g := range h.games {
			// A finished game never takes its players back (19.32).
			if g.room.hasToken(m.Token) && !g.room.over.Load() {
				c.token = m.Token
				// The seat tells a restarted app which player it is.
				welcome.Token, welcome.Seat = m.Token, g.room.seatOf(m.Token)
				c.send(protocol.TypeWelcome, env.ID, welcome)
				c.room.Store(g.room)
				if !g.room.post(request{client: c, attach: m.Token, dice: c.dice}) {
					// The room stopped and the hub has not heard yet:
					// the app reconnects and finds the lobby.
					c.room.CompareAndSwap(g.room, nil)
					c.conn.Close()
				}
				return
			}
		}
	}
	c.token = m.Token // a returning player keeps their token, seated or not
	if !validToken(c.token) {
		c.token = newToken()
	}
	welcome.Token = c.token
	c.send(protocol.TypeWelcome, env.ID, welcome)
	c.send(protocol.TypeGames, 0, h.listOf(c))
	h.tellLost(c)
}

// tableSeat is the lobby seat a token holds. A free seat and a bot's
// seat have the empty token, which holds none.
func (h *Hub) tableSeat(token string) (*table, int) {
	if token == "" {
		return nil, -1
	}
	for _, t := range h.tables {
		for i, s := range t.seats {
			if s.token == token {
				return t, i
			}
		}
	}
	return nil, -1
}

// full refuses a new table when the server runs maxGames tables and
// games already (EV-70). A finished game still counts until it closes:
// it holds its memory until then. It reports whether it refused.
func (h *Hub) full(c *Client, env protocol.Envelope) bool {
	n := len(h.tables) + len(h.games)
	if h.maxGames <= 0 || n < h.maxGames {
		h.fullLogged = false
		return false
	}
	if !h.fullLogged {
		h.fullLogged = true
		log.Printf("server: %d tables and games, the max_games cap: new ones are refused", n)
	}
	c.fail(env.ID, protocol.ErrServerFull, errServerFull.Msg(engine.N("n", h.maxGames)))
	return true
}

// ipFull refuses a new table when c's address has maxIPTables lobby
// tables open already (GR-07). It reports whether it refused.
func (h *Hub) ipFull(c *Client, env protocol.Envelope) bool {
	if h.maxIPTables <= 0 || !c.ip.IsValid() {
		return false
	}
	n := 0
	for _, t := range h.tables {
		if t.ip == c.ip {
			n++
		}
	}
	if n < h.maxIPTables {
		return false
	}
	c.fail(env.ID, protocol.ErrServerFull, errIPTables.Msg(engine.N("n", h.maxIPTables)))
	return true
}

// mayCreate reports whether c may open a game here (N-17).
func (h *Hub) mayCreate(c *Client) bool { return !h.hostOnly || c.local }

// create opens a table and seats its creator.
func (h *Hub) create(c *Client, env protocol.Envelope) {
	var m protocol.Create
	if err := env.Unpack(&m); err != nil {
		c.fail(env.ID, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
		return
	}
	if !h.mayCreate(c) {
		c.fail(env.ID, protocol.ErrNotHost, errNotHost.Msg())
		return
	}
	if c.table != nil {
		c.fail(env.ID, protocol.ErrAtTable, errAtTable.Msg())
		return
	}
	if h.full(c, env) {
		return
	}
	if m.Options != nil && m.Options.Tutorial != "" {
		h.createTutorial(c, env, m.Options.Tutorial)
		return
	}
	if m.Seats < 2 || m.Seats > 4 {
		c.fail(env.ID, protocol.ErrBadSetup, errSeats.Msg())
		return
	}
	if len(m.Sets) > protocol.MaxSets { // before any loop over them (GR-03)
		c.fail(env.ID, protocol.ErrBadSetup, errTooManySets.Msg(engine.N("n", protocol.MaxSets)))
		return
	}
	m.Sets = withBaseGame(m.Sets)
	for _, code := range m.Sets {
		if _, ok := cards.Find(code); !ok {
			c.fail(env.ID, protocol.ErrBadSetup, errNoSet.Msg(engine.Str("set", code)))
			return
		}
	}
	if missing := lacks(c.sets, m.Sets); missing != "" {
		c.fail(env.ID, protocol.ErrMissingSets, errMissingSets.Msg(engine.Str("sets", missing)))
		return
	}
	var opts protocol.Options // the simple setup (GS-10)
	if m.Options != nil {
		opts = *m.Options
	}
	if opts.Seed != 0 && !h.testSeeds {
		c.fail(env.ID, protocol.ErrBadSetup, errTestSeed.Msg())
		return
	}
	if msg := checkChallenge(&opts, m.Seats); !msg.IsZero() {
		c.fail(env.ID, protocol.ErrBadSetup, msg)
		return
	}
	if msg := checkTeams(opts, m.Seats); !msg.IsZero() {
		c.fail(env.ID, protocol.ErrBadSetup, msg)
		return
	}
	if err := checkOptions(&opts, m.Sets, m.Seats); err != nil {
		c.fail(env.ID, protocol.ErrBadSetup, errBadMessage.Msg(engine.Str("error", err.Error())))
		return
	}
	if len(m.Password) > protocol.MaxPassword {
		c.fail(env.ID, protocol.ErrBadSetup, errPasswordLong.Msg(engine.N("n", protocol.MaxPassword)))
		return
	}
	if h.ipFull(c, env) {
		return
	}
	h.seq++
	t := &table{
		n: h.seq, id: "g" + strconv.Itoa(h.seq), host: c.name, sets: m.Sets, opts: opts,
		seats: make([]tableSeat, m.Seats), password: m.Password, ip: c.ip, born: h.now(),
	}
	h.tables = append(h.tables, t)
	h.sit(c, t, 0)
}

// createTutorial starts tutorial id for c at once, with no lobby (ADR
// 043, Decision 1): c in seat 0, a scripted bot in every other seat.
// The tutorial sets the sets and the options; nothing else of the
// create counts. Only a server with Config.Tutorials takes it.
func (h *Hub) createTutorial(c *Client, env protocol.Envelope, id string) {
	if !h.tutorials {
		c.fail(env.ID, protocol.ErrBadSetup, errTutorialsOff.Msg())
		return
	}
	tut, ok := tutorial.Find(id)
	if !ok {
		c.fail(env.ID, protocol.ErrBadSetup, errNoTutorial.Msg(engine.Str("tutorial", id)))
		return
	}
	if missing := lacks(c.sets, tut.Sets); missing != "" {
		c.fail(env.ID, protocol.ErrMissingSets, errMissingSets.Msg(engine.Str("sets", missing)))
		return
	}
	// No bonus souls, rooms, giving ¢, rollback or response timer
	// (Decision 2.3 – 2.4); the decks are whole.
	opts := protocol.Options{Tutorial: id, Picking: protocol.PickRandom, NoBonusSouls: true, NoGiveCents: true, NoDeckRatios: true}
	h.seq++
	t := &table{
		n: h.seq, id: "g" + strconv.Itoa(h.seq), host: c.name, sets: slices.Clone(tut.Sets), opts: opts,
		seats: make([]tableSeat, tut.Seats()),
	}
	t.seats[0] = tableSeat{name: c.name, token: c.token, client: c, ready: true}
	for i := 1; i < len(t.seats); i++ {
		n := freeBotN(t)
		t.seats[i] = tableSeat{name: botName(n), bot: protocol.BotScript, botN: n, ready: true}
	}
	c.table = t
	h.start(t)
}

// join seats a client at a free seat of a table.
func (h *Hub) join(c *Client, env protocol.Envelope) {
	var m protocol.Join
	if err := env.Unpack(&m); err != nil {
		c.fail(env.ID, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
		return
	}
	if c.table != nil {
		c.fail(env.ID, protocol.ErrAtTable, errAtTable.Msg())
		return
	}
	i := slices.IndexFunc(h.tables, func(t *table) bool { return t.id == m.Game })
	if i < 0 {
		if slices.ContainsFunc(h.games, func(g started) bool { return g.info.ID == m.Game }) {
			c.fail(env.ID, protocol.ErrStarted, errStarted.Msg())
		} else {
			c.fail(env.ID, protocol.ErrNoGame, errNoGame.Msg(engine.Str("game", m.Game)))
		}
		return
	}
	t := h.tables[i]
	if t.loaded != nil {
		h.joinLoaded(c, env, t.loaded.Game)
		return
	}
	if missing := lacks(c.sets, t.sets); missing != "" {
		c.fail(env.ID, protocol.ErrMissingSets, errMissingSets.Msg(engine.Str("sets", missing)))
		return
	}
	if t.password != "" && !h.passwordOK(c, env, t, m.Password) {
		return
	}
	free := slices.IndexFunc(t.seats, func(s tableSeat) bool { return !s.taken() })
	if free < 0 {
		c.fail(env.ID, protocol.ErrRoomFull, errRoomFull.Msg())
		return
	}
	h.sit(c, t, free)
}

// passwordOK checks a join's password for table t, with the backoff
// for repeated wrong ones (GR-06): a try that comes too soon is refused
// unchecked. It tells c why when it reports false.
func (h *Hub) passwordOK(c *Client, env protocol.Envelope, t *table, password string) bool {
	now := h.now()
	if d := h.guesses.wait(c.ip, t.id, now); d > 0 {
		c.fail(env.ID, protocol.ErrPassword, errPasswordWait.Msg(engine.N("s", seconds(d))))
		return false
	}
	if subtle.ConstantTimeCompare([]byte(password), []byte(t.password)) == 1 {
		return true
	}
	reason := errPasswordWrong
	if password == "" {
		reason = errPasswordNeeded // no guess: the app asks for it
	} else {
		h.guesses.fail(c.ip, t.id, now)
	}
	c.fail(env.ID, protocol.ErrPassword, reason.Msg())
	return false
}

func (h *Hub) sit(c *Client, t *table, i int) {
	var taken []string
	for _, s := range t.seats {
		if s.name != "" {
			taken = append(taken, s.name)
		}
	}
	t.seats[i] = tableSeat{name: protocol.UniqueName(c.name, taken), token: c.token, client: c}
	c.table = t
	h.tableChanged(t)
	h.lobbyChanged()
}

// ready marks a seat ready; a full table of ready players starts.
func (h *Hub) ready(c *Client, env protocol.Envelope) {
	var m protocol.Ready
	if err := env.Unpack(&m); err != nil {
		c.fail(env.ID, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
		return
	}
	t := c.table
	if t == nil {
		c.fail(env.ID, protocol.ErrNotSeated, errSitFirst.Msg())
		return
	}
	for i := range t.seats {
		if t.seats[i].client == c {
			t.seats[i].ready = m.Ready
		}
	}
	h.startIfReady(t)
}

// startIfReady starts a table whose every seat is taken and whose every
// human is ready (ADR 033, Decision 10.7); else it sends the table.
func (h *Hub) startIfReady(t *table) {
	for _, s := range t.seats {
		if s.bot == "" && (s.client == nil || !s.ready) {
			h.tableChanged(t)
			return
		}
	}
	h.start(t)
}

// bot seats, changes or takes away a bot (ADR 033, Decision 10.4):
// only the host, only at a free seat or a bot's seat, only a level this
// server allows.
func (h *Hub) bot(c *Client, env protocol.Envelope) {
	var m protocol.Bot
	if err := env.Unpack(&m); err != nil {
		c.fail(env.ID, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
		return
	}
	t := c.table
	if t != nil && t.loaded == nil {
		from := slices.IndexFunc(t.seats, func(s tableSeat) bool { return s.token != "" })
		if t.promoteHost() {
			h.tableChanged(t) // the host left before this table had bots
			if m.Seat == 0 {
				// The sender saw seat 0 free and offered a bot there; it
				// is now the sender's own, so the bot takes the seat the
				// sender left (Decision 10.12.4 – 5; 19.206).
				m.Seat = from
			}
		}
	}
	switch {
	case t == nil:
		c.fail(env.ID, protocol.ErrNotSeated, errSitFirst.Msg())
		return
	case t.seats[0].client != c:
		c.fail(env.ID, protocol.ErrNotHost, errHostBots.Msg())
		return
	case t.loaded != nil:
		// A saved game's seats wait for its players (N-11).
		c.fail(env.ID, protocol.ErrBadSetup, errBotSaved.Msg())
		return
	case m.Seat < 1 || m.Seat >= len(t.seats) || t.seats[m.Seat].token != "":
		c.fail(env.ID, protocol.ErrBadSetup, errBotSeat.Msg())
		return
	}
	s := &t.seats[m.Seat]
	switch {
	case m.Level == "" && s.bot == "":
		return // no bot to take away
	case m.Level == "":
		*s = tableSeat{}
	case len(h.bots) == 0:
		c.fail(env.ID, protocol.ErrBadSetup, errBotsOff.Msg())
		return
	case !slices.Contains(h.bots, m.Level):
		c.fail(env.ID, protocol.ErrBadSetup, errBotLevel.Msg())
		return
	case s.bot != "":
		s.bot = m.Level // a new level; the bot keeps its number and name
	default:
		n := freeBotN(t)
		*s = tableSeat{name: botName(n), bot: m.Level, botN: n, ready: true}
	}
	h.lobbyChanged()
	h.startIfReady(t)
}

// swap swaps two lobby seats of a team table (ADR 040, item 2): only
// the host, only two of seats 1 to 3, not at a saved game's table. A
// started game's room refuses the message itself.
func (h *Hub) swap(c *Client, env protocol.Envelope) {
	var m protocol.Swap
	if err := env.Unpack(&m); err != nil {
		c.fail(env.ID, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
		return
	}
	t := c.table
	seat := func(i int) bool { return i >= 1 && i < len(t.seats) }
	switch {
	case t == nil:
		c.fail(env.ID, protocol.ErrNotSeated, errSitFirst.Msg())
		return
	case t.seats[0].client != c:
		c.fail(env.ID, protocol.ErrNotHost, errHostSwaps.Msg())
		return
	case t.loaded != nil:
		// A saved game keeps its seats and teams (ADR 040, item 2.5).
		c.fail(env.ID, protocol.ErrBadSetup, errSwapSaved.Msg())
		return
	case t.opts.Teams == "":
		c.fail(env.ID, protocol.ErrBadSetup, errSwapTeams.Msg())
		return
	case !seat(m.A) || !seat(m.B) || m.A == m.B:
		c.fail(env.ID, protocol.ErrBadSetup, errSwapSeat.Msg())
		return
	}
	t.seats[m.A], t.seats[m.B] = t.seats[m.B], t.seats[m.A]
	h.tableChanged(t)
}

// botName is a bot seat's name in records and logs; the app shows a
// translated one (ADR 033, Decision 10.2).
func botName(n int) string { return "Bot " + strconv.Itoa(n) }

// freeBotN is the smallest bot number no seat of t uses, by number or
// by name: a player may be called "Bot 1".
func freeBotN(t *table) int {
	for n := 1; ; n++ {
		if !slices.ContainsFunc(t.seats, func(s tableSeat) bool { return s.botN == n || s.name == botName(n) }) {
			return n
		}
	}
}

// promoteHost moves the next human into seat 0, the host's, when it has
// none: the host left (ADR 033, Decision 10.12). Bots keep their seats.
// It reports whether it moved anyone.
func (t *table) promoteHost() bool {
	if t.seats[0].token != "" {
		return false
	}
	i := slices.IndexFunc(t.seats, func(s tableSeat) bool { return s.token != "" })
	if i < 0 {
		return false
	}
	t.seats[0], t.seats[i] = t.seats[i], tableSeat{}
	t.host = t.seats[0].name
	return true
}

// hasBots reports whether a bot sits at t.
func (t *table) hasBots() bool {
	return slices.ContainsFunc(t.seats, func(s tableSeat) bool { return s.bot != "" })
}

// start turns a table into a running game.
func (h *Hub) start(t *table) {
	gameSeed := seed()
	if h.seed != 0 {
		gameSeed = h.seed + uint64(t.n) //nolint:gosec // n is positive
	}
	if t.opts.Seed != 0 {
		gameSeed = t.opts.Seed // a test server's chosen deal (ADR 032)
	}
	seats := t.gameSeats(gameSeed)
	setup := engineSetup(gameSeed, len(t.seats), t.sets, t.opts)
	room, err := NewRoom(setup, t.opts, seats)
	if err != nil {
		for _, s := range t.seats {
			if s.client != nil { // a bot's seat has none
				s.client.fail(0, protocol.ErrBadSetup, errBadMessage.Msg(engine.Str("error", err.Error())))
			}
		}
		return
	}
	now := h.now()
	h.setUpRoom(room, t.n, t.id, t.host, t.sets)
	room.loaded, room.path, room.born = t.loaded, recordPath(h.records, t.id, seats, now), now
	if t.opts.Tutorial != "" {
		room.recDir, room.path, room.saves = "", "", "" // no record, no save (ADR 043, Decision 2.4)
	}
	h.tables = slices.DeleteFunc(h.tables, func(x *table) bool { return x == t })
	for _, s := range t.seats {
		if s.client != nil { // a bot's seat has none
			s.client.table = nil
			s.client.room.Store(room)
		}
	}
	h.run(room, gameInfo(t.id, t.host, len(t.seats), len(t.seats), t.sets, t.opts))
}

// gameSeats are the table's seats in game seat order: Random seats
// shuffles them first, then a team table takes its team order (ADR
// 040, item 3). A saved game's seats are its game seats already: its
// options keep Random seats on, but nothing reorders them (19.253).
func (t *table) gameSeats(seed uint64) []roomSeat {
	seats := make([]roomSeat, len(t.seats))
	for i, s := range t.seats {
		seats[i] = roomSeat{name: s.name, token: s.token, client: s.client, bot: s.bot, botN: s.botN}
		if s.client != nil {
			seats[i].dice = s.client.dice
		}
	}
	if t.loaded != nil {
		return seats
	}
	if t.opts.RandomSeats {
		shuffleSeats(seats, seed)
	}
	teamOrder(seats, t.opts.Teams)
	return seats
}

// setUpRoom gives a new room the server's settings.
func (h *Hub) setUpRoom(room *Room, n int, id, host string, sets []string) {
	room.second, room.hub, room.saves, room.botThink, room.thinkSlots = h.second, h, h.saves, h.botThink, h.thinkSlots
	room.botPlayouts, room.worldFor = h.botPlayouts, h.worldFor
	room.presenceOn = h.presence
	room.kickAway = h.kickAway
	room.recDir = h.records
	room.recInfo = recordInfo{game: id, server: h.name, sets: sets, cards: h.cards}
	room.n, room.host = n, host
	room.emptyLimit, room.gameLimit, room.now, room.limitTick = h.emptyLimit, h.gameLimit, h.now, h.limitTick
	if h.restart != "" {
		room.crashKeepEvery = h.crashKeep // a crash keeps the games too (GR-27)
	}
}

// run lists a room's game and runs the room.
func (h *Hub) run(room *Room, info protocol.GameInfo) {
	h.storeStatus()  // before the room's first update: its table is gone
	rec := room.path // read before the room runs: a loaded game takes its save's
	if room.loaded != nil {
		rec = room.loaded.Record
	}
	h.games = append(h.games, started{info: info, room: room, record: filepath.Base(rec)})
	h.rooms.Add(1)
	h.running.Store(room, info.ID)
	go func() {
		defer h.rooms.Done()
		defer h.running.Delete(room)
		// The room recovers its own panics (Room.safely); this is the
		// last guard, so a bug there still costs one room, not the
		// server (ADR 048, Decision 4).
		defer func() {
			if v := recover(); v != nil {
				log.Printf("server: game %s: the room stopped on a panic: %v\n%s", info.ID, v, debug.Stack())
				room.died() // off the list; its players back to the lobby (GR-17)
			}
		}()
		room.Run(h.ctx)
	}()
	h.lobbyChanged()
}

// leaveTable frees the client's seat; an empty table closes.
func (h *Hub) leaveTable(c *Client) {
	t := c.table
	if t == nil {
		return
	}
	c.table = nil
	for i := range t.seats {
		if t.seats[i].client == c {
			if t.loaded != nil {
				// A saved game's seat waits for its player (N-11).
				t.seats[i].client, t.seats[i].ready = nil, false
			} else {
				t.seats[i] = tableSeat{}
			}
		}
	}
	// Bots have no token: a table of bots alone closes (Decision 10.8).
	someone := func(s tableSeat) bool { return s.token != "" && (t.loaded == nil || s.client != nil) }
	if slices.IndexFunc(t.seats, someone) < 0 {
		h.tables = slices.DeleteFunc(h.tables, func(x *table) bool { return x == t })
		return
	}
	// A table with bots needs its host in seat 0 to start; one without
	// keeps seat 0 for the next player, as before bots (Decision 10.12).
	if t.loaded == nil && t.hasBots() {
		t.promoteHost()
	}
	h.tableChanged(t)
}

// disconnect forgets a connection. In the lobby its seat is freed; in
// a game the room hears it (GR-15). The leave goes after any attach the
// hub posted for c, as both go through the room's mailbox in the hub's
// order; so a leave never overtakes the attach of the same client.
func (h *Hub) disconnect(c *Client) {
	if r := c.room.Load(); r != nil {
		r.post(request{client: c, leave: true})
	}
	h.leaveTable(c)
	h.clients = slices.DeleteFunc(h.clients, func(x *Client) bool { return x == c })
	h.lobbyChanged()
}

// tableChanged sends the table to everyone sitting at it.
func (h *Hub) tableChanged(t *table) {
	h.storeStatus() // a player who reads the table may ask /status next
	seats := make([]protocol.Seat, len(t.seats))
	for i, s := range t.seats {
		seats[i] = protocol.Seat{Seat: i, Name: s.name, Connected: s.client != nil, Ready: s.ready, Bot: s.bot, BotN: s.botN}
		if s.client != nil {
			seats[i].Dice = s.client.dice
		}
	}
	for i, s := range t.seats {
		if s.client != nil {
			msg := protocol.Table{Game: t.id, You: i, Seats: seats, Sets: t.sets, Options: &t.opts}
			if t.loaded != nil {
				msg.Loaded = t.loaded.Game
			}
			s.client.send(protocol.TypeTable, 0, msg)
		}
	}
}

// lobbyGap is Hub.lobbyGap by default: a lobby of 300 clients hears at
// most 4 lists a second, however fast tables change (GR-35).
const lobbyGap = 250 * time.Millisecond

// lobbyChanged sends the game list to everyone in the lobby: at once,
// unless a list went less than lobbyGap ago; then it goes when the gap
// ends (lobbyTick), with the state of then. So a burst of changes costs
// two lists at most.
func (h *Hub) lobbyChanged() {
	h.storeStatus()
	if h.lobbyWait != nil {
		h.lobbyDirty = true
		return
	}
	h.sendLobby()
	if h.lobbyGap > 0 {
		h.lobbyWait = time.After(h.lobbyGap)
	}
}

// lobbyTick ends the gap after a lobby list; the changes in it go now.
func (h *Hub) lobbyTick() {
	h.lobbyWait = nil
	if h.lobbyDirty {
		h.lobbyDirty = false
		h.lobbyChanged()
	}
}

// sendLobby sends the game list to everyone in the lobby. Each distinct
// list is encoded once (GR-35): one for all on the app's host; on a
// dedicated server one for every client without a saved game, and one
// per token of a saved game's player.
func (h *Hub) sendLobby() {
	all, owners := h.listAll()
	var saving map[string]bool // tokens that see saved rows of their own
	if !h.nameClaims() {
		saving = map[string]bool{}
		for _, tokens := range owners {
			for _, t := range tokens {
				saving[t] = true
			}
		}
	}
	views := map[string][]byte{}
	for _, c := range h.clients {
		if !c.hello || c.table != nil || c.room.Load() != nil {
			continue
		}
		key := ""
		if saving[c.token] {
			key = c.token
		}
		msg, ok := views[key]
		if !ok {
			msg = encode(protocol.TypeGames, 0, h.listFor(c, all, owners))
			views[key] = msg
		}
		c.sendMsg(msg)
	}
}

// list is the whole game list, as LAN discovery on the app's host
// answers it.
func (h *Hub) list() protocol.Games {
	all, _ := h.listAll()
	return all
}

// listOf is the game list c may see.
func (h *Hub) listOf(c *Client) protocol.Games {
	all, owners := h.listAll()
	return h.listFor(c, all, owners)
}

// listAll is the whole game list: every table, game and save. owners
// are the seat tokens of each saved game by id, a save on disk or its
// loaded table; a bot's seat has none.
func (h *Hub) listAll() (protocol.Games, map[string][]string) {
	out := protocol.Games{Games: []protocol.GameInfo{}}
	owners := map[string][]string{}
	for _, t := range h.tables {
		taken := 0
		for _, s := range t.seats {
			if s.taken() {
				taken++
			}
			if t.loaded != nil && s.token != "" {
				owners[t.id] = append(owners[t.id], s.token)
			}
		}
		info := gameInfo(t.id, t.host, len(t.seats), taken, t.sets, t.opts)
		info.Started, info.Locked = false, t.password != ""
		out.Games = append(out.Games, info)
	}
	for _, g := range h.games {
		if !g.room.over.Load() { // a finished game is not joinable (19.166)
			out.Games = append(out.Games, g.info)
		}
	}
	for _, s := range h.savedGames {
		out.Saves = append(out.Saves, s.info)
		owners[s.info.ID] = append(owners[s.info.ID], s.tokens...)
	}
	return out, owners
}

// listFor is the part of the whole list c may see. On a dedicated
// server a saved game is its players' only (GR-02): c sees a save, or
// its loaded table, only with a seat token of it. The app's host shows
// every row; its friends come back by nickname (N-11).
func (h *Hub) listFor(c *Client, all protocol.Games, owners map[string][]string) protocol.Games {
	if h.nameClaims() {
		return all
	}
	mine := func(id string) bool {
		tokens, saved := owners[id]
		return !saved || slices.Contains(tokens, c.token)
	}
	out := protocol.Games{Games: []protocol.GameInfo{}}
	for _, g := range all.Games {
		if mine(g.ID) {
			out.Games = append(out.Games, g)
		}
	}
	for _, s := range all.Saves {
		if mine(s.ID) {
			out.Saves = append(out.Saves, s)
		}
	}
	return out
}

// nameClaims reports whether a saved game's seat may be claimed by
// nickname when the token is lost (N-11): only on the app's host, where
// only the host itself opens a save (HostOnly). A dedicated server lets
// anyone open one, so there a seat answers to its token only (GR-02).
func (h *Hub) nameClaims() bool { return h.hostOnly }

// gameInfo is a started game's row in the game list; it names its
// rollback mode, its challenge and its teams (ADR 020, 028, 040).
func gameInfo(id, host string, seats, taken int, sets []string, o protocol.Options) protocol.GameInfo {
	return protocol.GameInfo{
		ID: id, Host: host, Seats: seats, Taken: taken, Sets: sets, Started: true,
		Rollback: o.Rollback, Challenge: o.Challenge, Difficulty: o.Difficulty, Teams: o.Teams,
	}
}

// lacks returns a set of need that have does not list, or "".
func lacks(have, need []string) string {
	for _, s := range need {
		if !slices.Contains(have, s) {
			return s
		}
	}
	return ""
}

// seed is a new game's seed, from crypto/rand: it decides every hidden
// card and roll, so no player may guess it (GR-01). The clock was
// guessable to the millisecond. The engine itself never reads the clock.
func seed() uint64 {
	var b [8]byte
	if _, err := rand.Read(b[:]); err != nil {
		panic(err) // crypto/rand does not fail on supported systems
	}
	return binary.LittleEndian.Uint64(b[:])
}

// setsOf looks up card sets by code; the codes were checked already.
func setsOf(codes []string) []engine.CardSet {
	var out []engine.CardSet
	for _, code := range codes {
		if set, ok := cards.Find(code); ok {
			out = append(out, set)
		}
	}
	return out
}

// knownSets keeps the codes of sets this server knows. Only those can be
// in a game here, and a connection keeps no strings it never uses
// (GR-04).
func knownSets(codes []string) []string {
	var out []string
	for _, code := range codes {
		if set, ok := cards.Find(code); ok && !slices.Contains(out, set.Code) {
			out = append(out, set.Code)
		}
	}
	return out
}

// baseGame is the set every game uses: expansions need it (CD-02, ADR 010).
const baseGame = "b2"

// withBaseGame returns sets with the Base Game first, added if missing,
// without repeats.
func withBaseGame(sets []string) []string {
	out := []string{baseGame}
	for _, s := range sets {
		if !slices.Contains(out, s) {
			out = append(out, s)
		}
	}
	return out
}
