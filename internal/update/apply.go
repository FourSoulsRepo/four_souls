package update

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
)

// Apply starts a helper that waits for this app to quit, swaps the
// install for the downloaded one and starts it. The caller quits next.
func (c *Client) Apply() error {
	c.mu.Lock()
	defer c.mu.Unlock()
	if err := c.identity(); err != nil {
		return err
	}
	if c.payload == "" || c.workDir == "" {
		return ErrNoDownload
	}
	dest, err := c.installDest()
	if err != nil {
		return err
	}
	if !dirWritable(filepath.Dir(dest)) {
		return fmt.Errorf("update: cannot write %s", filepath.Dir(dest))
	}
	script, err := c.writeHelper(dest, os.Getpid())
	if err != nil {
		return err
	}
	start := c.Start
	if start == nil {
		start = startDetached
	}
	if c.cfg.GOOS == "windows" {
		return start("powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script)
	}
	return start("/bin/sh", script)
}

// installDest is what the update replaces: the .app on macOS, else the
// executable itself.
func (c *Client) installDest() (string, error) {
	exe := c.Executable
	if exe == "" {
		var err error
		if exe, err = os.Executable(); err != nil {
			return "", fmt.Errorf("update: cannot find this app: %w", err)
		}
	}
	exe, err := filepath.EvalSymlinks(exe)
	if err != nil {
		return "", fmt.Errorf("update: cannot find this app: %w", err)
	}
	if c.cfg.GOOS == "darwin" {
		marker := ".app" + string(filepath.Separator) + "Contents" + string(filepath.Separator) + "MacOS" + string(filepath.Separator)
		if i := strings.LastIndex(exe, marker); i > 0 {
			return exe[:i+len(".app")], nil
		}
	}
	return exe, nil
}

func (c *Client) installWritable() bool {
	dest, err := c.installDest()
	return err == nil && dirWritable(filepath.Dir(dest))
}

func dirWritable(dir string) bool {
	if dir == "" || dir == "." {
		return false
	}
	f, err := os.CreateTemp(dir, ".write-check-*")
	if err != nil {
		return false
	}
	name := f.Name()
	return errors.Join(f.Close(), os.Remove(name)) == nil
}

func (c *Client) writeHelper(dest string, pid int) (string, error) {
	old := c.oldPath(dest)
	var p string
	var body []byte
	if c.cfg.GOOS == "windows" {
		p = filepath.Join(c.workDir, "apply.ps1")
		body = windowsHelper(dest, c.payload, old, c.workDir, pid)
	} else {
		p = filepath.Join(c.workDir, "apply.sh")
		body = unixHelper(dest, c.payload, old, c.workDir, pid, c.cfg.GOOS == "darwin" && strings.HasSuffix(dest, ".app"))
	}
	if err := os.WriteFile(p, body, 0o700); err != nil { //nolint:gosec // the helper must run
		return "", fmt.Errorf("update: %w", err)
	}
	return p, nil
}

// oldPath is where the helper keeps the old install until the new app's
// first start removes it (GR-58).
func (c *Client) oldPath(dest string) string {
	return dest + "." + c.cfg.Name + "-old"
}

// unixHelper waits up to 30 s for the app to quit and swaps the install.
// If the second move fails it removes what that move left and puts the
// old install back. It starts whatever install is then in place, keeps
// the old one (the new app removes it at start, GR-58) and removes its
// own work folder.
func unixHelper(dest, payload, old, work string, pid int, mac bool) []byte {
	run := `run() { nohup "$DEST" >/dev/null 2>&1 & }`
	if mac {
		run = `run() { open "$DEST"; }`
	}
	return []byte(strings.Join([]string{
		"#!/bin/sh",
		"DEST=" + shQuote(dest),
		"NEW=" + shQuote(payload),
		"OLD=" + shQuote(old),
		"WORK=" + shQuote(work),
		"PID=" + strconv.Itoa(pid),
		run,
		`finish() { run; rm -rf "$WORK"; exit "$1"; }`,
		"left=60",
		`while kill -0 "$PID" 2>/dev/null && [ "$left" -gt 0 ]; do sleep 0.5; left=$((left - 1)); done`,
		`[ -e "$NEW" ] || finish 1`,
		`rm -rf "$OLD"`,
		`if [ -e "$DEST" ]; then mv "$DEST" "$OLD" || finish 1; fi`,
		`if ! mv "$NEW" "$DEST"; then`,
		`  rm -rf "$DEST"`,
		`  if [ -e "$OLD" ]; then mv "$OLD" "$DEST"; fi`,
		`  finish 1`,
		`fi`,
		`chmod u+wx "$DEST" 2>/dev/null || true`,
		`finish 0`,
		"",
	}, "\n"))
}

// shQuote quotes s for sh: single quotes, each ' written as '\”.
func shQuote(s string) string {
	return "'" + strings.ReplaceAll(s, "'", `'\''`) + "'"
}

// windowsHelper is UTF-8 with a BOM so PowerShell keeps Unicode paths.
// It retries while Windows still holds the old files. After the first
// move, $moved marks $old as the only good copy: a failed second move
// removes what it left and puts $old back, and $old is never removed.
// Like unixHelper it keeps the old install, starts the one in place and
// removes its work folder (GR-58).
func windowsHelper(dest, payload, old, work string, pid int) []byte {
	body := strings.Join([]string{
		"$ErrorActionPreference = 'Continue'",
		"$dest = " + psQuote(dest),
		"$new = " + psQuote(payload),
		"$old = " + psQuote(old),
		"$work = " + psQuote(work),
		"Wait-Process -Id " + strconv.Itoa(pid) + " -Timeout 30 -ErrorAction SilentlyContinue",
		"$moved = $false",
		"if (Test-Path -LiteralPath $new) {",
		"  $left = 30",
		"  while ($left -gt 0) {",
		"    $left--",
		"    try {",
		"      if (-not $moved -and (Test-Path -LiteralPath $dest)) {",
		"        if (Test-Path -LiteralPath $old) { Remove-Item -LiteralPath $old -Recurse -Force -ErrorAction Stop }",
		"        Move-Item -LiteralPath $dest -Destination $old -Force -ErrorAction Stop",
		"        $moved = $true",
		"      }",
		"      if ($moved -and (Test-Path -LiteralPath $dest)) { Remove-Item -LiteralPath $dest -Recurse -Force -ErrorAction Stop }",
		"      Move-Item -LiteralPath $new -Destination $dest -Force -ErrorAction Stop",
		"      break",
		"    } catch {",
		"      if ($moved) {",
		"        try {",
		"          if (Test-Path -LiteralPath $dest) { Remove-Item -LiteralPath $dest -Recurse -Force -ErrorAction Stop }",
		"          Move-Item -LiteralPath $old -Destination $dest -Force -ErrorAction Stop",
		"          $moved = $false",
		"        } catch {}",
		"      }",
		"      Start-Sleep -Seconds 1",
		"    }",
		"  }",
		"}",
		"if (Test-Path -LiteralPath $dest) {",
		"  Start-Process -FilePath $dest -WorkingDirectory (Split-Path -LiteralPath $dest)",
		"}",
		"try { Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction Stop } catch {}",
		"",
	}, "\r\n")
	out := make([]byte, 0, 3+len(body))
	out = append(out, 0xEF, 0xBB, 0xBF)
	return append(out, body...)
}

// psQuote quotes s for PowerShell: single quotes, each quote doubled.
// PowerShell also ends a string at the curly quotes.
func psQuote(s string) string {
	var b strings.Builder
	b.WriteByte('\'')
	for _, r := range s {
		b.WriteRune(r)
		switch r {
		case '\'', '\u2018', '\u2019', '\u201a', '\u201b':
			b.WriteRune(r)
		}
	}
	b.WriteByte('\'')
	return b.String()
}
