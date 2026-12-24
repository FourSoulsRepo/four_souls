package server

import (
	"fmt"
	"math/rand/v2"
	"slices"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/tutorial"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/rules_engine/cards"
)

// Limits of the detailed setup.
const (
	maxBanRounds = 3
	minDraft     = 2
	maxDraft     = 5
	minBanTimer  = 5
	maxBanTimer  = 300
)

// matchSetup is the ban and pick phase before a game (6.6, GS-01 to
// GS-04). Only the room goroutine touches it.
type matchSetup struct {
	opts   protocol.Options
	pool   []engine.CardRef // characters still in the game
	banned []protocol.Ban
	phase  string
	round  int   // ban round, from 1
	order  []int // ban turns of this round, by seat
	turn   int   // index into order
	gen    int   // counts ban turns, so a late timer is ignored
	timer  *time.Timer
	end    time.Time
	offers [][]engine.CardRef
	picks  []engine.CardRef
	rng    *rand.Rand
}

// characters lists every character of the sets, in a fixed order. A
// two-sided card's back is a character too, but it is never dealt (ADR 023).
func characters(sets []engine.CardSet) []engine.CardRef {
	var out []engine.CardRef
	for _, s := range sets {
		for _, d := range s.Cards {
			if d.Kind == engine.CharacterCard && !d.Outside {
				out = append(out, d.Ref)
			}
		}
	}
	return out
}

// startingItems are the characters' starting items, by index; "" for a
// character that picks one at the start (Eden, R-SETUP-09).
func startingItems(sets []engine.CardSet, chars []engine.CardRef) []engine.CardRef {
	out := make([]engine.CardRef, len(chars))
	for _, s := range sets {
		for _, d := range s.Cards {
			if i := slices.Index(chars, d.Ref); i >= 0 {
				out[i] = d.StartingItem
			}
		}
	}
	return out
}

// checkChallenge checks the challenge of the options (ADR 028, Decision
// 10): a known one, one of its difficulties, exactly 2 seats. A
// challenge plays without bonus souls and without giving ¢, whatever
// the options said. It returns the message a refusal shows; zero when
// the options pass.
func checkChallenge(o *protocol.Options, seats int) engine.Msg {
	if o.Challenge == "" {
		if o.Difficulty != "" {
			return errNoDifficulty.Msg(engine.Str("difficulty", o.Difficulty))
		}
		return engine.Msg{}
	}
	c, ok := cards.FindChallenge(o.Challenge)
	if !ok {
		return errNoChallenge.Msg(engine.Str("challenge", o.Challenge))
	}
	if _, ok := c.Level(o.Difficulty); !ok {
		return errNoDifficulty.Msg(engine.Str("difficulty", o.Difficulty))
	}
	if seats != challengeSeats {
		return errChallengeSeats.Msg(engine.N("n", challengeSeats))
	}
	o.NoBonusSouls = true // R-COOP-02
	o.NoGiveCents = true  // R-COOP-06, R-BARTER-10
	return engine.Msg{}
}

// challengeSeats is the seats of a co-op challenge (R-COOP-01).
const challengeSeats = 2

// checkTeams checks the team mode of the options (ADR 040, item 1.2):
// free-for-all, or A A B B or A B A B with exactly 4 seats and no
// challenge. It returns the message a refusal shows; zero when the
// options pass.
func checkTeams(o protocol.Options, seats int) engine.Msg {
	switch {
	case o.Teams == "":
		return engine.Msg{}
	case o.Teams != protocol.TeamsAABB && o.Teams != protocol.TeamsABAB:
		return errTeamsMode.Msg(engine.Str("teams", o.Teams))
	case o.Challenge != "":
		return errTeamsChallenge.Msg()
	case seats != protocol.TeamSeats:
		return errTeamsSeats.Msg(engine.N("n", protocol.TeamSeats))
	}
	return engine.Msg{}
}

// teamsOf is the team of each game seat in a team mode (ADR 040, item
// 3.5); nil is free-for-all. The start seats the lobby in this order
// (teamOrder), so game seats always have these teams.
func teamsOf(mode string) []int {
	switch mode {
	case protocol.TeamsAABB:
		return []int{0, 0, 1, 1}
	case protocol.TeamsABAB:
		return []int{0, 1, 0, 1}
	}
	return nil
}

// teamOrder puts a team table's lobby seats in game seat order (ADR
// 040, item 3): lobby seats 0 and 1 are team A, 2 and 3 team B; A A B B
// keeps them, A B A B plays 0, 2, 1, 3. Seat 0 stays where it is.
func teamOrder(seats []roomSeat, mode string) {
	if mode == protocol.TeamsABAB && len(seats) == protocol.TeamSeats {
		seats[1], seats[2] = seats[2], seats[1]
	}
}

// gameSets are the engine's card sets of a game: the table's sets, then
// the challenge's own set, which no table lists (ADR 028, Decision 1.4).
// Saves, restart files and records keep only the table's codes; the
// challenge in the options brings its set back.
func gameSets(codes []string, o protocol.Options) []engine.CardSet {
	out := setsOf(codes)
	if c, ok := cards.FindChallenge(o.Challenge); ok {
		if set, ok := cards.ChallengeSet(c); ok {
			out = append(out, set)
		}
	}
	return out
}

// engineSetup is the engine setup of a game with these options; every
// place that starts or rebuilds a game uses it (hub, restart, checks).
func engineSetup(seed uint64, players int, codes []string, o protocol.Options) engine.Setup {
	if tut, ok := tutorial.Find(o.Tutorial); ok {
		return tut.Setup(seed) // its sets, characters, deck tops and dice (ADR 043)
	}
	s := engine.Setup{
		Seed: seed, Players: players, Sets: gameSets(codes, o), BonusSouls: !o.NoBonusSouls,
		Banned: o.HostBans, DeckRatios: !o.NoDeckRatios, Rooms: o.RoomDeck, Teams: teamsOf(o.Teams),
		GiveCents: !o.NoGiveCents, // R-BARTER-10; the engine turns it off in a challenge
	}
	if c, ok := cards.FindChallenge(o.Challenge); ok {
		s.Challenge, s.Difficulty, s.BonusSouls = c, o.Difficulty, false
	}
	return s
}

// checkOptions fills in defaults and checks the detailed setup against
// the card sets and the number of players. The challenge must have
// passed checkChallenge. trialGame deals the trial game: engine.NewGame,
// or the hub's (Hub.trialGame).
func checkOptions(trialGame func(engine.Setup) (*engine.Game, []engine.Event, error), o *protocol.Options, codes []string, players int) error {
	if o.Picking == "" {
		o.Picking = protocol.PickRandom
	}
	if o.Picking != protocol.PickRandom && o.Picking != protocol.PickDraft {
		return fmt.Errorf("picking is %q or %q", protocol.PickRandom, protocol.PickDraft)
	}
	if o.DraftSize == 0 {
		o.DraftSize = 3
	}
	switch {
	case o.Picking == protocol.PickDraft && (o.DraftSize < minDraft || o.DraftSize > maxDraft):
		return fmt.Errorf("a draft offers %d to %d characters", minDraft, maxDraft)
	case o.BanRounds < 0 || o.BanRounds > maxBanRounds:
		return fmt.Errorf("0 to %d ban rounds", maxBanRounds)
	case o.BanTimer != 0 && (o.BanTimer < minBanTimer || o.BanTimer > maxBanTimer):
		return fmt.Errorf("a ban timer is off or %d to %d seconds", minBanTimer, maxBanTimer)
	case o.ResponseTimer != 0 && (o.ResponseTimer < minResponseTimer || o.ResponseTimer > maxResponseTimer):
		return fmt.Errorf("a response timer is off or %d to %d seconds (N-07)", minResponseTimer, maxResponseTimer)
	case o.Rollback != "" && o.Rollback != protocol.RollbackSoft && o.Rollback != protocol.RollbackGod:
		return fmt.Errorf("rollback is off, %q or %q (ADR 020)", protocol.RollbackSoft, protocol.RollbackGod)
	}
	sets := setsOf(codes)
	if c, ok := cards.FindChallenge(o.Challenge); ok {
		// A challenge's own cards are its setup, not the decks' (ADR 028).
		set, _ := cards.ChallengeSet(c)
		for _, b := range o.HostBans {
			if slices.ContainsFunc(set.Cards, func(d engine.CardDef) bool { return d.Ref == b }) {
				return fmt.Errorf("%s belongs to the challenge; it can't be banned", b)
			}
		}
	}
	all := characters(sets)
	left := len(all) - o.BanRounds*players
	for _, b := range o.HostBans {
		if slices.Contains(all, b) {
			left--
		}
	}
	need := players
	if o.Picking == protocol.PickDraft {
		need = players * o.DraftSize
	}
	if left < need {
		return fmt.Errorf("%d characters left after bans; the setup needs %d", left, need)
	}
	// Deck ratios are on unless the host turns them off or the sets
	// have too few cards for them (GS-07).
	if !o.NoDeckRatios {
		s := engineSetup(0, players, codes, *o)
		short, err := engine.RatioShortfall(engine.Setup{Players: players, Sets: s.Sets, Banned: o.HostBans})
		o.NoDeckRatios = err != nil || len(short) > 0
	}
	// Any card of the sets may be banned (GS-13); a trial deal shows the
	// decks still fill the slots, and a challenge sets itself up.
	g, _, err := trialGame(engineSetup(0, players, codes, *o))
	if err != nil {
		return err
	}
	// The room deck needs room cards: without Requiem, or with every
	// room banned, the game has no room slot and the option is off.
	if len(g.Rooms) == 0 {
		o.RoomDeck = false
	}
	return nil
}

// beginSetup starts the setup phase: host bans out, then ban rounds,
// then picks. Without bans or a draft the characters are dealt at once.
func (r *Room) beginSetup() {
	m := &matchSetup{opts: r.opts, rng: rand.New(rand.NewPCG(r.setup.Seed, r.setup.Seed^0x5eed))} //nolint:gosec // dealing, not security
	for _, c := range characters(r.setup.Sets) {
		if slices.Contains(r.opts.HostBans, c) {
			m.banned = append(m.banned, protocol.Ban{Seat: -1, Card: c}) // GS-02
			continue
		}
		m.pool = append(m.pool, c)
	}
	r.match = m
	if len(r.setup.Characters) > 0 {
		r.play(r.setup.Characters) // a tutorial's characters (ADR 043)
		return
	}
	if r.opts.BanRounds > 0 {
		m.phase = protocol.PhaseBan
		r.nextBanRound()
		return
	}
	r.deal()
}

// nextBanRound starts a ban round in snake order: 1-2-3-4, then 4-3-2-1
// (GS-04).
func (r *Room) nextBanRound() {
	m := r.match
	m.round++
	m.order = make([]int, len(r.seats))
	for i := range m.order {
		m.order[i] = i
	}
	if m.round%2 == 0 {
		slices.Reverse(m.order)
	}
	m.turn = 0
	r.startBanTurn()
}

// startBanTurn starts the ban timer of the current turn, if any.
func (r *Room) startBanTurn() {
	m := r.match
	m.gen++
	m.end = time.Time{}
	if r.botBanTurn() {
		r.broadcastSetup()
		return
	}
	if m.opts.BanTimer > 0 {
		d := time.Duration(m.opts.BanTimer) * r.rc.second
		m.end = time.Now().Add(d)
		gen := m.gen
		m.timer = time.AfterFunc(d, func() { r.send(request{run: func(r *Room) { r.banTimeout(gen) }}) })
	}
	r.broadcastSetup()
}

// ban handles a player's ban on their turn.
func (r *Room) ban(c *Client, env protocol.Envelope) {
	m := r.match
	if m == nil || m.phase != protocol.PhaseBan {
		c.fail(env.ID, protocol.ErrBadMessage, errNoBanPhase.Msg())
		return
	}
	if c.seat != m.order[m.turn] {
		c.fail(env.ID, protocol.ErrNotYourTurn, errNotYourBan.Msg())
		return
	}
	var b protocol.BanCard
	if err := env.Unpack(&b); err != nil {
		c.fail(env.ID, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
		return
	}
	i := slices.Index(m.pool, b.Card)
	if i < 0 {
		c.fail(env.ID, protocol.ErrBadCard, errNotInPool.Msg(engine.CardArg("card", b.Card)))
		return
	}
	r.banCard(c.seat, i)
}

// banCard bans the pool's character i on seat's ban turn.
func (r *Room) banCard(seat, i int) {
	m := r.match
	card := m.pool[i]
	m.pool = slices.Delete(m.pool, i, i+1)
	m.banned = append(m.banned, protocol.Ban{Seat: seat, Card: card})
	r.endBanTurn()
}

// banTimeout: the turn's timer ran out; that player makes no ban (GS-04).
func (r *Room) banTimeout(gen int) {
	if m := r.match; m != nil && m.phase == protocol.PhaseBan && m.gen == gen {
		r.endBanTurn()
	}
}

func (r *Room) endBanTurn() {
	m := r.match
	if m.timer != nil {
		m.timer.Stop()
		m.timer = nil
	}
	m.turn++
	switch {
	case m.turn < len(m.order):
		r.startBanTurn()
	case m.round < m.opts.BanRounds:
		r.nextBanRound()
	default:
		r.deal()
	}
}

// deal gives out characters: one each at random, or a draft offer each
// to pick from (GS-01, GS-03).
func (r *Room) deal() {
	m := r.match
	m.rng.Shuffle(len(m.pool), func(i, j int) { m.pool[i], m.pool[j] = m.pool[j], m.pool[i] })
	n := len(r.seats)
	if m.opts.Picking != protocol.PickDraft {
		r.play(m.pool[:n])
		return
	}
	m.phase = protocol.PhasePick
	m.offers = make([][]engine.CardRef, n)
	m.picks = make([]engine.CardRef, n)
	for i := range n {
		m.offers[i] = slices.Clone(m.pool[i*m.opts.DraftSize : (i+1)*m.opts.DraftSize])
	}
	r.botPicks()
	if !slices.Contains(m.picks, "") {
		r.play(m.picks) // no player picks: nothing to wait for
		return
	}
	r.broadcastSetup()
}

// pick records a player's draft choice; when all picked, play starts.
func (r *Room) pick(c *Client, env protocol.Envelope) {
	m := r.match
	if m == nil || m.phase != protocol.PhasePick || c.seat < 0 {
		c.fail(env.ID, protocol.ErrBadMessage, errNoPickPhase.Msg())
		return
	}
	var p protocol.PickCard
	if err := env.Unpack(&p); err != nil {
		c.fail(env.ID, protocol.ErrBadMessage, errBadMessage.Msg(engine.Str("error", err.Error())))
		return
	}
	if !slices.Contains(m.offers[c.seat], p.Card) {
		c.fail(env.ID, protocol.ErrBadCard, errNotOffered.Msg(engine.CardArg("card", p.Card)))
		return
	}
	m.picks[c.seat] = p.Card
	if slices.Contains(m.picks, "") {
		r.broadcastSetup()
		return
	}
	r.play(m.picks)
}

// play creates the game with the chosen characters.
func (r *Room) play(characters []engine.CardRef) {
	s := r.setup
	s.Characters = slices.Clone(characters)
	g, events, err := engine.NewGame(s)
	if err != nil {
		panic(fmt.Sprintf("server: the checked setup failed: %v", err))
	}
	r.game, r.match = g, nil
	r.setBase()
	r.resetMemory()
	r.openRecord(s)
	r.after(startEvents(events), false) // the start is step 0
}

// startEvents are the setup events clients get with the first view: who
// goes first without a roll (Cain, 15.43). The rest of the setup is in
// the view already.
func startEvents(events []engine.Event) []engine.Event {
	var out []engine.Event
	for _, e := range events {
		if e.Kind == engine.EvFirstPlayer || e.Kind == engine.EvGameStarted {
			out = append(out, e)
		}
	}
	return out
}

// broadcastSetup sends every client the setup state.
// Spectators see the same setup: it is encoded once for all (GR-42).
func (r *Room) broadcastSetup() {
	var spect []byte
	for _, c := range r.clients {
		if c.seat >= 0 {
			r.sendSetup(c)
			continue
		}
		if spect == nil {
			spect = r.setupMsg(c)
		}
		c.sendMsg(spect)
	}
}

func (r *Room) sendSetup(c *Client) {
	c.sendMsg(r.setupMsg(c))
}

// setupMsg is the encoded setup state for c.
func (r *Room) setupMsg(c *Client) []byte {
	m := r.match
	msg := protocol.Setup{
		Phase: m.phase, Round: m.round, Turn: -1, Pool: slices.Clone(m.pool),
		Banned: slices.Clone(m.banned), Seats: r.seatViews(), You: c.seat,
	}
	if m.phase == protocol.PhaseBan {
		msg.Turn = m.order[m.turn]
		if !m.end.IsZero() {
			msg.Deadline = m.end.UnixMilli()
		}
	}
	if m.phase == protocol.PhasePick {
		msg.Picked = make([]bool, len(m.picks))
		for i, p := range m.picks {
			msg.Picked[i] = p != ""
		}
		if c.seat >= 0 {
			msg.Offers = m.offers[c.seat] // only your own offers
			msg.Items = startingItems(r.setup.Sets, msg.Offers)
		}
	}
	return encode(protocol.TypeSetup, 0, msg)
}
