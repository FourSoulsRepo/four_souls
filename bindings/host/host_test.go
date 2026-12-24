package host

import (
	"encoding/json"
	"errors"
	"io/fs"
	"net"
	"os"
	"strconv"
	"syscall"
	"testing"
	"time"

	"github.com/gorilla/websocket"

	"github.com/FourSoulsRepo/four_souls/internal/msgerr"
	engine "github.com/FourSoulsRepo/rules_engine"
	"github.com/FourSoulsRepo/server/protocol"
)

// startFree hosts as Start does, on a port that was free a moment ago,
// and returns it: a port 4774 held by another app or server fails no
// test and skips none (GR-77). The server takes no port 0 here: only
// the tutorial server does (ADR 043, Decision 1.2).
func startFree(t *testing.T, h *Host) int {
	t.Helper()
	var lc net.ListenConfig
	ln, err := lc.Listen(t.Context(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	port := ln.Addr().(*net.TCPAddr).Port //nolint:errcheck,forcetypeassert // a TCP listener
	if err := ln.Close(); err != nil {
		t.Fatal(err)
	}
	if _, err := h.startOn(port); err != nil {
		t.Fatal(err)
	}
	return port
}

// TestHostAndRemoteClient: the app hosts; the host joins over loopback,
// as the app does, and a friend over the LAN address; both play (6.4).
// Only the host may open the game (N-17).
func TestHostAndRemoteClient(t *testing.T) {
	h := New(t.TempDir(), t.TempDir())
	port := startFree(t, h)
	info := h.Info()
	defer func() {
		if err := h.Stop(); err != nil {
			t.Error(err)
		}
	}()
	if h.cfg.App.TestSeeds {
		t.Error("the app's host lets a player choose the deal (ADR 032)")
	}
	_, again := h.Start()
	if !errors.Is(again, ErrHosting) {
		t.Error("hosted twice")
	}
	var m struct {
		Key string `json:"key"`
	}
	if err := json.Unmarshal([]byte(again.Error()), &m); err != nil || m.Key != "error.hosting" {
		t.Errorf("hosted twice: %q is not error.hosting", again.Error())
	}
	addrs := [2]string{"127.0.0.1", "127.0.0.1"}
	if len(info.Addresses) > 0 {
		addrs[1] = info.Addresses[0] // as a friend on the LAN would
	}
	var players [2]*websocket.Conn
	var seats [2]int
	for i := range players {
		url := "ws://" + net.JoinHostPort(addrs[i], strconv.Itoa(port)) + "/ws"
		ws, resp, err := websocket.DefaultDialer.Dial(url, nil)
		if err != nil {
			t.Fatal(err)
		}
		_ = resp.Body.Close() //nolint:errcheck // test
		defer ws.Close()      //nolint:errcheck // test
		players[i] = ws
		say(t, ws, protocol.TypeHello, protocol.Hello{Protocol: protocol.Version, Name: "P" + strconv.Itoa(i), Sets: []string{"b2"}})
		var w protocol.Welcome
		readType(t, ws, protocol.TypeWelcome, &w)
		if friend := addrs[i] != "127.0.0.1"; w.Create == friend {
			t.Errorf("player %d over %s: create %v", i, addrs[i], w.Create)
		}
	}
	if addrs[1] != "127.0.0.1" {
		say(t, players[1], protocol.TypeCreate, protocol.Create{Seats: 2})
		var er protocol.Error
		if readType(t, players[1], protocol.TypeError, &er); er.Code != protocol.ErrNotHost {
			t.Errorf("a friend creates: %+v", er)
		}
	}
	// The host creates a game in its own lobby; the friend joins it.
	say(t, players[0], protocol.TypeCreate, protocol.Create{Seats: 2})
	var tb protocol.Table
	readType(t, players[0], protocol.TypeTable, &tb)
	say(t, players[1], protocol.TypeJoin, protocol.Join{Game: tb.Game})
	for i, ws := range players {
		readType(t, ws, protocol.TypeTable, &tb)
		seats[i] = tb.You
		say(t, ws, protocol.TypeReady, protocol.Ready{Ready: true})
	}
	// Play a few steps: whoever is asked answers with an allowed intent.
	steps := 0
	for steps < 6 {
		for i, ws := range players {
			var u protocol.Update
			readType(t, ws, protocol.TypeUpdate, &u)
			if len(u.Allowed) == 0 || u.View.Over || int(u.View.Waiting.Player) != seats[i] {
				continue
			}
			in := u.Allowed[0]
			if in.Kind == engine.IntentDiscard { // a discard needs Count cards
				in.Objects = in.Objects[:u.View.Waiting.Count]
			}
			say(t, ws, protocol.TypeIntent, protocol.Intent{Intent: in})
			steps++
		}
	}
}

// say sends one message.
func say(t *testing.T, ws *websocket.Conn, typ string, data any) {
	t.Helper()
	msg, err := protocol.Encode(typ, 1, data)
	if err != nil {
		t.Fatal(err)
	}
	if err := ws.WriteMessage(websocket.TextMessage, msg); err != nil {
		t.Fatal(err)
	}
}

// readType reads messages until one of the given type, into v.
func readType(t *testing.T, ws *websocket.Conn, typ string, v any) {
	t.Helper()
	if err := ws.SetReadDeadline(time.Now().Add(5 * time.Second)); err != nil {
		t.Fatal(err)
	}
	for {
		_, msg, err := ws.ReadMessage()
		if err != nil {
			t.Fatal(err)
		}
		e, err := protocol.Decode(msg)
		if err != nil {
			t.Fatal(err)
		}
		if e.Type == typ {
			if err := e.Unpack(v); err != nil {
				t.Fatal(err)
			}
			return
		}
	}
}

// TestInfoAddressesNotNull: with no game hosted, or no network, the
// address list goes to the client as [], never null (19.248).
func TestInfoAddressesNotNull(t *testing.T) {
	b, err := json.Marshal(New(t.TempDir(), t.TempDir()).Info())
	if err != nil {
		t.Fatal(err)
	}
	if want := `{"running":false,"port":0,"addresses":[]}`; string(b) != want {
		t.Errorf("got %s, want %s", b, want)
	}
}

// TestTutorialServer: the tutorial server listens on 127.0.0.1 only, on
// a free port, beside the friends' server, and starts the controls
// tutorial at once on a create (ADR 043, Decision 1). Its stop ends it.
func TestTutorialServer(t *testing.T) {
	h := New(t.TempDir(), t.TempDir())
	info, err := h.StartTutorial()
	if err != nil {
		t.Fatal(err) // a free loopback port: nothing to skip (GR-77)
	}
	defer func() {
		if stopErr := h.StopTutorial(); stopErr != nil {
			t.Error(stopErr)
		}
	}()
	host, port, err := net.SplitHostPort(info.Address)
	if err != nil || host != "127.0.0.1" || port == "0" || !info.Running {
		t.Fatalf("tutorial server at %+v (%v), want 127.0.0.1 and a port", info, err)
	}
	if again, againErr := h.StartTutorial(); againErr != nil || again != info {
		t.Fatalf("a second start: %+v, %v; want the running one", again, againErr)
	}
	ws, resp, err := websocket.DefaultDialer.Dial("ws://"+info.Address+"/ws", nil)
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close() //nolint:errcheck // test
	defer ws.Close()      //nolint:errcheck // test
	say(t, ws, protocol.TypeHello, protocol.Hello{Protocol: protocol.Version, Name: "Ann", Sets: []string{"b2"}})
	var w protocol.Welcome
	readType(t, ws, protocol.TypeWelcome, &w)
	say(t, ws, protocol.TypeCreate, protocol.Create{Options: &protocol.Options{Tutorial: "controls"}})
	var u protocol.Update
	readType(t, ws, protocol.TypeUpdate, &u)
	if len(u.Seats) != 2 || u.Seats[1].Bot != protocol.BotScript {
		t.Fatalf("seats %+v, want the player and a scripted bot", u.Seats)
	}
	if err := h.StopTutorial(); err != nil {
		t.Fatal(err)
	}
	if again, err := h.StartTutorial(); err != nil || !again.Running {
		t.Fatalf("a start after the stop: %+v, %v", again, err)
	}
}

// TestStopBothSideBySide: the app's quit stops the friends' and the
// tutorial server at once; neither waits for the other, and Info
// answers meanwhile (GR-25).
func TestStopBothSideBySide(t *testing.T) {
	h := New(t.TempDir(), t.TempDir())
	startFree(t, h)
	if _, err := h.StartTutorial(); err != nil {
		t.Fatal(err)
	}
	errs := make(chan error, 2)
	go func() { errs <- h.Stop() }()
	go func() { errs <- h.StopTutorial() }()
	for range 2 {
		select {
		case err := <-errs:
			if err != nil {
				t.Error(err)
			}
		case <-time.After(stopLimit + time.Second):
			t.Fatal("a stop did not end within its limit")
		}
	}
	if h.Info().Running {
		t.Error("still hosting after Stop")
	}
	if _, err := h.StartTutorial(); err != nil { // the tutorial's slot is free again
		t.Fatal(err)
	}
	if err := h.StopTutorial(); err != nil {
		t.Error(err)
	}
}

// TestStartPortBusy: hosting on a port another program holds gives the
// player's line with the port, not the OS's English (GR-59; the 35.1
// probe saw "listen tcp :4774: bind: address already in use").
func TestStartPortBusy(t *testing.T) {
	var lc net.ListenConfig
	ln, err := lc.Listen(t.Context(), "tcp", ":0")
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close() //nolint:errcheck // test
	tcp, ok := ln.Addr().(*net.TCPAddr)
	if !ok {
		t.Fatalf("address %v", ln.Addr())
	}
	port := tcp.Port
	h := New(t.TempDir(), t.TempDir())
	_, err = h.startOn(port)
	if err == nil {
		_ = h.Stop() //nolint:errcheck // test
		t.Fatal("hosted on a busy port")
	}
	var m struct {
		Key  string         `json:"key"`
		Args map[string]int `json:"args"`
	}
	if jerr := json.Unmarshal([]byte(err.Error()), &m); jerr != nil || m.Key != "error.host_port_busy" || m.Args["port"] != port {
		t.Errorf("busy port: %q", err.Error())
	}
	if h.Info().Running {
		t.Error("running after a failed start")
	}
}

// TestOthersPlayingIdle: with nothing hosted the app closes at once
// (owner answer 13).
func TestOthersPlayingIdle(t *testing.T) {
	if New(t.TempDir(), t.TempDir()).OthersPlaying() {
		t.Error("others play, with nothing hosted")
	}
}

// TestStartErrors: each start error the OS gives reads in the player's
// words (GR-95): a refused port and an address not on this computer
// their own lines, a file error the disk line, anything else the start
// line. The errors are built as net.Listen returns them, on Unix and on
// Windows (WSAEACCES 10013, WSAEADDRNOTAVAIL 10049).
func TestStartErrors(t *testing.T) {
	listen := func(errno syscall.Errno) error {
		return &net.OpError{Op: "listen", Net: "tcp", Err: os.NewSyscallError("bind", errno)}
	}
	for _, c := range []struct {
		err error
		key string
	}{
		{listen(syscall.EADDRINUSE), "error.host_port_busy"},
		{listen(wsaeAddrInUse), "error.host_port_busy"},
		{listen(syscall.EACCES), "error.host_port_denied"},
		{listen(wsaeAccess), "error.host_port_denied"},
		{listen(syscall.EADDRNOTAVAIL), "error.host_address"},
		{listen(wsaeAddrNotAvail), "error.host_address"},
		{&fs.PathError{Op: "mkdir", Path: "/saves", Err: fs.ErrPermission}, "error.disk"},
		{errors.New("server: something new"), "error.host_start"},
	} {
		got := startError(c.err, 4774)
		if m, ok := msgerr.MsgOf(got); !ok || m.Key.String() != c.key {
			t.Errorf("%v: %v, want %s", c.err, got, c.key)
		}
		if !errors.Is(got, c.err) {
			t.Errorf("%v: cause lost", c.err)
		}
	}
}

// TestAppServersHaveNoLimits: the friends' and the tutorial server both
// turn the step 35 limits off (owner answer 20 of step 35); the server's
// TestAppHostNoLimits checks what that turns off.
func TestAppServersHaveNoLimits(t *testing.T) {
	h := New(t.TempDir(), t.TempDir())
	if !h.hostConfig(4774).App.NoLimits {
		t.Error("the hosted server keeps the step 35 limits")
	}
	if !tutorialConfig().App.NoLimits {
		t.Error("the tutorial server keeps the step 35 limits")
	}
}
