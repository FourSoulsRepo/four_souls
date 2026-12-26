#!/usr/bin/env bash
# Installs and checks the tools the mise tasks need (16.8, B-07, ADR 045).
#
#   scripts/setup.sh [--profile translator|developer] [--check] [--yes]
#
# translator: git, mise with Go (the e2e test server) and Node, the npm
#   deps of frontend/ and e2e/, Playwright's Chromium and WebKit with
#   their system libraries.
#   Enough for the i18n, frontend, screenshots tasks.
# developer (default): all of that, plus every other mise tool (Wails
#   CLI, golangci-lint, shellcheck), and the C toolchain with GTK and
#   WebKitGTK (Linux) or the Xcode Command Line Tools (macOS).
# --check installs nothing and only reports; mise run doctor runs it.
# --yes asks nothing.
#
# Versions: mise.toml (tools), go.mod (Go's floor), e2e/package.json
# (Playwright). mise installs the tools into its own folder, without
# sudo. macOS gets mise from Homebrew; Linux from its installer into
# ~/.local/bin, and system packages from apt or dnf. Every command is
# printed before it runs; sudo only after a yes. The private card images
# submodule is never fetched.
# Bash 3.2 compatible: macOS ships that one.
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)

usage() {
	sed -n '2,15p' "$0" | sed 's/^# \{0,1\}//'
	exit "${1:-0}"
}

profile=developer
check=0
yes=0
while [ $# -gt 0 ]; do
	case $1 in
	--profile) profile=${2:-}; shift ;;
	--profile=*) profile=${1#--profile=} ;;
	--check) check=1 ;;
	--yes | -y) yes=1 ;;
	-h | --help) usage 0 ;;
	*) echo "unknown option: $1" >&2; usage 2 >&2 ;;
	esac
	shift
done
case $profile in
translator | developer) ;;
*) echo "unknown profile: '$profile' (translator or developer)" >&2; exit 2 ;;
esac

go_want=$(awk '$1 == "go" { print $2; exit }' "$root/go.mod")
pw_want=$(sed -n 's/.*"@playwright\/test": *"\([^"]*\)".*/\1/p' "$root/e2e/package.json")
# Where the mise installer puts mise.
mise_dir=$HOME/.local/bin
# The mise tools each profile needs; developer: every tool in mise.toml.
translator_tools='go node'

# --- Platform --------------------------------------------------------

os=$(uname -s)
machine=$(uname -m)
pm=
distro=$os
case $os in
Darwin)
	distro=macOS
	pm=brew
	;;
Linux)
	if [ -r /etc/os-release ]; then
		# shellcheck disable=SC1091
		distro=$(. /etc/os-release && echo "${PRETTY_NAME:-${ID:-Linux}}")
	fi
	if command -v apt-get > /dev/null 2>&1; then
		pm=apt
	elif command -v dnf > /dev/null 2>&1; then
		pm=dnf
	fi
	;;
esac
case $machine in
x86_64 | amd64 | arm64 | aarch64) arch_ok=1 ;;
*) arch_ok=0 ;;
esac

# --- Helpers ---------------------------------------------------------

# ver_ge a b: a >= b, for dotted numbers (1.27.2, 24).
ver_ge() {
	awk -v a="$1" -v b="$2" 'BEGIN {
		n = split(a, x, "."); m = split(b, y, ".")
		for (i = 1; i <= (n > m ? n : m); i++) {
			if (x[i] + 0 > y[i] + 0) exit 0
			if (x[i] + 0 < y[i] + 0) exit 1
		}
		exit 0
	}'
}

has() { command -v "$1" > /dev/null 2>&1; }

failed=0
todo=
hints=

# row tool found wanted status [required]: one line of the report.
# A required tool whose status is not OK fails the check.
row() {
	printf '  %-18s %-14s %-14s %s\n' "$1" "$2" "$3" "$4"
	if [ "$4" != OK ] && [ "${5:-required}" = required ]; then
		failed=1
	fi
}

need() { case " $todo " in *" $1 "*) ;; *) todo="$todo $1" ;; esac; }

hint() { hints="$hints
  $1"; }

# where tool dir...: sets found to the tool's path on PATH, else in one
# of the dirs, with onpath=0. Fails when it is nowhere.
where() {
	local tool=$1 dir
	shift
	onpath=1
	found=$(command -v "$tool" 2> /dev/null) && return 0
	onpath=0
	for dir in "$@"; do
		if [ -x "$dir/$tool" ]; then
			found=$dir/$tool
			return 0
		fi
	done
	return 1
}

# The step that brings git: the Xcode tools on macOS.
base_step() { if [ "$os" = Darwin ]; then echo xcode; else echo packages; fi; }

# mx cmd...: runs it with the tools of mise.toml on PATH. mise finds
# that file from the current dir: the repo root or one under it.
mx() { mise exec -- "$@"; }

# --- Checks ----------------------------------------------------------

check_git() {
	if has git; then
		row git "$(git --version | awk '{ print $3 }')" any OK
	else
		row git - any missing
		need "$(base_step)"
	fi
}

# The rules engine is a Go module; both go.mod pin it (ADR 055). Go
# fetches it, so nothing is installed here.
check_engine() {
	local v
	if v=$("$root/scripts/engine-version.sh" 2> /dev/null); then
		row "rules engine" "$v" pinned OK
	else
		row "rules engine" - pinned "wrong: run scripts/engine-version.sh"
	fi
}

# A linked clone of the engine is used instead of that version. Not an
# error, but the gates before a commit run without it.
check_engine_link() {
	local state
	if ! mx go version > /dev/null 2>&1; then
		return
	fi
	if ! state=$(mx "$root/scripts/engine-link.sh" state 2> /dev/null); then
		row "engine link" - - "wrong: run mise run engine-unlink"
	elif [ -n "$state" ]; then
		row "engine link" linked "not linked" "see the notes" optional
		hint "$state"
	fi
}

check_mise() {
	if ! where mise "$mise_dir"; then
		row mise - any missing
		need mise
		need trust
		need tools
		return
	fi
	if [ "$onpath" = 0 ]; then
		row mise "$("$found" --version | awk '{ print $1 }')" any "not on PATH"
		hint "add $mise_dir to PATH"
		PATH=$mise_dir:$PATH
	else
		row mise "$(mise --version | awk '{ print $1 }')" any OK
	fi
	# A config mise does not trust gives it no tools and no tasks.
	if mise trust --show 2> /dev/null | grep -q ': trusted$'; then
		row mise.toml trusted trusted OK
	else
		row mise.toml - trusted missing
		need trust
		need tools
	fi
}

# check_tools: every mise tool of the profile is installed.
check_tools() {
	local name ver missing want short
	if ! has mise; then
		return
	fi
	while read -r name ver missing want; do
		if [ "$profile" = translator ]; then
			case " $translator_tools " in *" $name "*) ;; *) continue ;; esac
		fi
		short=${name##*/}
		if [ "$missing" = "(missing)" ]; then
			row "$short" - "$want" missing
			need tools
		else
			row "$short" "$ver" "$want" OK
		fi
	done <<EOF
$(mise ls --current 2> /dev/null | awk '{ m = ($3 == "(missing)") ? $3 : "-"; print $1, $2, m, $NF }')
EOF
}

# Go's version must reach go.mod's go line; mise.toml pins one.
check_go_floor() {
	local v
	v=$(mx go env GOVERSION 2> /dev/null | sed 's/^go//') || v=
	if [ -z "$v" ]; then
		return
	fi
	if ver_ge "$v" "$go_want"; then
		row "go (go.mod)" "$v" ">= $go_want" OK
	else
		row "go (go.mod)" "$v" ">= $go_want" "wrong: raise go in mise.toml"
	fi
}

# check_npm dir step: the dir's node_modules match its lock file.
check_npm() {
	if ! mx npm --version > /dev/null 2>&1; then
		row "npm deps $1" - package-lock missing
		need "$2"
	elif [ ! -d "$root/$1/node_modules" ]; then
		row "npm deps $1" - package-lock missing
		need "$2"
	elif ! (cd "$root/$1" && mx npm ls --depth=0 > /dev/null 2>&1); then
		row "npm deps $1" stale package-lock wrong
		need "$2"
	else
		row "npm deps $1" installed package-lock OK
	fi
}

check_playwright() {
	local f=$root/e2e/node_modules/@playwright/test/package.json v
	if [ ! -f "$f" ]; then
		row playwright - "$pw_want" missing
		need e2e-deps
		return
	fi
	v=$(sed -n 's/^ *"version": *"\([^"]*\)".*/\1/p' "$f" | head -n 1)
	if [ "$v" = "$pw_want" ]; then
		row playwright "$v" "$pw_want" OK
	else
		row playwright "$v" "$pw_want" wrong
		need e2e-deps
	fi
}

# check_browser name: every download Playwright lists for it is complete.
check_browser() {
	local out dir missing=0 rev
	if [ ! -f "$root/e2e/node_modules/@playwright/test/package.json" ] || ! mx node --version > /dev/null 2>&1; then
		row "$1" - "for $pw_want" missing
		need browsers
		return
	fi
	out=$(cd "$root/e2e" && mx npx --no-install playwright install --dry-run "$1" 2> /dev/null) || out=
	rev=$(echo "$out" | sed -n "s/.*(playwright $1 v\([0-9]*\)).*/\1/p" | head -n 1)
	for dir in $(echo "$out" | sed -n 's/^ *Install location: *//p'); do
		[ -f "$dir/INSTALLATION_COMPLETE" ] || missing=1
	done
	if [ -z "$out" ] || [ "$missing" = 1 ]; then
		row "$1" - "rev ${rev:-?}" missing
		need browsers
	else
		row "$1" "rev $rev" "rev $rev" OK
	fi
}

# check_browser_libs: the system libraries the browsers link (Linux).
check_browser_libs() {
	local ok=0
	case $pm in
	apt)
		[ -f "$root/e2e/node_modules/@playwright/test/package.json" ] &&
			(cd "$root/e2e" && mx npx --no-install playwright install-deps --dry-run chromium webkit > /dev/null 2>&1) &&
			ok=1
		;;
	dnf)
		# shellcheck disable=SC2046
		rpm -q $(dnf_browser_pkgs) > /dev/null 2>&1 && ok=1
		;;
	*) return ;;
	esac
	if [ "$ok" = 1 ]; then
		row "browser libs" installed "$pm" OK
	else
		row "browser libs" - "$pm" missing
		need browser-libs
	fi
}

# golangci-lint must be built with a Go at least as new as the repo's
# (docs/wiki/Linters.md). mise builds it with its Go, but keeps that
# build when Go is raised later.
check_golangci_go() {
	local out built gov
	out=$(mx golangci-lint version 2> /dev/null) || return 0
	built=$(echo "$out" | sed -n 's/.*built with go\([0-9][0-9.]*\).*/\1/p')
	gov=$(mx go env GOVERSION 2> /dev/null | sed 's/^go//') || gov=
	if [ -n "$gov" ] && [ -n "$built" ] && ! ver_ge "$built" "$gov"; then
		row "golangci (go)" "go$built" ">= go$gov" "wrong: mise install -f golangci-lint"
	else
		row "golangci (go)" "go$built" ">= go$gov" OK
	fi
}

# The C side of the Wails build: cgo, GTK and WebKitGTK on Linux.
check_cbuild() {
	local pkg
	case $os in
	Darwin)
		if xcode-select -p > /dev/null 2>&1; then
			row "Xcode CLT" installed any OK
		else
			row "Xcode CLT" - any missing
			need xcode
		fi
		;;
	Linux)
		if has gcc; then
			row gcc "$(gcc -dumpversion)" any OK
		else
			row gcc - any missing
			need packages
		fi
		if ! has pkg-config; then
			row pkg-config - any missing
			need packages
			return
		fi
		row pkg-config "$(pkg-config --version)" any OK
		for pkg in gtk+-3.0 webkit2gtk-4.1; do
			if pkg-config --exists "$pkg"; then
				row "$pkg" "$(pkg-config --modversion "$pkg")" any OK
			else
				row "$pkg" - any missing
				need packages
			fi
		done
		;;
	esac
}

check_all() {
	failed=0
	todo=
	hints=
	echo "Profile: $profile; $distro ($machine), package manager: ${pm:-none}"
	printf '  %-18s %-14s %-14s %s\n' Tool Found Wanted Status
	check_git
	check_engine
	check_mise
	check_tools
	check_go_floor
	check_engine_link
	check_npm frontend frontend-deps
	check_npm e2e e2e-deps
	check_playwright
	check_browser chromium
	if [ "$pm" = dnf ]; then
		# Its build links Ubuntu's libraries (ICU 74 and more).
		row webkit - - "skipped: Playwright's WebKit needs Debian or Ubuntu" optional
	else
		check_browser webkit
	fi
	if [ "$os" = Linux ]; then
		check_browser_libs
	fi
	if [ "$profile" = developer ]; then
		check_cbuild
		check_golangci_go
	fi
	if [ "$os" = Linux ] && [ "$profile" = developer ]; then
		hint "Linux: the build, vet, test, lint and internal tasks need TAGS=webkit2_41"
	fi
	if [ -n "$hints" ]; then
		echo "Notes:$hints"
	fi
}

# --- Installs --------------------------------------------------------

run() {
	printf '+ %s\n' "$*"
	"$@"
}

# as_root cmd...: root runs it, everyone else through sudo.
as_root() {
	if [ "$(id -u)" = 0 ]; then
		run "$@"
	elif has sudo; then
		run sudo "$@"
	else
		echo "needs root, and sudo is missing: $*" >&2
		exit 1
	fi
}

sudo_word() { [ "$(id -u)" = 0 ] || echo "sudo "; }

apt_pkgs() {
	echo "git curl ca-certificates tar gzip"
	if [ "$profile" = developer ]; then
		echo "gcc pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev"
	fi
}

dnf_pkgs() {
	echo "git curl ca-certificates tar gzip"
	if [ "$profile" = developer ]; then
		echo "gcc pkgconf-pkg-config gtk3-devel webkit2gtk4.1-devel"
	fi
}

# Chromium's libraries on Fedora; Playwright's install-deps knows only apt.
dnf_browser_pkgs() {
	echo "nss nspr atk at-spi2-atk at-spi2-core cups-libs libdrm libxkbcommon"
	echo "libXcomposite libXdamage libXfixes libXrandr libxshmfence mesa-libgbm"
	echo "pango cairo alsa-lib dbus-libs expat"
}

# brew_get formula: install it, or upgrade the one brew already has.
brew_get() {
	if brew list --formula "$1" > /dev/null 2>&1; then
		run brew upgrade "$1"
	else
		run brew install "$1"
	fi
}

# fetch url file: download, failing on HTTP errors.
fetch() { run curl -fsSL --retry 3 -o "$2" "$1"; }

# install_mise: the official installer, into ~/.local/bin.
install_mise() {
	local tmp
	tmp=$(mktemp -d)
	fetch https://mise.run "$tmp/install.sh"
	run sh "$tmp/install.sh"
	rm -rf "$tmp"
	PATH=$mise_dir:$PATH
}

# The tools of the profile, for mise install; empty: every tool.
profile_tools() { if [ "$profile" = translator ]; then echo "$translator_tools"; fi; }

# describe step: one line of the plan.
describe() {
	case $1 in
	xcode) echo "Xcode Command Line Tools: run 'xcode-select --install' yourself, then this script again" ;;
	packages)
		case $pm in
		apt) echo "$(sudo_word)apt-get update; $(sudo_word)apt-get install -y $(apt_pkgs | tr '\n' ' ')" ;;
		dnf) echo "$(sudo_word)dnf install -y $(dnf_pkgs | tr '\n' ' ')" ;;
		esac
		;;
	mise)
		case $pm in
		brew) echo "brew install mise" ;;
		*) echo "mise from its installer (https://mise.run) into $mise_dir" ;;
		esac
		;;
	trust) echo "mise trust mise.toml: let mise read this repo's tools and tasks" ;;
	tools) echo "mise install $(profile_tools): the tools of mise.toml, into mise's own folder" ;;
	frontend-deps) echo "npm ci in frontend/" ;;
	e2e-deps) echo "npm ci in e2e/" ;;
	browsers)
		case $pm in
		dnf) echo "npx playwright install chromium (into Playwright's cache)" ;;
		*) echo "npx playwright install chromium webkit (into Playwright's cache)" ;;
		esac
		;;
	browser-libs)
		case $pm in
		apt) echo "the browsers' libraries: npx playwright install-deps chromium webkit (it runs sudo apt-get)" ;;
		dnf) echo "Chromium's libraries: $(sudo_word)dnf install -y $(dnf_browser_pkgs | tr '\n' ' ')" ;;
		esac
		;;
	esac
}

install_step() {
	case $1 in
	xcode)
		echo "Install the Xcode Command Line Tools: xcode-select --install" >&2
		exit 1
		;;
	packages)
		case $pm in
		apt)
			as_root apt-get update
			# shellcheck disable=SC2046
			as_root env DEBIAN_FRONTEND=noninteractive apt-get install -y $(apt_pkgs)
			;;
		dnf)
			# shellcheck disable=SC2046
			as_root dnf install -y $(dnf_pkgs)
			;;
		esac
		;;
	mise)
		case $pm in
		brew) brew_get mise ;;
		*) install_mise ;;
		esac
		;;
	trust) run mise trust "$root/mise.toml" ;;
	tools)
		# shellcheck disable=SC2046
		(cd "$root" && run mise install $(profile_tools))
		;;
	frontend-deps) (cd "$root/frontend" && run mx npm ci --no-audit --no-fund) ;;
	e2e-deps) (cd "$root/e2e" && run mx npm ci --no-audit --no-fund) ;;
	browsers)
		case $pm in
		dnf) (cd "$root/e2e" && run mx npx --no-install playwright install chromium) ;;
		*) (cd "$root/e2e" && run mx npx --no-install playwright install chromium webkit) ;;
		esac
		;;
	browser-libs)
		case $pm in
		apt)
			if [ "$(id -u)" != 0 ]; then
				# It fails while anything is missing, after the list.
				echo "Playwright runs this with sudo:"
				(cd "$root/e2e" && mx npx --no-install playwright install-deps --dry-run chromium webkit) || true
			fi
			(cd "$root/e2e" && run mx npx --no-install playwright install-deps chromium webkit)
			;;
		dnf)
			# shellcheck disable=SC2046
			as_root dnf install -y $(dnf_browser_pkgs)
			;;
		esac
		;;
	esac
}

# --- Main ------------------------------------------------------------

old_path=$PATH
# mise reads mise.toml from here; the checks run its tools.
cd "$root"
if check_all; then :; fi
if [ "$check" = 1 ]; then
	if [ "$failed" = 1 ]; then
		echo "Missing or wrong tools: run scripts/setup.sh --profile $profile"
		exit 1
	fi
	echo "Everything the $profile profile needs is here."
	exit 0
fi

# The order matters: mise before its tools, Node before npm.
plan=
for step in xcode packages mise trust tools frontend-deps e2e-deps browsers browser-libs; do
	case " $todo " in *" $step "*) plan="$plan $step" ;; esac
done
# Linux: curl fetches the mise installer.
if [ "$os" = Linux ] && ! has curl; then
	case " $plan " in *" packages "*) ;; *) plan=" packages$plan" ;; esac
fi
if [ -z "$plan" ]; then
	echo "Nothing to install."
	exit "$failed"
fi
if [ -z "$pm" ] || [ "$arch_ok" = 0 ]; then
	echo "Unsupported system: $distro ($machine)." >&2
	echo "This script knows macOS (Homebrew) and Linux with apt or dnf, on x86_64 or arm64." >&2
	echo "Install the tools above by hand: docs/wiki/Developer-setup.md." >&2
	exit 1
fi
if [ "$pm" = brew ] && ! has brew; then
	echo "Homebrew is missing. Install it from https://brew.sh, then run this script again." >&2
	exit 1
fi

echo
echo "The plan:"
for step in $plan; do
	echo "  - $(describe "$step")"
done
if [ "$yes" = 0 ]; then
	if [ ! -r /dev/tty ]; then
		echo "No terminal to ask; run with --yes to go ahead." >&2
		exit 1
	fi
	printf 'Go ahead? [y/N] '
	read -r answer < /dev/tty
	case $answer in
	y | Y | yes) ;;
	*) echo "Nothing installed."; exit 1 ;;
	esac
fi

for step in $plan; do
	echo
	echo "== $(describe "$step" | head -n 1)"
	install_step "$step"
done

echo
check_all
case ":$old_path:" in
*":$mise_dir:"*) ;;
*) [ -x "$mise_dir/mise" ] && echo "Add to your shell profile: export PATH=\"$mise_dir:\$PATH\"" ;;
esac
echo "Run tasks with mise run <task>; mise tasks lists them."
exit "$failed"
