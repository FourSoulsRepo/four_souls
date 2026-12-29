#!/bin/sh
# Pins another version of the rules engine (ADR 055, Decision 2):
#
#   scripts/engine-bump.sh [REF]   mise run engine-bump (REF=<ref>)
#
# REF is a pushed commit, a tag or a branch of the engine; default: main.
# Both go.mod and both go.sum change together, or not at all. It ignores
# a linked clone: a version comes from GitHub only.
set -eu

engine=github.com/FourSoulsRepo/rules_engine
url=https://$engine.git
root=$(cd "$(dirname "$0")/.." && pwd)
ref=${1:-main}
# The server first: the app requires the server, so the app's engine
# can't be older than the server's.
modules='pkg/server .'

linked=$("$root/scripts/engine-link.sh" state 2> /dev/null || true)
# No workspace: neither go.work nor a linked clone.
export GOWORK=off

tmp=$(mktemp -d)
changing=0
finish() {
	if [ "$changing" = 1 ]; then
		back=1
		for m in $modules; do
			cp "$tmp/old/$m/go.mod" "$tmp/old/$m/go.sum" "$root/$m/" || back=0
		done
		if [ "$back" = 1 ]; then
			echo "engine-bump: failed; go.mod and go.sum are as before" >&2
		else
			echo "engine-bump: failed; put go.mod and go.sum back with git" >&2
		fi
	fi
	rm -rf "$tmp"
}
trap finish EXIT
trap 'exit 1' INT TERM

pin=$("$root/scripts/engine-version.sh")

# The commits alone, without files: a second or two. It resolves REF
# itself because Go's proxy may answer @main with an older commit for a
# while after a push.
git clone --quiet --bare --filter=tree:0 "$url" "$tmp/engine.git"
if ! commit=$(git -C "$tmp/engine.git" rev-parse --verify --quiet "$ref^{commit}" 2> /dev/null); then
	echo "engine-bump: no pushed commit, tag or branch '$ref' in $url" >&2
	exit 1
fi
if ! git -C "$tmp/engine.git" merge-base --is-ancestor "$commit" refs/heads/main; then
	echo "warning: $ref is not on engine main; a commit in the game must pin one that is (ADR 055)" >&2
fi

version=$(cd "$root" && go list -m -f '{{.Version}}' "$engine@$commit")
if [ "$version" = "$pin" ]; then
	echo "rules engine: $pin already, nothing to change"
	exit 0
fi

for m in $modules; do
	mkdir -p "$tmp/old/$m"
	cp "$root/$m/go.mod" "$root/$m/go.sum" "$tmp/old/$m/"
done
changing=1
for m in $modules; do
	(
		cd "$root/$m"
		go get "$engine@$version"
		# go get keeps the old version's sums; only go mod tidy drops
		# them, and it needs the private images.
		awk -v e="$engine" -v v="$version" '$1 != e || $2 == v || $2 == v "/go.mod"' go.sum > "$tmp/new.sum"
		cat "$tmp/new.sum" > go.sum
		# The sums are complete, and the engine is a direct requirement.
		go list -m all > /dev/null
		if grep "$engine .*// indirect" go.mod; then exit 1; fi
	)
done
[ "$("$root/scripts/engine-version.sh")" = "$version" ]
changing=0

echo "rules engine: $pin -> $version"
echo "Next: the gates, unlinked, then a commit of both go.mod and go.sum."
if [ -n "$linked" ]; then echo "$linked"; fi
