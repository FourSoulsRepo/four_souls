//go:build !embed

package carddb

import (
	"os"
	"path/filepath"
	"testing"
)

// TestLocateOrder: FOUR_SOULS_CARDS wins over the caller's dev folder,
// and without either a build without -tags embed finds no card data:
// Locate guesses no folder from the working directory (GR-85). The
// test binary has no cards folder next to it.
func TestLocateOrder(t *testing.T) {
	env := t.TempDir()
	dev := t.TempDir()
	if err := os.WriteFile(filepath.Join(env, "env.txt"), nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dev, "dev.txt"), nil, 0o600); err != nil {
		t.Fatal(err)
	}

	t.Setenv(EnvCardsDir, env)
	fsys, ok := Locate(dev)
	if !ok {
		t.Fatal("FOUR_SOULS_CARDS set: no card data")
	}
	if _, err := fsys.Open("env.txt"); err != nil {
		t.Errorf("FOUR_SOULS_CARDS set: not its folder: %v", err)
	}

	t.Setenv(EnvCardsDir, "")
	fsys, ok = Locate(dev)
	if !ok {
		t.Fatal("dev folder given: no card data")
	}
	if _, err := fsys.Open("dev.txt"); err != nil {
		t.Errorf("dev folder given: not that folder: %v", err)
	}

	// The working folder holds card data, as the repo root does with
	// pkg/card_db; Locate must not look there.
	t.Chdir(filepath.Join("..", ".."))
	if fsys, ok := Locate(""); ok {
		t.Errorf("no FOUR_SOULS_CARDS, no dev folder: Locate found %v", fsys)
	}
}

// TestLocateLoads: the card_db module itself, given as the dev folder,
// loads every card.
func TestLocateLoads(t *testing.T) {
	t.Setenv(EnvCardsDir, "")
	fsys, ok := Locate(".")
	if !ok {
		t.Fatal("no card data")
	}
	if _, err := Load(fsys); err != nil {
		t.Fatal(err)
	}
}
