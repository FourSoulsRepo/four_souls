package update

import (
	"strings"

	"github.com/FourSoulsRepo/four_souls/internal/version"
)

// IsVersion reports an X.Y.Z version, with an optional v.
// A suffix after - or + is allowed and ignored.
func IsVersion(s string) bool {
	_, ok := parseVersion(s)
	return ok
}

// Newer reports whether latest is a greater version than current.
// Anything that is not X.Y.Z, such as dev, is never newer or older.
func Newer(latest, current string) bool {
	l, okL := parseVersion(latest)
	c, okC := parseVersion(current)
	return okL && okC && l.Compare(c) > 0
}

// parseVersion is version.Parse of a tag or an app version: spaces
// and a leading v trimmed; any suffix accepted.
func parseVersion(s string) (version.Semver, bool) {
	return version.Parse(strings.TrimPrefix(strings.TrimSpace(s), "v"))
}
