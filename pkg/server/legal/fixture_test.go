package legal

import (
	"errors"
	"io/fs"
	"os"
	"strings"
	"testing"
)

// The screenshot fixture copies the notice; keep both in sync.
func TestScreenshotFixtureMatchesNotice(t *testing.T) {
	const path = "../../../frontend/src/fakeBridge.ts"
	data, err := os.ReadFile(path)
	if errors.Is(err, fs.ErrNotExist) {
		t.Skipf("%s is missing: this module is not in the game repo, next to the frontend (ADR 054, item 7)", path)
	}
	if err != nil {
		t.Fatalf("read fixture: %v", err)
	}
	fixture := string(data)
	for _, line := range Notice {
		for _, p := range line.Parts {
			if !strings.Contains(fixture, "'"+p.Text+"'") {
				t.Errorf("fixture misses text %q", p.Text)
			}
			if p.URL != "" && !strings.Contains(fixture, p.URL) {
				t.Errorf("fixture misses url %q", p.URL)
			}
		}
	}
}
