package protocol

import (
	"testing"
	"unicode"
	"unicode/utf8"
)

// clientMessages is one value of each message a client sends with data;
// the server unpacks a message into one of these.
func clientMessages() []any {
	return []any{
		&Hello{}, &Intent{}, &Create{}, &Join{}, &Ready{}, &Vote{}, &Explain{}, &WaitTurn{},
		&Load{}, &Presence{}, &RollbackTo{}, &RollbackVoteAnswer{}, &Bot{}, &Swap{}, &BanCard{}, &PickCard{},
	}
}

// FuzzDecode: any bytes a client sends decode or fail, and unpack into
// every client message or fail; none panics (GR-73). Names and dice
// from a hello keep the checks' own promises.
func FuzzDecode(f *testing.F) {
	f.Add([]byte(`{"type":"hello","id":1,"data":{"protocol":1,"name":"Ann","dice":"d6_red","sets":["b2"]}}`))
	f.Add([]byte(`{"type":"intent","id":2,"data":{"intent":{"kind":3,"objects":[1,2],"choice":-1}}}`))
	f.Add([]byte(`{"type":"create","id":3,"data":{"seats":4,"sets":["b2","r"],"password":"x","options":{"rollback":"soft","picking":"draft","ban_rounds":1}}}`))
	f.Add([]byte(`{"type":"rollback","id":4,"data":{"step":-9223372036854775808,"ask":true}}`))
	f.Add([]byte(`{"type":"hello","id":5,"data":{"name":"\ud800\u200d\U0001f468 "}}`))
	f.Add([]byte(`{"type":"x","data":null}`))
	f.Add([]byte(`[1,2]`))
	f.Fuzz(func(t *testing.T, msg []byte) {
		e, err := Decode(msg)
		if err != nil {
			return
		}
		for _, v := range clientMessages() {
			_ = e.Unpack(v) //nolint:errcheck // only a panic fails
		}
		var h Hello
		if e.Unpack(&h) != nil {
			return
		}
		checkName(t, h.Name)
		if d := CleanDice(h.Dice); d != "" && d != h.Dice {
			t.Errorf("CleanDice(%q) = %q: it keeps an id or drops it", h.Dice, d)
		}
	})
}

// FuzzCleanName: the name checks on any string.
func FuzzCleanName(f *testing.F) {
	for _, s := range []string{
		"Ann", " Ann ", "", "Ann\u200b", "\u202eAnn\ufeff", "\U0001f468\u200d\U0001f4bb",
		"A\U000e0067", "\xff", "\U000e0020\u200d\U0001f600", "Я12345678901234567890",
	} {
		f.Add(s)
	}
	f.Fuzz(checkName)
}

// checkName: CleanName is idempotent and keeps only names its doc
// allows; DropFormat leaves no format character that CleanName refuses
// (its doc), so a saved name it fixes then passes CleanName.
func checkName(t *testing.T, name string) {
	t.Helper()
	if clean, ok := CleanName(name); ok {
		again, ok2 := CleanName(clean)
		if !ok2 || again != clean {
			t.Errorf("CleanName(%q) = %q, but CleanName of that = %q, %v", name, clean, again, ok2)
		}
		if n := utf8.RuneCountInString(clean); n == 0 || n > MaxName {
			t.Errorf("CleanName(%q) = %q, %d characters", name, clean, n)
		}
		for _, r := range clean {
			if unicode.IsControl(r) {
				t.Errorf("CleanName(%q) = %q keeps control character %U", name, clean, r)
			}
		}
	}
	if !utf8.ValidString(name) {
		return
	}
	dropped := DropFormat(name)
	if _, ok := CleanName(dropped); ok {
		return
	}
	// Refused: then for a reason other than a format character.
	for _, r := range dropped {
		if unicode.Is(unicode.Cf, r) {
			if _, ok := CleanName(withoutFormat(dropped)); ok {
				t.Errorf("DropFormat(%q) = %q, still refused for a format character", name, dropped)
			}
			return
		}
	}
}

// withoutFormat drops every format character, emoji parts too.
func withoutFormat(s string) string {
	out := []rune{}
	for _, r := range s {
		if !unicode.Is(unicode.Cf, r) {
			out = append(out, r)
		}
	}
	return string(out)
}
