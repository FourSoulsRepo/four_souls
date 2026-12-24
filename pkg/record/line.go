package record

import (
	"bytes"
	"strconv"
)

// appendStep appends s as one line, byte for byte as json.Encoder
// writes it with its defaults, without encoding/json (GR-38, 35.10).
// The encoder checks and re-formats each raw field: it drops spaces
// outside strings and escapes <, >, & and U+2028, U+2029. A field that
// is already in that form is copied as it is. Any other field, or a
// Kind that is not "step", returns false: the caller uses the encoder,
// which makes the same line or the same error as before.
func appendStep(b []byte, s Step) ([]byte, bool) {
	if s.Kind != "step" || !canonical(s.Intent) || !canonical(s.Events) || len(s.View) > 0 && !canonical(s.View) {
		return b, false
	}
	b = append(b, stepStart...)
	b = strconv.AppendInt(b, int64(s.N), 10)
	b = append(b, `,"intent":`...)
	b = append(b, s.Intent...)
	b = append(b, `,"events":`...)
	b = append(b, s.Events...)
	b = append(b, `,"checksum":`...)
	b = strconv.AppendUint(b, s.Checksum, 10)
	if len(s.View) > 0 { // omitempty
		b = append(b, `,"view":`...)
		b = append(b, s.View...)
	}
	return append(b, '}', '\n'), true
}

// maxDepth is how deep canonical follows nested objects and arrays;
// deeper JSON goes to the encoder, whose own limit is 10,000.
const maxDepth = 1000

// canonical tells whether raw is valid JSON that json.Encoder writes
// unchanged: no space outside strings, no <, > or &, no U+2028 or
// U+2029. Invalid UTF-8 in a string is fine: the encoder copies it too.
// False only means "let the encoder do it". Each part takes raw and
// the index it starts at, and returns where it ended; -1 is a refusal.
func canonical(raw []byte) bool {
	return value(raw, 0, 0) == len(raw)
}

func value(b []byte, i, depth int) int {
	if i >= len(b) || depth > maxDepth {
		return -1
	}
	switch b[i] {
	case '{':
		return object(b, i+1, depth+1)
	case '[':
		return array(b, i+1, depth+1)
	case '"':
		return str(b, i+1)
	case 't':
		return word(b, i, "true")
	case 'f':
		return word(b, i, "false")
	case 'n':
		return word(b, i, "null")
	}
	return number(b, i)
}

// object reads an object after its {.
func object(b []byte, i, depth int) int {
	if i < len(b) && b[i] == '}' {
		return i + 1
	}
	for {
		if i >= len(b) || b[i] != '"' {
			return -1
		}
		if i = str(b, i+1); i < 0 || i >= len(b) || b[i] != ':' {
			return -1
		}
		if i = value(b, i+1, depth); i < 0 || i >= len(b) {
			return -1
		}
		switch b[i] {
		case '}':
			return i + 1
		case ',':
			i++
		default:
			return -1
		}
	}
}

// array reads an array after its [.
func array(b []byte, i, depth int) int {
	if i < len(b) && b[i] == ']' {
		return i + 1
	}
	for {
		if i = value(b, i, depth); i < 0 || i >= len(b) {
			return -1
		}
		switch b[i] {
		case ']':
			return i + 1
		case ',':
			i++
		default:
			return -1
		}
	}
}

// plain marks the string bytes the encoder copies with no second look:
// not a quote, a backslash, a control byte, <, >, & or 0xE2 (which may
// start U+2028 or U+2029).
var plain = func() (t [256]bool) {
	for c := 0x20; c < 256; c++ {
		t[c] = true
	}
	for _, c := range []byte{'"', '\\', '<', '>', '&', 0xE2} {
		t[c] = false
	}
	return t
}()

// str reads a string after its opening quote.
func str(b []byte, i int) int {
	for {
		for i < len(b) && plain[b[i]] {
			i++
		}
		if i >= len(b) {
			return -1
		}
		switch b[i] {
		case '"':
			return i + 1
		case '\\':
			if i = escape(b, i); i < 0 {
				return -1
			}
		case 0xE2:
			if i+2 < len(b) && b[i+1] == 0x80 && b[i+2]&^1 == 0xA8 {
				return -1 // U+2028 or U+2029: escaped by the encoder
			}
			i++
		default:
			return -1 // invalid, or escaped by the encoder
		}
	}
}

// escape reads one escape sequence in a string, from its backslash.
func escape(b []byte, i int) int {
	if i+1 >= len(b) {
		return -1
	}
	switch b[i+1] {
	case '"', '\\', '/', 'b', 'f', 'n', 'r', 't':
		return i + 2
	case 'u':
		if i+6 > len(b) {
			return -1
		}
		for _, h := range b[i+2 : i+6] {
			if !isHex(h) {
				return -1
			}
		}
		return i + 6
	}
	return -1
}

func isHex(h byte) bool {
	return '0' <= h && h <= '9' || 'a' <= h && h <= 'f' || 'A' <= h && h <= 'F'
}

// word reads true, false or null.
func word(b []byte, i int, w string) int {
	if !bytes.HasPrefix(b[i:], []byte(w)) {
		return -1
	}
	return i + len(w)
}

// number reads -?(0|[1-9][0-9]*)(.[0-9]+)?([eE][+-]?[0-9]+)?.
func number(b []byte, i int) int {
	if i < len(b) && b[i] == '-' {
		i++
	}
	switch {
	case i < len(b) && b[i] == '0':
		i++
	case i < len(b) && '1' <= b[i] && b[i] <= '9':
		i = digits(b, i)
	default:
		return -1
	}
	if i < len(b) && b[i] == '.' {
		if i = digits(b, i+1); i < 0 {
			return -1
		}
	}
	if i < len(b) && (b[i] == 'e' || b[i] == 'E') {
		i++
		if i < len(b) && (b[i] == '+' || b[i] == '-') {
			i++
		}
		if i = digits(b, i); i < 0 {
			return -1
		}
	}
	return i
}

// digits reads one or more digits; -1 if there is none.
func digits(b []byte, i int) int {
	start := i
	for i < len(b) && '0' <= b[i] && b[i] <= '9' {
		i++
	}
	if i == start {
		return -1
	}
	return i
}
