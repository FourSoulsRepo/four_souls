package server

import (
	"context"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// TestAskHub503s: an HTTP asker of the lobby answers 503 itself when
// the server stops or the lobby does not answer within the wait, and
// writes nothing for a client that is gone (askHub's doc; GR-19, GR-74).
func TestAskHub503s(t *testing.T) {
	t.Parallel()
	one := func(*Hub) int { return 1 }

	stopped := NewHub()
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() { stopped.Run(ctx); close(done) }()
	cancel()
	<-done
	rec := httptest.NewRecorder()
	if _, ok := askHub(stopped, rec, httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/seat", nil), 2, one); ok || rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), "server stopping") {
		t.Errorf("a stopped server: ok %v, %d %q; want 503 server stopping", ok, rec.Code, rec.Body)
	}

	busy := startHubWith(t, 10*time.Millisecond)
	release := holdHub(busy)
	defer release()
	for len(busy.in) < cap(busy.in) {
		busy.in <- hubRequest{run: func(*Hub) {}}
	}
	rec = httptest.NewRecorder()
	if _, ok := askHub(busy, rec, httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/seat", nil), 2, one); ok || rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), "lobby not answering") {
		t.Errorf("a stalled lobby: ok %v, %d %q; want 503 lobby not answering", ok, rec.Code, rec.Body)
	}

	gone, stop := context.WithCancel(context.Background())
	stop()
	rec = httptest.NewRecorder()
	if _, ok := askHub(busy, rec, httptest.NewRequestWithContext(gone, http.MethodGet, "/seat", nil), 100, one); ok || rec.Body.Len() != 0 {
		t.Errorf("a gone client: ok %v, body %q; want no answer", ok, rec.Body)
	}

	idle := startHub(t)
	rec = httptest.NewRecorder()
	if v, ok := askHub(idle, rec, httptest.NewRequestWithContext(context.Background(), http.MethodGet, "/seat", nil), 2, one); !ok || v != 1 || rec.Body.Len() != 0 {
		t.Errorf("an idle lobby: %d, ok %v, body %q; want its answer, nothing written", v, ok, rec.Body)
	}
}

// TestLoadConfig: the server's LoadConfig reads a file over the
// defaults, as config.Load does (GR-74).
func TestLoadConfig(t *testing.T) {
	t.Parallel()
	path := filepath.Join(t.TempDir(), "server.json")
	if err := os.WriteFile(path, []byte(`{"port": 5000}`), 0o600); err != nil {
		t.Fatal(err)
	}
	cfg, err := LoadConfig(path)
	if err != nil {
		t.Fatal(err)
	}
	if def := DefaultConfig(); cfg.Port != 5000 || cfg.MaxGames != def.MaxGames {
		t.Errorf("port %d, max games %d; want 5000 and the default %d", cfg.Port, cfg.MaxGames, def.MaxGames)
	}
}
