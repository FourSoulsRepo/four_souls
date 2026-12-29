# Four Souls

Notes for the Four Souls fan game: a desktop network card game for 2–4 players, built with Wails (Go + React/TypeScript).

![A four-player game on the table](images/screen-table-4p.png)

Pick your group: players, people who run a game server, translators, or developers. Developer pages describe the current code. Decisions live in `docs/architecture/` (ADRs); user-visible behavior in `docs/use-cases/`; the plan in `docs/roadmap.md`.

## Players

* [First start](First-start) — getting past the macOS and Windows warnings; Linux packages.
* [Playing over the internet](Playing-over-the-internet) — virtual LAN (Tailscale, ZeroTier, Radmin VPN, Hamachi) or port forwarding.
* [Challenges](Challenges) — two players together against Pilfering Krampus or Mischievous The Haunt: hosting, rules, the table.
* [Playing with bots](Playing-with-bots) — seat standard or hard bots on free seats; how they show at the table; 2 vs 2 in teams.
* [Diagnostics](Diagnostics) — the game is slow: run `--diagnose` and send the report.
* [Giving cents](Giving-cents) — offer some of your ¢ to another player; they accept or decline.
* [Controls tutorial](Controls-tutorial) — a guided game that shows a table player the app's controls.

## Server admins

* [Dedicated server on a VPS](https://github.com/FourSoulsRepo/four_souls/blob/main/pkg/server/docs/wiki/Dedicated-server-on-a-VPS.md) — rent a server and host games for friends.
* [Server as a systemd service](https://github.com/FourSoulsRepo/four_souls/blob/main/pkg/server/docs/wiki/Server-as-a-systemd-service.md) — the server binary, started by systemd.
* [Server in Docker](https://github.com/FourSoulsRepo/four_souls/blob/main/pkg/server/docs/wiki/Server-in-Docker.md) — the release image from GHCR, or one Dockerfile builds it.
* [Server with Docker Compose and Caddy](https://github.com/FourSoulsRepo/four_souls/blob/main/pkg/server/docs/wiki/Server-with-Docker-Compose-and-Caddy.md) — HTTPS on your domain.
* [Server from a local build](https://github.com/FourSoulsRepo/four_souls/blob/main/pkg/server/docs/wiki/Server-from-a-local-build.md) — your own binary in the Docker setup.
* [Load test](https://github.com/FourSoulsRepo/four_souls/blob/main/pkg/server/docs/wiki/Load-test.md) — play whole games against your server and see how much it takes.

## Translators

* [Translate the interface](Translate-the-interface) — one JSON file per language, its check, and screenshots in your language.
* [Translate cards](Translate-cards) — card names and texts in the card data, translator credits, card images.
* [Translating with an AI agent](Translating-with-an-AI-agent) — the todo/done loop and a ready prompt.

## Developers

* [Repo layout](Repo-layout) — where everything lives and why.
* [Developer setup](Developer-setup) — one script installs the tools; `mise run doctor` checks them.
* [Build modes](Build-modes) — embedded vs. external files, versions, platforms.
* [Profiling](Profiling) — runtime traces and profiles behind the `trace` build tag.
* [Linters](Linters) — strict Go and frontend linting, and how to run it.
* [Screenshots](Screenshots) — capture the UI without a real window.
* [Client](Client) — how the React client is put together: store, lobby, playback, table.
* [Animations](Animations) — every animation, who owns a card, and the clash checks.
* [Layers](Layers) — which window draws over which, and the order check.
* [Frontend tests](Frontend-tests) — unit tests, UI tests, and how to keep the frontend testable.
* [E2E test rules](E2E-test-rules) — how to write a UI test that passes under load and still checks the app.
* [Internal builds](Internal-builds) — the app for play tests with friends.
* [Releases](Releases) — version tags, draft releases, archives.
* [Card data tools](Card-data-tools) — where card data and images come from.
* [Rules engine](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Rules-engine.md) — map of the engine code and its main rules.
* [Effect blocks](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Effect-blocks.md) — the blocks cards are built from.
* [Adding a card](Adding-a-card) — write and test a card, or a whole fan set.
* [Situation payload](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md) — sandbox situations and rules tests.
* [Website wasm](Website-wasm) — the rules website: the engine in the browser, the page, its routes and links, build, size, deploy.
* [Fuzzing](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Fuzzing.md) — random games that check the engine state.
* [Fuzz and sequence tests](Fuzz-and-sequence-tests) — the game's fuzz targets, and random hub and room sequences.
* [Bots](https://github.com/FourSoulsRepo/four_souls/blob/main/pkg/server/docs/wiki/Bots.md) — bot levels, their worlds, card values, server options, a new set's rule, and the arena that measures them.
* [Server](https://github.com/FourSoulsRepo/four_souls/blob/main/pkg/server/docs/wiki/Server.md) — how the lobby, game rooms and transport fit together.
* [Banned cards](Banned-cards) — cards no game deals, and how to lift a ban.
* [Test timings](Test-timings) — how long each test run took, kept for every run.
