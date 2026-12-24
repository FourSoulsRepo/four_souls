package server

import "time"

// pacer lets a cheap broadcast go at most once per gap (GR-89). A
// message that costs its sender one token, such as a vote, a ready or
// a pick, may change what everyone sees; at the 20 a second a client
// may send, each would push 20 messages a second to everyone else. One
// that comes within the gap waits for its end, and later ones join it,
// so the newest state always goes, at most gap late.
//
// Only its owner goroutine (a room's or the hub's) uses a pacer; the
// timer's fire must post back to that goroutine, then call tick.
type pacer struct {
	last  time.Time   // when the last broadcast went, cheap or not
	due   bool        // a cheap one waits for the gap to end
	timer *time.Timer // ends the gap; nil when none waits
}

// soon reports whether a cheap broadcast may go now. If not, it is
// due, and fire runs once when the gap ends.
func (p *pacer) soon(now time.Time, gap time.Duration, fire func()) bool {
	if p.timer != nil {
		p.due = true
		return false
	}
	wait := p.last.Add(gap).Sub(now)
	if wait <= 0 {
		return true
	}
	p.due = true
	p.timer = time.AfterFunc(wait, fire)
	return false
}

// sent notes a broadcast that went now: it showed the newest state, so
// a cheap one that waits is no longer needed.
func (p *pacer) sent(now time.Time) {
	p.last, p.due = now, false
}

// tick ends the gap: fire's work, on the owner goroutine. It reports
// whether a cheap broadcast is still due and must go now.
func (p *pacer) tick() bool {
	p.timer = nil
	due := p.due
	p.due = false
	return due
}

// stop forgets a waiting broadcast.
func (p *pacer) stop() {
	if p.timer != nil {
		p.timer.Stop()
	}
	p.timer, p.due = nil, false
}

// castGap is the least time between a room's broadcasts of cheap
// messages, in the room's seconds (rc.second): 4 a second at most, as
// the lobby (lobbyGap).
const castGap = 0.25

// broadcastSoon sends everyone the room as it is now, or once the
// gap since the last broadcast ends (GR-89): the setup while there is
// no game yet, else the update.
func (r *Room) broadcastSoon() {
	gap := time.Duration(float64(r.rc.second) * castGap)
	fire := func() { r.send(request{run: (*Room).castDue}) }
	if r.cast.soon(time.Now(), gap, fire) {
		r.castNow()
	}
}

// castDue sends a cheap broadcast that waited for its gap, unless
// another broadcast went since.
func (r *Room) castDue() {
	if r.cast.tick() {
		r.castNow()
	}
}

func (r *Room) castNow() {
	if r.game == nil {
		if r.match != nil {
			r.broadcastSetup()
		}
		return
	}
	r.broadcast(nil)
}
