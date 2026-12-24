// Package atomicfile writes a file so that a reader, or the next start
// after a crash or power loss, sees the old content or the new, never a
// part of it (GR-26).
package atomicfile

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
)

// Write replaces path with data. It writes a temp file with a unique
// name in the same folder, syncs it, renames it over path and syncs the
// folder, so the rename itself survives a power loss. On an error the
// temp file is removed and path keeps its old content.
func Write(path string, data []byte, perm os.FileMode) (err error) {
	dir := filepath.Dir(path)
	f, err := os.CreateTemp(dir, "."+filepath.Base(path)+".*.tmp")
	if err != nil {
		return fmt.Errorf("atomicfile: %w", err)
	}
	tmp := f.Name()
	defer func() {
		if err != nil {
			err = errors.Join(fmt.Errorf("atomicfile: %w", err), removeTemp(tmp))
		}
	}()
	if _, err = f.Write(data); err == nil {
		if err = f.Chmod(perm); err == nil {
			err = f.Sync()
		}
	}
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err != nil {
		return err
	}
	if err = os.Rename(tmp, path); err != nil {
		return err
	}
	return syncDir(dir)
}

// removeTemp removes a temp file that did not become path; one that is
// gone already is no error.
func removeTemp(tmp string) error {
	if err := os.Remove(tmp); err != nil && !errors.Is(err, os.ErrNotExist) {
		return err //nolint:wrapcheck // Write wraps the joined error
	}
	return nil
}

// syncDir makes a rename in dir durable. Windows cannot open a folder
// for a sync; its file system keeps the rename on its own.
func syncDir(dir string) error {
	if runtime.GOOS == "windows" {
		return nil
	}
	d, err := os.Open(dir) //nolint:gosec // the caller's own folder
	if err != nil {
		return err //nolint:wrapcheck // Write wraps it
	}
	err = d.Sync()
	if cerr := d.Close(); err == nil {
		err = cerr
	}
	return err //nolint:wrapcheck // Write wraps it
}
