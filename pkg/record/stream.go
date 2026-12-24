package record

import (
	"compress/flate"
	"encoding/binary"
	"fmt"
	"hash/crc32"
	"io"
	"sync"
)

// window is deflate's window: a match reaches at most this far back.
const window = 32 << 10

// prime is how much of the flushed bytes a stream keeps to prime the
// next flush with: half the window. Each flush compresses it again, so
// it costs CPU; on real lines 16 KB makes the file at most 5% larger
// than 32 KB and each flush 18% to 30% cheaper (35.10, GR-39).
const prime = 16 << 10

// maxKept is the most a stream's buffer keeps between flushes; a burst
// of lines that grew it more gives the memory back.
const maxKept = 4 * window

// gzipHeader opens a gzip part: deflate, no name, no time, unknown OS.
var gzipHeader = []byte{0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 255}

// stream writes one gzip part to a file, as gzip.Writer does, but keeps
// no compressor between flushes (34.18, EV-69). A gzip.Writer holds
// about 0.9 MB for its whole life; a room's record lives as long as its
// game. A stream keeps only the lines not yet flushed and the last
// prime bytes of those flushed. Each flush borrows a pooled compressor,
// primes it with those bytes so matches still reach the earlier lines,
// and writes the new lines as sync-flushed deflate blocks. The bytes are
// one plain gzip part, so every reader reads them as before.
type stream struct {
	out     io.Writer
	buf     []byte // the last flushed bytes (at most prime), then the waiting lines
	flushed int    // how many bytes at the start of buf were flushed
	crc     uint32 // of every line flushed
	size    uint32 // how many bytes were flushed, mod 2³²
	started bool   // the gzip header is written
	err     error  // the first write error; nothing more is written
}

// newStream starts a gzip part on out.
func newStream(out io.Writer) *stream {
	return &stream{out: out}
}

// Write queues p; Flush compresses it.
func (s *stream) Write(p []byte) (int, error) {
	s.buf = append(s.buf, p...)
	return len(p), nil
}

// waiting is how many bytes of lines wait for a flush.
func (s *stream) waiting() int {
	return len(s.buf) - s.flushed
}

// Flush writes the waiting lines to the file; the part stays open.
func (s *stream) Flush() error {
	if len(s.buf) == s.flushed {
		return nil
	}
	return s.deflate(false)
}

// Close writes the waiting lines, the last block and the gzip trailer.
func (s *stream) Close() error {
	return s.deflate(true)
}

// deflate compresses the waiting lines with a pooled compressor and
// writes them to the file in one write; last ends the deflate stream
// and adds the trailer. After a write error it writes nothing more, as
// gzip.Writer.
func (s *stream) deflate(last bool) error {
	if s.err != nil {
		return s.err
	}
	c := compressors.Get().(*compressor) //nolint:errcheck,forcetypeassert // the pool holds only these
	defer c.release()
	if !s.started {
		c.out.buf = append(c.out.buf, gzipHeader...)
	}
	lines := s.buf[s.flushed:]
	if err := c.compress(s.buf[:s.flushed], lines, last); err != nil {
		s.err = fmt.Errorf("record: %w", err)
		return s.err
	}
	s.crc = crc32.Update(s.crc, crc32.IEEETable, lines)
	s.size += uint32(len(lines)) //nolint:gosec // gzip keeps the size mod 2³²
	if last {
		c.out.buf = binary.LittleEndian.AppendUint32(c.out.buf, s.crc)
		c.out.buf = binary.LittleEndian.AppendUint32(c.out.buf, s.size)
	}
	if _, err := s.out.Write(c.out.buf); err != nil {
		s.err = fmt.Errorf("record: %w", err)
		return s.err
	}
	s.started = true
	keep := s.buf[len(s.buf)-min(len(s.buf), prime):]
	if cap(s.buf) > maxKept {
		s.buf = append([]byte(nil), keep...)
	} else {
		s.buf = s.buf[:copy(s.buf, keep)]
	}
	s.flushed = len(s.buf)
	return nil
}

// compressor is a deflate writer into a buffer that can be switched
// off: it is primed with the earlier bytes, which are not kept.
type compressor struct {
	fw  *flate.Writer
	out sink
}

// compressors are shared by every record; one is in use only during a
// flush.
var compressors = sync.Pool{New: func() any {
	c := &compressor{}
	fw, err := flate.NewWriter(&c.out, flate.DefaultCompression)
	if err != nil {
		panic(err) // the level is valid
	}
	c.fw = fw
	return c
}}

// compress adds lines to the buffer as deflate blocks that may refer
// back into before: the bytes the reader already has, just ahead of
// lines.
func (c *compressor) compress(before, lines []byte, last bool) error {
	c.out.off = true
	c.fw.Reset(&c.out)
	if len(before) > 0 {
		if _, err := c.fw.Write(before); err != nil {
			return err //nolint:wrapcheck // deflate wraps it
		}
		if err := c.fw.Flush(); err != nil {
			return err //nolint:wrapcheck // deflate wraps it
		}
	}
	c.out.off = false
	if _, err := c.fw.Write(lines); err != nil {
		return err //nolint:wrapcheck // deflate wraps it
	}
	if last {
		return c.fw.Close() //nolint:wrapcheck // deflate wraps it
	}
	return c.fw.Flush() //nolint:wrapcheck // deflate wraps it
}

// release empties the buffer and puts the compressor back in the pool;
// one that a burst grew past maxKept is left to the collector.
func (c *compressor) release() {
	if cap(c.out.buf) > maxKept {
		return
	}
	c.out.buf = c.out.buf[:0]
	compressors.Put(c)
}

// sink keeps what is written to it, unless it is off.
type sink struct {
	buf []byte
	off bool
}

func (s *sink) Write(p []byte) (int, error) {
	if !s.off {
		s.buf = append(s.buf, p...)
	}
	return len(p), nil
}
