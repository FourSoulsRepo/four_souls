#!/bin/sh
# Fuzzes one target of the rules engine (docs/wiki/Fuzzing.md); the
# mise fuzz tasks run it.
#
#   scripts/fuzz.sh TARGET PACKAGE
#
# PACKAGE is relative to pkg/rules_engine. FUZZTIME (default 10m): how
# long to fuzz; MINIMIZE (default 5s): how long to shrink a failing
# input.
set -eu

cd "$(dirname "$0")/../pkg/rules_engine"
exec go test -run '^$' -fuzz="$1" -fuzztime="${FUZZTIME:-10m}" -fuzzminimizetime="${MINIMIZE:-5s}" "$2"
