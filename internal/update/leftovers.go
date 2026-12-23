package update

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// staleAfter is the age at which a work folder counts as left over.
// A younger one may belong to another running copy of the app.
const staleAfter = 24 * time.Hour

// CleanLeftovers removes what earlier updates left (GR-58). The app calls
// it at start.
//
//  1. The old install the helper kept: this start shows the new one runs.
//  2. Work folders older than a day, next to the install and in the
//     OS temp folder (builds before 35.14 used "Name-update-*" there).
func (c *Client) CleanLeftovers(now time.Time) error {
	if !validName(c.cfg.Name) {
		return errors.New("update: set an app name without path characters")
	}
	dest, err := c.installDest()
	if err != nil {
		return err
	}
	errs := []error{removeAll(c.oldPath(dest))}
	dirs := []string{filepath.Dir(dest), c.TempDir}
	if c.TempDir == "" {
		dirs[1] = os.TempDir()
	}
	for _, dir := range dirs {
		errs = append(errs, c.removeStale(dir, now))
	}
	return errors.Join(errs...)
}

// removeStale removes the work folders in dir older than staleAfter.
func (c *Client) removeStale(dir string, now time.Time) error {
	entries, err := os.ReadDir(dir)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil
		}
		return fmt.Errorf("update: %w", err)
	}
	var errs []error
	for _, e := range entries {
		name := strings.TrimPrefix(e.Name(), ".")
		if !e.IsDir() || !strings.HasPrefix(name, c.cfg.Name+"-update-") {
			continue
		}
		info, err := e.Info()
		if err != nil || now.Sub(info.ModTime()) < staleAfter {
			continue
		}
		errs = append(errs, removeAll(filepath.Join(dir, e.Name())))
	}
	return errors.Join(errs...)
}

func removeAll(p string) error {
	if err := os.RemoveAll(p); err != nil {
		return fmt.Errorf("update: %w", err)
	}
	return nil
}
