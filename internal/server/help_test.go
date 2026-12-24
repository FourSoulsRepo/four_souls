package server

import (
	"context"
	"io"
	"net/http"
	"strings"
	"testing"

	"github.com/FourSoulsRepo/four_souls/internal/server/helppage"
	"github.com/FourSoulsRepo/four_souls/internal/version"
)

// get asks url with an Accept-Language header and returns the status
// and body.
func get(t *testing.T, url, lang string) (int, string) {
	t.Helper()
	req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, url, nil)
	if err != nil {
		t.Fatal(err)
	}
	if lang != "" {
		req.Header.Set("Accept-Language", lang)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = resp.Body.Close() }() //nolint:errcheck // test
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	return resp.StatusCode, string(body)
}

// startHelp starts a server on free ports; help turns the page on.
func startHelp(t *testing.T, help bool, webPort int) *Server {
	t.Helper()
	cfg := DefaultConfig()
	cfg.Addr, cfg.Port, cfg.Records, cfg.Saves = "127.0.0.1", freePort(t), t.TempDir(), t.TempDir()
	cfg.Name, cfg.App.HelpPage, cfg.WebPort = "Basement", help, webPort
	srv, err := Start(context.Background(), cfg)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = srv.Shutdown(context.Background()) }) //nolint:errcheck // test
	return srv
}

// TestHelpPage: "/" on a dedicated server shows the page with the
// name, the version and the address to type (N-24, 18.39); other
// paths answer as before.
func TestHelpPage(t *testing.T) {
	t.Parallel()
	srv := startHelp(t, true, 0)
	base := "http://" + srv.Addr()
	code, body := get(t, base+"/", "")
	if code != http.StatusOK {
		t.Fatalf("/: %d", code)
	}
	host, port, _ := strings.Cut(srv.Addr(), ":")
	// The game port is not 4774, so the address carries it (ADR 017 item 4.1).
	for _, want := range []string{"Basement", version.Get().App, host + ":" + port, helppage.ReleasesURL, "Online"} {
		if !strings.Contains(body, want) {
			t.Errorf("/ lacks %q", want)
		}
	}
	if code, _ := get(t, base+"/healthz", ""); code != http.StatusOK {
		t.Errorf("/healthz: %d", code)
	}
	if code, _ := get(t, base+"/x", ""); code != http.StatusNotFound {
		t.Errorf("/x: %d", code)
	}
	// /ws stays the WebSocket: a plain GET is refused, not the page.
	if code, body := get(t, base+"/ws", ""); code == http.StatusOK || strings.Contains(body, "<html") {
		t.Errorf("/ws: %d", code)
	}
}

// TestHelpPageLanguage: the page follows Accept-Language; a language
// without texts gives English (owner, 2026-12-04).
func TestHelpPageLanguage(t *testing.T) {
	t.Parallel()
	srv := startHelp(t, true, 0)
	url := "http://" + srv.Addr() + "/"
	for _, c := range []struct{ header, want string }{
		{"", `lang="en"`},
		{"ru-RU,ru;q=0.9,en;q=0.8", `lang="ru"`},
		{"de", `lang="en"`},
		{"de, en;q=0.5, ru;q=0.7", `lang="ru"`},
		{"ru;q=0, en", `lang="en"`},
	} {
		if _, body := get(t, url, c.header); !strings.Contains(body, c.want) {
			t.Errorf("Accept-Language %q: want %s", c.header, c.want)
		}
	}
	if _, body := get(t, url, "ru"); !strings.Contains(body, "Онлайн") {
		t.Error("Russian page lacks Онлайн")
	}
}

// TestHelpPageOff: an app's host, without HelpPage, answers 404 on
// "/" (owner, 2026-12-04: only the dedicated server).
func TestHelpPageOff(t *testing.T) {
	t.Parallel()
	srv := startHelp(t, false, freePort(t))
	if code, _ := get(t, "http://"+srv.Addr()+"/", ""); code != http.StatusNotFound {
		t.Errorf("/: %d", code)
	}
	if srv.WebAddr() != "" {
		t.Errorf("web port open without HelpPage: %s", srv.WebAddr())
	}
}

// TestHelpWebPort: the web port serves the page and nothing else.
func TestHelpWebPort(t *testing.T) {
	t.Parallel()
	srv := startHelp(t, true, freePort(t))
	base := "http://" + srv.WebAddr()
	if code, body := get(t, base+"/", ""); code != http.StatusOK || !strings.Contains(body, "Basement") {
		t.Fatalf("/: %d", code)
	}
	for _, path := range []string{"/ws", "/healthz", "/status", "/record", "/seat", "/x"} {
		if code, _ := get(t, base+path, ""); code != http.StatusNotFound {
			t.Errorf("%s: %d", path, code)
		}
	}
}
