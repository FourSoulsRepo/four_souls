package helppage

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/FourSoulsRepo/four_souls/internal/version"
)

// serve asks the handler for path with method and an Accept-Language
// header.
func serve(t *testing.T, method, path, lang string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequestWithContext(context.Background(), method, path, nil)
	req.Host = "games.example.com"
	if lang != "" {
		req.Header.Set("Accept-Language", lang)
	}
	w := httptest.NewRecorder()
	Handler("Basement", 4774).ServeHTTP(w, req)
	return w
}

// TestHandlerPage: "/" shows the name, the version, the address and the
// download link, with the page's headers (N-24, 18.39).
func TestHandlerPage(t *testing.T) {
	w := serve(t, http.MethodGet, "/", "")
	if w.Code != http.StatusOK {
		t.Fatalf("/: %d", w.Code)
	}
	body := w.Body.String()
	// Port 4774 is the default: the address is the bare host (ADR 017).
	for _, want := range []string{"Basement", version.Get().App, "games.example.com", ReleasesURL, `lang="en"`} {
		if !strings.Contains(body, want) {
			t.Errorf("/ lacks %q", want)
		}
	}
	h := w.Header()
	for k, want := range map[string]string{
		"Content-Type":            "text/html; charset=utf-8",
		"Content-Language":        "en",
		"Vary":                    "Accept-Language",
		"Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
	} {
		if got := h.Get(k); got != want {
			t.Errorf("%s: %q, want %q", k, got, want)
		}
	}
}

// TestHandlerPaths: only the exact path "/" is the page; GET and HEAD
// only (N-24).
func TestHandlerPaths(t *testing.T) {
	for _, path := range []string{"/x", "/ws", "/index.html", "//"} {
		if w := serve(t, http.MethodGet, path, ""); w.Code != http.StatusNotFound {
			t.Errorf("GET %s: %d, want 404", path, w.Code)
		}
	}
	if w := serve(t, http.MethodHead, "/", ""); w.Code != http.StatusOK {
		t.Errorf("HEAD /: %d", w.Code)
	}
	w := serve(t, http.MethodPost, "/", "")
	if w.Code != http.StatusMethodNotAllowed || w.Header().Get("Allow") != "GET, HEAD" {
		t.Errorf("POST /: %d, Allow %q; want 405 and GET, HEAD", w.Code, w.Header().Get("Allow"))
	}
}

// TestHelpLang: the browser's weights pick among the languages with
// texts; none fits: English (owner, 2026-12-04).
func TestHelpLang(t *testing.T) {
	for _, c := range []struct{ header, want string }{
		{"", "en"},
		{"ru-RU,ru;q=0.9,en;q=0.8", "ru"},
		{"de", "en"},
		{"de, en;q=0.5, ru;q=0.7", "ru"},
		{"ru;q=0, en", "en"},
		{"ru;q=x", "en"}, // a weight that is no number drops its tag
		{"EN-gb", "en"},
		{"en, ru", "en"}, // equal weights: the first
	} {
		if got := helpLang(c.header); got != c.want {
			t.Errorf("helpLang(%q) = %q, want %q", c.header, got, c.want)
		}
	}
}

// TestHelpTexts: every language has the same keys as English, none
// empty.
func TestHelpTexts(t *testing.T) {
	en := helpTexts[helpFallback]
	if len(en) == 0 {
		t.Fatal("no English texts")
	}
	for lang, texts := range helpTexts {
		for k := range en {
			if texts[k] == "" {
				t.Errorf("%s lacks %s", lang, k)
			}
		}
		for k := range texts {
			if _, ok := en[k]; !ok {
				t.Errorf("%s has unknown %s", lang, k)
			}
		}
	}
}

// TestHelpAddress: behind an HTTPS proxy the bare domain; over plain
// HTTP the host, with the game port unless it is 4774 (ADR 017).
func TestHelpAddress(t *testing.T) {
	for _, c := range []struct {
		host, proto string
		port        int
		want        string
	}{
		{"games.example.com", "https", 4774, "games.example.com"},
		{"games.example.com", "https", 5000, "games.example.com"},
		{"1.2.3.4", "", 4774, "1.2.3.4"},
		{"1.2.3.4:80", "", 4774, "1.2.3.4"},
		{"1.2.3.4:4774", "", 4774, "1.2.3.4"},
		{"1.2.3.4", "", 5000, "1.2.3.4:5000"},
	} {
		req := httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/", nil)
		req.Host = c.host
		if c.proto != "" {
			req.Header.Set("X-Forwarded-Proto", c.proto)
		}
		if got := helpAddress(req, c.port); got != c.want {
			t.Errorf("%s %s %d: %q, want %q", c.host, c.proto, c.port, got, c.want)
		}
	}
}
