package protocol

import (
	"encoding/json"
	"reflect"
	"slices"
	"testing"

	engine "github.com/FourSoulsRepo/rules_engine"
)

// filler sets the fields of a value from a byte stream, by reflection, so
// the encoder meets every field of every type in an update (GR-43,
// 19.311). With all set it sets every field, each list to two items.
type filler struct {
	data []byte
	pos  int
	all  bool
}

// next is the next byte; past the end, zero.
func (f *filler) next() byte {
	if f.pos >= len(f.data) {
		return 0
	}
	f.pos++
	return f.data[f.pos-1]
}

// small is a number from -128 to 127.
func (f *filler) small() int { return int(f.next()) - 128 }

// fillStrings need care in JSON: escapes, HTML, U+2028, bad UTF-8.
var fillStrings = []string{"", "a", "the_d6", `q"b\`, "<b>&</b>", "line\u2028x", "tab\t\n", "\xff\xfe", "héllo", "\x00\x1f"}

var (
	keyType = reflect.TypeFor[engine.Key]()
	argType = reflect.TypeFor[engine.Arg]()
)

func (f *filler) str() string {
	if f.all {
		return fillStrings[3+int(f.next())%(len(fillStrings)-3)]
	}
	return fillStrings[int(f.next())%len(fillStrings)]
}

func (f *filler) fill(v reflect.Value, depth int) {
	switch v.Type() {
	case keyType:
		k, ok := v.Addr().Interface().(*engine.Key)
		if s := f.str(); ok && s != "" {
			if err := k.UnmarshalText([]byte(s)); err != nil {
				panic(err) // a key's text never fails
			}
		}
		return
	case argType:
		a, ok := v.Addr().Interface().(*engine.Arg)
		if !ok {
			return
		}
		a.Name = f.str()
		switch f.next() % 6 {
		case 0:
			a.Value = f.small()
		case 1:
			a.Value = f.str()
		case 2:
			a.Value = engine.CardValue{Card: engine.CardRef(f.str())}
		case 3:
			a.Value = engine.PlayerValue{Player: engine.PlayerID(f.small())}
		case 4:
			a.Value = 1.5 // a kind the engine does not make: encoding/json
		default:
			a.Value = nil
		}
		return
	}
	switch v.Kind() { //nolint:exhaustive // the kinds an update holds
	case reflect.Bool:
		v.SetBool(f.all || f.next()&1 == 1)
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		n := int64(f.small())
		if f.all && n == 0 {
			n = 7
		}
		v.SetInt(n)
	case reflect.String:
		v.SetString(f.str())
	case reflect.Pointer:
		if depth <= 0 || (!f.all && f.next()&1 == 0) {
			return
		}
		v.Set(reflect.New(v.Type().Elem()))
		f.fill(v.Elem(), depth-1)
	case reflect.Slice:
		n := 2
		if !f.all {
			k := int(f.next() % 5) // 0: nil, 1: empty, 2–4: 1–3 items
			if k == 0 {
				return
			}
			n = k - 1
		}
		if depth <= 0 {
			n = 0
		}
		v.Set(reflect.MakeSlice(v.Type(), n, n))
		for i := range n {
			f.fill(v.Index(i), depth-1)
		}
	case reflect.Array:
		for i := range v.Len() {
			f.fill(v.Index(i), depth)
		}
	case reflect.Struct:
		for i := range v.NumField() {
			if v.Type().Field(i).IsExported() {
				f.fill(v.Field(i), depth)
			}
		}
	}
}

// filledUpdate is an update filled from data, or with every field set.
func filledUpdate(data []byte, all bool) Update {
	var u Update
	f := &filler{data: data, all: all}
	f.fill(reflect.ValueOf(&u).Elem(), 6)
	return u
}

// unsetFields lists the exported fields that are zero everywhere under
// v. open are the types around v: a type inside itself (an outcome's
// Declined) has no new fields.
func unsetFields(v reflect.Value, at string, set map[string]bool, open ...reflect.Type) {
	switch v.Kind() { //nolint:exhaustive // the kinds an update holds
	case reflect.Pointer:
		if !v.IsNil() {
			unsetFields(v.Elem(), at, set, open...)
		}
	case reflect.Slice, reflect.Array:
		for i := range v.Len() {
			unsetFields(v.Index(i), at, set, open...)
		}
	case reflect.Struct:
		if v.Type() == keyType || slices.Contains(open, v.Type()) {
			return
		}
		open = append(slices.Clip(open), v.Type())
		for i := range v.NumField() {
			sf := v.Type().Field(i)
			if !sf.IsExported() {
				continue
			}
			name := at + "." + sf.Name
			if _, ok := set[name]; !ok {
				set[name] = false
			}
			if !v.Field(i).IsZero() {
				set[name] = true
			}
			unsetFields(v.Field(i), name, set, open...)
		}
	}
}

// TestFullUpdateSetsEveryField: the filled update sets each field of each
// type it holds, and encodes to the bytes encoding/json writes. A field
// the engine adds later fails here until the encoder writes it (19.311:
// random_attack and waiting.players were never sent).
func TestFullUpdateSetsEveryField(t *testing.T) {
	u := filledUpdate(nil, true)
	set := map[string]bool{}
	unsetFields(reflect.ValueOf(u), "Update", set)
	for name, ok := range set {
		if !ok {
			t.Errorf("the filled update leaves %s unset", name)
		}
	}
	if len(set) < 200 {
		t.Errorf("only %d fields walked; the walk is broken", len(set))
	}
	checkSameAsJSON(t, u)
}

// TestMissedFieldsSent: the two fields the encoder used to drop are on
// the wire (19.311). encoding/json is the reference (ADR 006).
func TestMissedFieldsSent(t *testing.T) {
	u := Update{View: engine.GameView{RandomAttack: true, Waiting: engine.Prompt{Players: []engine.PlayerID{1, 2}}}}
	checkSameAsJSON(t, u)
}

// checkSameAsJSON fails when the hand-written update differs from the
// bytes encoding/json writes.
func checkSameAsJSON(t *testing.T, u Update) {
	t.Helper()
	want, err := json.Marshal(u)
	if err != nil {
		t.Fatal(err)
	}
	if got := appendUpdate(nil, u); string(got) != string(want) {
		t.Errorf("update:\n got %s\nwant %s", got, want)
	}
}

// FuzzAppendUpdate fills updates from the fuzz bytes: nil and empty
// lists, missing pointers, strings that need escapes, every kind of
// message value. Each must encode as encoding/json encodes it (GR-43).
func FuzzAppendUpdate(f *testing.F) {
	f.Add([]byte{})
	f.Add([]byte{1, 2, 3, 4, 5, 6, 7, 8, 9})
	f.Add([]byte("\xff\x03\x02\x01\x04\x04\x04\x01\x03\x05\x07\x09\x0b"))
	seed := make([]byte, 512)
	for i := range seed {
		seed[i] = byte((i*37 + 11) % 256)
	}
	f.Add(seed)
	f.Fuzz(func(t *testing.T, data []byte) {
		checkSameAsJSON(t, filledUpdate(data, false))
	})
}
