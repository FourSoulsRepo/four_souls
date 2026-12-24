// Command server runs Four Souls games without a UI (N-01).
//
//	server -port 4774 -records ./records
//	server -config server.json
//	FOUR_SOULS_PORT=4774 FOUR_SOULS_RECORDS=/data/records server
//
// Every flag has an ENV variable: FOUR_SOULS_ and the flag's name in
// capitals (N-19). ENV overrides the config file; flags override both.
// See the wiki page "Dedicated server on a VPS".
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"os"
	"os/signal"
	"runtime"
	"syscall"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/legal"
	"github.com/FourSoulsRepo/four_souls/internal/server"
	"github.com/FourSoulsRepo/four_souls/internal/server/config"
	"github.com/FourSoulsRepo/four_souls/internal/tracing"
	"github.com/FourSoulsRepo/four_souls/internal/version"
)

func main() {
	ctx, stop := stopSignals()
	defer stop()
	if err := run(ctx, os.Args[1:], os.Stdout); err != nil {
		log.Fatal(err)
	}
}

// stopSignals ends ctx on the first Ctrl-C or SIGTERM; the server then
// keeps its games. From then on the signals have their default action
// again: a second one quits at once (GR-20).
func stopSignals() (context.Context, context.CancelFunc) {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	context.AfterFunc(ctx, func() {
		stop()
		log.Print("stopping; a second Ctrl-C or SIGTERM quits at once")
	})
	return ctx, stop
}

// run starts the server with the given arguments and stops it when ctx
// ends.
func run(ctx context.Context, args []string, out io.Writer) (err error) {
	cfg, trace, err := parseAll(args)
	if errors.Is(err, errShowVersion) {
		return printVersion(out)
	}
	if err != nil {
		return err
	}
	if err = printBanner(out); err != nil {
		return err
	}
	stopTrace, err := tracing.Start(ctx, trace)
	if err != nil {
		return err
	}
	// The trace and profiles are written when the server has stopped.
	defer func() { err = errors.Join(err, stopTrace()) }()
	cfg.App.KeepGames = true // an update or restart does not end the games (N-20)
	cfg.App.HelpPage = true  // a browser on the address gets help (N-24)
	// Shutdown stops the server, not the signal: the players hear of the
	// restart before their games stop.
	s, err := server.Start(context.WithoutCancel(ctx), cfg)
	if err != nil {
		return err
	}
	if _, err = fmt.Fprintf(out, "listening on %s (ws://…/ws); records in %s\n", s.Addr(), cfg.Records); err != nil {
		return fmt.Errorf("print: %w", err)
	}
	if web := s.WebAddr(); web != "" {
		if _, err = fmt.Fprintf(out, "help page on http://%s/\n", web); err != nil {
			return fmt.Errorf("print: %w", err)
		}
	}
	failed := wait(ctx, s.Failed())
	// Shutting down gets its own time, after the signal ended ctx. A
	// failed port still keeps the games for the next start.
	shut, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
	defer cancel()
	if err = errors.Join(failed, s.Shutdown(shut)); err != nil {
		return err // main exits non-zero: Docker or systemd restarts it (GR-33)
	}
	_, err = fmt.Fprintln(out, "stopped")
	return err
}

// wait blocks until ctx ends (a signal: nil) or the server stops
// serving (its error).
func wait(ctx context.Context, failed <-chan error) error {
	select {
	case <-ctx.Done():
		return nil
	case err := <-failed:
		return err
	}
}

// errShowVersion is parseAll's answer to -version: run prints the
// versions and exits 0 (GR-83).
var errShowVersion = errors.New("show version")

// parseAll reads the config file, if any, then lets ENV and flags override
// it (config.Bind). It also reads the tracing options (ADR 024).
func parseAll(args []string) (server.Config, tracing.Options, error) {
	fs := flag.NewFlagSet("server", flag.ContinueOnError)
	flags := config.Bind(fs)
	trace := tracing.Flags(fs)
	showVersion := fs.Bool("version", false, "print the app and rules engine versions and exit")
	// ENV is set like a flag before the flags, so a flag wins.
	// FOUR_SOULS_VERSION never turns the server into a one-shot.
	if err := config.SetFromEnv(fs, os.Getenv, "version"); err != nil {
		return config.Default(), tracing.Options{}, err
	}
	if err := fs.Parse(args); err != nil {
		return config.Default(), tracing.Options{}, fmt.Errorf("flags: %w", err)
	}
	if *showVersion {
		return config.Default(), tracing.Options{}, errShowVersion
	}
	cfg, err := flags.Config()
	return cfg, *trace, err
}

// printVersion writes the versions line of the banner, alone. The
// release script and CI check it shows the stamped version (GR-83).
func printVersion(w io.Writer) error {
	v := version.Get()
	if _, err := fmt.Fprintf(w, "app %s, rules engine %s\n", v.App, v.Engine); err != nil {
		return fmt.Errorf("print version: %w", err)
	}
	return nil
}

// printBanner writes the fan-game notice and the versions (L-02).
func printBanner(w io.Writer) error {
	v := version.Get()
	_, err := fmt.Fprintf(w, "%s\nFour Souls dedicated server\napp %s, rules engine %s\ncpus %d, GOMAXPROCS %d\n",
		legal.PlainText(), v.App, v.Engine, runtime.NumCPU(), runtime.GOMAXPROCS(0))
	if err != nil {
		return fmt.Errorf("print banner: %w", err)
	}
	return nil
}
