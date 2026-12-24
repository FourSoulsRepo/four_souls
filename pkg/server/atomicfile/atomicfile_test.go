package atomicfile

import (
	"bytes"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"sync"
	"testing"
)

// entries lists the names in dir.
func entries(t *testing.T, dir string) []string {
	t.Helper()
	list, err := os.ReadDir(dir)
	if err != nil {
		t.Fatal(err)
	}
	var out []string
	for _, e := range list {
		out = append(out, e.Name())
	}
	return out
}

// TestWriteReplaces: the new content replaces the old, with the given
// mode, and no temp file stays.
func TestWriteReplaces(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "g1.fsrestart")
	if err := Write(path, []byte("old"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := Write(path, []byte("new content"), 0o600); err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(path) //nolint:gosec // the test's own file
	if err != nil || string(got) != "new content" {
		t.Errorf("content %q, %v; want %q", got, err, "new content")
	}
	if names := entries(t, dir); len(names) != 1 {
		t.Errorf("folder holds %v; want only the file", names)
	}
	if runtime.GOOS != "windows" {
		if info, err := os.Stat(path); err != nil || info.Mode().Perm() != 0o600 {
			t.Errorf("mode %v, %v; want 0600", info.Mode().Perm(), err)
		}
	}
}

// TestWriteErrorLeavesNoTemp: a rename that fails (the path is a folder
// that is not empty) keeps the old path and removes the temp file.
func TestWriteErrorLeavesNoTemp(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "taken")
	if err := os.MkdirAll(filepath.Join(path, "inside"), 0o750); err != nil {
		t.Fatal(err)
	}
	if err := Write(path, []byte("data"), 0o600); err == nil {
		t.Fatal("a write over a folder that is not empty passed")
	}
	if names := entries(t, dir); len(names) != 1 || names[0] != "taken" {
		t.Errorf("folder holds %v; want only %q", names, "taken")
	}
}

// TestWriteMissingFolder: no folder, no file and an error.
func TestWriteMissingFolder(t *testing.T) {
	dir := t.TempDir()
	if err := Write(filepath.Join(dir, "none", "f"), []byte("x"), 0o600); err == nil {
		t.Fatal("a write into a missing folder passed")
	}
	if names := entries(t, dir); len(names) != 0 {
		t.Errorf("folder holds %v; want nothing", names)
	}
}

// TestConcurrentWriters: writers race on one path while a reader reads
// it. Each read is one writer's whole content, never a mix or a part,
// and no temp file stays.
func TestConcurrentWriters(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "save")
	const writers, rounds = 8, 50
	contents := make([][]byte, writers)
	for i := range contents {
		contents[i] = bytes.Repeat([]byte(fmt.Sprintf("%d", i)), 64<<10) // 64 KB: more than one write
	}
	if err := Write(path, contents[0], 0o600); err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	errs := make(chan error, writers*rounds+1)
	for i := range writers {
		wg.Go(func() {
			for range rounds {
				if err := Write(path, contents[i], 0o600); err != nil {
					errs <- err
				}
			}
		})
	}
	stop := make(chan struct{})
	read := make(chan int)
	go func() {
		n := 0
		defer func() { read <- n }()
		for {
			select {
			case <-stop:
				return
			default:
			}
			got, err := os.ReadFile(path) //nolint:gosec // the test's own file
			if err != nil {
				errs <- err
				return
			}
			whole := false
			for _, c := range contents {
				whole = whole || bytes.Equal(got, c)
			}
			if !whole {
				errs <- fmt.Errorf("a read of %d bytes is no writer's whole content", len(got))
				return
			}
			n++
		}
	}()
	wg.Wait()
	close(stop)
	reads := <-read
	close(errs)
	for err := range errs {
		t.Error(err)
	}
	if reads == 0 {
		t.Error("the reader never read")
	}
	if names := entries(t, dir); len(names) != 1 {
		t.Errorf("folder holds %v; want only the file", names)
	}
}
