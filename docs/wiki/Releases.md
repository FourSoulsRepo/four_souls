# Releases

A version tag builds every platform, runs the full UI test suite and makes a **draft** GitHub release (`.github/workflows/release.yml`). The draft appears only when the builds and the tests pass. Nothing is public until the owner publishes it.

## Make a release

1. Move the `Unreleased` items in `CHANGELOG.md` under a new `## X.Y.Z - YYYY-MM-DD` section and commit.
2. Tag that commit and push the tag:

```sh
git tag v0.1.0
git push origin v0.1.0
```

A tag with a suffix, like `v0.1.0-test`, is a trial: its draft is marked as a pre-release, never the latest one. Delete trial drafts and tags when done.

The version shown in the app's main menu is the tag without the `v`.

## The UI tests decide

Job `e2e` runs `mise run e2e` once for Chromium and once for WebKit, on Linux, next to the builds (37.11, owner 2026-12-28). Job `release` needs both, so a failed test means no draft.

1. Download the failed job's artifact `e2e-<browser>-<attempt>`: traces, match records, timings ([Frontend tests](Frontend-tests#what-ci-runs)). It stays 7 days.
2. Find the cause. Never press "Re-run failed jobs" to see if it passes.
3. A fix is a commit on `main`. Delete the tag, then tag the new commit and push the tag again; there was no release, so nobody has the old one.

The builds' artifacts are named `release-…`; job `release` takes only those, so a failed run's evidence never gets into a release.

## Versions

* **App:** semantic versions, from the tag (`v1.2.3` → `1.2.3`). Minor for new features, patch for fixes; 1.0.0 is for the owner to call.
* **Rules engine:** `rulesengine.Version` in `version.go` of the engine repo, bumped with every change to rules behavior. Saved games only load on the same engine version (N-11).
* The release notes start with both: **App 1.2.3 · Rules engine 0.4.1**, then the changelog section (`cmd/relnotes`). A tag that is not a version, or a release without its changelog section, fails before anything is built.
* The engine tags itself: its repo ([FourSoulsRepo/rules_engine](https://github.com/FourSoulsRepo/rules_engine)) tags `vX.Y.Z` on its own `main` when a new `Version` reaches it. A game release tags only the game: its engine is the one `go.mod` pins (ADR 055), and the release notes read `Version` from that.

## What it builds

| Archive | Contents |
|---|---|
| `four-souls-<version>-windows-amd64.zip` | `FourSouls.exe` |
| `four-souls-<version>-macos-universal.zip` | `FourSouls.app` (Intel and Apple silicon) |
| `four-souls-<version>-linux-amd64.tar.gz` | `FourSouls` |
| `four-souls-server-windows-amd64.zip`, `-windows-arm64.zip` | `four_souls_server.exe` |
| `four-souls-server-macos-universal.zip` | `four_souls_server` (Intel and Apple silicon) |
| `four-souls-server-linux-amd64.tar.gz`, `-linux-arm64.tar.gz` | `four_souls_server`, statically linked |

Each platform also gets a `for-poor` archive, e.g. `four-souls-for-poor-<version>-linux-amd64.tar.gz`: the same game without card images, just for fun. The edition comes before the version, so these sort after the full archives in the release. The app has no Linux or Windows arm64 archive; the server keeps them, for ARM servers. Cards, backs, dice and mats then show as text and plain colors.

Every archive also has `README.txt` (from `release/README.txt`, or `release/SERVER.txt` for the server), `LICENSE` and `NOTICE`. The server's `NOTICE` is `release/SERVER-NOTICE`: only what the server links (GR-87). `TestServerNoticeListsEveryModule` (`pkg/server/cmd/server`) fails while a module of `go list -deps ./pkg/server/cmd/server` is missing there; add it in the same change as the dependency.

The release also has `SHA256SUMS.txt`: the SHA-256 of every app and server archive, one `<hash>  <name>` line each. The in-app update drops a download whose hash does not match (ADR 029). Check downloaded archives by hand with `sha256sum -c --ignore-missing SHA256SUMS.txt` in their folder.

Server archives carry no version in their names (8.17), so `https://github.com/FourSoulsRepo/four_souls/releases/latest/download/four-souls-server-linux-amd64.tar.gz` always gets the newest server; the Dockerfile relies on it. "Latest" skips drafts and pre-releases. App archives keep their versions.

The app is built with `-tags "embed cardimages"` after `go generate ./pkg/card_db/images` (`for-poor`: `embed` only); the server only with `embed` (it needs card text, not images) and `CGO_ENABLED=0`, so its Linux binaries run on any distribution, Alpine included. Linux builds use WebKitGTK 4.1 (`webkit2_41`), so players need `libwebkit2gtk-4.1` (Ubuntu 22.04 and later).

## App identity

Every release has the same identity (B-03), so the OS treats it as the same app:

* Bundle ID `io.github.foursoulsrepo.foursouls` on macOS (`build/darwin/Info.plist`) and in the Windows manifest (`build/windows/wails.exe.manifest`).
* Product name "Four Souls", company "FourSoulsRepo" (`wails.json`, `info`); Windows shows them in the file's details.
* The build stamps the release version into `wails.json` `info.productVersion`; Wails puts it into `Info.plist` (`CFBundleVersion`, `CFBundleShortVersionString`) and the Windows file and product versions (`build/windows/info.json`). These take numbers only: a trial tag drops its suffix (`v1.2.3-test` shows 1.2.3), and CI builds show 0.0.0.
* No code signing; see `README.txt` for the first start.

`identity_test.go` fails if any of these drift.

## Card images

A release needs the private card images. The workflow checks them out with `.github/actions/card-images`, using the `CARD_DB_DEPLOY_KEY` repository secret (a read-only deploy key of `FourSoulsRepo/card_db`). Without the secret the release fails on purpose; CI builds still work without it.

## Shared build steps

`.github/actions/build` builds the app for one target; CI (`ci.yml`, job `app`) and the release workflow both use it.

`release/server.sh <version> <dir>` builds and packs every server archive on one macOS runner (it needs `lipo` for the universal binary); CI (job `server`), the release workflow and `mise run server-archives` use it. CI also checks that the Linux servers are statically linked. The script runs the universal binary once: its `-version` must print `app <version>, …`, or the `-X` stamp in its ldflags broke (a moved `version.App` makes `-X` do nothing, silently; GR-83). The app and the website can't print a version, so `mise run app` and `mise run site` first run `scripts/check-stamp.sh` with the stamp they build with: it links `cmd/stampcheck` with that `-X` and a value of its own, and fails unless the program prints it (GR-98). It checks the symbol path, the part that broke in 35.20, not the built file itself.

## Rules website

The rules website is not part of a release for now: every push to `main` deploys it to GitHub Pages (`.github/workflows/site.yml`, 12.3): <https://foursoulsrepo.github.io/four_souls/>. Setup, checks and reruns: [Website wasm](Website-wasm#deploy).

## Server setups

`pkg/server/deploy/` holds the operator setups (ADR 018): the systemd unit, the Dockerfile, and compose with Caddy. The Dockerfile downloads the server of the latest release, so a release needs no change there. A release must be published as a full release, not a pre-release, or `releases/latest` skips it.

The base images are pinned and bumped by hand: `ARG ALPINE=` in `pkg/server/deploy/docker/Dockerfile` and `image: caddy:…` in `pkg/server/deploy/docker/docker-compose.yml`. Pick a tag at least two weeks old, then check both files once: `docker build` and `docker compose up -d --build` with `DOMAIN=localhost` in `.env` (`curl -k https://localhost/healthz` answers `ok`). Operators get the new pins by downloading the files again, as their wiki pages say.

## Server image

Publishing a release (not the draft) starts `.github/workflows/server-image.yml`. It downloads the release's two Linux server archives, checks them against `SHA256SUMS.txt`, checks the binary's `-version`, and builds `pkg/server/deploy/docker/Dockerfile` with its download stage replaced by the unpacked archive (`--build-context download=…`): no Go build, the image holds the release's own binary. One build per CPU (`amd64`, `arm64`, the latter under QEMU), each pushed by digest, then one multi-arch tag over both: `ghcr.io/foursoulsrepo/four-souls-server:<version>`, and `:latest` unless it is a pre-release. Last, it runs the image's `-version`.

* It pushes with the workflow's own `GITHUB_TOKEN` (`packages: write`); no secret.
* A new GHCR package starts private: after the first push, set `four-souls-server` to public once (organization → Packages → package settings), and link it to this repository if GitHub has not.
* Rerun it for a release: Actions → Server image → Run workflow, with the tag (`v0.3.2`). It refuses a draft.
* Trial tags (`v0.1.0-test`) get an image only if their pre-release is published; delete that version from the package afterwards.
