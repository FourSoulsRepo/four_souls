#!/bin/sh
# Fails unless the -X version stamp of a build lands (GR-98):
#
#   scripts/check-stamp.sh "-X github.com/FourSoulsRepo/server/version.App"
#
# -X on a symbol that moved does nothing, silently (35.20). The app and
# the website can't print their version, so cmd/stampcheck is linked
# with the same stamp and a value of its own, and must print it. The
# mise app and site tasks run it with the stamp they build with.
set -eu
stamp=${1:?usage: scripts/check-stamp.sh "-X <package>.<var>"}
want="stamp-check"
root=$(cd "$(dirname "$0")/.." && pwd)
got=$(cd "$root" && go run -ldflags "$stamp=$want" ./cmd/stampcheck)
if [ "$got" != "$want" ]; then
	echo "the version stamp did not land: '$stamp=$want' gave '$got'" >&2
	exit 1
fi
echo "version stamp lands: $stamp"
