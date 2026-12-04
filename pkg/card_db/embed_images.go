//go:build embed && cardimages && !js

package carddb

import (
	"io/fs"

	"github.com/FourSoulsRepo/card_db/images"
)

// The images submodule embeds its own files (8.29).
// Never in a js/wasm build: the rules website takes only the
// thumbnails (game ADR 038), and full images would not fit its budget.
func embeddedImages() fs.FS {
	return images.FS()
}
