package server

import (
	"reflect"
	"testing"
	"time"

	"github.com/FourSoulsRepo/server/internal/config"
	"github.com/FourSoulsRepo/server/protocol"
)

// noLimitsOff are the Config fields that App.NoLimits turns off (owner
// answer 20 of step 35), each with how the hub shows it off.
var noLimitsOff = map[string]func(h *Hub) bool{
	"MaxGames":     func(h *Hub) bool { return h.maxGames == 0 },
	"MaxConns":     func(h *Hub) bool { return h.maxConns == 0 },
	"BehindProxy":  func(h *Hub) bool { return !h.behindProxy },
	"IPConns":      func(h *Hub) bool { return h.maxIPConns == 0 },
	"IPTables":     func(h *Hub) bool { return h.maxIPTables == 0 },
	"TableMinutes": func(h *Hub) bool { return h.tableLimit == 0 },
	"SaveDays":     func(h *Hub) bool { return h.saveDays == 0 || !h.saveLimits() },
	"MaxSaves":     func(h *Hub) bool { return h.maxSaves == 0 || !h.saveLimits() },
}

// noLimitsKept are the Config fields App.NoLimits leaves as they are,
// and why: they are no resource limit of step 35 (owner answer 20.3).
var noLimitsKept = map[string]string{
	"Addr": "where it listens", "Port": "where it listens", "WebPort": "the help page's port",
	"Records": "a folder", "Saves": "a folder", "Retention": "the app sets 0 itself (RP-07)",
	"Seed": "tests only", "Presence": "a feature", "Name": "a label",
	"EmptyMinutes": "before step 35 (N-20)", "GameHours": "before step 35 (N-20)",
	"Bots": "the app keeps all levels", "BotThink": "the app keeps the default",
	"KickSeconds": "the 30 s kick wait stays (answer 20.3)",
	"App":         "not a limit",
}

// TestAppHostNoLimits: a hub of the app's own server (App.NoLimits) has every
// step 35 limit off, and keeps the kick wait and the idle limits (owner
// answer 20 of step 35). Every Config field is in one of the two lists,
// so a new limit must say whether the app's host keeps it.
func TestAppHostNoLimits(t *testing.T) {
	ct := reflect.TypeFor[Config]()
	for i := range ct.NumField() {
		name := ct.Field(i).Name
		_, off := noLimitsOff[name]
		_, kept := noLimitsKept[name]
		if off == kept {
			t.Errorf("Config.%s: list it in noLimitsOff or noLimitsKept, once", name)
		}
	}
	hub := func(noLimits bool) *Hub {
		cfg := DefaultConfig()
		// No card text needed; the defaults leave the save folder, the
		// global save cap and behind_proxy off.
		cfg.Records = ""
		cfg.Saves, cfg.MaxSaves, cfg.BehindProxy = t.TempDir(), 50, true
		cfg.App.NoLimits = noLimits
		p, err := cfg.Parse()
		if err != nil {
			t.Fatal(err)
		}
		h := NewHub()
		h.configure(cfg, p)
		return h
	}
	dedicated, app := hub(false), hub(true)
	for name, isOff := range noLimitsOff {
		if isOff(dedicated) {
			t.Errorf("%s is off on a dedicated server with the defaults: the check proves nothing", name)
		}
		if !isOff(app) {
			t.Errorf("%s holds on the app's own server", name)
		}
	}
	if !app.noLimits || app.saveLimits() {
		t.Error("the app's own server keeps the password backoff or the per-player save cap")
	}
	if app.rc.kickAway != config.DefaultKickSeconds*time.Second || app.rc.emptyLimit == 0 || app.rc.gameLimit == 0 {
		t.Errorf("kick wait %s, empty %s, game %s: the app's server keeps them (answer 20.3)", app.rc.kickAway, app.rc.emptyLimit, app.rc.gameLimit)
	}
}

// TestAppHostPasswords: on the app's own server wrong passwords cost
// no wait: after more than the 20 that lock a dedicated server's table
// for a minute (TestPasswordBackoff), the right one joins at once.
func TestAppHostPasswords(t *testing.T) {
	t.Parallel()
	h, _ := startAbuseHub(t, func(h *Hub) { h.noLimits = true })
	host := arriveFrom(t, h, "Host", "198.51.100.9")
	host.say(protocol.TypeCreate, protocol.Create{Seats: 4, Password: "secret"})
	var tb protocol.Table
	host.next(protocol.TypeTable, &tb)
	friend := arriveFrom(t, h, "Friend", "203.0.113.7")
	for i := range 25 {
		friend.say(protocol.TypeJoin, protocol.Join{Game: tb.Game, Password: "wrong"})
		if code, key := friend.refusal(); code != protocol.ErrPassword || key != errPasswordWrong.String() {
			t.Fatalf("guess %d: %s %s, want it checked at once", i+1, code, key)
		}
	}
	friend.say(protocol.TypeJoin, protocol.Join{Game: tb.Game, Password: "secret"})
	friend.next(protocol.TypeTable, nil)
}
