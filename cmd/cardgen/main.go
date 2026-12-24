// Command cardgen writes engine card stubs from card_db data (step 5.1)
// and the card status report (step 5.2).
//
// From the repo root:
//
//	go run ./cmd/cardgen -set b2   # stubs for one set
//	go run ./cmd/cardgen -report   # rewrite the status report
//
// Stubs go into pkg/rules_engine/cards/<set>/, one file per card, plus
// the set list set_gen.go. A card file that no longer has the stub marker
// is finished and is never touched again.
package main

import (
	"errors"
	"flag"
	"fmt"
	"io"
	"log"
	"os"
	"path/filepath"

	carddb "github.com/FourSoulsRepo/card_db"
)

// reportFile is where -report writes by default, relative to the repo
// root; -report-file picks another file (GR-72).
const reportFile = "pkg/rules_engine/docs/card-status.md"

// errUsage: neither -set nor -report was given.
var errUsage = errors.New("give -set or -report")

func main() {
	err := run(os.Args[1:], os.Stdout)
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
// and the status report of the cards in -out into -report-file.
func run(args []string, stdout io.Writer) error {
	fs := flag.NewFlagSet("cardgen", flag.ContinueOnError)
	set := fs.String("set", "", "write stubs for this set code, e.g. b2")
	doReport := fs.Bool("report", false, "rewrite the card status report (-report-file)")
	data := fs.String("data", "pkg/card_db", "card_db folder with data/*.json")
	out := fs.String("out", "pkg/rules_engine/cards", "folder of the set packages")
	reportTo := fs.String("report-file", reportFile, "file -report writes")
	if err := fs.Parse(args); err != nil {
		return err //nolint:wrapcheck // flag's own message is printed already
	}
	if *set == "" && !*doReport {
		fs.Usage()
		return errUsage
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
