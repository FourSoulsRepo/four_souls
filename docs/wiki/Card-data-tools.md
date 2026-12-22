# Card data tools

The card data in `pkg/card_db/data/` and the card images in `pkg/card_db/images/` (a submodule, see below) are produced by the separate repository [FourSoulsRepo/tools](https://github.com/FourSoulsRepo/tools). The download tooling lives there on purpose: it fetches copyrighted pages and art, and keeping it apart keeps that work out of the game's code and history.

What the tools do, in short:

1. Download card pages from foursouls.com through a real Chrome (the site is behind a Cloudflare check).
2. Read copies per card from the official Tabletop Simulator table.
3. `scraper copies` finds the numbered page of every copy on foursouls.com, so each copy gets its own image.
4. `scraper build -game <this repo>` merges all of it with `pkg/card_db/overrides/<set>.json` and writes `pkg/card_db/data/<set>.json` (format: ADR 004 and ADR 010).
5. `scraper images -game <this repo>` writes WebP images to `pkg/card_db/images/en/<set>/`, one per copy when copies differ: 600 px on the short side, so a portrait card is 600×818 and a room 818×600 (14.16).
6. `scraper fonts -game <this repo>` writes the game's fonts to `pkg/card_db/images/assets/fonts/`.
7. `scraper ru-names -migrations <dir> -game <this repo>` writes Russian card names and their translators (16.5); see below.
8. `scraper thumbs -origin <set> -game <this repo>` writes English thumbnails for the website to `pkg/card_db/images/thumbs/en/<set>/` (ADR 038, 26.2): one per image of `en/<set>/`, same file names, 200 px on the short side, `cwebp -q 70`. It reads only the submodule's 600 px images; nothing is downloaded. `b2` only for now: 340 files, 2.5 MB.

Sets are built oldest first (Base Game, Gold Box, Four Souls+, …), because `build` looks at the older sets' files: a card with the same name, type, stats and text becomes a reprint entry that adds copies and images to the older card, and a different card whose ID is taken gets the set code as a suffix (`isaac_fsp2`). See ADR 010.

In the official TTS table, Gold Box is the bag named "Kickstarter" (`scraper tts -origin g2 -bag Kickstarter`).
Requiem is the bag "Requiem" (`scraper tts -origin r -bag Requiem`). A two-sided card is named "Front/Back" on the site and only by its front in TTS (`The Enigma`); the tools match both. `build` splits it into the card and its `back` (ADR 023): the name at the `/`, a "Back name: " effect prefix, and "a/b" stats; the rest stays on the front, and an override's `back` key corrects it (Anima Sola, The Enigma, The Harbingers). `images` writes the back image, the card page's "Alternate Card Back", to `<set>/<back id>.webp`. When the site lists one card twice (Requiem's `r-eden` and `r-eden_2`), the build makes one card with both images.

Challenges (ADR 028) are the site's origin `challenge`: `scraper cards -origin challenge`, then `build` and `images`, with no `tts` or `copies` step. The tools' `gameCards` list keeps only the cards of the challenges the game supports (now the 8 Krampus cards), one copy each; the rest of the site's 83 challenge cards stay out. The site prints no type for them: a card with stats becomes a `Challenge Boss Card` (an engine monster with `Outside`, never dealt), the others a `Challenge Card` (the engine's `ChallengeCard`). A hyphen in a slug becomes `_` in the ID (`pilfering_krampus_norm`). Challenge images are landscape (839×600). The `challenge` set is in `card_db` but never in `cards.Sets()`, so the host screen never offers it.

After regenerating data, validate it here:

```sh
go test ./internal/assets/ ./pkg/card_db/...
```

Manual fixes go into `pkg/card_db/overrides/<set>.json`, which the tools read but never write. Card data is committed here; card images never are.

## Russian card names

A card shows its name in the language chosen in Settings, and its translators are credited:

![Zoomed Russian card with its translators](images/screen-card-zoom-ru.png)

Russian names come from the old foursouls.ru site's database migrations (goose `*.sql` files; a local copy sits in this repo's git-ignored `.cache/migrations/`). The tools read them; this repo gets only the result in `pkg/card_db/data/*.json`:

```sh
cd ../tools && go run ./scraper ru-names -migrations ../four_souls/.cache/migrations -game ../four_souls
```

For every card it writes `text.ru.name` and `translators.ru` (Alchba, Mitboy, d0m1n1c132, Blacknenko, N-Chance, the foursouls.ru translators). The site's `text_id` is `<set>-<card id>` with this repo's set suffix dropped (`fsp2-pills_2_fsp2` is `fsp2-pills_2`), then a fixed list of the site's misspelled ids (owner, 16.5). A two-sided card gets the front's name and the back's name (`back.text.ru.name`) apart, and every *Pills!* is *Пилюля!*. Reprint entries show the older card's name and are skipped. The command prints per set how many cards got a name and every card it could not match; rerunning it gives the same files.

`scraper build` keeps every language but English from the current data file, by card ID and version, so a new scrape keeps the Russian names. A translator's own fixes can go straight into `text.ru` the same way ([Translate cards](Translate-cards)).

## Card text drafts (OCR)

Russian card text (step 29) is typed from drafts that macOS Vision reads off the card images. The tools make them again on any Mac with Xcode command line tools:

```sh
cd ../tools && go run ./scraper card-ocr -out .cache/ocr/ru/b2 ../four_souls/pkg/card_db/images/ru/b2
```

It writes one `<image name>.txt` per image into `-out`, each line `top left confidence<TAB>text`: the line's place on the card (0–1 from the top-left corner) and Vision's confidence. `-lang` sets the languages (default `ru-RU,en-US`). A draft is not card text: read every card by the rules in `docs/roadmap/29-ru-card-texts.md` and type what the card shows; low confidence marks lines to check against the image. On other systems the command stops with an error.

## The images submodule

`pkg/card_db/images` is a git submodule pointing to the **private** repository `FourSoulsRepo/card_db`. It holds only images and a README: card images in one folder per language and in it one per set (`en/b2/`), and the game's own assets (fonts, backs, dice, mats) in `assets/`, outside the language folders. A translated card image goes to `<lang>/<set>/` under the English file name; the game shows it with that language chosen, else the English one (16.6).

* With access: `git clone --recurse-submodules …` or `git submodule update --init`.
* Without access (public clones, forks): the folder stays empty, everything still builds, and cards show as text.
* Release builds pack images with `-tags "embed cardimages"`; plain `-tags embed` packs only card data.
* The submodule embeds its own files (a Go package inside it, 8.29). Run `go generate ./pkg/card_db/images` before a `cardimages` build or test; `mise run internal` and CI do it.
* The thumbnails have a Go package of their own, `pkg/card_db/images/thumbs` (`-tags cardimages`), which gives them as an `fs.FS` for the website (26.3). The app's image package leaves `thumbs/` out, so the app binary does not grow. The same `go generate` prepares both packages. A test there checks that every `en/b2` image has a thumbnail with the same name.
* CI: `.github/actions/card-images` checks the images out at the pinned submodule commit, using the secret `CARD_DB_DEPLOY_KEY` (a read-only deploy key of `FourSoulsRepo/card_db`). Every app build runs twice, text-only and with images; without the secret (e.g. pull requests from forks) the image builds skip themselves.
* Its history is a single commit: after regenerating images, commit inside the submodule with `git commit --amend`, force-push it, then commit the new submodule pointer here.

## Sound loudness

Every sound in `images/assets/sounds/` plays at one loudness, so none jumps out or gets lost (ADR 022). The measure is **M200**: BS.1770 (EBU R128) loudness of the loudest 200 ms of the sound, in LUFS. It weights frequencies like the ear does, which peak level does not; a sound shorter than 200 ms is padded with silence. The target is -20 LUFS M200 ±1.5 LU, with peaks at most at -1 dBFS.

The checker lives in the tools repository, so this repo gains no audio code:

```sh
cd ../tools
go run ./loudness check -game ../four_souls                 # every sound; exit 1 when any is off
go run ./loudness level -game ../four_souls new-sound.mp3   # fix it in place (needs ffmpeg)
```

`level` applies the gain, a limiter at -1.5 dBFS, and writes mono 44.1 kHz 64 kbps MP3. Level a sound once: each run re-encodes it. A new or changed sound passes `check` before it is committed to the images; then amend, force-push, and bump the pointer as above. The game plays every sound at full volume (`sounds.ts`).

The step 20 sounds (20.17) come from Fanstone, a Hearthstone-based fan client: `reverse/sounds.sh` in the tools repository extracts each clip by its GUID into its `.cache/`, as WAV and MP3. Copy the MP3 files into `images/assets/sounds/`, then `level` and `check` them as above. The tools README has the details.
