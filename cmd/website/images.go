//go:build js && wasm && cardimages

package main

import (
	"io/fs"

	"github.com/FourSoulsRepo/card_db/images/thumbs"
)

// thumbnails are the English card thumbnails (ADR 038). The site
// imports only this package of the images submodule, never the full
// images; card_db leaves those out of every js/wasm build.
func thumbnails() fs.FS { return thumbs.FS() }
