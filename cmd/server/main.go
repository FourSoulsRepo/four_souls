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
	"strings"
	"syscall"
	"time"

	"github.com/FourSoulsRepo/four_souls/internal/legal"
	"github.com/FourSoulsRepo/four_souls/internal/server"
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
	cfg.KeepGames = true // an update or restart does not end the games (N-20)
	cfg.HelpPage = true  // a browser on the address gets help (N-24)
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
	<-ctx.Done()
	// Shutting down gets its own time, after the signal ended ctx.
	shut, cancel := context.WithTimeout(context.WithoutCancel(ctx), 10*time.Second)
	defer cancel()
	if err = s.Shutdown(shut); err != nil {
		return err
	}
	_, err = fmt.Fprintln(out, "stopped")
	return err
}

// envPrefix starts the ENV variable of every flag (N-19).
const envPrefix = "FOUR_SOULS_"

// errShowVersion is parseAll's answer to -version: run prints the
// versions and exits 0 (GR-83).
var errShowVersion = errors.New("show version")

// parse reads the arguments into the server's config; see parseAll.
func parse(args []string) (server.Config, error) {
	cfg, _, err := parseAll(args)
	return cfg, err
}

// parseAll reads the config file, if any, then lets ENV and flags override
// it. It also reads the tracing options (ADR 024).
func parseAll(args []string) (server.Config, tracing.Options, error) {
	fs := flag.NewFlagSet("server", flag.ContinueOnError)
	def := server.DefaultConfig()
	config := fs.String("config", "", "JSON config file; ENV and flags override it")
	addr := fs.String("addr", def.Addr, "listen only on this address (default: all)")
	port := fs.Int("port", def.Port, "TCP port for players")
	webPort := fs.Int("web_port", def.WebPort, "also serve the help page over plain HTTP on this port, e.g. 80; 0 off")
	records := fs.String("records", def.Records, "folder for match records")
	retention := fs.Int("retention", def.Retention, "days to keep records; 0 keeps them forever")
	saves := fs.String("saves", def.Saves, "folder for saved games")
	presence := fs.Bool("presence", def.Presence, "relay live aiming and hover; false saves CPU and bandwidth")
	name := fs.String("name", def.Name, "server name players see instead of the address")
	emptyMinutes := fs.Int("empty_minutes", def.EmptyMinutes, "end a game nobody is connected to for this many minutes; 0 never")
	gameHours := fs.Int("game_hours", def.GameHours, "end a game this many hours after it started; 0 never")
	bots := fs.String("bots", def.Bots, "bot levels a host may seat: off, standard (no hard bots) or all")
	botThink := fs.String("bot_think", def.BotThink, "a hard bot's time to think a move, 100ms to 10s")
	maxGames := fs.Int("max_games", def.MaxGames, "most tables and games at once; a new one over it is refused; 0 no cap")
	maxConns := fs.Int("max_conns", def.MaxConns, "most open connections at once; a new one over it is refused; 0 no cap")
	behindProxy := fs.Bool("behind_proxy", def.BehindProxy, "count per-IP limits by the last X-Forwarded-For entry from a private peer, such as Caddy in compose")
	ipConns := fs.Int("ip_conns", def.IPConns, "most open connections from one address; 0 no cap")
	ipTables := fs.Int("ip_tables", def.IPTables, "most open lobby tables from one address; 0 no cap")
	tableMinutes := fs.Int("table_minutes", def.TableMinutes, "close a lobby table whose game has not started after this many minutes; 0 never")
	kickSeconds := fs.Int("kick_seconds", def.KickSeconds, "seconds a player must be away before the others may vote to go on without them; 0 at once")
	saveDays := fs.Int("save_days", def.SaveDays, "delete a saved game this many days after it was saved; 0 keeps saves")
	testSeeds := fs.Bool("test_seeds", false, "let a create choose its game's seed; for e2e tests only, never a public server (ADR 032)")
	testTutorials := fs.Bool("test_tutorials", false, "let a create start a tutorial game; for e2e tests only, never a public server (ADR 043)")
	trace := tracing.Flags(fs)
	showVersion := fs.Bool("version", false, "print the app and rules engine versions and exit")
	// ENV is set like a flag before the flags, so a flag wins. An empty
	// value counts as unset, as compose passes one for a blank setting.
	var envErr error
	fs.VisitAll(func(f *flag.Flag) {
		// FOUR_SOULS_VERSION never turns the server into a one-shot.
		if f.Name == "version" {
			return
		}
		key := envPrefix + strings.ToUpper(f.Name)
		if v := os.Getenv(key); v != "" && envErr == nil {
			if err := fs.Set(f.Name, v); err != nil {
				envErr = fmt.Errorf("env %s=%q: %w", key, v, err)
			}
		}
	})
	if envErr != nil {
		return def, tracing.Options{}, envErr
	}
	if err := fs.Parse(args); err != nil {
		return def, tracing.Options{}, fmt.Errorf("flags: %w", err)
	}
	if *showVersion {
		return def, tracing.Options{}, errShowVersion
	}
	cfg := def
	if *config != "" {
		var err error
		if cfg, err = server.LoadConfig(*config); err != nil {
			return cfg, tracing.Options{}, err
		}
	}
	fs.Visit(func(f *flag.Flag) {
		switch f.Name {
		case "addr":
			cfg.Addr = *addr
		case "port":
			cfg.Port = *port
		case "web_port":
			cfg.WebPort = *webPort
		case "records":
			cfg.Records = *records
		case "retention":
			cfg.Retention = *retention
		case "saves":
			cfg.Saves = *saves
		case "presence":
			cfg.Presence = *presence
		case "name":
			cfg.Name = *name
		case "empty_minutes":
			cfg.EmptyMinutes = *emptyMinutes
		case "game_hours":
			cfg.GameHours = *gameHours
		case "bots":
			cfg.Bots = *bots
		case "bot_think":
			cfg.BotThink = *botThink
		case "max_games":
			cfg.MaxGames = *maxGames
		case "test_seeds":
			cfg.TestSeeds = *testSeeds
		case "test_tutorials":
			cfg.Tutorials = *testTutorials
		case "max_conns":
			cfg.MaxConns = *maxConns
		case "behind_proxy":
			cfg.BehindProxy = *behindProxy
		case "ip_conns":
			cfg.IPConns = *ipConns
		case "ip_tables":
			cfg.IPTables = *ipTables
		case "table_minutes":
			cfg.TableMinutes = *tableMinutes
		case "kick_seconds":
			cfg.KickSeconds = *kickSeconds
		case "save_days":
			cfg.SaveDays = *saveDays
		}
	})
	return cfg, *trace, cfg.Check()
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
