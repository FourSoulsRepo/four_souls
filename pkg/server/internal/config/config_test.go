package config

import (
	"flag"
	"os"
	"path/filepath"
	"reflect"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/FourSoulsRepo/server/protocol"
)

// fileOnly are the JSON keys with no flag: seed is for tests and bug
// reports (Config.Seed).
var fileOnly = []string{"seed"}

// flagOnly are the flags with no JSON key: they set App fields, which
// the file never shows (GR-71).
var flagOnly = []string{"test_seeds", "test_tutorials"}

// jsonKeys maps each JSON key of Config to its field's index.
func jsonKeys(t *testing.T) map[string]int {
	t.Helper()
	keys := map[string]int{}
	ct := reflect.TypeFor[Config]()
	for i := range ct.NumField() {
		tag := ct.Field(i).Tag.Get("json")
		name, _, _ := strings.Cut(tag, ",")
		if name == "-" {
			continue
		}
		if name == "" {
			t.Fatalf("field %s has no json key", ct.Field(i).Name)
		}
		keys[name] = i
	}
	return keys
}

// TestEveryKeyHasAFlag: every JSON key has a flag of the same name, and
// every flag but -config and the test flags a key (GR-66).
func TestEveryKeyHasAFlag(t *testing.T) {
	keys := jsonKeys(t)
	flags := map[string]bool{}
	for _, s := range settings {
		if flags[s.name] {
			t.Errorf("flag %s twice", s.name)
		}
		flags[s.name] = true
		if _, ok := keys[s.name]; !ok && !slices.Contains(flagOnly, s.name) {
			t.Errorf("flag -%s has no JSON key", s.name)
		}
	}
	for k := range keys {
		if !flags[k] && !slices.Contains(fileOnly, k) {
			t.Errorf("JSON key %q has no flag", k)
		}
	}
	fs := flag.NewFlagSet("t", flag.ContinueOnError)
	Bind(fs)
	n := 0
	fs.VisitAll(func(*flag.Flag) { n++ })
	if want := len(settings) + 1; n != want { // and -config
		t.Errorf("Bind registered %d flags, want %d", n, want)
	}
}

// other is a value of v's kind that differs from v.
func other(t *testing.T, v reflect.Value) string {
	t.Helper()
	switch v.Kind() { //nolint:exhaustive // Config has only these
	case reflect.Int:
		return strconv.Itoa(int(v.Int()) + 7)
	case reflect.Bool:
		return strconv.FormatBool(!v.Bool())
	case reflect.String:
		return "v-" + v.String()
	}
	t.Fatalf("no test value for a %s", v.Kind())
	return ""
}

// TestEveryFlagSetsItsField: each flag, and its ENV variable, sets the
// field of its JSON key, and no other (N-19, GR-66).
func TestEveryFlagSetsItsField(t *testing.T) {
	keys := jsonKeys(t)
	def := Default()
	for name, i := range keys {
		if slices.Contains(fileOnly, name) {
			continue
		}
		want := other(t, reflect.ValueOf(def).Field(i))
		for _, how := range []string{"flag", "env"} {
			fs := flag.NewFlagSet("t", flag.ContinueOnError)
			f := Bind(fs)
			switch how {
			case "flag":
				if err := fs.Parse([]string{"-" + name + "=" + want}); err != nil {
					t.Fatal(err)
				}
			case "env":
				env := map[string]string{EnvName(name): want}
				if err := SetFromEnv(fs, func(k string) string { return env[k] }); err != nil {
					t.Fatal(err)
				}
			}
			got := Default()
			f.apply(&got)
			exp := Default()
			field := reflect.ValueOf(&exp).Elem().Field(i)
			setText(t, field, want)
			if !reflect.DeepEqual(got, exp) {
				t.Errorf("%s %s=%s: got %+v, want %+v", how, name, want, got, exp)
			}
		}
	}
}

// setText sets v from its flag text.
func setText(t *testing.T, v reflect.Value, s string) {
	t.Helper()
	switch v.Kind() { //nolint:exhaustive // Config has only these
	case reflect.Int:
		n, err := strconv.Atoi(s)
		if err != nil {
			t.Fatal(err)
		}
		v.SetInt(int64(n))
	case reflect.Bool:
		v.SetBool(s == "true")
	case reflect.String:
		v.SetString(s)
	}
}

// TestFlagOnlySetsApp: the test flags set App fields (GR-71).
func TestFlagOnlySetsApp(t *testing.T) {
	fs := flag.NewFlagSet("t", flag.ContinueOnError)
	f := Bind(fs)
	if err := fs.Parse([]string{"-test_seeds", "-test_tutorials"}); err != nil {
		t.Fatal(err)
	}
	cfg, err := f.Config()
	if err != nil || !cfg.App.TestSeeds || !cfg.App.Tutorials {
		t.Fatalf("got %+v, %v; want both test flags in App", cfg.App, err)
	}
	if cfg.App.Discovery || cfg.App.HostOnly || cfg.App.KeepGames || cfg.App.HelpPage {
		t.Errorf("a test flag set another App field: %+v", cfg.App)
	}
}

// writeFile writes a config file for a test.
func writeFile(t *testing.T, text string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "server.json")
	if err := os.WriteFile(path, []byte(text), 0o600); err != nil {
		t.Fatal(err)
	}
	return path
}

// TestUnknownKeyRefused: a key the file does not know is an error that
// names it, so a typo never keeps a default (GR-32). That covers the
// App fields, which the file never sets (GR-71).
func TestUnknownKeyRefused(t *testing.T) {
	for _, key := range []string{"max_game", "App", "Discovery", "host_only", "KeepGames", "help_page", "test_seeds"} {
		path := writeFile(t, `{"port": 5000, "`+key+`": 1}`)
		_, err := Load(path)
		if err == nil || !strings.Contains(err.Error(), `unknown field "`+key+`"`) {
			t.Errorf("key %s: %v, want it refused by name", key, err)
		}
	}
	if _, err := Load(writeFile(t, `{"port": 5000} {"port": 1}`)); err == nil {
		t.Error("data after the object accepted")
	}
	cfg, err := Load(writeFile(t, `{"port": 5000, "max_games": 7, "seed": 3}`))
	if err != nil || cfg.Port != 5000 || cfg.MaxGames != 7 || cfg.Seed != 3 || cfg.Retention != 30 {
		t.Errorf("a known file: %+v, %v", cfg, err)
	}
	if _, err := Load(filepath.Join(t.TempDir(), "missing.json")); err == nil {
		t.Error("a missing file accepted")
	}
}

// TestCheck: each setting out of its range is refused (GR-74).
func TestCheck(t *testing.T) {
	if err := Default().Check(); err != nil {
		t.Fatalf("the defaults: %v", err)
	}
	for name, bad := range map[string]func(*Config){
		"port 0":            func(c *Config) { c.Port = 0 },
		"port 65536":        func(c *Config) { c.Port = 65536 },
		"web_port -1":       func(c *Config) { c.WebPort = -1 },
		"web_port = port":   func(c *Config) { c.WebPort = c.Port },
		"retention -1":      func(c *Config) { c.Retention = -1 },
		"empty_minutes -1":  func(c *Config) { c.EmptyMinutes = -1 },
		"game_hours -1":     func(c *Config) { c.GameHours = -1 },
		"max_games -1":      func(c *Config) { c.MaxGames = -1 },
		"max_conns -1":      func(c *Config) { c.MaxConns = -1 },
		"ip_conns -1":       func(c *Config) { c.IPConns = -1 },
		"ip_tables -1":      func(c *Config) { c.IPTables = -1 },
		"table_minutes -1":  func(c *Config) { c.TableMinutes = -1 },
		"kick_seconds -1":   func(c *Config) { c.KickSeconds = -1 },
		"save_days -1":      func(c *Config) { c.SaveDays = -1 },
		"max_saves -1":      func(c *Config) { c.MaxSaves = -1 },
		"name with a tab":   func(c *Config) { c.Name = "a\tb" },
		"bots hard":         func(c *Config) { c.Bots = "hard" },
		"bot_think 50ms":    func(c *Config) { c.BotThink = "50ms" },
		"bot_think 11s":     func(c *Config) { c.BotThink = "11s" },
		"bot_think no time": func(c *Config) { c.BotThink = "fast" },
	} {
		c := Default()
		bad(&c)
		if err := c.Check(); err == nil {
			t.Errorf("%s accepted", name)
		}
	}
	// The app's tutorial server takes a free port (ADR 043, Decision 1.2).
	c := Default()
	c.Port, c.App.Tutorials = 0, true
	if err := c.Check(); err != nil {
		t.Errorf("the tutorial server's port 0: %v", err)
	}
}

// TestParse: the parsed values are the levels, the duration and the
// cleaned name the settings say (ADR 033, Decision 17; N-18).
func TestParse(t *testing.T) {
	c := Default()
	c.Bots, c.BotThink, c.Name = BotsStandard, "800ms", "Basement"
	p, err := c.Parse()
	if err != nil {
		t.Fatal(err)
	}
	if !slices.Equal(p.Bots, []string{protocol.BotStandard}) || p.BotThink != 800*time.Millisecond || p.Name != "Basement" {
		t.Errorf("parsed %+v", p)
	}
	for mode, want := range map[string][]string{BotsOff: nil, BotsAll: protocol.BotLevels()} {
		c.Bots = mode
		if p, err = c.Parse(); err != nil || !slices.Equal(p.Bots, want) {
			t.Errorf("bots %s: %v, %v", mode, p.Bots, err)
		}
	}
}
