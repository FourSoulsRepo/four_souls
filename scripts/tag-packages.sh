#!/bin/sh
# Prints the packages whose test binary changes with one more build tag
# (docs/wiki/Test-timings.md). mise run test and mise run vet run the embed pass
# on these only: every other package builds the same files either way,
# and its second run would test the same code again.
#
#   scripts/tag-packages.sh TAG "BASE TAGS" PACKAGE...
#
# A package changes when its own file lists differ with TAG, or when it
# or its tests import such a package.
set -eu

tag=$1
base=$2
shift 2

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

files='{{.ImportPath}} {{.GoFiles}} {{.CgoFiles}} {{.TestGoFiles}} {{.XTestGoFiles}} {{.EmbedFiles}} {{.TestEmbedFiles}} {{.XTestEmbedFiles}}'
go list -deps -test -tags "$base" -f "$files" "$@" | sort > "$tmp/without"
go list -deps -test -tags "$base $tag" -f "$files" "$@" | sort > "$tmp/with"
# The packages whose files differ; the test variants "p [p.test]" count as p.
comm -3 "$tmp/without" "$tmp/with" | awk '{print $1}' | sort -u > "$tmp/changed"

# Every listed package, its test variants and its test main, with their
# imports: a package changes when one of them is in the changed list.
go list -test -tags "$base $tag" -f '{{.ImportPath}} {{join .Deps " "}}' "$@" |
	awk -v changed="$tmp/changed" '
		BEGIN { while ((getline p < changed) > 0) c[p] = 1 }
		{
			p = $1
			sub(/\.test$/, "", p)
			hit = (p in c)
			for (i = 2; i <= NF && !hit; i++) hit = ($i in c)
			if (hit) print p
		}' |
	sort -u
