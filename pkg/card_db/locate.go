package carddb

import (
	"io/fs"
	"os"
	"path/filepath"
)

// EnvCardsDir overrides the card data folder of a build without -tags
// embed.
const EnvCardsDir = "FOUR_SOULS_CARDS"

// cardsDirName is the card data folder name next to the binary.
const cardsDirName = "cards"

// Locate finds the card data and images: data/*.json and images/.
// With -tags embed they are packed into the binary; otherwise they are
// read from FOUR_SOULS_CARDS, then a cards folder next to the binary,
// then devDir. devDir is the caller's own choice, such as the card_db
// module of a source tree; "" means none, and then ok is false when
// neither of the others is there (GR-85). Locate never guesses a path
// from the working folder.
func Locate(devDir string) (fsys fs.FS, ok bool) {
	if fsys, ok := Embedded(); ok {
		return fsys, true
	}
	if dir := os.Getenv(EnvCardsDir); dir != "" {
		return os.DirFS(dir), true
	}
	if exe, err := os.Executable(); err == nil {
		dir := filepath.Join(filepath.Dir(exe), cardsDirName)
		if info, err := os.Stat(dir); err == nil && info.IsDir() {
			return os.DirFS(dir), true
		}
	}
	if devDir != "" {
		return os.DirFS(devDir), true
	}
	return nil, false
}
