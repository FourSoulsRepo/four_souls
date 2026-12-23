# 38. Situation constructor on the website

* **Status:** Accepted
* **Date:** 2026-12-02
* **Authors:** @HardDie

---

## Context

1. Today a situation is typed as JSON and pasted into the site (12.2).
   1. Situation files are to come from a visual constructor (24, owner answer 6.1).
2. Owner's request (2026-12-02):
   1. A step-by-step wizard: players, characters, stage, stack, and so on.
   2. A step back keeps what the user entered on later steps.
   3. Breadcrumbs on every step.
   4. The end: a question about one move, or the stack resolved step by step.
   5. English card images only, embedded in the `.wasm`.
   6. The base set (`b2`) first.
3. Owner answers (2026-12-02):
   1. The public site shows the images too.
   2. Thumbnails embedded in the `.wasm`, not full images.
   3. 12.4 (step-by-step stack) moves into this step, after the question.
4. What exists:
   1. ADR 026: the site, `fourSouls.*`, routes, link data, a 3 MB gzip budget.
   2. ADR 026 item 5: images are private; the site never has them.
   3. Card images: the private submodule `pkg/card_db/images`, 600 px WebP.
   4. The tools repo writes those images (`FourSoulsRepo/tools`).
   5. `site.yml` builds from a plain checkout, without the submodule.
   6. `ci.yml` and `release.yml` already check it out with `CARD_DB_DEPLOY_KEY`.
5. Sizes, measured 2026-12-02:
   1. English `b2`: 340 files, 17 MB at 600 px.
   2. Thumbnails, `cwebp -q 70`, 200 px wide: 3.6 MB, 2.9 MB gzip.
   3. 300 px wide: 5.5 MB, 5.0 MB gzip.
   4. Today's `site.wasm.gz`, four sets, no images: 2.2 MB.

## Considered options

1. **Images: thumbnails in the `.wasm`, public site**
   1. Won. Owner's answers 3.1 and 3.2.
   2. One file to download and cache; no image server.
2. **Images: a private site build only**
   1. Lost. Owner wants the public site to have them.
3. **Images: full 600 px images in the `.wasm`**
   1. Lost. About 19 MB gzip before the first page shows.
4. **Images: separate files, loaded on demand**
   1. Lost. Owner wants them embedded.
5. **Thumbnails: made by the tools repo, kept in the submodule**
   1. Won. The tools repo already writes every image.
   2. The game repo needs no WebP encoder (Go has only a decoder).
6. **Thumbnails: made by `go generate` in the game repo**
   1. Lost. Needs `cwebp` or a cgo encoder on every build machine.
7. **Wizard state: one draft, kept in the URL fragment**
   1. Won. Reload, back and a shared link keep every step.
   2. Same encoding as ADR 026 item 7.
8. **Wizard state: in browser storage**
   1. Lost. Lost in private windows; not shareable.

## Decision

Use options 1, 5 and 7.

1. Thumbnails
   1. English only, 200 px wide, `cwebp -q 70`.
   2. The tools repo writes them to `thumbs/en/<set>/<id>.webp` in the submodule.
   3. Same file names as the 600 px images, copies included.
   4. `b2` first; another set gets thumbnails when the constructor offers it.
   5. Made from the submodule's 600 px images; nothing is downloaded.
   6. The short side is 200 px, as the tools size every card (rooms are landscape).
2. Site build with images
   1. `cmd/website` built with `-tags cardimages` embeds the thumbnails.
   2. A package of their own in the submodule gives them as an `fs.FS`.
   3. The site imports only that package; the full images never reach the `.wasm`.
   4. The full images' embed leaves the thumbnails out; the app gains nothing.
   5. Without the tag the site builds as today: text cards.
   6. Public clones and forks build without the submodule (CLAUDE.md 6.7).
   7. card_db leaves the full images out of every `js/wasm` build.
   8. `TAGS=cardimages mise run site` builds the site with them.
3. Wasm functions, added to ADR 026 item 2
   1. `image(path)`: the thumbnail's bytes, or `null` when missing.
   2. `path` as in `CardInfo.image`: `b2/<id>.webp`.
   3. The page makes object URLs on demand and reuses them.
   4. `cards()` gains the image path when the build has images.
   5. `cards()` names a character's starting item: `startingItem` (26.5).
   6. `cards()` names each card's copies in its set: `copies` (26.7).
   7. `hp(payload)`: each seat's max HP after the setup (26.13).
      1. The engine counts it, with the HP of cards in play.
      2. The page never copies a card's effect.
      3. The seats' damage is left out; it does not change max HP.
   8. `monsterHP(payload)`: each monster slot card's max HP (26.8).
      1. In `setup.monsters` order; the engine counts it.
      2. A room's "Monsters have +1{HP}" counts; the page copies no effect.
      3. `setup.monster_damage` is left out.
   9. `cards()` names the deck a card is shuffled into: `deck` (26.8).
      1. From the engine's card kind; none for a starting item.
   10. `cards()` names a card's abilities: `abilities` (26.9).
       1. Each: `kind` (activated, loot, triggered) and its English `text`.
       2. In the engine's order: a payload's `ability` is the index.
4. Size budgets
   1. Without images: 3 MB gzip, as ADR 026 item 10.
   2. With images: 6 MB gzip.
   3. `mise run site` picks the budget by the tag; CI fails above it.
   4. The page shows load progress, as today.
5. Hosting
   1. `site.yml` checks out the submodule with `CARD_DB_DEPLOY_KEY`.
   2. The same secret `ci.yml` and `release.yml` use.
   3. Without the submodule the deploy fails; the public site never drops images silently.
   4. The footer says whether the build has images.
   5. CI builds the `.wasm`; it is never committed to the repo.
   6. Images stay only in the private submodule.
6. Route
   1. `#/<lang>/build/<step>/<data>`.
   2. `<step>`: the wizard step's id.
   3. `<data>`: the draft, encoded as ADR 026 item 7.
   4. Without `<data>`: an empty draft.
7. Draft
   1. One object holds every answer of every step.
   2. Changing an earlier answer never clears a later one.
   3. The payload is built from the draft on each change.
   4. It leaves out what the current answers make void.
   5. E.g. 3 players: seat 4's cards stay in the draft, not in the payload.
   6. Going back to 4 players brings them back.
8. Wizard steps, in order
   1. Players: how many, 2–4.
   2. Characters: one per seat; its starting item comes with it.
   3. Stage: the active player, the turn's window, what is declared.
   4. Players' cards: items, hand, souls, cents, damage, counters.
   5. Table: monsters, shop, rooms, deck tops, discards.
   6. Stack: items on the stack, bottom first; who holds priority.
   7. Goal: a question about one move, or the stack step by step.
   8. Review: the payload, copy link, copy payload, run.
9. Breadcrumbs
   1. Every step is shown on every step, in order.
   2. The current step is marked.
   3. A step is open once the steps it needs are done.
   4. Characters need Players; every later step needs Characters.
   5. A step with an error the page can see is marked.
10. Card picker
    1. A grid of thumbnails of the right card types, with a name search.
    2. A text card when the build has no images.
    3. Cards come only from the constructor's sets: `b2` for now.
11. Endings
    1. Question: the action, its choices, an optional `expect`.
    2. It opens `#/<lang>/check/<data>`, as today.
    3. Step by step: opens `#/<lang>/stack/<data>` (ADR 026 item 6.4).
    4. The step function comes from 12.4, moved into this step.
12. Errors
    1. Review runs the engine on the payload.
    2. An engine error links to the step its field belongs to.
    3. One map from error text to step: `errorStep.ts`, with its test (26.9).
13. ADR 026 changes in the same change
    1. Item 5 and item 12.3 now point to this ADR.

## Consequences

### Positive

1. Users build a situation without knowing the JSON format.
2. Cards are recognised by their art, not only by name.
3. A link holds the whole draft; any step can be shared.
4. The constructor writes the same payload a test file uses (ADR 034).

### Negative and risks

1. The site embeds thumbnails of the publisher's artwork, as the app does.
   1. The fan-game notice stays on every page (ADR 026 item 12.1).
2. The first visit downloads about 5 MB instead of 2 MB.
   1. The rules pages wait for it too.
3. The site deploy now needs the submodule, as CI and releases do.
4. Every set added to the constructor grows the `.wasm` by about 3 MB.
   1. The 6 MB budget holds only `b2`; the next set needs a new decision.
5. A draft link is longer than a payload link.

### Neutral

1. The app's sandbox (LR-01) may reuse the wizard later.
2. Thumbnails in other languages can follow the same folder layout.
