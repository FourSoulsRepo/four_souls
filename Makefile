# Every Go module in the workspace (see go.work).
MODULES := . ./pkg/rules_engine ./pkg/card_db ./pkg/record

# Extra build tags, e.g. TAGS=webkit2_41 on Ubuntu 24.04.
TAGS ?=

# golangci-lint binary; must be built with a Go version >= the local toolchain.
# scripts/setup.sh puts the right one into .cache/bin; else the one on PATH.
ROOT := $(CURDIR)
GOLANGCI ?= $(if $(wildcard $(ROOT)/.cache/bin/golangci-lint),$(ROOT)/.cache/bin/golangci-lint,golangci-lint)

# make doctor PROFILE=translator: only what translators need (16.8).
PROFILE ?= developer

# Fuzzing (docs/wiki/Fuzzing.md): how long to fuzz, how long to shrink a
# failing input, which cards fuzz-focused keeps in play (comma-separated;
# empty: the test's own list), how many games sims plays, which set
# codes fuzz-new plays with (comma-separated; empty: all).
FUZZTIME ?= 10m
MINIMIZE ?= 5s
FOCUS ?=
SIMS ?= 3000
SETS ?=

# Games per line-up of make bots (ADR 033, Decision 18.3).
BOT_GAMES ?= 50

# make bots BOT_TEAMS=aabb (or abab): the 2 vs 2 line-ups instead of
# the default ones (ADR 040, 27.4).
BOT_TEAMS ?=

# Flags of make bot-values, e.g. BOT_VALUES=-missing after a new set
# (ADR 033, Decision 20.7).
BOT_VALUES ?=

# How many Playwright workers e2e and screenshots run at once (19.38).
E2E_WORKERS ?= 5

# Language of the screenshot scenes (ADR 021), e.g. LOCALE=qps; shots
# go into .cache/screenshots/<LOCALE>/. Not LANG: the shell sets that.
LOCALE ?=

# make i18n LOCALE=xx AREA=lobby: one area of the key names (ADR 021, 16).
AREA ?=

# Packages of every module, for one go test or go vet call: then the
# packages of all modules share the CPUs, not one module at a time.
PACKAGES := $(addsuffix /...,$(MODULES))

# The embed pass of test and vet: only the packages that build other
# files with -tags embed, or import one (scripts/tag-packages.sh); the
# rest would run the same code twice. Go's test cache keys on the tags,
# so it never skips them by itself.
EMBED_PASS = pkgs=$$(scripts/tag-packages.sh embed "$(TAGS)" $(PACKAGES)) && if [ -n "$$pkgs" ]; then go $(1) -tags "$(TAGS) embed" $$pkgs; fi

# The test, check and long targets log their wall time into
# .cache/timings/runs.tsv (docs/wiki/Test-timings.md): target X times
# its body, the hidden target _X.
TIMED = @TAGS="$(TAGS)" E2E_WORKERS="$(E2E_WORKERS)" LOCALE="$(LOCALE)" SIMS="$(SIMS)" BOT_GAMES="$(BOT_GAMES)" scripts/timed.sh $@ $(MAKE) --no-print-directory _$@
TIMED_TARGETS := test vet lint frontend e2e e2e-games screenshots sims bots bot-values

.DEFAULT_GOAL := help
.PHONY: help doctor update-deps test vet build wasm site lint i18n frontend e2e e2e-games screenshots internal server-archives fuzz fuzz-engine fuzz-focused fuzz-sets fuzz-new fuzz-challenge sims bots bot-values $(addprefix _,$(TIMED_TARGETS))

$(TIMED_TARGETS):
	$(TIMED)

help: ## Show this help
	@echo "Usage: make <target> [VAR=value]"
	@echo
	@awk 'BEGIN {FS = ":.*## "} /^[a-z0-9-]+:.*## / {printf "  %-14s %s\n", $$1, $$2}' $(MAKEFILE_LIST)
	@echo
	@echo "Variables: TAGS, GOLANGCI, PLATFORM, VERSION, FUZZTIME=$(FUZZTIME), MINIMIZE=$(MINIMIZE), FOCUS=$(FOCUS), SIMS=$(SIMS), SETS=$(SETS), BOT_GAMES=$(BOT_GAMES), BOT_TEAMS=$(BOT_TEAMS), BOT_VALUES=$(BOT_VALUES), E2E_WORKERS=$(E2E_WORKERS), LOCALE=$(LOCALE), AREA=$(AREA), PROFILE=$(PROFILE)"

# Tools and versions: scripts/versions.env, go.mod, e2e/package.json.
doctor: ## Check the tools make needs, with versions (PROFILE=translator)
	@GOLANGCI=$(GOLANGCI) scripts/setup.sh --check --profile $(PROFILE)

# Latest Go modules and npm packages. go get -t covers every module the
# packages and their tests import; go.mod's graph-only modules are not
# in the build and are left to Wails. npm: ncu raises package.json, then
# npm install. typescript stays on 6.0.x: typescript-eslint accepts only
# typescript below 6.1. Afterwards keep WAILS_VERSION equal to go.mod's wails/v2.
update-deps: ## Update Go modules and npm packages to their latest versions
	@for m in $(MODULES); do (cd $$m && go get -t -u ./... && go mod tidy) || exit 1; done
	@cd frontend && npx --yes npm-check-updates -u --reject typescript && npm install --no-audit --no-fund
	@cd e2e && npx --yes npm-check-updates -u && npm install --no-audit --no-fund
	@echo "Check: WAILS_VERSION in scripts/versions.env must equal wails/v2 in go.mod."

test: ## Run tests in every Go module, plus embed mode
_test:
	@go test -tags "$(TAGS)" $(PACKAGES) && $(call EMBED_PASS,test)

vet: ## Run go vet in every Go module, plus embed mode
_vet:
	@go vet -tags "$(TAGS)" $(PACKAGES) && $(call EMBED_PASS,vet)

build: ## Build every Go module
	@for m in $(MODULES); do (cd $$m && go build -tags "$(TAGS)" ./...) || exit 1; done

# The engine and the website must always build for the browser (A-09).
wasm: ## Build the engine and the website for js/wasm
	@cd pkg/rules_engine && GOOS=js GOARCH=wasm go build ./...
	@GOOS=js GOARCH=wasm go build -o /dev/null ./cmd/website

# The rules website (ADR 026, 12.1, 12.2). Its .wasm: card data embedded,
# no images; only the gzipped file is kept, in .cache/site (git-ignored;
# Vite empties its own dist-site). The page unpacks it. Fails above
# SITE_BUDGET bytes of gzip, then runs the Node smoke test on it. Then
# Go's wasm_exec.js joins it there, and Vite builds the page into
# frontend/dist-site with .cache/site as its public folder; the page
# becomes index.html, as GitHub Pages wants.
# TAGS=cardimages embeds the card thumbnails (ADR 038): it needs the
# private images submodule, and the budget grows to 6 MB. The full
# images must never reach the .wasm; the go list check fails if they do.
SITE_DIR := .cache/site
SITE_IMAGES := $(filter cardimages,$(TAGS))
SITE_BUDGET := $(if $(SITE_IMAGES),6000000,3000000)

site: ## Build the rules website into frontend/dist-site: site.wasm.gz (size check, smoke test) and the page; TAGS=cardimages: with thumbnails
	@mkdir -p $(SITE_DIR)
	@$(if $(SITE_IMAGES),test -d pkg/card_db/images/thumbs/en/b2 || (echo "the card images submodule is missing" && exit 1))
	@$(if $(SITE_IMAGES),go generate ./pkg/card_db/images)
	@if GOOS=js GOARCH=wasm go list -deps -tags "embed $(SITE_IMAGES)" ./cmd/website | grep -qx 'github.com/FourSoulsRepo/card_db/images'; then echo "the site imports the full card images (ADR 038)"; exit 1; fi
	@GOOS=js GOARCH=wasm go build -tags "embed $(SITE_IMAGES)" -trimpath -ldflags "-s -w -X github.com/FourSoulsRepo/four_souls/internal/version.App=$(VERSION)" -o $(SITE_DIR)/site.wasm ./cmd/website
	@raw=$$(wc -c < $(SITE_DIR)/site.wasm | tr -d ' ') && gzip -9 -n -f $(SITE_DIR)/site.wasm && gz=$$(wc -c < $(SITE_DIR)/site.wasm.gz | tr -d ' ') && \
		echo "site.wasm: $$raw bytes raw, $$gz bytes gzip (budget $(SITE_BUDGET))" && \
		if [ $$gz -gt $(SITE_BUDGET) ]; then echo "site.wasm.gz is above the $(SITE_BUDGET)-byte budget (ADR 026, 038)"; exit 1; fi
	@node cmd/website/smoke.mjs "$$(go env GOROOT)/lib/wasm/wasm_exec.js" $(SITE_DIR)/site.wasm.gz $(if $(SITE_IMAGES),images)
	@# install sets its own mode: the toolchain's copy is read-only (19.201).
	@install -m 644 "$$(go env GOROOT)/lib/wasm/wasm_exec.js" $(SITE_DIR)/wasm_exec.js
	@cd frontend && npx vite build --mode site --logLevel warn && mv dist-site/site.html dist-site/index.html
	@echo "site: frontend/dist-site/index.html"

# Strict linters with security rules (PR-03); one config for every module.
# shellcheck is optional: without it the shell scripts are skipped.
lint: ## Run golangci-lint in every Go module, plus embed mode, make i18n, shellcheck
_lint:
	@for m in $(MODULES); do (cd $$m && $(GOLANGCI) run --config $(ROOT)/.golangci.yml --build-tags "$(TAGS)" ./... && $(GOLANGCI) run --config $(ROOT)/.golangci.yml --build-tags "$(TAGS) embed" ./...) || exit 1; done
	@$(MAKE) --no-print-directory i18n LOCALE= AREA=
	@if command -v shellcheck > /dev/null; then shellcheck -x scripts/*.sh release/*.sh; else echo "shellcheck not found: shell scripts not checked (make doctor)"; fi

# Translation checks (ADR 021, 10 and 16), run by Vitest. Without LOCALE:
# unused and stray keys, placeholders in every language file. LOCALE=xx:
# merge .cache/translations/xx/done.json, write todo.json there, and fail
# on every line still to do; AREA=lobby limits it to one area.
# The default reporter prints the list even when nothing is left.
i18n: ## Check translations; LOCALE=xx: that language in full (AREA=lobby)
	@cd frontend && I18N_LOCALE=$(LOCALE) I18N_AREA=$(AREA) npx vitest run --reporter=default src/translations.test.ts $(if $(LOCALE),,src/i18n.test.ts)

# Frontend checks for every commit (ADR 008).
frontend: ## Typecheck, lint and unit-test the frontend
_frontend:
	@cd frontend && npm run typecheck && npm run lint && npm test

# Playwright lives in e2e/, so frontend installs never download Chromium.
# Fake Wails bindings via ?fake; no Go process needed.
E2E := cd e2e && npm install --no-audit --no-fund && npx playwright install chromium webkit &&

# make site first: site.spec.ts tests the built rules website (12.2).
e2e: ## Run end-to-end UI tests (Playwright), the rules website too
_e2e: site
	@$(E2E) npx playwright test --workers $(E2E_WORKERS)

e2e-games: ## Play whole random games with every set through the UI (slow)
_e2e-games:
	@$(E2E) FULL_GAMES=1 npx playwright test games --project chromium --workers 1

screenshots: ## Run e2e and save UI screenshots into .cache/screenshots (LOCALE=qps)
_screenshots: site
	@$(E2E) LOCALE=$(LOCALE) SCREENSHOTS=1 npx playwright test --project chromium --workers $(E2E_WORKERS)

# Internal play-test build (7.12): card images embedded, the version
# names the commit. Needs the private images submodule. PLATFORM picks
# another target, e.g. windows/amd64; empty builds for this machine.
INTERNAL_VERSION := internal-$(shell git rev-parse --short HEAD)
PLATFORM ?=

internal: ## Build the app for play tests, card images included
	@test -d pkg/card_db/images/en/b2 || (echo "the card images submodule is missing" && exit 1)
	@go generate ./pkg/card_db/images
	@wails build -m $(if $(PLATFORM),-platform $(PLATFORM)) -tags "$(TAGS) embed cardimages" -ldflags "-X github.com/FourSoulsRepo/four_souls/internal/version.App=$(INTERNAL_VERSION)"
	@# wails build regenerates the bindings as executable files; keep them 644.
	@chmod 644 frontend/wailsjs/go/*/* frontend/wailsjs/go/models.ts frontend/wailsjs/runtime/*

# The release server archives (8.17) into .cache/server; needs macOS
# for the universal macOS binary. VERSION is stamped into the server.
VERSION ?= dev

server-archives: ## Build the release server archives into .cache/server
	@release/server.sh "$(VERSION)" .cache/server

# Go fuzzes one target at a time, so fuzz runs them one after another.
fuzz: fuzz-engine fuzz-sets fuzz-challenge ## Run fuzz-engine, fuzz-sets, then fuzz-challenge (FUZZTIME each)

fuzz-engine: ## Fuzz the engine with its test cards (FuzzAllCards)
	@cd pkg/rules_engine && go test -run '^$$' -fuzz=FuzzAllCards -fuzztime=$(FUZZTIME) -fuzzminimizetime=$(MINIMIZE) .

fuzz-focused: ## Fuzz with FOCUS cards in every play area (FuzzFocused)
	@cd pkg/rules_engine && FOUR_SOULS_FOCUS=$(FOCUS) go test -run '^$$' -fuzz=FuzzFocused -fuzztime=$(FUZZTIME) -fuzzminimizetime=$(MINIMIZE) .

fuzz-sets: ## Fuzz with every real card set (FuzzSets)
	@cd pkg/rules_engine && go test -run '^$$' -fuzz=FuzzSets -fuzztime=$(FUZZTIME) -fuzzminimizetime=$(MINIMIZE) ./cards/

fuzz-new: ## Fuzz with only the SETS card sets, rooms mostly on (FuzzFocusedSets)
	@cd pkg/rules_engine && FOUR_SOULS_SETS=$(SETS) go test -run '^$$' -fuzz=FuzzFocusedSets -fuzztime=$(FUZZTIME) -fuzzminimizetime=$(MINIMIZE) ./cards/

fuzz-challenge: ## Fuzz a test challenge with a final boss and minions, Krampus and Trick or Treat (FuzzChallengeSets)
	@cd pkg/rules_engine && go test -run '^$$' -fuzz=FuzzChallengeSets -fuzztime=$(FUZZTIME) -fuzzminimizetime=$(MINIMIZE) ./cards/

sims: ## Play SIMS whole random games with the real sets, then the challenges; then the bot memory's long run
_sims:
	@cd pkg/rules_engine && FOUR_SOULS_SIMS=$(SIMS) go test -count=1 -timeout 60m -run '^TestSimulations$$' -v ./cards/
	@FOUR_SOULS_MEMORY_STRESS=1 go test -count=1 -timeout 60m -run '^TestMemoryStress$$' -v ./internal/world

# The bot arena (ADR 033, Decision 18): whole games between bot levels,
# BOT_GAMES per line-up; fails on a refused bot intent or when under 95%
# of games end with a winner within the turn cap, or a loop guard. Then
# TestStandardNoLoop: whole standard games that once looped (Decision
# 8.6), too long for go test's timeout; and TestBotsGame's twenty games
# of a player and bots on the server (23.8). Local.
bots: ## Play whole games between bot levels and print wins (BOT_GAMES, BOT_TEAMS); then the loop replays
_bots:
	@go run ./cmd/bot_arena -games $(BOT_GAMES) $(if $(BOT_TEAMS),-teams $(BOT_TEAMS))
	@FOUR_SOULS_ARENA_GAMES=1 go test -count=1 -timeout 60m -run '^TestStandardNoLoop$$' -v ./internal/arena
	@FOUR_SOULS_BOT_GAMES=1 go test -count=1 -timeout 60m -run '^TestBotsGame$$' ./internal/server

# The bots' card values (ADR 033, Decision 20): measures every loot card
# and item on positions of arena games and writes internal/bot/values.json.
# After cards are added: make bot-values (or BOT_VALUES=-missing), then
# make bots. Local; a full run takes at most half an hour (11 minutes on
# 12 cores, 2026-11-17).
bot-values: ## Measure the bots' card values into internal/bot/values.json (BOT_VALUES)
_bot-values:
	@go run ./cmd/bot_values $(BOT_VALUES)
