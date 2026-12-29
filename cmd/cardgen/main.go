// Command cardgen writes engine card stubs from card_db data (step 5.1)
// and the card status report (step 5.2).
//
// From the repo root:
//
//	go run ./cmd/cardgen -set b2   # stubs for one set
//	go run ./cmd/cardgen -report   # rewrite the status report
//
// Stubs go into cards/<set>/ of the rules engine this repo builds with,
// one file per card, plus the set list set_gen.go. A card file that no
// longer has the stub marker is finished and is never touched again.
// An engine in Go's module cache is read-only: cardgen then stops and
// asks for a linked clone (ADR 055).
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"os"
	"path/filepath"

	carddb "github.com/FourSoulsRepo/card_db"
	"github.com/FourSoulsRepo/four_souls/internal/enginedir"
)

// cardsDir and reportFile are where -set and -report write by default,
// in the engine's folder; -out and -report-file pick another place
// (GR-72).
const (
	cardsDir   = "cards"
	reportFile = "docs/card-status.md"
)

// errUsage: neither -set nor -report was given.
var errUsage = errors.New("give -set or -report")

// errReadOnly: cardgen would write into Go's module cache.
var errReadOnly = errors.New("the rules engine is in Go's module cache, which is read-only; link a clone of it first: mise run engine-link (ADR 055)")

// engineFolder is the engine this repo builds with.
type engineFolder struct {
	dir      string
	readOnly bool // it lies in Go's module cache
}

// findEngine asks Go for the engine's folder.
func findEngine(ctx context.Context) (engineFolder, error) {
	dir, err := enginedir.Dir(ctx)
	if err != nil {
		return engineFolder{}, fmt.Errorf("rules engine: %w", err)
	}
	cached, err := enginedir.InModuleCache(ctx, dir)
	if err != nil {
		return engineFolder{}, fmt.Errorf("rules engine: %w", err)
	}
	return engineFolder{dir: dir, readOnly: cached}, nil
}

func main() {
	err := run(context.Background(), os.Args[1:], os.Stdout, findEngine)
	switch {
	case errors.Is(err, flag.ErrHelp):
	case errors.Is(err, errUsage):
		fmt.Fprintln(os.Stderr, "cardgen:", err)
		os.Exit(2)
	case err != nil:
		log.Fatal(err)
	}
}

// run is the command with its arguments: stubs for -set into -out,
// and the status report of the cards in -out into -report-file. find
// names the engine's folder, the default of both.
func run(ctx context.Context, args []string, stdout io.Writer, find func(context.Context) (engineFolder, error)) error {
	fs := flag.NewFlagSet("cardgen", flag.ContinueOnError)
	set := fs.String("set", "", "write stubs for this set code, e.g. b2")
	doReport := fs.Bool("report", false, "rewrite the card status report (-report-file)")
	data := fs.String("data", "pkg/card_db", "card_db folder with data/*.json")
	out := fs.String("out", "", "folder of the set packages (default: the engine's "+cardsDir+")")
	reportTo := fs.String("report-file", "", "file -report writes (default: the engine's "+reportFile+")")
	if err := fs.Parse(args); err != nil {
		return err //nolint:wrapcheck // flag's own message is printed already
	}
	if *set == "" && !*doReport {
		fs.Usage()
		return errUsage
	}
	if *out == "" || (*doReport && *reportTo == "") {
		eng, err := find(ctx)
		if err != nil {
			return err
		}
		// Reading the cards there is fine; writing is not.
		if eng.readOnly && ((*set != "" && *out == "") || (*doReport && *reportTo == "")) {
			return errReadOnly
		}
		if *out == "" {
			*out = filepath.Join(eng.dir, cardsDir)
		}
		if *reportTo == "" {
			*reportTo = filepath.Join(eng.dir, filepath.FromSlash(reportFile))
		}
	}

	db, err := carddb.Load(os.DirFS(*data))
	if err != nil {
		return fmt.Errorf("card data: %w", err)
	}
	if *set != "" {
		files, err := generate(db, *set)
		if err != nil {
			return err
		}
		dir := filepath.Join(*out, *set)
		written, kept, err := write(dir, files)
		if err != nil {
			return err
		}
		if _, err := fmt.Fprintf(stdout, "%s: %d stubs written, %d finished cards kept\n", dir, written, kept); err != nil {
			return fmt.Errorf("print: %w", err)
		}
	}
	if *doReport {
		md, err := report(db, *out)
		if err != nil {
			return err
		}
		if err := os.WriteFile(*reportTo, md, 0o600); err != nil {
			return fmt.Errorf("report: %w", err)
		}
		if _, err := fmt.Fprintln(stdout, "wrote", *reportTo); err != nil {
			return fmt.Errorf("print: %w", err)
		}
	}
	return nil
}
