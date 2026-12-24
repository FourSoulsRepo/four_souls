package server

import (
	"slices"
	"testing"
)

// TestMailboxOrder: items come out in the order they went in, and a put
// never blocks, however many wait (GR-16).
func TestMailboxOrder(t *testing.T) {
	t.Parallel()
	var m mailbox[int]
	for i := range 1000 {
		if !m.put(i) {
			t.Fatalf("put %d refused on an open mailbox", i)
		}
	}
	select {
	case <-m.wait():
	default:
		t.Fatal("no signal while items wait")
	}
	got := m.take()
	if len(got) != 1000 || !slices.IsSorted(got) {
		t.Fatalf("took %d items, in order %v", len(got), slices.IsSorted(got))
	}
	if more := m.take(); len(more) != 0 {
		t.Errorf("a second take got %v, want none", more)
	}
}

// TestMailboxSignalAfterTake: a put after a take signals again, so the
// reader never misses an item.
func TestMailboxSignalAfterTake(t *testing.T) {
	t.Parallel()
	var m mailbox[string]
	m.put("a")
	<-m.wait()
	m.take()
	m.put("b")
	select {
	case <-m.wait():
	default:
		t.Fatal("no signal for the item put after the take")
	}
	if got := m.take(); !slices.Equal(got, []string{"b"}) {
		t.Errorf("took %v, want [b]", got)
	}
}

// TestMailboxClose: close returns what waits; later puts are refused,
// as the reader is gone.
func TestMailboxClose(t *testing.T) {
	t.Parallel()
	var m mailbox[int]
	m.put(1)
	m.put(2)
	if left := m.close(); !slices.Equal(left, []int{1, 2}) {
		t.Fatalf("close returned %v, want [1 2]", left)
	}
	if m.put(3) {
		t.Error("a put after close was taken")
	}
	if got := m.take(); len(got) != 0 {
		t.Errorf("take after close got %v", got)
	}
}
