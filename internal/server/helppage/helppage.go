// Package helppage is the dedicated server's help page (N-24, UC-52):
// a static page for a browser that opens the server's address.
package helppage

import (
	"bytes"
	"embed"
	"encoding/json"
	"fmt"
	"html/template"
	"log"
	"net"
	"net/http"
	"sort"
	"strconv"
	"strings"

	"github.com/FourSoulsRepo/four_souls/internal/legal"
	"github.com/FourSoulsRepo/four_souls/internal/protocol"
	"github.com/FourSoulsRepo/four_souls/internal/version"
)

// ReleasesURL is where a player downloads the app (N-24).
const ReleasesURL = "https://github.com/FourSoulsRepo/four_souls/releases/latest"

// helpFallback is the page's language when the browser asks for none
// of helpLangs.
const helpFallback = "en"

//go:embed help/page.html help/*.json
var helpFiles embed.FS

// helpTemplate is the help page (18.39); helpTexts its words by
// language, from help/<lang>.json.
var (
	helpTemplate = template.Must(template.ParseFS(helpFiles, "help/page.html"))
	helpTexts    = mustHelpTexts()
)

// mustHelpTexts reads every help/<lang>.json.
func mustHelpTexts() map[string]map[string]string {
	names, err := helpFiles.ReadDir("help")
	if err != nil {
		panic(err)
	}
	out := map[string]map[string]string{}
	for _, f := range names {
		lang, ok := strings.CutSuffix(f.Name(), ".json")
		if !ok {
			continue
		}
		data, err := helpFiles.ReadFile("help/" + f.Name())
		if err != nil {
			panic(err)
		}
		texts := map[string]string{}
		if err := json.Unmarshal(data, &texts); err != nil {
			panic(fmt.Sprintf("server: help/%s: %v", f.Name(), err))
		}
		out[lang] = texts
	}
	return out
}

// helpPage is what the page template shows.
type helpPage struct {
	Lang     string
	T        map[string]string
	Name     string
	Address  string
	Version  string
	Releases string
	Notice   []legal.Line
}

// Handler serves the help page on the exact path "/" and 404 on every
// other path (N-24). name is the server's name; port its game port.
func Handler(name string, port int) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		if req.URL.Path != "/" {
			http.NotFound(w, req)
			return
		}
		if req.Method != http.MethodGet && req.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		lang := helpLang(req.Header.Get("Accept-Language"))
		page := helpPage{
			Lang: lang, T: helpTexts[lang], Name: name,
			Address:  helpAddress(req, port),
			Version:  version.Get().App,
			Releases: ReleasesURL,
			Notice:   legal.Notice,
		}
		var b bytes.Buffer
		if err := helpTemplate.Execute(&b, page); err != nil {
			log.Printf("server: help page: %v", err)
			http.Error(w, "help page failed", http.StatusInternalServerError)
			return
		}
		h := w.Header()
		h.Set("Content-Type", "text/html; charset=utf-8")
		h.Set("Content-Language", lang)
		h.Set("Vary", "Accept-Language")
		h.Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'")
		_, _ = w.Write(b.Bytes()) //nolint:errcheck // the client may be gone
	})
}

// helpLang picks the page's language from an Accept-Language header:
// the first of helpLangs by the browser's weights, else helpFallback.
func helpLang(header string) string {
	type choice struct {
		lang string
		q    float64
		at   int
	}
	var picks []choice
	for i, part := range strings.Split(header, ",") {
		tag, params, _ := strings.Cut(strings.TrimSpace(part), ";")
		base, _, _ := strings.Cut(strings.ToLower(strings.TrimSpace(tag)), "-")
		if _, ok := helpTexts[base]; !ok {
			continue
		}
		q := 1.0
		if v, ok := strings.CutPrefix(strings.TrimSpace(params), "q="); ok {
			f, err := strconv.ParseFloat(v, 64)
			if err != nil {
				continue
			}
			q = f
		}
		if q > 0 {
			picks = append(picks, choice{base, q, i})
		}
	}
	if len(picks) == 0 {
		return helpFallback
	}
	sort.SliceStable(picks, func(a, b int) bool { return picks[a].q > picks[b].q })
	return picks[0].lang
}

// helpAddress is what a player types in the app to join (ADR 017).
// Behind an HTTPS proxy it is the bare domain. Over plain HTTP it is
// the host, with the game port when that is not the default.
func helpAddress(req *http.Request, port int) string {
	host := req.Host
	if h, _, err := net.SplitHostPort(host); err == nil {
		host = h
	}
	host = strings.Trim(host, "[]")
	if req.TLS != nil || strings.EqualFold(req.Header.Get("X-Forwarded-Proto"), "https") {
		return host
	}
	if port != protocol.DefaultPort {
		return net.JoinHostPort(host, strconv.Itoa(port))
	}
	return host
}
