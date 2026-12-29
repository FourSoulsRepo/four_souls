// Package enginedir finds the folder of the rules engine this repo
// builds with (ADR 055, Decision 4). For cmd/cardgen and tests only: it
// runs the go command.
package enginedir

import (
	"context"
	"errors"
	"fmt"
	"os/exec"
	"path/filepath"
	"strings"
)

// module is the engine's module path.
const module = "github.com/FourSoulsRepo/rules_engine"

// errNoFolder: Go knows the engine module, but has no copy of it yet.
var errNoFolder = errors.New("the rules engine is not downloaded; run: go mod download " + module)

// Dir is the engine's folder, as go list names it: the module cache, or
// the local folder that go.mod or go.work points to.
func Dir(ctx context.Context) (string, error) {
	dir, err := goLine(ctx, "list", "-m", "-f", "{{.Dir}}", module)
	if err != nil {
		return "", err
	}
	if dir == "" {
		return "", errNoFolder
	}
	return dir, nil
}

// InModuleCache tells whether dir lies in Go's module cache, whose files
// are read-only and shared by every project.
func InModuleCache(ctx context.Context, dir string) (bool, error) {
	cache, err := goLine(ctx, "env", "GOMODCACHE")
	if err != nil {
		return false, err
	}
	rel, err := filepath.Rel(cache, dir)
	if err != nil {
		return false, nil //nolint:nilerr // no relative path: another drive
	}
	return filepath.IsLocal(rel), nil
}

// goLine runs the go command and returns the line it prints.
func goLine(ctx context.Context, args ...string) (string, error) {
	out, err := exec.CommandContext(ctx, "go", args...).Output() //nolint:gosec // fixed arguments, above
	if err != nil {
		var exit *exec.ExitError
		if errors.As(err, &exit) {
			return "", fmt.Errorf("go %s: %w: %s", args[0], err, strings.TrimSpace(string(exit.Stderr)))
		}
		return "", fmt.Errorf("go %s: %w", args[0], err)
	}
	return strings.TrimSpace(string(out)), nil
}
