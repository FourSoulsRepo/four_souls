package records

import (
	"context"
	"errors"
	"mime"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"testing"

	"github.com/FourSoulsRepo/four_souls/internal/msgerr"
)

func TestFetchRecord(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Query().Get("token") != "t0k3n" {
			http.Error(w, "only the game's players get its record", http.StatusForbidden)
			return
		}
		if name := r.URL.Query().Get("name"); name != "" {
			w.Header().Set("Content-Disposition", mime.FormatMediaType("attachment", map[string]string{"filename": name}))
		}
		_, _ = w.Write([]byte("RECORD")) //nolint:errcheck // a test server
	}))
	defer srv.Close()
	for name, want := range map[string]string{
		"": "",
		"2026-10-10-120000-g1_Ann_Иван.fsrec": "2026-10-10-120000-g1_Ann_Иван.fsrec",
		"../../.ssh/authorized_keys":          "authorized_keys.fsrec",
		"/":                                   "",
	} {
		data, got, err := fetchRecord(t.Context(), srv.URL+"/record?game=g1&token=t0k3n&name="+url.QueryEscape(name))
		if err != nil || string(data) != "RECORD" || got != want {
			t.Errorf("name %q: got %q %q, %v; want %q", name, data, got, err, want)
		}
	}
	_, _, err := fetchRecord(t.Context(), srv.URL+"/record?game=g1&token=wrong")
	if err == nil || !strings.Contains(err.Error(), "only the game's players") {
		t.Fatalf("a refused download: %v", err)
	}
}

func TestSaveRecordChecksTheLink(t *testing.T) {
	r := New(background{}, t.TempDir())
	for _, bad := range []string{"ftp://x/record", "https://x/save", "http://x/save", "file:///etc/passwd", "http:///record", "::"} {
		_, err := r.SaveRecord(bad)
		if !errors.Is(err, ErrRecordURL) {
			t.Errorf("%q: err %v, want ErrRecordURL", bad, err)
		}
		if m, ok := msgerr.MsgOf(err); !ok || m.Key != errLink {
			t.Errorf("%q: %v, want the player's line (GR-95)", bad, err)
		}
	}
}

// TestSaveRecordDownloadErrors: a refused, failed or oversized download
// reads in the player's words, never the server's or the OS's English
// (GR-95); the cause stays for the log.
func TestSaveRecordDownloadErrors(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		http.Error(w, "only the game's players get its record", http.StatusForbidden)
	}))
	refused := srv.URL + "/record?game=g1&token=wrong"
	gone := httptest.NewServer(http.NotFoundHandler())
	down := gone.URL + "/record?game=g1"
	gone.Close() // nothing listens there now
	defer srv.Close()
	r := New(background{}, t.TempDir())
	for _, link := range []string{refused, down} {
		_, err := r.SaveRecord(link)
		if m, ok := msgerr.MsgOf(err); !ok || m.Key != errDownload {
			t.Errorf("%s: %v", link, err)
		}
	}
	if m, ok := msgerr.MsgOf(downloadError(ErrRecordSize)); !ok || m.Key != errTooLarge {
		t.Errorf("too large: %v", downloadError(ErrRecordSize))
	}
	if err := downloadError(context.Canceled); !errors.Is(err, context.Canceled) {
		t.Errorf("cancel: %v", err)
	} else if _, ok := msgerr.MsgOf(err); ok {
		t.Errorf("cancel got a message: %v", err)
	}
}

// background is the app before startup: its context never ends.
type background struct{}

func (background) Context() context.Context { return context.Background() }
