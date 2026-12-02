//go:build embed && (!cardimages || js)

package carddb

import "io/fs"

// embeddedImages is nil without -tags cardimages, and in every js/wasm
// build: cards show as text, or the website shows its thumbnails.
func embeddedImages() fs.FS {
	return nil
}
