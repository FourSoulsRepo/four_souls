#!/bin/sh
# Prints the rules engine version this repo pins (ADR 055, Decision 1):
#
#   scripts/engine-version.sh [FOLDER]   another folder than this repo
#
# go.mod and pkg/server/go.mod must require the same version, without a
# replace line; anything else fails. mise run lint checks it, doctor
# shows it, and update-deps keeps it.
set -eu

engine=github.com/FourSoulsRepo/rules_engine
root=${1:-$(cd "$(dirname "$0")/.." && pwd)}

# pin FILE: the engine's version in it, "replaced" for a replace line.
pin() {
	awk -v engine="$engine" '
		{ sub(/^(require|replace)[ \t]+/, "") }
		$1 == engine { print (/=>/ ? "replaced" : $2) }
	' "$1"
}

app=$(pin "$root/go.mod")
server=$(pin "$root/pkg/server/go.mod")
case "$app $server" in
*replaced*)
	echo "engine-version: a go.mod replaces $engine; it must not (ADR 055)" >&2
	exit 1
	;;
esac
if [ -z "$app" ] || [ "$app" != "$server" ]; then
	echo "engine-version: go.mod and pkg/server/go.mod must require one version of $engine (ADR 055)" >&2
	echo "  go.mod:            ${app:-none}" >&2
	echo "  pkg/server/go.mod: ${server:-none}" >&2
	exit 1
fi
echo "$app"
