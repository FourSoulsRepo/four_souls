package server

// The random hub and room sequence test (GR-75): four clients send
// random messages, reconnect, take each other's seats, vote, roll back,
// save, load and live through hub restarts. It runs only in
// `mise run sims` (owner answer 18 of step 35): FOUR_SOULS_SEQUENCES=1.

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"os"
	"path/filepath"
	"runtime"
	"slices"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/server/store"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// seqClients is how many clients a sequence drives.
const seqClients = 4

// seqStats counts what the sequences reached, so a run shows it drove
// the flows it is for.
var seqStats struct {
	updates, setups, tables, saved, loaded, rollbacks, votes, voteEnds, restarts, resumed, takeovers, errors atomic.Int64
}

// seqClient is one client of a sequence; the fields under seqWorld.mu.
type seqClient struct {
	idx  int
	conn *memConn
	c    *Client
	id   int
	stop chan struct{}
	gone bool // its connection closed: it reconnects before its next move

	token    string
	allowed  []engine.Intent
	offers   []engine.CardRef
	step     int
	last     *protocol.RollbackStep // the Soft target the last update named
	you      int                    // the seat the last update or setup named
	youKnown bool
	restarts int // the hub restarts it was connected across
}

// seqWorld is one sequence: its hub, folders and clients.
type seqWorld struct {
	t   *testing.T
	dir string

	h       *Hub
	cancel  context.CancelFunc
	stopped chan struct{}

	mu     sync.Mutex
	cls    [seqClients]*seqClient
	games  []string
	saves  []string
	pool   []engine.CardRef
	intern []string
	wg     sync.WaitGroup
	trace  bool // SEQ_TRACE: log every message both ways
}

// startHub runs a hub on the world's folders: records, saves and
// restart files, so a restart keeps its tables and games (N-20).
func (w *seqWorld) startHub() {
	h := NewHub()
	h.rc.kickAway = 0
	h.rc.second = time.Millisecond
	h.rc.botThink, h.rc.botPlayouts = 10*time.Second, 2
	h.rc.records = filepath.Join(w.dir, "records")
	h.rc.saves = filepath.Join(w.dir, "saves")
	h.restart = filepath.Join(w.dir, "saves", store.RestartFolder)
	h.lobbyGap = 0
	ctx, cancel := context.WithCancel(context.Background())
	stopped := make(chan struct{})
	go func() { h.Run(ctx); close(stopped) }()
	w.h, w.cancel, w.stopped = h, cancel, stopped
}

// stopHub stops the hub as a server stop does: every room keeps its
// game first (ADR 019).
func (w *seqWorld) stopHub() {
	w.cancel()
	select {
	case <-w.stopped:
	case <-time.After(20 * time.Second):
		w.t.Fatalf("hub did not stop; still running: %s", w.h.stillRunning())
	}
	for _, fc := range w.cls {
		if fc != nil {
			close(fc.stop)
		}
	}
	w.wg.Wait()
}

// connect connects client i with token, as an app (re)connects.
func (w *seqWorld) connect(i int, token string) {
	fc := &seqClient{idx: i, conn: newMemConn(), stop: make(chan struct{})}
	w.mu.Lock()
	if old := w.cls[i]; old != nil {
		fc.token, fc.restarts = old.token, old.restarts
	}
	w.cls[i] = fc
	w.mu.Unlock()
	fc.c = w.h.Connect(fc.conn)
	w.wg.Add(1)
	go w.drain(fc)
	w.say(fc, protocol.TypeHello, protocol.Hello{Protocol: protocol.Version, Name: fmt.Sprintf("P%d", i), Role: protocol.RolePlayer, Sets: []string{"b2"}, Token: token})
}

func (w *seqWorld) say(fc *seqClient, typ string, data any) {
	fc.id++
	msg, err := protocol.Encode(typ, fc.id, data)
	if err != nil {
		panic(err)
	}
	if w.trace {
		w.t.Logf("P%d -> %s", fc.idx, msg)
	}
	fc.c.Receive(msg)
}

// drain reads what the server sends fc. A closed connection leaves, as
// a WebSocket's read loop does when the hub closes it.
func (w *seqWorld) drain(fc *seqClient) {
	defer w.wg.Done()
	for {
		select {
		case <-fc.stop:
			return
		case <-fc.conn.closed:
			fc.c.Leave()
			w.mu.Lock()
			fc.gone = true
			w.mu.Unlock()
			<-fc.stop
			return
		case msg := <-fc.conn.out:
			w.read(fc, msg)
		}
	}
}

func (w *seqWorld) read(fc *seqClient, msg []byte) {
	e, err := protocol.Decode(msg)
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.trace {
		w.t.Logf("P%d <- %.300s", fc.idx, msg)
	}
	if err != nil {
		w.intern = append(w.intern, "undecodable server message: "+string(msg))
		return
	}
	switch e.Type {
	case protocol.TypeError:
		seqStats.errors.Add(1)
		var er protocol.Error
		_ = e.Unpack(&er) //nolint:errcheck // a bad one has no code
		if er.Code == protocol.ErrInternal {
			w.intern = append(w.intern, "internal error to client")
		}
	case protocol.TypeWelcome:
		var m protocol.Welcome
		_ = e.Unpack(&m) //nolint:errcheck // checked by the hub tests
		fc.token, fc.youKnown = m.Token, false
	case protocol.TypeTable:
		seqStats.tables.Add(1)
		var m protocol.Table
		_ = e.Unpack(&m) //nolint:errcheck // checked by the hub tests
		w.games = append(w.games, m.Game)
		if m.Loaded != "" {
			seqStats.loaded.Add(1)
		}
		fc.youKnown, fc.allowed, fc.last = false, nil, nil
	case protocol.TypeGames:
		var m protocol.Games
		_ = e.Unpack(&m) //nolint:errcheck // checked by the hub tests
		for _, g := range m.Games {
			w.games = append(w.games, g.ID)
		}
		for _, s := range m.Saves {
			w.saves = append(w.saves, s.ID)
		}
	case protocol.TypeSaved:
		seqStats.saved.Add(1)
		var m protocol.Saved
		_ = e.Unpack(&m) //nolint:errcheck // checked by the hub tests
		w.saves = append(w.saves, m.Save)
	case protocol.TypeUpdate:
		seqStats.updates.Add(1)
		var u protocol.Update
		if json.Unmarshal(e.Data, &u) != nil {
			w.intern = append(w.intern, "an update encoding/json cannot read")
			return
		}
		if u.Rollback != nil {
			seqStats.rollbacks.Add(1)
		}
		if u.RollbackVote != nil {
			seqStats.votes.Add(1)
		}
		if u.RollbackEnd != nil {
			seqStats.voteEnds.Add(1)
		}
		if fc.restarts > 0 {
			seqStats.resumed.Add(1)
			fc.restarts = 0
		}
		fc.allowed, fc.step, fc.last, fc.you, fc.youKnown = u.Allowed, u.Step, u.RollbackLast, u.You, true
	case protocol.TypeSetup:
		seqStats.setups.Add(1)
		var s protocol.Setup
		if json.Unmarshal(e.Data, &s) != nil {
			w.intern = append(w.intern, "a setup encoding/json cannot read")
			return
		}
		fc.offers, w.pool, fc.you, fc.youKnown = s.Offers, s.Pool, s.You, true
	}
}

// restartHub stops the hub and starts a new one on the same folders;
// every client reconnects with its own token (N-20).
func (w *seqWorld) restartHub() {
	seqStats.restarts.Add(1)
	if w.trace {
		w.t.Log("hub restart")
	}
	w.stopHub()
	w.startHub()
	for i := range seqClients {
		w.mu.Lock()
		tok := w.cls[i].token
		w.cls[i].restarts++
		w.mu.Unlock()
		w.connect(i, tok)
	}
	w.checkSeats()
}

// seatProblems compares where every connected client sits with where
// its table or room says it sits: each seat's client is connected, sits
// only there and knows its seat; no client sits nowhere it thinks it
// does, and none is in a room and at a table at once (GR-15, GR-17).
func (w *seqWorld) seatProblems() []string {
	type hubView struct {
		clients []*Client
		rooms   []*Room
		probs   []string
	}
	ch := make(chan hubView, 1)
	w.h.send(hubRequest{run: func(h *Hub) {
		v := hubView{clients: slices.Clone(h.clients)}
		where := map[*Client]string{}
		for _, t := range h.tables {
			for i, s := range t.seats {
				if s.client == nil {
					continue
				}
				at := fmt.Sprintf("table %s seat %d", t.id, i)
				switch {
				case !slices.Contains(h.clients, s.client):
					v.probs = append(v.probs, at+": a ghost, its client is gone")
				case s.client.table != t:
					v.probs = append(v.probs, at+": its client thinks it sits elsewhere")
				case s.bot != "":
					v.probs = append(v.probs, at+": a bot's seat with a client")
				case s.client.room.Load() != nil:
					r := s.client.room.Load()
					v.probs = append(v.probs, fmt.Sprintf("%s: its client %q is in game %s too (ended %v)", at, s.client.name, r.recInfo.game, r.isShut()))
				}
				if prev, ok := where[s.client]; ok {
					v.probs = append(v.probs, at+": its client sits at "+prev+" too")
				}
				where[s.client] = at
			}
		}
		for _, c := range h.clients {
			if c.table != nil && where[c] == "" {
				v.probs = append(v.probs, fmt.Sprintf("client %q thinks it sits at table %s, which has no seat for it", c.name, c.table.id))
			}
		}
		for _, g := range h.games {
			v.rooms = append(v.rooms, g.room)
		}
		ch <- v
	}})
	var v hubView
	select {
	case v = <-ch:
	case <-time.After(10 * time.Second):
		return []string{"the hub did not answer"}
	}
	probs := v.probs
	known := map[*Client]*seqClient{}
	w.mu.Lock()
	for _, fc := range w.cls {
		known[fc.c] = fc
	}
	youOf := map[*Client]int{}
	for c, fc := range known {
		if fc.youKnown {
			youOf[c] = fc.you
		}
	}
	w.mu.Unlock()
	for _, r := range v.rooms {
		rch := make(chan []string, 1)
		if !r.send(request{run: func(r *Room) {
			var out []string
			seen := map[*Client]int{}
			for i, s := range r.seats {
				if s.client == nil {
					continue
				}
				at := fmt.Sprintf("game %s seat %d", r.recInfo.game, i)
				switch {
				case !slices.Contains(v.clients, s.client):
					out = append(out, at+": a ghost, its client is gone")
				case s.client.seat != i:
					out = append(out, fmt.Sprintf("%s: its client thinks it has seat %d", at, s.client.seat))
				case s.client.room.Load() != r:
					out = append(out, at+": its client is in another room")
				case s.bot != "" || s.kicked:
					out = append(out, at+": a bot's or kicked seat with a client")
				}
				if you, ok := youOf[s.client]; ok && you != i && s.client.seat == i {
					out = append(out, fmt.Sprintf("%s: its client was last told it is seat %d", at, you))
				}
				if j, ok := seen[s.client]; ok {
					out = append(out, fmt.Sprintf("%s: its client has seat %d too", at, j))
				}
				seen[s.client] = i
			}
			for _, c := range v.clients {
				if c.room.Load() != r {
					continue
				}
				seated := c.seat >= 0 && c.seat < len(r.seats) && r.seats[c.seat].client == c
				if !seated && !slices.Contains(r.clients, c) {
					out = append(out, fmt.Sprintf("game %s: client %q thinks it is here, at seat %d; the room does not know it", r.recInfo.game, c.name, c.seat))
				}
			}
			rch <- out
		}}) {
			continue // the room ended since
		}
		select {
		case out := <-rch:
			probs = append(probs, out...)
		case <-r.done:
			// It ended: send may still have put the request in its
			// queue, as select picks either ready case.
		case <-time.After(10 * time.Second):
			buf := make([]byte, 4<<20)
			probs = append(probs, "game "+r.recInfo.game+" did not answer in 10 s; goroutines:\n"+string(buf[:runtime.Stack(buf, true)]))
		}
	}
	return probs
}

// checkSeats waits up to 5 s for the seats to agree: hub and rooms
// talk through mailboxes, so a move may still be on its way.
func (w *seqWorld) checkSeats() {
	w.t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for {
		probs := w.seatProblems()
		if len(probs) == 0 {
			return
		}
		if time.Now().After(deadline) {
			w.t.Fatalf("seats disagree:\n%s", strings.Join(probs, "\n"))
		}
		time.Sleep(50 * time.Millisecond)
	}
}

// runSequence drives one sequence from data: three bytes a move (what,
// who, an argument).
func runSequence(t *testing.T, data []byte) {
	logs := captureLog(t)
	w := &seqWorld{t: t, dir: t.TempDir(), trace: os.Getenv("SEQ_TRACE") != ""}
	w.startHub()
	for i := range seqClients {
		w.connect(i, "")
	}
	pick := func(b byte, xs []string) string {
		if len(xs) == 0 {
			return "nope"
		}
		return xs[int(b)%len(xs)]
	}
	for k := 0; k+2 < len(data); k += 3 {
		op, who, arg := data[k], int(data[k+1])%seqClients, data[k+2]
		w.mu.Lock()
		fc := w.cls[who]
		gone := fc.gone
		games, saves, pool := slices.Clone(w.games), slices.Clone(w.saves), w.pool
		allowed, offers, step, last, you, own := fc.allowed, fc.offers, fc.step, fc.last, fc.you, fc.token
		other := w.cls[int(arg)%seqClients].token
		w.mu.Unlock()
		if gone {
			close(fc.stop)
			w.connect(who, own) // the app reconnects by itself
			w.mu.Lock()
			fc = w.cls[who]
			w.mu.Unlock()
		}
		switch (op & 0x7f) % 26 {
		case 0, 1:
			opts := &protocol.Options{}
			switch arg % 3 {
			case 1:
				opts.Rollback = protocol.RollbackSoft
			case 2:
				opts.Rollback = protocol.RollbackGod
			}
			if arg&8 != 0 {
				opts.Picking = protocol.PickDraft
			}
			if arg&16 != 0 {
				opts.BanRounds = 1
			}
			w.say(fc, protocol.TypeCreate, protocol.Create{Seats: 2 + int(arg>>5)%3, Sets: []string{"b2"}, Options: opts})
		case 2, 3:
			w.say(fc, protocol.TypeJoin, protocol.Join{Game: pick(arg, games)})
		case 4, 5:
			w.say(fc, protocol.TypeReady, protocol.Ready{Ready: arg&1 == 0})
		case 6:
			w.say(fc, protocol.TypeLeave, struct{}{})
		case 7:
			// A drop, then a reconnect with its own token or another's:
			// the same player on another device takes the seat.
			fc.c.Leave()
			close(fc.stop)
			tok := own
			if arg&1 != 0 && other != own {
				tok = other
				seqStats.takeovers.Add(1)
			}
			w.connect(who, tok)
		case 8, 9, 10, 11:
			if len(allowed) > 0 {
				w.say(fc, protocol.TypeIntent, protocol.Intent{Intent: allowed[int(arg)%len(allowed)]})
			}
		case 12:
			w.say(fc, protocol.TypeVote, protocol.Vote{Seat: int(arg) % 5, Kick: arg&1 == 0})
		case 13:
			w.say(fc, protocol.TypeRollback, protocol.RollbackTo{Step: step - int(arg)%4, Ask: arg&4 != 0})
		case 14:
			w.say(fc, protocol.TypeRollbackVote, protocol.RollbackVoteAnswer{Yes: arg&1 == 0})
		case 15:
			w.say(fc, protocol.TypeRollbackCancel, struct{}{})
		case 16:
			w.say(fc, protocol.TypeSave, struct{}{})
		case 17:
			w.say(fc, protocol.TypeLoad, protocol.Load{Save: pick(arg, saves)})
		case 18:
			w.say(fc, protocol.TypeEnd, struct{}{})
		case 19:
			levels := protocol.BotLevels()
			lv := ""
			if arg&4 == 0 && len(levels) > 0 {
				lv = levels[int(arg>>3)%len(levels)]
			}
			w.say(fc, protocol.TypeBot, protocol.Bot{Seat: int(arg) % 4, Level: lv})
		case 20:
			w.say(fc, protocol.TypeSwap, protocol.Swap{A: int(arg) % 4, B: int(arg>>2) % 4})
		case 21:
			if len(offers) > 0 {
				w.say(fc, protocol.TypePick, protocol.PickCard{Card: offers[int(arg)%len(offers)]})
			} else if len(pool) > 0 {
				w.say(fc, protocol.TypeBan, protocol.BanCard{Card: pool[int(arg)%len(pool)]})
			}
		case 22:
			switch arg % 5 {
			case 0:
				w.say(fc, protocol.TypeResync, struct{}{})
			case 1:
				w.say(fc, protocol.TypeWaitTurn, protocol.WaitTurn{On: arg&8 == 0})
			case 2:
				w.say(fc, protocol.TypeExplain, protocol.Explain{Object: int(arg)})
			case 3:
				w.say(fc, protocol.TypePresence, protocol.Presence{})
			case 4:
				w.say(fc, protocol.TypeList, struct{}{})
			}
		case 23:
			end := min(k+3+int(arg)%32, len(data))
			fc.c.Receive(slices.Clone(data[k+3 : end]))
		case 24:
			// A Soft rollback of the step the game offers: the author
			// asks (opens the vote), anyone else proposes it (ADR 020,
			// items 5.1 to 5.3).
			if last != nil {
				w.say(fc, protocol.TypeRollback, protocol.RollbackTo{Step: last.Step, Ask: last.Seat == you})
			}
		case 25:
			if arg < 24 {
				w.restartHub()
			}
		}
		time.Sleep(time.Millisecond)
		if op&0x80 != 0 {
			time.Sleep(5 * time.Millisecond)
		}
		if k%150 == 147 {
			w.checkSeats()
		}
	}
	w.checkSeats()
	// The hub still answers a newcomer.
	nc := newMemConn()
	c := w.h.Connect(nc)
	msg, _ := protocol.Encode(protocol.TypeHello, 1, protocol.Hello{Protocol: protocol.Version, Name: "Late", Role: protocol.RolePlayer, Sets: []string{"b2"}}) //nolint:errcheck // a plain hello
	c.Receive(msg)
	deadline := time.After(10 * time.Second)
	for welcomed := false; !welcomed; {
		select {
		case m := <-nc.out:
			e, _ := protocol.Decode(m) //nolint:errcheck // the type is all
			welcomed = e.Type == protocol.TypeWelcome
		case <-deadline:
			t.Fatalf("hub did not welcome a newcomer")
		}
	}
	w.stopHub()
	if l := logs.String(); strings.Contains(l, "panic in") {
		t.Fatalf("recovered panic:\n%s", l)
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	if len(w.intern) > 0 {
		t.Fatalf("internal: %v\nlog:\n%s", w.intern, logs.String())
	}
}

// sequenceData is a random sequence from seed. Most start with a game
// that fills up and starts, often Soft; some save it and load it
// again; half the moves are intents and readies, so games move on.
func sequenceData(seed uint64) []byte {
	rng := rand.New(rand.NewPCG(seed, 0))                  //nolint:gosec // test data
	below := func(n int) byte { return byte(rng.IntN(n)) } //nolint:gosec // n is at most 256
	data := make([]byte, 30+rng.IntN(570))
	for j := range data {
		data[j] = below(256)
	}
	for j := 0; j+2 < len(data); j += 3 {
		switch rng.IntN(10) {
		case 0, 1, 2, 3:
			data[j] = 8 + below(4) | (data[j] & 0x80) // an intent
		case 4:
			data[j] = 24 | (data[j] & 0x80) // a Soft rollback
		case 5:
			data[j] = 14 + below(2) // a vote answer or a cancel
		}
	}
	if rng.IntN(10) < 7 {
		seats := rng.IntN(3) // 2 to 4 seats
		mode := byte(1)      // Soft
		if rng.IntN(3) == 0 {
			mode = below(3)
		}
		arg := byte(seats<<5) | mode | below(2)<<3 | below(2)<<4 //nolint:gosec // seats is 0 to 2
		pre := []byte{0x80, 0, arg}
		for c := 1; c < 2+seats; c++ {
			pre = append(pre, 0x82, byte(c), 0)
		}
		for c := range seqClients {
			pre = append(pre, 0x84, byte(c), 0)
		}
		for r := range 8 {
			pre = append(pre, 0x95, byte(r%4), below(256))
		}
		for range 20 {
			pre = append(pre, 0x88, below(seqClients), below(256))
		}
		if rng.IntN(3) == 0 {
			// Save, load and sit down again: a resumed game.
			pre = append(pre, 0x90, 0, 0, 0x91, 0, 0)
			for c := 1; c < 2+seats; c++ {
				pre = append(pre, 0x82, byte(c), 0)
			}
			for c := range seqClients {
				pre = append(pre, 0x84, byte(c), 0)
			}
		}
		if rng.IntN(4) == 0 {
			pre = append(pre, 0x99, 0, 0) // a hub restart early on
		}
		data = append(pre, data...)
	}
	return data
}

// TestSequences runs random sequences: SEQ_ITERS of them (default 200)
// from SEQ_SEED (default the clock); a failure logs its seed, so
// SEQ_SEED=<it> SEQ_ITERS=1 runs it again. Invariants: no recovered
// panic, no internal error to a client, every seat agrees with its
// client, the hub still welcomes a newcomer, and no goroutine is left.
func TestSequences(t *testing.T) {
	if os.Getenv("FOUR_SOULS_SEQUENCES") == "" {
		t.Skip("long run: FOUR_SOULS_SEQUENCES=1, or mise run sims")
	}
	iters := 200
	if s := os.Getenv("SEQ_ITERS"); s != "" {
		iters, _ = strconv.Atoi(s) //nolint:errcheck // 0 runs none
	}
	base := uint64(time.Now().UnixNano()) //nolint:gosec // a clock is positive
	if s := os.Getenv("SEQ_SEED"); s != "" {
		base, _ = strconv.ParseUint(s, 10, 64) //nolint:errcheck // 0 is a seed too
	}
	t.Logf("SEQ_SEED=%d SEQ_ITERS=%d", base, iters)
	g0 := runtime.NumGoroutine()
	for i := range iters {
		seed := base + uint64(i) //nolint:gosec // i is small
		if !t.Run(strconv.FormatUint(seed, 10), func(t *testing.T) { runSequence(t, sequenceData(seed)) }) {
			t.Fatalf("failing seed %d: SEQ_SEED=%d SEQ_ITERS=1", seed, seed)
		}
	}
	var g int
	for range 300 {
		if g = runtime.NumGoroutine(); g <= g0+2 {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	if g > g0+2 {
		buf := make([]byte, 1<<20)
		t.Errorf("goroutines %d, at start %d\n%s", g, g0, buf[:runtime.Stack(buf, true)])
	}
	s := &seqStats
	t.Logf("updates %d, setups %d, tables %d, saved %d, loaded tables %d, rollbacks %d, Soft vote updates %d, vote ends %d, restarts %d, resumed after a restart %d, takeovers %d, errors %d",
		s.updates.Load(), s.setups.Load(), s.tables.Load(), s.saved.Load(), s.loaded.Load(), s.rollbacks.Load(), s.votes.Load(), s.voteEnds.Load(),
		s.restarts.Load(), s.resumed.Load(), s.takeovers.Load(), s.errors.Load())
}
