package bot

import "testing"

// FuzzParseValues: any table file parses or fails, without a panic
// (GR-73); a table that parses has only known kinds, so newValues can
// index its means by kind.
func FuzzParseValues(f *testing.F) {
	f.Add(valuesJSON)
	f.Add([]byte(`{"Cards":[{"Key":"a_penny","Kind":"loot","Value":1.5}]}`))
	f.Add([]byte(`{"Cards":[{"Key":"x","Kind":"nope"}]}`))
	f.Add([]byte(`{"Cards":null}`))
	f.Fuzz(func(t *testing.T, data []byte) {
		vf, err := ParseValues(data)
		if err != nil {
			return
		}
		for _, e := range vf.Cards {
			if _, ok := parseKind(e.Kind); !ok {
				t.Fatalf("parsed a card %q of unknown kind %q", e.Key, e.Kind)
			}
		}
		_ = newValues(vf)
	})
}
