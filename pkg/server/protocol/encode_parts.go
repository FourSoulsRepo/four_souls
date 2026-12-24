package protocol

import (
	"encoding/json"
	"strconv"

	engine "github.com/FourSoulsRepo/rules_engine"
)

// The hand-written encoders of the smaller parts of an update (GR-43):
// messages, stack items, counters, stats, aims and blocks. Each writes
// the bytes encoding/json writes for its type; FuzzAppendUpdate and the
// golden tests compare them.

// closeOptional ends an object whose fields, from mark on, were each
// written with a leading comma: the first comma becomes the brace. With
// no field it is {}, as encoding/json writes an object of omitted fields.
func closeOptional(b []byte, mark int) []byte {
	if len(b) == mark {
		return append(b, "{}"...)
	}
	b[mark] = '{'
	return append(b, '}')
}

// appendList writes a list with each, one item at a time; nil is
// null, as encoding/json writes a nil slice; an empty list is [].
func appendList[T any](b []byte, xs []T, each func([]byte, T) []byte) []byte {
	if xs == nil {
		return append(b, "null"...)
	}
	b = append(b, '[')
	for i, x := range xs {
		if i > 0 {
			b = append(b, ',')
		}
		b = each(b, x)
	}
	return append(b, ']')
}

// appendIntList writes a list of numbers; nil is null.
func appendIntList[T ~int](b []byte, ns []T) []byte {
	if ns == nil {
		return append(b, "null"...)
	}
	b = append(b, '[')
	for i, n := range ns {
		if i > 0 {
			b = append(b, ',')
		}
		b = strconv.AppendInt(b, int64(n), 10)
	}
	return append(b, ']')
}

// appendStrings writes a list of strings; nil is null.
func appendStrings[T ~string](b []byte, ss []T) []byte {
	if ss == nil {
		return append(b, "null"...)
	}
	b = append(b, '[')
	for i, s := range ss {
		if i > 0 {
			b = append(b, ',')
		}
		b = appendString(b, string(s))
	}
	return append(b, ']')
}

// appendMsg writes a line for the player: its key and its values, each
// left out when empty (omitzero, omitempty).
func appendMsg(b []byte, m engine.Msg) []byte {
	mark := len(b)
	if name := m.Key.String(); name != "" {
		b = append(b, `,"key":`...)
		b = appendString(b, name)
	}
	if len(m.Args) > 0 {
		b = append(b, `,"args":`...)
		b = appendArgs(b, m.Args)
	}
	return closeOptional(b, mark)
}

// appendMsgs writes a list of lines; nil is null.
func appendMsgs(b []byte, ms []engine.Msg) []byte {
	if ms == nil {
		return append(b, "null"...)
	}
	b = append(b, '[')
	for i, m := range ms {
		if i > 0 {
			b = append(b, ',')
		}
		b = appendMsg(b, m)
	}
	return append(b, ']')
}

// appendArgs writes a message's values as one object, as Args.MarshalJSON
// does: the four kinds the engine makes in place, any other value by
// encoding/json.
func appendArgs(b []byte, args engine.Args) []byte {
	b = append(b, '{')
	for i, a := range args {
		if i > 0 {
			b = append(b, ',')
		}
		b = appendString(b, a.Name)
		b = append(b, ':')
		switch v := a.Value.(type) {
		case int:
			b = strconv.AppendInt(b, int64(v), 10)
		case string:
			b = appendString(b, v)
		case engine.CardValue:
			b = append(b, `{"card":`...)
			b = appendString(b, string(v.Card))
			b = append(b, '}')
		case engine.PlayerValue:
			b = append(b, `{"player":`...)
			b = strconv.AppendInt(b, int64(v.Player), 10)
			b = append(b, '}')
		default:
			b = appendMarshaled(b, "", v)
		}
	}
	return append(b, '}')
}

// appendCounters writes the counters on a card or player; nil is null.
func appendCounters(b []byte, cs []engine.Counter) []byte {
	if cs == nil {
		return append(b, "null"...)
	}
	b = append(b, '[')
	for i, c := range cs {
		if i > 0 {
			b = append(b, ',')
		}
		b = append(b, '{')
		if c.Name != "" {
			b = append(b, `"name":`...)
			b = appendString(b, c.Name)
			b = append(b, ',')
		}
		b = append(b, `"count":`...)
		b = strconv.AppendInt(b, int64(c.Count), 10)
		b = append(b, '}')
	}
	return append(b, ']')
}

// appendStats writes a monster's live and printed stats.
func appendStats(b []byte, s engine.MonsterStats) []byte {
	b = append(b, `{"hp":`...)
	b = strconv.AppendInt(b, int64(s.HP), 10)
	b = append(b, `,"dc":`...)
	b = strconv.AppendInt(b, int64(s.DC), 10)
	b = append(b, `,"atk":`...)
	b = strconv.AppendInt(b, int64(s.ATK), 10)
	b = append(b, `,"printed_hp":`...)
	b = strconv.AppendInt(b, int64(s.PrintedHP), 10)
	b = append(b, `,"printed_dc":`...)
	b = strconv.AppendInt(b, int64(s.PrintedDC), 10)
	b = append(b, `,"printed_atk":`...)
	b = strconv.AppendInt(b, int64(s.PrintedATK), 10)
	if len(s.Sources) > 0 {
		b = append(b, `,"sources":`...)
		b = appendStatSources(b, s.Sources)
	}
	if len(s.Rewards) > 0 {
		b = append(b, `,"rewards":[`...)
		for i, r := range s.Rewards {
			if i > 0 {
				b = append(b, ',')
			}
			b = append(b, `{"kind":`...)
			b = appendString(b, r.Kind)
			b = appendIntIfSet(b, "amount", r.Amount)
			if r.Roll {
				b = append(b, `,"roll":true`...)
			}
			b = append(b, '}')
		}
		b = append(b, ']')
	}
	return append(b, '}')
}

// appendStatSources writes why stats changed; nil is null. Every field of
// a source may be left out.
func appendStatSources(b []byte, ss []engine.StatSourceView) []byte {
	if ss == nil {
		return append(b, "null"...)
	}
	b = append(b, '[')
	for i, s := range ss {
		if i > 0 {
			b = append(b, ',')
		}
		mark := len(b)
		if s.Stat != "" {
			b = append(b, `,"stat":`...)
			b = appendString(b, s.Stat)
		}
		b = appendIntIfSet(b, "source", int(s.Source))
		if s.Card != "" {
			b = append(b, `,"card":`...)
			b = appendString(b, string(s.Card))
		}
		b = appendIntIfSet(b, "amount", s.Amount)
		if s.Lasts != "" {
			b = append(b, `,"lasts":`...)
			b = appendString(b, s.Lasts)
		}
		if !s.When.IsZero() {
			b = append(b, `,"when":`...)
			b = appendMsg(b, s.When)
		}
		if s.Everyone {
			b = append(b, `,"everyone":true`...)
		}
		if len(s.Numbers) > 0 {
			b = append(b, `,"numbers":`...)
			b = appendIntList(b, s.Numbers)
		}
		b = closeOptional(b, mark)
	}
	return append(b, ']')
}

// appendAbilityRef writes which ability of which card.
func appendAbilityRef(b []byte, a engine.AbilityRef) []byte {
	b = append(b, `{"card":`...)
	b = appendString(b, string(a.Card))
	b = append(b, `,"index":`...)
	b = strconv.AppendInt(b, int64(a.Index), 10)
	if a.Lingering {
		b = append(b, `,"lingering":true`...)
	}
	return append(b, '}')
}

// appendStack writes the stack; nil is null, an empty list is [].
func appendStack(b []byte, st []engine.StackItem) []byte {
	if st == nil {
		return append(b, "null"...)
	}
	b = append(b, '[')
	for i := range st {
		if i > 0 {
			b = append(b, ',')
		}
		b = appendStackItem(b, &st[i])
	}
	return append(b, ']')
}

// appendStackItem writes one stack item in its struct order.
func appendStackItem(b []byte, it *engine.StackItem) []byte {
	b = append(b, `{"id":`...)
	b = strconv.AppendInt(b, int64(it.ID), 10)
	b = append(b, `,"kind":`...)
	b = strconv.AppendInt(b, int64(it.Kind), 10)
	b = append(b, `,"controller":`...)
	b = strconv.AppendInt(b, int64(it.Controller), 10)
	b = append(b, `,"source":`...)
	b = strconv.AppendInt(b, int64(it.Source), 10)
	if len(it.Noted) > 0 {
		b = append(b, `,"noted":`...)
		b = appendIntList(b, it.Noted)
	}
	if it.Chose {
		b = append(b, `,"chose":true`...)
	}
	if it.Card != "" {
		b = append(b, `,"card":`...)
		b = appendString(b, string(it.Card))
	}
	b = appendIntIfSet(b, "roll", it.Roll)
	b = appendIntIfSet(b, "amount", it.Amount)
	if !it.Label.IsZero() {
		b = append(b, `,"label":`...)
		b = appendMsg(b, it.Label)
	}
	b = append(b, `,"target":{`...)
	if it.Target.Object != 0 {
		b = append(b, `"object":`...)
		b = strconv.AppendInt(b, int64(it.Target.Object), 10)
		b = append(b, ',')
	}
	b = append(b, `"player":`...)
	b = strconv.AppendInt(b, int64(it.Target.Player), 10)
	if it.Target.IsPlayer {
		b = append(b, `,"is_player":true`...)
	}
	b = append(b, '}')
	if it.Attack {
		b = append(b, `,"attack":true`...)
	}
	b = append(b, `,"ability":`...)
	b = appendAbilityRef(b, it.Ability)
	b = appendIntIfSet(b, "mode", it.Mode)
	if len(it.Targets) > 0 {
		b = append(b, `,"targets":[`...)
		for i, t := range it.Targets {
			if i > 0 {
				b = append(b, ',')
			}
			b = append(b, `{"kind":`...)
			b = strconv.AppendInt(b, int64(t.Kind), 10)
			b = append(b, `,"player":`...)
			b = strconv.AppendInt(b, int64(t.Player), 10)
			b = appendIntIfSet(b, "object", int(t.Object))
			b = appendIntIfSet(b, "stack_id", t.StackID)
			if t.Spent {
				b = append(b, `,"spent":true`...)
			}
			b = append(b, '}')
		}
		b = append(b, ']')
	}
	b = append(b, `,"roll_for":`...)
	b = appendAbilityRef(b, it.RollFor)
	b = appendIntIfSet(b, "roll_result", it.RollResult)
	b = appendIntIfSet(b, "event_player", int(it.EventPlayer))
	b = appendIntIfSet(b, "event_amount", it.EventAmount)
	b = appendIntIfSet(b, "event_stack", it.EventStack)
	b = appendIntIfSet(b, "event_object", int(it.EventObject))
	b = appendIntIfSet(b, "event_source", int(it.EventSource))
	b = appendIntIfSet(b, "event_by", it.EventBy)
	b = appendIntIfSet(b, "reward", it.Reward)
	b = appendIntIfSet(b, "checked", it.Checked)
	if it.Text != "" {
		b = append(b, `,"text":`...)
		b = appendString(b, it.Text)
	}
	if it.SourceCard != "" {
		b = append(b, `,"source_card":`...)
		b = appendString(b, string(it.SourceCard))
	}
	if it.TargetCard != "" {
		b = append(b, `,"target_card":`...)
		b = appendString(b, string(it.TargetCard))
	}
	if len(it.Sources) > 0 {
		b = append(b, `,"sources":`...)
		b = appendStatSources(b, it.Sources)
	}
	b = appendIntIfSet(b, "final", it.Final)
	return append(b, '}')
}

// appendOptions writes target options; nil is null. An outcome is rare
// and is written by encoding/json.
func appendOptions(b []byte, os []engine.OptionView) []byte {
	if os == nil {
		return append(b, "null"...)
	}
	b = append(b, '[')
	for i, o := range os {
		if i > 0 {
			b = append(b, ',')
		}
		b = append(b, '{')
		if o.Object != 0 {
			b = append(b, `"object":`...)
			b = strconv.AppendInt(b, int64(o.Object), 10)
			b = append(b, ',')
		}
		b = append(b, `"player":`...)
		b = strconv.AppendInt(b, int64(o.Player), 10)
		if o.IsPlayer {
			b = append(b, `,"is_player":true`...)
		}
		if o.Deck {
			b = append(b, `,"deck":true`...)
		}
		b = appendIntIfSet(b, "stack_id", o.StackID)
		if o.Outcome != nil {
			b = appendMarshaled(b, `,"outcome":`, o.Outcome)
		}
		if o.Price != nil {
			b = append(b, `,"price":`...)
			b = strconv.AppendInt(b, int64(*o.Price), 10)
		}
		b = append(b, '}')
	}
	return append(b, ']')
}

// appendAims writes the first target options of the allowed intents.
func appendAims(b []byte, as []engine.Aim) []byte {
	if as == nil {
		return append(b, "null"...)
	}
	b = append(b, '[')
	for i, a := range as {
		if i > 0 {
			b = append(b, ',')
		}
		b = append(b, `{"intent":`...)
		b = strconv.AppendInt(b, int64(a.Intent), 10)
		b = append(b, `,"targets":`...)
		b = appendOptions(b, a.Targets)
		if !a.Reason.IsZero() {
			b = append(b, `,"reason":`...)
			b = appendMsg(b, a.Reason)
		}
		b = append(b, '}')
	}
	return append(b, ']')
}

// appendBlocks writes what a player can't do and why.
func appendBlocks(b []byte, bs []engine.Block) []byte {
	if bs == nil {
		return append(b, "null"...)
	}
	b = append(b, '[')
	for i, k := range bs {
		if i > 0 {
			b = append(b, ',')
		}
		b = append(b, `{"kind":`...)
		b = strconv.AppendInt(b, int64(k.Kind), 10)
		b = append(b, `,"object":`...)
		b = strconv.AppendInt(b, int64(k.Object), 10)
		b = append(b, `,"reason":`...)
		b = appendMsg(b, k.Reason)
		b = append(b, '}')
	}
	return append(b, ']')
}

// appendMarshaled writes key and then v as encoding/json writes it. An
// error cannot happen for the types passed here.
func appendMarshaled(b []byte, key string, v any) []byte {
	raw, err := json.Marshal(v)
	if err != nil {
		panic(err) // our own plain types always marshal
	}
	b = append(b, key...)
	return append(b, raw...)
}
