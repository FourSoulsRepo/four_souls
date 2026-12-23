package server

import "sync"

// mailbox is a queue from one owner goroutine to another: put never
// blocks, so the hub and a room never wait on each other's full queue
// (GR-16). Items come out in the order they went in. The zero value is
// ready to use.
//
// It has no limit: only the hub and the rooms put into it, and only for
// events of a client or a game (an attach, a leave, a game's end), so it
// holds a few items at most.
type mailbox[T any] struct {
	mu     sync.Mutex
	items  []T
	closed bool
	ready  chan struct{} // holds one signal while items wait
}

// signal is the channel that has a value while items wait.
func (m *mailbox[T]) signal() chan struct{} {
	if m.ready == nil {
		m.ready = make(chan struct{}, 1)
	}
	return m.ready
}

// wait returns the channel to select on: it has a value while items
// wait; take them then.
func (m *mailbox[T]) wait() <-chan struct{} {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.signal()
}

// put adds v at the end. It reports false, and drops v, once the
// mailbox is closed: its reader is gone.
func (m *mailbox[T]) put(v T) bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.closed {
		return false
	}
	m.items = append(m.items, v)
	select {
	case m.signal() <- struct{}{}:
	default: // signalled already
	}
	return true
}

// take returns every waiting item, oldest first, and empties the box.
func (m *mailbox[T]) take() []T {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := m.items
	m.items = nil
	return out
}

// close refuses every later put and returns the items still waiting.
func (m *mailbox[T]) close() []T {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.closed = true
	out := m.items
	m.items = nil
	return out
}
