#!/bin/sh
# Fails unless frontend/wailsjs is what the Go bindings give now (FR-86):
#
#   scripts/check-wailsjs.sh
#
# Does what `wails generate module` does, but into a temporary folder:
# the app built with the bindings tag writes the files and quits. mise
# run lint runs it. TAGS: the build tags, as for the linters.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$root"
go build -buildvcs=false -tags "bindings ${TAGS:-}" -o "$tmp/bindings.exe" .
cp wails.json "$tmp/"
mkdir "$tmp/frontend"
if ! (cd "$tmp" && tsoutputtype=classes ./bindings.exe > out.txt 2>&1); then
	cat "$tmp/out.txt" >&2
	exit 1
fi
if ! diff -r "$root/frontend/wailsjs" "$tmp/frontend/wailsjs"; then
	echo "frontend/wailsjs is old: run 'wails generate module'" >&2
	exit 1
fi
echo "frontend/wailsjs matches the Go bindings"
