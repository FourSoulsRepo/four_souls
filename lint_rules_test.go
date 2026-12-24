package main

import (
	"bufio"
	"io/fs"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// TestDepguardGlobs: every files glob of a depguard rule in
// .golangci.yml matches at least one Go file of this repo (GR-82). A
// rule whose glob matches nothing checks nothing, silently: that is
// what a moved package does to it (ADR 054, item 8).
func TestDepguardGlobs(t *testing.T) {
	globs := depguardGlobs(t, ".golangci.yml")
	if len(globs) < 3 {
		t.Fatalf("only %d depguard file globs found; the reader is broken: %q", len(globs), globs)
	}
	root, err := filepath.Abs(".")
	if err != nil {
		t.Fatal(err)
	}
	var files []string
	err = filepath.WalkDir(root, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			switch d.Name() {
			case ".git", ".cache", "node_modules", "rules_engine":
				return filepath.SkipDir // not linted here (ADR 047), or not ours
			}
			return nil
		}
		if strings.HasSuffix(path, ".go") {
			files = append(files, filepath.ToSlash(path))
		}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, g := range globs {
		re := globRegexp(g)
		found := false
		for _, f := range files {
			if re.MatchString(f) {
				found = true
				break
			}
		}
		if !found {
			t.Errorf("depguard glob %q matches no Go file: its rule checks nothing", g)
		}
	}
}

// TestGlobRegexp pins the glob reading to depguard's (gobwas/glob with
// separator /): * stays inside one folder, ** crosses folders.
func TestGlobRegexp(t *testing.T) {
	for _, c := range []struct {
		glob, path string
		want       bool
	}{
		{"**/pkg/server/*.go", "/r/pkg/server/hub.go", true},
		{"**/pkg/server/*.go", "/r/pkg/server/internal/bot/bot.go", false},
		{"**/pkg/server/internal/bot/**", "/r/pkg/server/internal/bot/bot.go", true},
		{"**/pkg/**", "/r/pkg/record/record.go", true},
		{"**/pkg/**", "/r/internal/pkg.go", false},
		{"**/*_test.go", "/r/a/b_test.go", true},
	} {
		if got := globRegexp(c.glob).MatchString(c.path); got != c.want {
			t.Errorf("%q on %q: %v, want %v", c.glob, c.path, got, c.want)
		}
	}
}

// depguardGlobs reads the positive files globs of every depguard rule:
// the "- glob" items under a "files:" key inside the depguard block.
// Negated globs ("!$test") only narrow a rule; depguard's $all and $test
// are its own names for **/*.go and **/*_test.go.
func depguardGlobs(t *testing.T, path string) []string {
	t.Helper()
	f, err := os.Open(path) //nolint:gosec // the repo's own lint config
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close() //nolint:errcheck // read only
	var out []string
	inDepguard, inFiles, filesIndent := false, false, 0
	sc := bufio.NewScanner(f)
	for sc.Scan() {
		line := sc.Text()
		trimmed := strings.TrimSpace(line)
		if trimmed == "" || strings.HasPrefix(trimmed, "#") {
			continue
		}
		indent := len(line) - len(strings.TrimLeft(line, " "))
		switch {
		case trimmed == "depguard:":
			inDepguard = true
			continue
		case inDepguard && indent <= 4 && !strings.HasPrefix(trimmed, "-"):
			inDepguard = false // the next linter's settings
		}
		if !inDepguard {
			continue
		}
		if trimmed == "files:" {
			inFiles, filesIndent = true, indent
			continue
		}
		if inFiles && indent > filesIndent && strings.HasPrefix(trimmed, "- ") {
			g := strings.Trim(strings.TrimSpace(strings.TrimPrefix(trimmed, "- ")), `"'`)
			if !strings.HasPrefix(g, "!") {
				if named, ok := depguardNames[g]; ok {
					g = named
				}
				out = append(out, g)
			}
			continue
		}
		inFiles = false
	}
	if err := sc.Err(); err != nil {
		t.Fatal(err)
	}
	return out
}

// depguardNames are depguard's own names for file globs.
var depguardNames = map[string]string{"$all": "**/*.go", "$test": "**/*_test.go"}

// globRegexp turns a glob into a regexp as gobwas/glob reads it with
// the separator /: ** is any text, * and ? stop at a /.
func globRegexp(g string) *regexp.Regexp {
	var b strings.Builder
	b.WriteString("^")
	for i := 0; i < len(g); i++ {
		switch {
		case strings.HasPrefix(g[i:], "**"):
			b.WriteString(".*")
			i++
		case g[i] == '*':
			b.WriteString("[^/]*")
		case g[i] == '?':
			b.WriteString("[^/]")
		default:
			b.WriteString(regexp.QuoteMeta(string(g[i])))
		}
	}
	b.WriteString("$")
	return regexp.MustCompile(b.String())
}
