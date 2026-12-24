package protocol

import "strconv"

// appendUpdate writes an update as encoding/json writes it: the fields in
// struct order, each with its omitempty rule (18.17). The view is written
// by hand; the other parts by encoding/json.
func appendUpdate(b []byte, u Update) []byte {
	b = append(b, `{"step":`...)
	b = strconv.AppendInt(b, int64(u.Step), 10)
	b = append(b, `,"events":`...)
	b = appendList(b, u.Events, appendEvent)
	b = append(b, `,"view":`...)
	b = appendView(b, u.View)
	b = append(b, `,"allowed":`...)
	b = appendIntents(b, u.Allowed)
	if len(u.Aims) > 0 {
		b = append(b, `,"aims":`...)
		b = appendAims(b, u.Aims)
	}
	if len(u.Blocked) > 0 {
		b = append(b, `,"blocked":`...)
		b = appendBlocks(b, u.Blocked)
	}
	b = append(b, `,"seats":`...)
	b = appendSeats(b, u.Seats)
	if u.Deadline != 0 {
		b = append(b, `,"deadline":`...)
		b = strconv.AppendInt(b, u.Deadline, 10)
	}
	if u.WaitTurn {
		b = append(b, `,"wait_turn":true`...)
	}
	if u.Pause != nil {
		b = appendMarshaled(b, `,"pause":`, u.Pause)
	}
	if u.RollbackMode != "" {
		b = append(b, `,"rollback_mode":`...)
		b = appendString(b, u.RollbackMode)
	}
	if u.RollbackFrom != 0 {
		b = append(b, `,"rollback_from":`...)
		b = strconv.AppendInt(b, int64(u.RollbackFrom), 10)
	}
	if u.Rollback != nil {
		b = appendMarshaled(b, `,"rollback":`, u.Rollback)
	}
	if u.RollbackLast != nil {
		b = appendMarshaled(b, `,"rollback_last":`, u.RollbackLast)
	}
	if u.RollbackVote != nil {
		b = appendMarshaled(b, `,"rollback_vote":`, u.RollbackVote)
	}
	if u.RollbackEnd != nil {
		b = appendMarshaled(b, `,"rollback_end":`, u.RollbackEnd)
	}
	if u.RollbackCut != 0 {
		b = append(b, `,"rollback_cut":`...)
		b = strconv.AppendInt(b, int64(u.RollbackCut), 10)
	}
	b = append(b, `,"you":`...)
	b = strconv.AppendInt(b, int64(u.You), 10)
	return append(b, '}')
}

// appendEnvelope writes the start of an envelope, as encoding/json writes
// Envelope: type, id when it is not 0, then the data key. The caller
// writes the data and the closing brace.
func appendEnvelope(b []byte, typ string, id int) []byte {
	b = append(b, `{"type":`...)
	b = appendString(b, typ)
	if id != 0 {
		b = append(b, `,"id":`...)
		b = strconv.AppendInt(b, int64(id), 10)
	}
	return append(b, `,"data":`...)
}
