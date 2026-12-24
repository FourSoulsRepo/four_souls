package version

import "testing"

// TestParse: X.Y.Z of ASCII digits, then nothing or a raw suffix that
// starts with - or + (semver.org items 2, 9 and 10); no v (GR-67).
func TestParse(t *testing.T) {
	for _, tc := range []struct {
		in   string
		want Semver
		ok   bool
	}{
		{"1.2.3", Semver{1, 2, 3, ""}, true},
		{"0.10.0", Semver{0, 10, 0, ""}, true},
		{"1.2.3-test.1", Semver{1, 2, 3, "-test.1"}, true},
		{"1.2.3+build", Semver{1, 2, 3, "+build"}, true},
		{"1.2.3-rc+b", Semver{1, 2, 3, "-rc+b"}, true},
		{"v1.2.3", Semver{}, false},
		{"1.2", Semver{}, false},
		{"1.2.3.4", Semver{}, false},
		{"1..3", Semver{}, false},
		{"1.x.3", Semver{}, false},
		{"1.2.٣", Semver{}, false}, // an Arabic-Indic digit is not ASCII
		{"dev", Semver{}, false},
		{"", Semver{}, false},
		{"99999999999999999999.0.0", Semver{}, false},
	} {
		got, ok := Parse(tc.in)
		if ok != tc.ok || got != tc.want {
			t.Errorf("Parse(%q) = %+v, %v; want %+v, %v", tc.in, got, ok, tc.want, tc.ok)
		}
	}
}

// TestCompare: numbers in order, major first; the suffix does not count.
func TestCompare(t *testing.T) {
	for _, tc := range []struct {
		a, b string
		want int
	}{
		{"1.0.0", "0.99.99", 1},
		{"0.4.10", "0.4.9", 1},
		{"0.4.2", "0.5.0", -1},
		{"0.4.2", "0.4.2-test", 0},
		{"0.4.2+b", "0.4.2", 0},
	} {
		a, _ := Parse(tc.a)
		b, _ := Parse(tc.b)
		if got := a.Compare(b); got != tc.want {
			t.Errorf("%s vs %s: %d, want %d", tc.a, tc.b, got, tc.want)
		}
	}
}
