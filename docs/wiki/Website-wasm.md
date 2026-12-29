# Website wasm

The rules website (step 12, ADR 026) runs the rules engine in the browser as WebAssembly. There is no server: the page loads one gzipped `.wasm` and asks it.

## Code

* `cmd/website/main.go` — js/wasm only; puts the functions on `globalThis.fourSouls`.
* `cmd/website/images.go`, `noimages.go` — the card thumbnails with `-tags cardimages`, none without (see [Card images](#card-images)).
* `internal/website/` — what each function answers, as plain Go, so `go test` covers it.
* `internal/cardinfo/` — builds `CardInfo` from card_db; the app's `Cards()` uses it too.
* `frontend/site/` — the page, next to the app's `frontend/src/`, with its own `index.html` and `vite.config.ts` (12.2, 39.1).

## Functions

Every function but `image` returns a JSON string. An error is `{"error": "…"}`; a Go panic becomes such an error, never an exception in the page.

| Function | Answer |
|----------|--------|
| `version()` | `{"app": "…", "engine": "…"}` |
| `sets()` | the set codes the site carries, e.g. `["b2","g2","fsp2","r"]` |
| `cards()` | every `CardInfo` of those sets; `images` is `{}`; `image` is the thumbnail's path, e.g. `b2/a_penny.webp`, or empty: always without images, and for a card with no thumbnail. A character also has `startingItem`, the engine's `CardDef.StartingItem` (`website.Card`, 26.5); none for Eden, who picks hers in the game. Every card has `copies`, its copies in its own set (`CardDef.Copies`, at least 1; a reprint in another set is not counted; 26.7). A card that is shuffled into a deck has `deck`: `treasure`, `loot`, `monster` or `room` (`CardKind.Deck`, 26.8); none for a card of no deck and for one that starts outside the game, such as a starting item (`CardDef.Outside`). A card with abilities has `abilities`: each with `kind` (`activated`, `loot`, `triggered`) and its English `text`, in the engine's order (`CardDef.Abilities`), so a payload's `ability` is an index into it (26.9). The D6 lists its ↷ and its "At the end of your turn, recharge this." |
| `image(path)` | a thumbnail's WebP bytes as a `Uint8Array`, or `null` when the build has no images or `path` names none |
| `check(payload)` | the engine's `Answer` for a [situation payload](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md) |
| `hp(payload)` | each seat's max HP once the payload's table is set up, e.g. `[3,2]`: the character's HP and what the cards in play add, as the engine counts it (`Game.PlayerHP` with the seats' damage left out; 26.13). The constructor's damage limit uses it, so the page never copies a card's effect |
| `monsterHP(payload)` | the max HP of the card in each monster slot once the payload's table is set up, in `setup.monsters` order, e.g. `[1,3]`: its HP and what the cards in play add, as a room's "Monsters have +1{HP}" (`Game.HP` with `setup.monster_damage` left out; 26.8). The Table step's damage limit uses it |
| `stack(data)` | a [step-by-step stack](#step-by-step-stack) link's data after its moves (ADR 039): `moves`, each with `allowed`, a refusal's `rule`, `reason` and `say`, and its `events`, each with the `rule` of its kind; `state`, the table as the judge sees it: `stack` top first (`kind`, `card`, `owner`, a roll's `roll`, the ability's `text`, `aims`), `priority` (a seat, or none), the open `question` (`player`, `text`, `options` with each `label` and `say`), `throw` (the seat whose roll waits), `active`, `phase`, `over`, `winners`, and per seat `character`, `cents`, `hp` (left), `damage`, `dead`, `items`, `souls` and `hand` (26.10) |
| `notice()` | the fan-game notice lines, as the app shows them |

A refusal in `check` carries `rule`, the English `reason` for developers, and `say`: a message key with values (ADR 021) that the page shows in its language.

## Card sets

`internal/website.Sets` lists the set codes by hand: only finished sets, with no stub card left (`go run ./cmd/cardgen -report`). The `cmd/cardgen` test `TestWebsiteSetsAreFinished` fails if a listed set still has a stub. A set joins the list when step 14 finishes it.

## Card images

A build with `-tags cardimages` embeds the English card thumbnails (ADR 038): 200 px on the short side, WebP, made by the tools repo and kept in the private images submodule under `thumbs/en/<set>/` ([Card data tools](Card-data-tools)). Only `b2` has them for now. Without the tag the site builds as before and every card shows as text, so public clones and forks need no submodule.

* `cmd/website/images.go` (`cardimages`) imports only the submodule's `thumbs` package; `noimages.go` (`!cardimages`) gives no thumbnails.
* The full 600 px images never reach the `.wasm`: card_db's `embed_images.go` has `!js`, so a `js/wasm` build has no full images whatever its tags. `mise run site` also fails if `go list -deps` of `cmd/website` names the full-image package.
* `internal/website.Cards` looks a card's thumbnail up where the app looks up its image, with the thumbnails standing in for `images/`. A card with one gets `image: "<set>/<file>"`; `images` stays `{}`.
* `internal/website.Image` reads `en/<path>` from the thumbnails; a path that is not a valid `fs` path, or a missing file, gives nothing.
* The page's `images.ts`: `thumbnailURL(engine, path)` asks `image()` once per path and keeps the object URL for the page's life; `hasImages(cards)` says whether any card has a path.
* The footer says whether the build has card images. The check view shows a card's thumbnail under its name in the event list. The situation constructor (step 26) is the main user.

## The page

`frontend/site/` is a small React page. It shares `t()`, `say()`, the locale files and the plain card helpers with the app, never the bridge or the store: ESLint's `no-restricted-imports` rejects them in `site/**`. Its texts are keys of the area `site` in `frontend/src/locales/en.json`; the unused-key check of `mise run i18n` reads `site/` as it reads `src/`.

| File | What it does |
|------|--------------|
| `main.tsx`, `Site.tsx` | entry; header, the view the route names, footer with the fan-game notice and versions |
| `engine.ts` | loads `wasm_exec.js` and `site.wasm.gz`, with progress; types of the answers; `checkPayload` asks `check()`; `seatHPs` reads `hp()`, `monsterHPs` `monsterHP()`; `stackOf` asks `stack()`; `abilitiesOf` lists a card's abilities of a kind |
| `images.ts` | object URLs of the card thumbnails, made once per path |
| `route.ts` | the routes in the URL fragment |
| `link.ts` | the `<data>` of a check link |
| `linkData.ts` | `useLinkData`: a view and the `<data>` of its address (37.8) |
| `reading.ts` | the rules page's scrolling: a link to its rule, Back to the reading place (37.8) |
| `CheckView.tsx` | payload box, Check, Copy link, Copy payload, examples, the answer |
| `CopyLink.tsx` | `useCopy` and `CopyLink`: copying, its note, and the link in a field; the check view and Review share it |
| `Expectation.tsx` | whether the answer matches `expect`, and what differs; the check view and Review share it |
| `draft/model.ts` | the situation constructor's draft: its fields and limits, and what can be read from it |
| `draft/edit.ts` | the draft's changes; each gives a new draft |
| `draft/link.ts` | the draft's `<data>`: `encodeDraft`, and `readDraft` for the untrusted link |
| `draft/payload.ts` | the payload built from the draft, and why an answer is left out of it |
| `draft/steps.ts` | the wizard's steps and what each needs |
| `BuildView.tsx` | the constructor: breadcrumbs, the current step, Back and Next |
| `PlayersStep.tsx`, `CharactersStep.tsx`, `StageStep.tsx`, `CardsStep.tsx`, `TableStep.tsx`, `StackStep.tsx`, `GoalStep.tsx`, `ReviewStep.tsx` | one file per wizard step |
| `buildParts.tsx`, `buildUtil.ts` | what the wizard steps share; `cardLookup` in `buildUtil.ts` is the site's one way from a ref to its card, name and copies |
| `errorStep.ts` | the step an engine error's field belongs to (ADR 038 item 12) |
| `MoveEditor.tsx` | the move editor: kind, card, ability, choices; the Goal step and the stack view's response share it |
| `stackLink.ts`, `StackView.tsx` | the step-by-step stack: its `<data>` (payload and moves, the seed) and its view (26.10) |
| `markdown.ts`, `RulesText.tsx` | the own Markdown reader and its React drawing |
| `rules.ts`, `RulesView.tsx` | the rules files, the topic index, the rules page |
| `picker.ts`, `CardPicker.tsx` | the card picker of the wizard steps: its filter and its grid |
| `Crash.tsx` | shows instead of the page when it fails to draw |
| `rulesFiles.ts` | for the build: did it take in the rules files |
| `draft/testDrafts.ts` | for unit tests only: drafts they share |
| `site.css` | system fonts; light and dark by the browser's setting; white text lies on `--accent-fill`, never on `--accent` (contrast) |

### Loading the engine

1. The page needs `DecompressionStream`; without it, it says to update the browser.
2. It adds Go's `wasm_exec.js` as a script, then fetches `site.wasm.gz`.
3. A progress bar counts the bytes against `Content-Length`. It sits under the check view: above it, its end moved the examples under the pointer, and a click missed (19.119).
4. The page unpacks the stream with `DecompressionStream("gzip")` only when its first bytes are gzip's (`1f 8b`). Some hosts send `.gz` files with `Content-Encoding: gzip` (Vite's dev server and `vite preview` do), and then the browser has unpacked it already; the progress bar then has no total.
5. `WebAssembly.instantiateStreaming` compiles it as it arrives; `go.run` sets `globalThis.fourSouls`.
6. The page reads `version()`, `cards()` and `notice()` once. A failure shows its reason; the rules page works without the engine.
7. After a failed load, Retry beside the reason starts a new one (37.8). An old browser without `DecompressionStream` gets no Retry. The views' "still loading" notes show only while the engine loads (`loading`), never beside the error.

### Routes

All routes live in the URL fragment, so GitHub Pages needs no rewrites and a payload never reaches a server.

| Route | View |
|-------|------|
| `#/<lang>/check/<data>` | the situation of the link, checked at once |
| `#/<lang>/check` | an empty payload box, with example buttons (`internal/website/testdata/`) |
| `#/<lang>/rules/<rule ID>` | the rules page, scrolled to that rule and highlighted |
| `#/<lang>/rules` | the rules page from the top |
| `#/<lang>/build/<step>/<data>` | the situation constructor at that step, with the draft of `<data>` |
| `#/<lang>/build/<step>` | the constructor with an empty draft; an unknown or missing step opens `players` |
| `#/<lang>/stack/<data>` | the [step-by-step stack](#step-by-step-stack) of `<data>`: a payload and its moves |
| `#/<lang>/stack` | the step-by-step stack with no data: a button opens the site's stacked example |

`<lang>` is a code of two or three letters; without it, the page takes the browser's language among the locale files, else English, and rewrites the address. A language with no file shows the browser's language, else English; the page's `lang` is the language shown, not the one in the address. The FAQ route (12.6) comes later; anything else opens the check view.

#### Views and their address

The check, constructor and stack views read and write their `<data>` through one hook, `useLinkData` (`linkData.ts`, 37.8):

1. An address the reader opened (a link, Back, the menu) is decoded and shown. A broken one calls `broken`.
2. Data the view wrote itself is never read back. The check view used to do that on the next progress step of the engine's load, and the text typed since was lost (FR-100).
3. Only the newest read or write finishes, and a view that is gone writes nothing.
4. An address is replaced with `replaceHash` (`route.ts`), never with `history.replaceState` directly: that tells nobody, so the shell would miss a later click on the address it last drew.

A new address, a new check or an edit of the text takes away the notes about the one before: the broken-link note, the copied link, a stack move's error.

#### Scrolling

* Rules page (`reading.ts`): a link scrolls to its rule, also when the address already names it. Each history entry gets a number in `history.state`, and the page keeps the last scroll place per number, so Back and Forward return to the reading place, from another view too. The places live as long as the page; after a reload an entry opens at its rule.
* Constructor: another step focuses its heading and scrolls to it. The first step shown leaves the page at its top.

### Check links

`<data>` is the payload JSON without spaces, compressed with `CompressionStream("deflate-raw")`, in base64url with no `=` padding. `decodePayload` reverses it; a cut link says it is broken, and so does one that unpacks to more than 1 MB (`maxLinkData`; a 389 KB link could hold 300 MB). It unpacks in small pieces and stops there. Check also replaces the address with the payload's link, so a reload keeps it. Copy link copies the link and shows it in a field; above 2000 characters the page warns that some chats cut long links. Copy payload always works. `link.test.ts` round-trips it; the e2e test opens a link the page copied.

### Situation constructor

A wizard builds a situation step by step (step 26, ADR 038, UC-50); the menu's "Build a situation" opens it. Its steps, in order: `players`, `characters`, `stage`, `cards`, `table`, `stack`, `goal`, `review` (`steps` in `draft/steps.ts`). Each step is its own address, so the browser's back button goes to the step before. Back and Next open the step before and after as new history entries; changing an answer replaces the current address.

The draft (`Draft`) holds every answer of every step: `players` (2–4) and `seats`, one entry per seat with its `character`, `items` and `eternal`, and from Players' cards `hand`, `souls`, `cents`, `damage`, `dead`, `deactivated` and `counters` (all as in the payload). The Table step adds `monsters`, `shop`, `bonusSouls`, `monsterDamage` (by ref, as `monster_damage`), `tableCounters` (as `setup.counters`), `decks` and `rolls`. A seat keeps its answers when the player count drops, so 4 players, then 3, then 4 again brings seat 4 back. `<data>` is the draft's JSON, encoded as a check link's (deflate-raw, base64url); an empty draft has no `<data>`. Every field is optional and `readDraft` keeps only the fields it knows with the right types, so a later step adds fields without breaking older links. A reload or a copied link keeps every answer; a cut link says so and starts empty.

`buildPayload` makes the [payload](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md) of the current answers: `sets` is `["b2"]` (the constructor's sets), and `setup.players` has one entry per seat within the count, so seats beyond it stay in the draft only. Empty lists are left out, and so is an `eternal` card the seat does not have in `items`.

The breadcrumbs list every step and mark the current one (`aria-current="step"`). A step opens once the steps it needs are done (`stepNeeds`, `stepOpen`): Characters needs Players; every later step needs Characters, which is done when each seat within the count has a character. A closed step is no link; a link to one shows that it opens later. Next is off while the next step is closed. Every step is built (26.4 – 26.9); the Goal step's step-by-step ending comes with 26.11. Each step is a file of its own (`PlayersStep.tsx` to `ReviewStep.tsx`).

The Characters step lists the seats within the count. One seat's card picker is open at a time, inline under the seat (no layer): at first the first seat without a character, and after a pick the next one. `setCharacter` gives a seat its character and puts the character's starting item (`startingItem` from `cards()`) into `items` and `eternal`; a new character takes the old one's starting item out and keeps the seat's other items. "Remove" takes that item out (`removeCard`; of two copies, one), and it stays out after a reload, since the draft holds the items, not the rule. A character sits at one seat only: the picker disables the characters of the other seats within the count (`takenCharacters`). A seat beyond the count keeps its character, so raising the count can show one twice; that seat says so (`twiceAt`) and Characters is not done until it changes.

The Stage step (26.6) sets the turn: the active player (`active`, a seat within the count, shown with its character), the window (`phase`: `start`, `loot`, `action` or `end`), a declaration (`declared`: none, `attack` or `purchase`) and the counts left (`lootPlays`, `attacks`, `purchases`; 0–9, `maxCount`). Each answer has the payload's default: seat 1 active, the open action phase, nothing declared, 1 of each (wiki [Situation payload](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md), `setup.active`). So Stage is done as soon as Characters is, and the later steps still need only Characters (ADR 038 item 9.4). Each window has a line from the [Windows](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md#windows) table. The step offers only what the payload allows: a declaration only in the action phase, and only with one of its kind left (`canDeclare`; the count then starts at 1, `minCount`); the counts only in the action and end phases. `buildPayload` leaves out what the window makes void, and the draft keeps it: `phase` when it is `action`, `declared` outside the action phase or with none of its kind left, the counts in `start` and `loot`, and a count of 1. An active seat beyond the player count stays in the draft and out of the payload (the engine then takes seat 1); Stage shows that it needs an answer, and its breadcrumb says so (`stepProblem`, ADR 038 item 9.5). Bonus attacks from cards (Champion Belt) are not counted here: with 0 attacks left, the step offers no declared attack.

The Players' cards step (26.7) shows one seat at a time: a choice of the seat above it, Player 1 first. Each seat has three zones, each a list with "Remove" per card and an add button that opens the card picker inline under it (no layer): items take the treasure card types of the constructor's sets, the hand their loot card types (`zoneTypes`, by `kindOf`), and souls `soulTypes`: bosses, epic bosses, bonus souls and Lost Soul, the cards with a soul icon of their own (R-CARD-18). The picker stays open for more picks until "Done". A physical card is in one place only: `cardCounts` counts items, hand and souls of the seats within the count, and the picker disables a card once every copy (`copies` from `cards()`) is taken; with one copy its note names the seat (`holderOf`). A raised player count can bring a card back more often than its copies (`overCopies`): the step lists those cards and its breadcrumb says it needs an answer (`stepProblem` with the copies); the later steps stay open. The character and each item have a "deactivated" check box (`deactivated`, `"character"` for the character); souls have none, as the engine deactivates only items and the character. Cents and counters are 0–99 and 1–99 (`maxAmount`, the rules set no limit). Damage is a choice from 0 to one below the player's HP, or up to the HP when the player is dead (`maxDamage`: a living player at 0 HP dies, R-DEATH-01; a dead one keeps its damage until the turn ends, R-DEATH-18). The HP is the engine's (26.13): the step asks `hp()` with the current payload (`seatHPs` in `engine.ts`), so an item such as Breakfast ("+1{HP}") raises the limit without the page knowing the card. The call is synchronous, so it needs no debounce; the step asks again only when the payload changes. On an engine error the step falls back to the character's printed HP and its hint says why. Marking a dead player alive lowers the damage to fit (`setDead`), and so does every change on the step that lowers a seat's HP, such as removing an HP item (`fitDamage`); without the engine's HP the draft keeps the damage. The items picker also offers the Trinket Cards (`trinketType` in `picker.ts`): loot cards that become items when they resolve (R-ABIL-19), which the engine takes in `setup.players[].items` like any item. Counters are a list of entries, each on the character, an item, a soul or the player (`"player"`), with an optional name and a count (wiki [Situation payload](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md#counters)). `buildPayload` leaves out the defaults (0 cents, no damage, alive), empty lists, a name of only spaces, and the deactivated marks and counters of a card the seat no longer has; the draft keeps them, so putting the item back brings them back. Removing an item's last copy also takes it out of `eternal`.

The Table step (26.8) sets the cards no player controls, in three blocks. Slots and bonus souls: the monster slots, the shop slots and the active bonus souls (`slots` in `draft/model.ts`), each a list with "Remove" per card and an add button that opens the card picker inline. Each takes as many cards as a game starts with (`maxSlots`): 2 monsters (R-SETUP-04), 2 shop items (R-SETUP-03), 3 bonus souls (R-SETUP-06); then the add button is off. A slot takes only fitting cards (`slotFits` in `picker.ts`, the picker's `fits`): a monster slot a card of the monster deck with a stat block (an event has none, R-CARD-09), a shop slot a card of the treasure deck, the bonus souls the Bonus Soul Cards. The deck is the engine's (`deck` from `cards()`), so a starting item is in none. Each monster has a damage choice, from 0 to one below its HP: `setup.monster_damage` must leave at least 1 HP (`maxMonsterDamage`). The HP is the engine's, as for the players: the step asks `monsterHP()` with the current payload (`monsterHPs`), and every change fits the damage to it (`fitMonsterDamage`); on an engine error the step uses the printed HP and its hint says why, and the draft keeps the damage. Damage goes by ref, as in the payload, so a second copy of a monster has no choice of its own. Counters sit on a monster in a slot or a bonus soul (`onTable`; a shop item holds none in `setup.counters`), as entries like a seat's. Deck tops: the treasure, loot and monster decks (`deckNames`; the constructor's sets have no room deck), each an ordered list, top first, with Up, Down and Remove (`moveDeckCard`); the picker offers that deck's cards only (`deckFits`), events too. Dice rolls: an ordered list of choices from 1 to 6 (R-DICE-01), each with Remove; a new roll is a 1 at the end. A physical card is in one place only on the table too: `cardCounts` counts the seats' cards and the table's (`tableCards`) together, so a card on the table is off in the players' pickers ("On the table") and the other way round. A card over its copies marks each step that puts it out (`stepProblem`: Players' cards for the seats', Table for the table's). `buildPayload` leaves out empty lists, no damage, and the damage and counters of a card no longer on the table; the draft keeps them. Slots beyond a game's start (R-MECH-31: Xl Floor!, Shop Upgrade!) and rooms are not offered.

The Players' cards step also marks a living seat whose damage is at or above its HP (`damageOver`, with the engine's `hp()`), e.g. from a link made before, or after a new character with less HP: the step lists those seats, and its breadcrumb says it needs an answer (26.9). The HP calls (`hp()`, `monsterHP()`) get the table alone (`tablePayloadOnly`): a stack item or an action not yet complete never keeps them from counting.

The Stack step (26.9) lists the items already on the stack, bottom first (`stack` in the draft; wiki [Situation payload](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md#stacked-items)). Add buttons put a dice roll, a loot card, an activated ability, a trigger or an attack roll on top; Higher, Lower and Remove change the list (`moveStackItem`). Each item has an owner, the active player at first; an attack roll's owner is always the active player. A dice roll and an attack roll have a die, 1 to 6. A loot card comes from the card picker (the hand's types), and counts as a physical card with the seats' and the table's (`stackCards`; the picker notes "On the stack"). An activation offers only cards its owner has in play (character, items, souls: `inPlayOf`) with an activated ability; a trigger those with a triggered ability, and a monster in a slot when the owner is the active player (R-CARD-36); an attack roll a monster in a slot (`stackCardsOf`). The ability is a choice of the card's abilities of that kind (`abilities` from `cards()`); index 0 is left out of the payload. A loot card and an activation take choices: free option labels, in order, with a hint and a datalist of the draft's player labels, card refs and `ask.roll_of N` for the rolls on the stack (`labelSuggestions`); the page never predicts a prompt. An item without its card, with an owner beyond the count, or whose card is no longer where it needs it (`stackGap`) says so, stays in the draft and out of the payload, and Stack's breadcrumb says it needs an answer. Priority (`priority`) is a choice of the rules' default (the top item's owner, else the active player: `priorityHolder`) or a seat; in the open action phase with an empty stack only the active player may hold it (`prioritySeats`, R-TURN-09). A kept pick that can no longer hold priority is left out and marked (`priorityVoid`).

The Goal step (26.9, ADR 038 item 11.1) is the question ending; "resolve the stack step by step" shows as coming later (26.11). The draft's `goal` holds the title (the payload's `title`, first in it), who acts (`player`; by default the priority holder, `actorOf`), the move (`play`, `activate`, `attack`, `purchase`, `end_turn`, `pass`), its card (a card in hand for `play`, a card in play with an activated ability for `activate`: `actionCards`), the ability and the choices. The action goes into the payload only once it is complete (`goalGap`); until then Goal's breadcrumb says it needs an answer. "Say what should happen" adds `expect`: `allowed` (always written), a refusal's `rule`, and checks per player of cents, damage, cards in hand, souls or dead (`after`, one entry per player in seat order). The values are the user's: the page never runs the engine to fill them (ADR 034, CLAUDE.md 5.25). Turning it off keeps the answers in the draft.

The Review step (26.9, ADR 038 items 8.8, 11.2, 12) shows the payload, read-only, and asks `check()` once per change. An allowed or refused answer shows with its rule and whether it matches `expect`; Run opens the check view with the payload (`#/<lang>/check/<data>`, a new history entry, so Back returns). Copy link copies that check link, Copy payload the JSON, Copy constructor link this Review's own address with the draft; a link shows in a field, with the long-link warning. An engine error shows with a link to the step its field belongs to: `errorStep.ts` maps the engine's error text (`situation: stack item 2: …`, `situation: monster_damage: …`) to a step, in one place, with a test of real messages; an error that names no field gets no link.

The card picker (`CardPicker.tsx`, ADR 038 item 10) is the wizard's one picker; later steps reuse it with their card types. It takes the step's types, a label, the picked card and the cards it may not pick, each with a note. `picker.ts` filters: only the constructor's sets (`constructorSets` in `draft/model.ts`, the one list), the step's types and front faces; a type filter when the step offers more than one type; a name search, any case, in the shown language or English; sorted by name. A card shows its thumbnail and name in a build with images, else a text card: name and text, icons as short labels.

### Step-by-step stack

The stack view (26.10, ADR 039, UC-51) resolves a situation's stack one move at a time. `<data>` is `{"payload": …, "moves": […]}`, encoded as a check link's (`stackLink.ts`); the payload is a normal [situation](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md), whose `action`, `steps` and `expect` are not used here. A payload with no `seed` gets a random one when the view opens (`withSeed`), and the address is replaced with it, so a reload or a shared link deals the same decks and dice. `readStackData` keeps a move's known fields only and fails on an unknown kind; a cut link says so.

The page asks `stack()` with the whole data on every change; the engine replays every move (`engine.Explore`, wiki [Situation payload](https://github.com/FourSoulsRepo/rules_engine/blob/main/docs/wiki/Situation-payload.md#one-move-at-a-time)), so the page never decides a rule. The view shows the payload's title; the turn; the stack, top first, each item with its card (and thumbnail), kind, owner, a roll's value, its ability's words and what it aims at; and what the game waits for: who holds priority, the open question with its words, or the roll that waits. Buttons: Resolve the top item (off with an empty stack or no priority holder; Pass stays), Pass, Throw (while a roll waits), one per option of the open question, Back and Start over (off with no moves). Each move, Back and Start over open the new data as a new history entry, so the browser's back button drops the last move too. Before a move goes in, the page asks the engine: a move it can't make (an error, not a refusal) shows why and stays out of the link (ADR 039 item 6.8).

"Add a response" is the Goal step's move editor (`MoveEditor.tsx`) for the priority holder: play a loot card from their hand, or use an activated ability of a card they have in play, with its ability and choices; the datalist offers the players' labels, the cards in play and in hand, and `ask.roll_of N` for the rolls on the stack. The moves list says what each move did: a refusal with its words and its rule link; each event as in the check view, with the rule of its kind as a link (`#/<lang>/rules/<ID>`). The rule comes from one map in Go, `eventRules` in `internal/website/stack.go` (ADR 039 item 5): a kind's usual rule, not the exact one for each case; a kind not in it shows no link. `TestEventRulesExist` checks every mapped ID is an anchor in the rules text and every kind an engine event kind. A table lists each player's cents, HP left, damage, items and souls, and hand size.

The menu has no link to it yet: the constructor's Goal step opens it (26.11), and `#/<lang>/stack` offers the example.

### Answers

Allowed or Refused, with the payload's `title`. A refusal shows `say` through `say()`, as the app shows server messages: cards by their names from `cards()` (text only), players as "Player N". The rule ID links to the rules page. With `expect`, the page says whether the answer matches, and lists `mismatch`. An allowed move lists its events: player, event kind, label, card, amount.

### Rules text

Vite imports `.cache/engine/docs/rules/*.md` as text, except `README.md` and `open-questions.md`. The folder is a copy of the engine's `docs/rules/`, made by `mise run site` ([Frontend tests](Frontend-tests#engine-files)); the site build fails when it finds no rules file there (`needRules` in `frontend/site/vite.config.ts`). `markdown.ts` reads headings, paragraphs, numbered and bulleted lists nested by indent, tables, bold, italics, code and links; `RulesText.tsx` draws them as React elements, never as HTML. A `**R-XXX-NN**` at the start of a list item is the anchor `rule-R-XXX-NN`; any other rule ID links to it. A link to another rules file opens that file's first rule; one to a file the site lacks stays plain text. The topic index is built from each file's title, in README's order. `markdown.test.ts` checks that every rule ID in the real files has exactly one anchor and that every mentioned ID exists.

### Tests

* Vitest: `site/**/*.test.ts` in `mise run frontend`, with the app's `vite.config.ts`; `site/draft/*.test.ts` one file per file of `draft/`, with the drafts they share in `testDrafts.ts`: `link.test.ts` covers the round trip and old links; `edit.test.ts` the changes, the characters' starting items too; `payload.test.ts` the payload of each step's answers, and that of the `b2` file `interactions/lucky-foot-bomb.json`; `model.test.ts` the copies of a card and the counts; `steps.test.ts` the step needs and the damage mark; `picker.test.ts` the picker's filter, the zones' types, trinkets too, and the table's lists; `buildUtil.test.ts` the option labels; `errorStep.test.ts` the error map; `engine.test.ts` how `seatHPs`, `monsterHPs` and `stackOf` read `hp()`, `monsterHP()` and `stack()`; `stackLink.test.ts` the stack link's round trip, its moves and its seed.
* Playwright: `e2e/tests/site.spec.ts` against `vite preview site` on port 5197, which serves `frontend/dist-site/`. `mise run e2e` runs `mise run site` first, so it tests the current build. Run without a build, the spec skips and says to run `mise run site`. Its tests with an `FR-1xx` name cover the website findings of the frontend review (37.8).
* `mise run screenshots` saves `screen-site-check`, `screen-site-rules`, `screen-site-build` (the constructor's Players step), `screen-site-build-characters` (the Characters step with its picker), `screen-site-build-stage` (the Stage step's windows), `screen-site-build-cards` (the Players' cards step) and their `-phone` forms (390 px wide), `screen-site-build-table` (the Table step) and its `-phone` form, `screen-site-build-cards-hp` (one seat with an HP item and a trinket), and `screen-site-build-stack`, `-goal`, `-review` with their `-phone` forms (26.9), `screen-site-stack` (the stacked example resolved down to its roll), `screen-site-stack-response` (a response and a refusal) and `screen-site-stack-phone` (26.10); `TAGS=cardimages mise run screenshots` also `screen-site-thumbs`, an event list with thumbnails.

## Build

```sh
mise run site
```

The task first copies the engine's rules text into `.cache/engine/`. Then it:

1. Builds `cmd/website` for `js/wasm` with `-tags embed` (card data inside, no images) and `-ldflags "-s -w"`.
2. Gzips it to `.cache/site/site.wasm.gz` and deletes the raw file; the page unpacks it with `DecompressionStream("gzip")`.
3. Prints the raw and gzip sizes and fails above the budget: 3,000,000 bytes of gzip.
4. Runs `cmd/website/smoke.mjs` with Node: it loads the `.gz` with Go's `wasm_exec.js` (`$(go env GOROOT)/lib/wasm/`), calls every function, and checks one refused and one allowed payload from `internal/website/testdata/`. It checks that no card has an image path, that `image()` answers `null` for a missing or bad path, that `hp()` counts Breakfast's +1 HP, that `monsterHP()` counts Red Champions' +1 HP, that a monster has its `deck`, that Lucky Foot has its one activated ability, and that `stack()` shows the stacked example top first, asks Lucky Foot's question after a resolve, and names a move it can't make.
5. Copies that `wasm_exec.js` into `.cache/site/`; it must match the Go that built the `.wasm`.
6. Runs `vite build site`: `base` is `/four_souls/` (the GitHub Pages path), the public folder is `.cache/site/`, the output `frontend/dist-site/`.

With images:

```sh
TAGS=cardimages mise run site
```

It needs the private images submodule and fails at once without it. It runs `go generate ./pkg/card_db/images`, builds with `-tags "embed cardimages"`, and the budget is 6,000,000 bytes of gzip (ADR 038 item 4). The smoke test then wants a `b2` card with a thumbnail and reads it: the bytes must be WebP. Before building, either way, `mise run site` fails if the full images would reach the `.wasm` (see [Card images](#card-images)). `TAGS=cardimages mise run e2e` and `TAGS=cardimages mise run screenshots` test that build; the e2e tests pass on both.

To work on the page: `mise run site` once, then `cd frontend && npx vite site` and open `http://localhost:5173/four_souls/`. `npx vite preview site` serves the built `dist-site/` at `/four_souls/`. The app's build (`npm run build`, `wails build`) has its own `vite.config.ts`; the plugins both use are in `vite.shared.ts`.

The `.wasm` goes to `.cache/site/` because `.cache/` is git-ignored and Vite empties its own `frontend/dist-site/` on every build. CI runs `mise run site` in the `wasm` job.

`mise run wasm` still only checks that the website builds; without `-tags embed` its `cards()` answers an error. The engine's own `js/wasm` build check runs in the engine repo (`mise run wasm` there).

Size on 2026-11-06, sets b2, g2, fsp2 and r: 8,874,685 bytes raw, 2,156,660 bytes gzip.

Size on 2026-12-02 (26.3), same sets: without images 9,558,065 bytes raw, 2,329,233 bytes gzip; with the `b2` thumbnails 12,174,365 bytes raw, 4,903,720 bytes gzip.

## Deploy

The site lives at <https://foursoulsrepo.github.io/four_souls/> (GitHub Pages, ADR 026). The Go constant `website.URL` (`internal/website/url.go`) holds that address for the app's check links (11.3); its test fails if the path stops matching Vite's `base`.

Every push to `main` deploys it, for now (owner, 2026-11-06); a release tag may take over later. The workflow `.github/workflows/site.yml` checks out the private images submodule with the `CARD_DB_DEPLOY_KEY` secret, as `ci.yml` does (the `card-images` action), and runs `TAGS=cardimages VERSION=main-<commit> mise run site` (so the size budget and the smoke test gate it), uploads `frontend/dist-site/` with `actions/upload-pages-artifact` and publishes it with `actions/deploy-pages`. Only its job gets `pages: write` and `id-token: write`; the concurrency group `pages` keeps two deploys from overlapping. It is separate from the release workflow, and it can also be started by hand (Actions → Rules website → Run workflow, on `main`). Without the key the deploy fails: the public site never drops its images silently (ADR 038 item 5.3). The `.wasm` is built in CI and never committed.

### Owner steps

1. Once: repo Settings → Pages → Build and deployment → Source: **GitHub Actions**.
2. After a push to `main`: open the URL, click an example, Check, and open a copied link in a new tab. The footer shows `main-<commit>` and "Card images: English thumbnails".
3. A failed deploy: Actions → the "Rules website" run → Re-run jobs.

The `github-pages` environment takes the default branch out of the box, so `main` needs no extra rule.

### Compression on Pages

Whether GitHub Pages compresses `.wasm` or sends `.gz` with `Content-Encoding` is not documented. The page works either way (see [Loading the engine](#loading-the-engine)). After the first deploy, check:

```sh
curl -sI -H 'Accept-Encoding: gzip, br' https://foursoulsrepo.github.io/four_souls/site.wasm.gz
```

`Content-Type: application/gzip` with no `Content-Encoding` is the expected case: the page unpacks it and the progress bar has a total. `Content-Encoding: gzip` also works, without a total.

Checked 2026-11-06: Pages answers `Content-Type: application/gzip`, `Content-Length: 2166822`, no `Content-Encoding`. So the page unpacks it, and a visitor downloads about 2.2 MB. Pages does gzip the text files itself (`wasm_exec.js`, the assets).
