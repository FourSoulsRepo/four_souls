package server

import "context"

// othersWait is how many hub seconds OthersPlaying waits for the lobby.
const othersWait = 1

// OthersPlaying tells whether players other than the app's own one are
// connected to a running game here: closing the app would end it for
// them (owner answer 13, 35.15). The app's own player is one client on
// this computer; every other connected client in an unfinished game
// counts, a second copy of the app on this computer too. Bots have no
// client. A lobby that does not answer in time gives its error.
func (s *Server) OthersPlaying(ctx context.Context) (bool, error) {
	return ask(ctx, s.h, othersWait, (*Hub).othersPlaying)
}

// othersPlaying is OthersPlaying on the hub goroutine.
func (h *Hub) othersPlaying() bool {
	playing, own := 0, false
	for _, c := range h.clients {
		r := c.room.Load()
		if r == nil || r.over.Load() {
			continue
		}
		if c.local && !own {
			own = true // the app's own player
			continue
		}
		playing++
	}
	return playing > 0
}
