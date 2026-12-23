package update

import (
	"bufio"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// Download fetches the archive of the last Check, checks its SHA-256
// against SHA256SUMS.txt and unpacks it. progress may be nil.
// A wrong or missing hash drops the file.
//
// It holds the client's lock only to start and to finish, so Check and
// Cancel answer while it runs (GR-54). A second Download meanwhile gets
// ErrBusy. No bytes for StallTimeout end it with ErrStalled; Cancel ends
// it with ErrCanceled. A failed download removes its work folder.
func (c *Client) Download(ctx context.Context, progress Progress) error {
	job, err := c.startDownload(ctx)
	if err != nil {
		return err
	}
	defer job.cancel(nil)
	payload, err := c.fetch(job, progress)
	return c.endDownload(job, payload, err)
}

// download is one running Download: what the last Check found, its work
// folder, and the idle timer that cancels it.
type download struct {
	ctx      context.Context //nolint:containedctx // one download's own context
	cancel   context.CancelCauseFunc
	idle     *time.Timer
	stall    time.Duration
	asset    string
	assetURL string
	sumsURL  string
	dir      string
}

// touch is called on every read that brought bytes: the stall clock
// starts again.
func (d *download) touch() { d.idle.Reset(d.stall) }

func (c *Client) startDownload(ctx context.Context) (*download, error) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if err := c.identity(); err != nil {
		return nil, err
	}
	if c.running != nil {
		return nil, ErrBusy
	}
	if !c.last.CanInstall || c.assetURL == "" {
		return nil, ErrNotReady
	}
	c.payload = ""
	if c.sumsURL == "" {
		return nil, ErrNoSums
	}
	dir, err := c.newWorkDir()
	if err != nil {
		return nil, err
	}
	stall := c.StallTimeout
	if stall <= 0 {
		stall = defaultStall
	}
	jctx, cancel := context.WithCancelCause(ctx)
	job := &download{
		ctx: jctx, cancel: cancel, stall: stall,
		asset: c.last.Asset, assetURL: c.assetURL, sumsURL: c.sumsURL, dir: dir,
	}
	job.idle = time.AfterFunc(stall, func() { cancel(ErrStalled) })
	c.running = job
	return job, nil
}

// fetch downloads, checks and unpacks; it returns the payload's path.
func (c *Client) fetch(job *download, progress Progress) (string, error) {
	sums, err := c.getSmall(job, job.sumsURL)
	if err != nil {
		return "", fmt.Errorf("%w: %w", ErrNoSums, err)
	}
	want, err := checksumFor(string(sums), job.asset)
	if err != nil {
		return "", err
	}
	path := filepath.Join(job.dir, job.asset)
	got, err := c.getFile(job, job.assetURL, path, progress)
	// Unpacking reads no network; the stall clock stops here.
	job.idle.Stop()
	if err != nil {
		return "", err
	}
	if got != want {
		return "", fmt.Errorf("%w: %s: got %s, want %s", ErrChecksum, job.asset, got, want)
	}
	payload, err := unpack(path, filepath.Join(job.dir, "payload"), c.cfg.Name, c.cfg.GOOS)
	if rmErr := removeFile(path); err == nil && rmErr != nil {
		err = rmErr
	}
	return payload, err
}

// endDownload keeps a good payload, or names why the download stopped and
// removes its folder.
func (c *Client) endDownload(job *download, payload string, err error) error {
	job.idle.Stop()
	c.mu.Lock()
	defer c.mu.Unlock()
	c.running = nil
	if err == nil {
		c.payload = payload
		return nil
	}
	if cause := context.Cause(job.ctx); errors.Is(cause, ErrStalled) || errors.Is(cause, ErrCanceled) {
		err = fmt.Errorf("%w: %w", cause, err)
	}
	if rmErr := os.RemoveAll(job.dir); rmErr != nil {
		err = errors.Join(err, fmt.Errorf("update: %w", rmErr))
	}
	if c.workDir == job.dir {
		c.workDir = ""
	}
	return err
}

// Cancel stops a running Download; it returns ErrCanceled. It reports
// whether one was running.
func (c *Client) Cancel() bool {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.running == nil {
		return false
	}
	c.running.cancel(ErrCanceled)
	return true
}

func removeFile(path string) error {
	if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("update: %w", err)
	}
	return nil
}

// checksumFor finds the hash of exactly this file name.
// Lines are "<hash>  <name>" as sha256sum writes them.
func checksumFor(sums, name string) (string, error) {
	sc := bufio.NewScanner(strings.NewReader(sums))
	for sc.Scan() {
		fields := strings.Fields(sc.Text())
		if len(fields) != 2 {
			continue
		}
		sum, file := fields[0], strings.TrimPrefix(fields[1], "*")
		if file != name {
			continue
		}
		if _, err := hex.DecodeString(sum); err != nil || len(sum) != 64 {
			return "", fmt.Errorf("%w: bad line for %s in %s", ErrChecksum, name, sumsName)
		}
		return strings.ToLower(sum), nil
	}
	if err := sc.Err(); err != nil {
		return "", fmt.Errorf("update: %s: %w", sumsName, err)
	}
	return "", fmt.Errorf("%w: %s is not in %s", ErrChecksum, name, sumsName)
}

func (c *Client) getSmall(job *download, url string) ([]byte, error) {
	res, err := c.get(job.ctx, url)
	if err != nil {
		return nil, err
	}
	defer closeBody(res)
	if res.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("HTTP %d", res.StatusCode)
	}
	return io.ReadAll(io.LimitReader(&idleReader{r: res.Body, job: job}, 1<<20))
}

// idleReader tells the download each time bytes arrive (GR-54).
type idleReader struct {
	r   io.Reader
	job *download
}

func (i *idleReader) Read(p []byte) (int, error) {
	n, err := i.r.Read(p)
	if n > 0 {
		i.job.touch()
	}
	return n, err
}

// getFile saves url to dest and returns its SHA-256.
func (c *Client) getFile(job *download, url, dest string, progress Progress) (string, error) {
	res, err := c.get(job.ctx, url)
	if err != nil {
		return "", fmt.Errorf("update: download: %w", err)
	}
	defer closeBody(res)
	if res.StatusCode != http.StatusOK {
		return "", fmt.Errorf("update: download HTTP %d", res.StatusCode)
	}
	total := max(res.ContentLength, 0)
	if total > maxAssetBytes {
		return "", fmt.Errorf("%w: %d bytes", ErrTooLarge, total)
	}
	f, err := os.OpenFile(dest, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600) //nolint:gosec // our work folder
	if err != nil {
		return "", fmt.Errorf("update: %w", err)
	}
	h := sha256.New()
	pw := &progressWriter{report: progress, total: total, every: c.ProgressEvery}
	pw.call()
	n, err := io.Copy(io.MultiWriter(f, h, pw), io.LimitReader(&idleReader{r: res.Body, job: job}, maxAssetBytes+1))
	if cerr := f.Close(); err == nil {
		err = cerr
	}
	if err != nil {
		return "", fmt.Errorf("update: download: %w", err)
	}
	if n > maxAssetBytes {
		return "", fmt.Errorf("%w: over %d bytes", ErrTooLarge, int64(maxAssetBytes))
	}
	pw.call()
	return hex.EncodeToString(h.Sum(nil)), nil
}

// progressWriter counts bytes and reports them at most once per every.
type progressWriter struct {
	report Progress
	total  int64
	done   int64
	every  time.Duration
	last   time.Time
}

func (p *progressWriter) Write(b []byte) (int, error) {
	p.done += int64(len(b))
	if p.report != nil && time.Since(p.last) >= p.every {
		p.call()
	}
	return len(b), nil
}

func (p *progressWriter) call() {
	if p.report == nil {
		return
	}
	p.last = time.Now()
	p.report(p.done, p.total)
}

// newWorkDir drops the last download's folder and makes a new private
// one next to the install, so the helper's moves are renames on one file
// system (GR-55). Caller holds c.mu.
func (c *Client) newWorkDir() (string, error) {
	if c.workDir != "" {
		if err := os.RemoveAll(c.workDir); err != nil {
			return "", fmt.Errorf("update: %w", err)
		}
		c.workDir = ""
	}
	dir, err := os.MkdirTemp(c.workParent(), c.workPrefix()+"*")
	if err != nil {
		return "", fmt.Errorf("update: %w", err)
	}
	c.workDir = dir
	return dir, nil
}

// workParent is where work folders go: TempDir when set, else the
// install's folder. When that folder cannot be written it is the OS temp
// folder; Check then says ReasonNotWritable and Apply refuses, so such a
// download is never installed.
func (c *Client) workParent() string {
	if c.TempDir != "" {
		return c.TempDir
	}
	if dest, err := c.installDest(); err == nil && dirWritable(filepath.Dir(dest)) {
		return filepath.Dir(dest)
	}
	return os.TempDir()
}

// workPrefix names work folders: hidden, e.g. ".FourSouls-update-123".
func (c *Client) workPrefix() string {
	return "." + c.cfg.Name + "-update-"
}
