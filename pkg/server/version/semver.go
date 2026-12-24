package version

import (
	"cmp"
	"strconv"
	"strings"
)

// Semver is a version X.Y.Z, as release tags carry it without the v
// (GR-67): the three numbers, and the raw rest after them, if any:
// "-test.1" or "+build".
type Semver struct {
	Major, Minor, Patch int
	// Suffix is everything after Z, starting with - or +; Parse checks
	// nothing in it. Callers decide what they accept.
	Suffix string
}

// Parse reads a version X.Y.Z followed by nothing or by a suffix that
// starts with - or +. Each number is ASCII digits only. A leading v is
// not part of a version; callers that accept a tag trim it first.
func Parse(s string) (Semver, bool) {
	core, suffix := s, ""
	if i := strings.IndexAny(s, "-+"); i >= 0 {
		core, suffix = s[:i], s[i:]
	}
	parts := strings.Split(core, ".")
	if len(parts) != 3 {
		return Semver{}, false
	}
	var n [3]int
	for i, p := range parts {
		if p == "" || strings.TrimLeft(p, "0123456789") != "" {
			return Semver{}, false
		}
		v, err := strconv.Atoi(p)
		if err != nil {
			return Semver{}, false
		}
		n[i] = v
	}
	return Semver{Major: n[0], Minor: n[1], Patch: n[2], Suffix: suffix}, true
}

// Compare orders two versions by their numbers only: -1, 0 or +1. The
// suffix does not count, so 1.2.3-test equals 1.2.3.
func (v Semver) Compare(w Semver) int {
	if c := cmp.Compare(v.Major, w.Major); c != 0 {
		return c
	}
	if c := cmp.Compare(v.Minor, w.Minor); c != 0 {
		return c
	}
	return cmp.Compare(v.Patch, w.Patch)
}
