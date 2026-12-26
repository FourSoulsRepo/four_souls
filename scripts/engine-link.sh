#!/bin/sh
# Builds the game with a local clone of the rules engine instead of the
# version go.mod pins (ADR 055, Decision 3):
#
#   scripts/engine-link.sh link     mise run engine-link (ENGINE=<path>)
#   scripts/engine-link.sh unlink   mise run engine-unlink
#   scripts/engine-link.sh state    one line per linked clone, else nothing
#
# link writes .cache/engine/go.work: the modules of this repo's go.work
# plus the clone. Then it sets GOWORK to that file in mise.local.toml, so
# every mise task and mise exec uses it. No tracked file changes.
set -eu

# The modules that live in their own repo: name, GitHub repo (its module
# path is github.com/<repo>), and folder next to this repo. The name in
# capitals is the variable that gives another folder: ENGINE=<path>.
modules='
engine FourSoulsRepo/rules_engine rules_engine
'

root=$(cd "$(dirname "$0")/.." && pwd)
work=$root/.cache/engine/go.work
conf=$root/mise.local.toml

fail() {
	echo "engine-link: $1" >&2
	shift
	for line in "$@"; do echo "  $line" >&2; done
	exit 1
}

# linked_work: the GOWORK mise.local.toml sets, or nothing.
linked_work() {
	if [ -f "$conf" ]; then
		mise config get --file "$conf" env.GOWORK 2> /dev/null || true
	fi
}

# describe DIR: the clone with its commit and uncommitted changes.
describe() {
	if ! at=$(git -C "$1" rev-parse --short=12 HEAD 2> /dev/null); then
		echo "$1 (no git commit)"
	elif [ -n "$(git -C "$1" status --porcelain)" ]; then
		echo "$1 at $at, with uncommitted changes"
	else
		echo "$1 at $at"
	fi
}

# has_pin DIR: the clone's commit contains the pinned one. The version
# is a tag, or ends in 12 digits of the commit. A clone that was not
# pulled does not know that commit at all.
has_pin() {
	rev=$(echo "$pin" | sed -E 's/^v.*[-.][0-9]{14}-([0-9a-f]{12})$/\1/')
	git -C "$1" rev-parse --verify --quiet "$rev^{commit}" > /dev/null 2>&1 &&
		git -C "$1" merge-base --is-ancestor "$rev" HEAD 2> /dev/null
}

link() {
	pin=$("$root/scripts/engine-version.sh")
	old=$(linked_work)
	if [ -n "$old" ] && [ "$old" != "$work" ]; then
		fail "mise.local.toml sets GOWORK to another file: $old" "Remove that line first."
	fi

	# The arguments of go work init: this repo's modules, then the clones.
	set --
	dirs=$(cd "$root" && GOWORK=$root/go.work go list -m -f '{{.Dir}}')
	while read -r dir; do set -- "$@" "$dir"; done <<-EOT
		$dirs
	EOT
	clones=
	while read -r name repo folder; do
		[ -n "$name" ] || continue
		var=$(echo "$name" | tr '[:lower:]' '[:upper:]')
		dir=$(printenv "$var" || true)
		dir=${dir:-$(dirname "$root")/$folder}
		# A relative path starts at this repo, where mise runs the task.
		case $dir in /*) ;; *) dir=$root/$dir ;; esac
		if [ ! -d "$dir" ]; then
			fail "no clone of the $name at $dir" \
				"git clone https://github.com/$repo.git \"$dir\"" \
				"Or name another folder: $var=<path> mise run engine-link"
		fi
		dir=$(cd "$dir" && pwd)
		found=$(awk '$1 == "module" { print $2; exit }' "$dir/go.mod" 2> /dev/null || true)
		if [ "$found" != "github.com/$repo" ]; then
			fail "$dir is not the $name" "Its go.mod names ${found:-no module}, not github.com/$repo."
		fi
		set -- "$@" "$dir"
		clones="$clones$name $dir
"
	done <<-EOT
		$modules
	EOT

	mkdir -p "$(dirname "$work")"
	tmp=$(mktemp -d "$(dirname "$work")/.link.XXXXXX")
	trap 'rm -rf "$tmp"' EXIT
	(cd "$root" && GOWORK=$tmp/go.work go work init "$@")
	rm -f "$work.sum"
	mv "$tmp/go.work" "$work"
	mise set --file "$conf" "GOWORK=$work"

	while read -r name dir; do
		[ -n "$name" ] || continue
		echo "linked $name: $(describe "$dir")"
		if [ "$name" = engine ] && ! has_pin "$dir"; then
			echo "warning: this clone lacks the pinned commit ($pin); pull it, or the game may not build" >&2
		fi
	done <<-EOT
		$clones
	EOT
	echo "Back to the pinned version: mise run engine-unlink"
}

unlink() {
	old=$(linked_work)
	if [ "$old" = "$work" ]; then
		mise unset --file "$conf" GOWORK
		# Nothing but the table mise made for the key: drop the file.
		if [ -z "$(grep -v -e '^[[:space:]]*$' -e '^\[env\]$' "$conf" || true)" ]; then
			rm "$conf"
		fi
	elif [ -n "$old" ]; then
		echo "mise.local.toml sets GOWORK to another file, left alone: $old" >&2
	fi
	rm -f "$work" "$work.sum"
	echo "rules engine: $("$root/scripts/engine-version.sh"), from go.mod"
}

# state asks Go, not mise.local.toml: GOWORK can come from the shell too.
state() {
	while read -r name repo folder; do
		[ -n "$name" ] || continue
		dir=$(cd "$root" && go list -m -f '{{if .Main}}{{.Dir}}{{end}}' "github.com/$repo")
		if [ -n "$dir" ]; then
			echo "LINKED $name, not the pinned one: $(describe "$dir"). Before a commit: mise run engine-unlink"
		fi
	done <<-EOT
		$modules
	EOT
}

case ${1:-} in
link | unlink | state) "$1" ;;
*)
	echo "usage: scripts/engine-link.sh link|unlink|state" >&2
	exit 2
	;;
esac
