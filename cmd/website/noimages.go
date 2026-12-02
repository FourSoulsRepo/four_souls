//go:build js && wasm && !cardimages

package main

import "io/fs"

// thumbnails is nil without -tags cardimages: cards show as text.
func thumbnails() fs.FS { return nil }
