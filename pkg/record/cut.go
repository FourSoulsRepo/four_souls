package record

import (
	"encoding/binary"
	"errors"
	"fmt"
	"os"
)

// Mark is where a record stood at a flush, on disk: the file's size and
// the open gzip part's sum and length. A server that crashed has a file
// whose last part has no end; Cut gives it its end at the mark, so
// Append can add a part again (GR-27, GR-28).
type Mark struct {
	Size int64  `json:"size"`
	CRC  uint32 `json:"crc"`
	Len  uint32 `json:"len"`
}

// Mark flushes every queued line, syncs the file to disk and says where
// the record stands. Call it from the goroutine that queues the lines.
func (w *Writer) Mark() (Mark, error) {
	if err := w.Flush(); err != nil {
		return Mark{}, err
	}
	// The writer goroutine is idle until the next line: the stream's
	// sums are the flushed bytes'.
	if err := w.f.Sync(); err != nil {
		return Mark{}, fmt.Errorf("record: %w", err)
	}
	info, err := w.f.Stat()
	if err != nil {
		return Mark{}, fmt.Errorf("record: %w", err)
	}
	return Mark{Size: info.Size(), CRC: w.gz.crc, Len: w.gz.size}, nil
}

// lastBlock ends a deflate stream after a sync flush: an empty final
// stored block.
var lastBlock = []byte{0x01, 0x00, 0x00, 0xff, 0xff}

// ErrShort means a record is shorter than its mark: what the mark
// counts never reached the disk.
var ErrShort = errors.New("record: the file is shorter than its mark")

// Cut drops whatever a record has after m and ends its open gzip part
// there. Steps written after the mark belong to a game the crash lost.
func Cut(path string, m Mark) error {
	f, err := os.OpenFile(path, os.O_WRONLY, 0o600) //nolint:gosec // the server names the file
	if err != nil {
		return fmt.Errorf("record: %w", err)
	}
	info, err := f.Stat()
	if err == nil && info.Size() < m.Size {
		err = ErrShort
	}
	if err == nil {
		err = f.Truncate(m.Size)
	}
	if err == nil {
		end := binary.LittleEndian.AppendUint32(append([]byte(nil), lastBlock...), m.CRC)
		end = binary.LittleEndian.AppendUint32(end, m.Len)
		_, err = f.WriteAt(end, m.Size)
	}
	if err == nil {
		err = f.Sync()
	}
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err != nil && !errors.Is(err, ErrShort) {
		return fmt.Errorf("record: %w", err)
	}
	return err
}
