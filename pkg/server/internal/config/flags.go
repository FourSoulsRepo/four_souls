package config

import (
	"flag"
	"fmt"
	"strings"
)

// EnvPrefix starts the ENV variable of every flag (N-19).
const EnvPrefix = "FOUR_SOULS_"

// EnvName is the ENV variable of a flag: EnvPrefix and the flag's name
// in capitals.
func EnvName(flagName string) string { return EnvPrefix + strings.ToUpper(flagName) }

// setting is one flag and the Config field it sets.
type setting struct {
	name, usage string
	// bind registers the flag on fs, its value in src, its default
	// what src holds; copy copies the field from src to dst.
	bind func(fs *flag.FlagSet, src *Config)
	copy func(dst, src *Config)
}

// field makes a setting of a field of type T; reg is the FlagSet's
// IntVar, StringVar or BoolVar.
func field[T any](name, usage string, p func(*Config) *T, reg func(*flag.FlagSet, *T, string, T, string)) setting {
	return setting{
		name: name, usage: usage,
		bind: func(fs *flag.FlagSet, src *Config) { reg(fs, p(src), name, *p(src), usage) },
		copy: func(dst, src *Config) { *p(dst) = *p(src) },
	}
}

func intField(name, usage string, p func(*Config) *int) setting {
	return field(name, usage, p, (*flag.FlagSet).IntVar)
}

func stringField(name, usage string, p func(*Config) *string) setting {
	return field(name, usage, p, (*flag.FlagSet).StringVar)
}

func boolField(name, usage string, p func(*Config) *bool) setting {
	return field(name, usage, p, (*flag.FlagSet).BoolVar)
}

// settings is every flag of a Config. Each JSON key has its flag of the
// same name (TestEveryKeyHasAFlag); seed is the file's only, for tests
// and bug reports. The test_ flags set App fields, never in the file.
var settings = []setting{
	stringField("addr", "listen only on this address (default: all)", func(c *Config) *string { return &c.Addr }),
	intField("port", "TCP port for players", func(c *Config) *int { return &c.Port }),
	intField("web_port", "also serve the help page over plain HTTP on this port, e.g. 80; 0 off", func(c *Config) *int { return &c.WebPort }),
	stringField("records", "folder for match records", func(c *Config) *string { return &c.Records }),
	intField("retention", "days to keep records; 0 keeps them forever", func(c *Config) *int { return &c.Retention }),
	stringField("saves", "folder for saved games", func(c *Config) *string { return &c.Saves }),
	boolField("presence", "relay live aiming and hover; false saves CPU and bandwidth", func(c *Config) *bool { return &c.Presence }),
	stringField("name", "server name players see instead of the address", func(c *Config) *string { return &c.Name }),
	intField("empty_minutes", "end a game nobody is connected to for this many minutes; 0 never", func(c *Config) *int { return &c.EmptyMinutes }),
	intField("game_hours", "end a game this many hours after it started; 0 never", func(c *Config) *int { return &c.GameHours }),
	stringField("bots", "bot levels a host may seat: off, standard (no hard bots) or all", func(c *Config) *string { return &c.Bots }),
	stringField("bot_think", "a hard bot's time to think a move, 100ms to 10s", func(c *Config) *string { return &c.BotThink }),
	intField("max_games", "most tables and games at once; a new one over it is refused; 0 no cap", func(c *Config) *int { return &c.MaxGames }),
	intField("max_conns", "most open connections at once; a new one over it is refused; 0 no cap", func(c *Config) *int { return &c.MaxConns }),
	boolField("behind_proxy", "count per-IP limits by the last X-Forwarded-For entry from a private peer, such as Caddy in compose", func(c *Config) *bool { return &c.BehindProxy }),
	intField("ip_conns", "most open connections from one address; 0 no cap", func(c *Config) *int { return &c.IPConns }),
	intField("ip_tables", "most open lobby tables from one address; 0 no cap", func(c *Config) *int { return &c.IPTables }),
	intField("table_minutes", "close a lobby table whose game has not started after this many minutes; 0 never", func(c *Config) *int { return &c.TableMinutes }),
	intField("kick_seconds", "seconds a player must be away before the others may vote to go on without them; 0 at once", func(c *Config) *int { return &c.KickSeconds }),
	intField("save_days", "delete a saved game this many days after it was saved; 0 keeps saves", func(c *Config) *int { return &c.SaveDays }),
	intField("max_saves", "most saved games on the server, all players together; a new one over it deletes the oldest; 0 no cap", func(c *Config) *int { return &c.MaxSaves }),
	boolField("test_seeds", "let a create choose its game's seed; for e2e tests only, never a public server (ADR 032)", func(c *Config) *bool { return &c.App.TestSeeds }),
	boolField("test_tutorials", "let a create start a tutorial game; for e2e tests only, never a public server (ADR 043)", func(c *Config) *bool { return &c.App.Tutorials }),
}

// Flags holds a flag set's server settings until Config reads them.
type Flags struct {
	fs   *flag.FlagSet
	file *string
	vals Config // what the flags hold; only the set ones count
}

// Bind registers -config and a flag for every setting on fs, each with
// its default from Default.
func Bind(fs *flag.FlagSet) *Flags {
	f := &Flags{fs: fs, vals: Default()}
	f.file = fs.String("config", "", "JSON config file; ENV and flags override it")
	for _, s := range settings {
		s.bind(fs, &f.vals)
	}
	return f
}

// Config is the settings after fs was parsed: the defaults, the config
// file over them, if any, then every flag set (or set from ENV). It is
// checked.
func (f *Flags) Config() (Config, error) {
	cfg := Default()
	if *f.file != "" {
		var err error
		if cfg, err = Load(*f.file); err != nil {
			return cfg, err
		}
	}
	f.apply(&cfg)
	return cfg, cfg.Check()
}

// apply copies the set flags' values over cfg.
func (f *Flags) apply(cfg *Config) {
	set := map[string]bool{}
	f.fs.Visit(func(fl *flag.Flag) { set[fl.Name] = true })
	for _, s := range settings {
		if set[s.name] {
			s.copy(cfg, &f.vals)
		}
	}
}

// SetFromEnv sets every flag of fs from its ENV variable (EnvName), as
// a flag, so a flag given after it wins. An empty value counts as
// unset, as compose passes one for a blank setting. The flags in skip
// have no variable. getenv is os.Getenv, or a test's.
func SetFromEnv(fs *flag.FlagSet, getenv func(string) string, skip ...string) error {
	var envErr error
	fs.VisitAll(func(f *flag.Flag) {
		for _, s := range skip {
			if f.Name == s {
				return
			}
		}
		key := EnvName(f.Name)
		if v := getenv(key); v != "" && envErr == nil {
			if err := fs.Set(f.Name, v); err != nil {
				envErr = fmt.Errorf("env %s=%q: %w", key, v, err)
			}
		}
	})
	return envErr
}
