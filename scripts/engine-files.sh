#!/bin/sh
# Copies the engine files the frontend and e2e read into .cache/engine/
# (ADR 055, Decision 4):
#
#   scripts/engine-files.sh [FOLDER]   another folder than .cache/engine
#
# They come from the engine Go builds with: go list names its folder,
# the module cache or a local clone. Only the folders below are replaced;
# another file in .cache/engine stays. Files gone from the engine go from
# the copy too. A copy that is already right is left alone, so two tasks
# may run at once.
set -eu

engine=github.com/FourSoulsRepo/rules_engine
root=$(cd "$(dirname "$0")/.." && pwd)
to=${1:-$root/.cache/engine}

engine_dir() {
	(cd "$root" && go list -m -f '{{.Dir}}' "$engine")
}

dir=$(engine_dir)
if [ -z "$dir" ]; then
	# A module that is not in the module cache yet has no folder.
	(cd "$root" && go mod download "$engine")
	dir=$(engine_dir)
fi
if [ ! -d "$dir" ]; then
	echo "engine-files: no folder of $engine: '$dir'" >&2
	exit 1
fi

mkdir -p "$to"
new=$(mktemp -d "$to/.new.XXXXXX")
# The module cache is read-only, and cp keeps that.
trap 'chmod -R u+w "$new"; rm -rf "$new"' EXIT

mkdir -p "$new/docs" "$new/testdata" "$new/cards/b2/testdata"
cp -R "$dir/docs/rules" "$new/docs/rules"
cp "$dir/testdata/event_kinds.txt" "$new/testdata/event_kinds.txt"
cp -R "$dir/cards/b2/testdata/situations" "$new/cards/b2/testdata/situations"
chmod -R u+w "$new"

for part in docs testdata cards; do
	if ! diff -r "$new/$part" "$to/$part" > /dev/null 2>&1; then
		rm -rf "${to:?}/$part"
		mv "$new/$part" "$to/$part"
	fi
done
echo "engine files: $dir"
