package assets

import (
	"io/fs"
	"log"
	"os"

	carddb "github.com/FourSoulsRepo/card_db"
)

// EnvImagesDir names a folder of extra card images, such as a
// translator's own repo: <lang>/<set>/<file>, as in images/ (16.12).
// It works in every build mode, embedded too.
const EnvImagesDir = "FOUR_SOULS_IMAGES"

// cardsSourceDir is the card_db module in the repo: the app's own dev
// folder for wails dev, which runs from the repo root. The server gets
// the card data from the app, never this path (GR-85).
const cardsSourceDir = "pkg/card_db"

// CardsFS returns the card data and images: data/*.json and images/.
// With -tags embed they are packed into the binary; otherwise they are read
// from FOUR_SOULS_CARDS, a cards folder next to the binary, or pkg/card_db
// (carddb.Locate).
// Missing images are not an error: cards then show as text (A-11).
// FOUR_SOULS_IMAGES lays its images over them.
func CardsFS() fs.FS {
	return withImages(cardsFS(), os.Getenv(EnvImagesDir))
}

// withImages lays the card images in dir over fsys. os.Root keeps every
// read inside dir, symbolic links too; a missing dir is logged and skipped.
func withImages(fsys fs.FS, dir string) fs.FS {
	if dir == "" {
		return fsys
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		log.Printf("card images: %v; %s is skipped", err, EnvImagesDir)
		return fsys
	}
	return carddb.WithImages(fsys, root.FS())
}

// CardDataFS returns the card data alone, as CardsFS finds it, without
// the FOUR_SOULS_IMAGES overlay: the server reads only data/*.json, so
// it opens no os.Root that would stay open (GR-46).
func CardDataFS() fs.FS {
	return cardsFS()
}

func cardsFS() fs.FS {
	fsys, _ := carddb.Locate(cardsSourceDir) // a dev folder is given: always found
	return fsys
}
