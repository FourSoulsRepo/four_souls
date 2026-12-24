package assets

import (
	"io/fs"
	"net/http"
	"path"
	"strings"
	"sync"

	carddb "github.com/FourSoulsRepo/card_db"
	"github.com/FourSoulsRepo/four_souls/internal/cardinfo"
	"github.com/FourSoulsRepo/four_souls/internal/msgerr"
	engine "github.com/FourSoulsRepo/rules_engine"
)

// CardInfo is what the frontend shows of one card (7.4).
type CardInfo = cardinfo.CardInfo

// cardList loads the card data once.
type cardList struct {
	once  sync.Once
	cards []CardInfo
	err   error
}

func (l *cardList) load(fsys fs.FS) ([]CardInfo, error) {
	l.once.Do(func() {
		l.cards, l.err = cardinfo.List(fsys, carddb.ImageLangs(fsys))
	})
	return l.cards, l.err
}

// Cards returns every card the app knows, for the card component.
func (a *Assets) Cards() (cards []CardInfo, err error) {
	defer msgerr.Recover("Assets.Cards", &err)
	cards, err = a.cardList.load(a.cardFiles)
	return cards, msgerr.Logged(errCardFiles.Msg(), err)
}

// errCardFiles is the player's line when the card files can't be read;
// the client shows it in error.card_data (GR-95).
var errCardFiles = engine.NewKey("error.card_files")

// imageTypes are the files Middleware serves, with their content types:
// card images, card backs, dice textures (V-19) and mats are all WebP;
// the game's fonts are TrueType (15.20); the damage sounds are MP3
// (15.50). The type is set here, as not every OS's MIME table knows .ttf.
var imageTypes = map[string]string{".webp": "image/webp", ".ttf": "font/ttf", ".mp3": "audio/mpeg"}

// Middleware serves card images, backs, dice textures, mats, fonts and
// sounds under cardImagePrefix from the card files; every other request
// goes on to the frontend. It is a function, not a method: every
// exported method of Assets reaches the frontend (ADR 030, item 5).
func Middleware(fsys fs.FS) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			name, ok := strings.CutPrefix(r.URL.Path, cardImagePrefix)
			if !ok {
				next.ServeHTTP(w, r)
				return
			}
			kind, known := imageTypes[path.Ext(name)]
			if !fs.ValidPath(name) || !known {
				http.NotFound(w, r)
				return
			}
			w.Header().Set("Content-Type", kind)
			http.ServeFileFS(w, r, fsys, path.Join(carddb.ImagesDir, name)) //nolint:gosec // fs.ValidPath above rejects ".." and absolute paths
		})
	}
}
