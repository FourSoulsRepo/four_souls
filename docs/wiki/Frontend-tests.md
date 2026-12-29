# Frontend tests

The frontend is tested like the Go code (ADR 008). Its layers, from fast to slow:

| Layer | Tool | Where | Run |
|---|---|---|---|
| Unit tests | Vitest | `frontend/src/**/*.test.ts` | `mise run frontend` (with typecheck and lint) |
| Protocol check | Vitest | reads `pkg/server/protocol/testdata/golden.jsonl` | `mise run frontend` |
| Update fields | Go test, Vitest | `view_fields_test.go`, `viewFields.test.ts` | `mise run test`, `mise run frontend` |
| Go's values | Go test, Vitest | `contract_test.go`, `contract.test.ts` | `mise run test`, `mise run frontend` |
| UI tests | Playwright | `e2e/tests/*.spec.ts` | `mise run e2e` |
| UI tests, small set | Playwright, Chromium | the specs of `e2e/small.ts` | `mise run e2e-small`; CI on every push |

Frontend changes gate on `mise run frontend && mise run e2e`, next to the Go gate. `mise run e2e` runs every test in Chromium and in WebKit (the engine of macOS's WKWebView, and the nearest check for Linux's WebKitGTK).

It runs five Playwright workers at once (`workers` in `e2e/playwright.config.ts`; `E2E_WORKERS=N mise run e2e` for another number). Each test opens two to four app pages. Before 19.38 the pages of past tests stayed open, and five workers slowed a laptop into 30 s game-start timeouts (19.35); three became the default. Since each test closes its pages, a sweep showed no swapping up to eight workers; past three, flaky tests failed more often, and once they were fixed (19.14 – 19.51) the default became five: about 3.7 minutes for a full run instead of 6.

The automatic fixture in `e2e/tests/fixtures.ts` closes every context a test opened when the test ends. Before that, `startGame`'s pages stayed open until the worker ended: about 175 live game pages per browser by the end of a run, each with a WebSocket and a looping glow animation. The laptop ran out of memory and swapped, and whichever test ran then timed out (19.38). A test that opens its own contexts needs no cleanup of its own.

## What CI runs

| When | Workflow | UI tests |
|---|---|---|
| every push and pull request | `ci.yml`, job `e2e` | `mise run e2e-small`: the specs of `e2e/small.ts`, Chromium |
| a version tag | `release.yml`, job `e2e` | `mise run e2e`: every spec, one job for Chromium and one for WebKit |

The draft release needs both release jobs, so a failed UI test means no release ([Releases](Releases)). Nothing runs nightly (owner, 2026-12-28).

`e2e/small.ts` is the one list of the small set, with the reason next to each spec. It holds what failed most in full runs, what caught the planted bugs of step 37's review, and the menu specs that take seconds. A spec that is renamed or gone stops the run. To change the set, edit the list and run `mise run e2e-small`.

The time limits are the same on CI as here: a test has 180 s, a check 15 s, an action 30 s (`e2e/playwright.config.ts`). They only stop a test that hangs. There are no retries: a failure is real. CI also keeps a Playwright trace of each failed test. The job uploads the run's folder (`.cache/e2e-runs/`: results, match records, saves) and the timings as an artifact for 7 days. Open a trace with `cd e2e && mise exec -- npx playwright show-trace <trace.zip>`. `CI=1 mise run e2e-small` runs the same way here.

CI has no card images. Every test must pass on text cards.

## Random runs of the store

`store.prop.test.ts` (37.7) plays 200 random runs each of a live game and of a replay, on fake timers, in about a second. A live game must end on its last update with nothing left over; a replay must end with the bar and the table on one step, with answers in order, in any order, and some failing. Every run is seeded, so it is the same each time. A failure names the first seeds and, for a replay, the shortest list of moves that breaks it.

## Engine files

Some tests, and the rules website, read files of the rules engine: `docs/rules/`, `testdata/event_kinds.txt` and the Base Game situations in `cards/b2/testdata/situations/`. They read a copy in `.cache/engine/`, never the engine's own folder (ADR 055). `scripts/engine-files.sh` makes the copy from the engine Go builds with (`go list -m`). `mise run frontend`, `site`, `e2e`, `e2e-games`, `screenshots` and `dev` run it first. Before `npx vitest` or `npx playwright` by hand, run one of them, or `mise run _engine-files`; run it again after a change in the engine.

## Keep it simple

The frontend follows the same KISS rules as the backend:

1. The server is the truth. The client computes no rules; it shows the view and sends intents.
2. Logic goes into plain `.ts` functions or the store, with Vitest tests. Components stay thin: they read the store and draw.
3. One Zustand store (`frontend/src/store.ts`). Tests drive it with `useApp.getState()`, no browser needed.
4. Only `frontend/src/bridge/` talks to Wails. Unit tests mock the bridge with `vi.mock('./bridge', …)`; the bridge's own tests (`bridge/*.test.ts`) mock `wailsjs/` instead.
5. No layers "for later". A new library needs a reason and a `NOTICE` line.

## Unit tests

A test sits next to its file: `store.ts` and `store.test.ts`. They run in Node, without a DOM. `translations.test.ts` is the one that touches files: `mise run i18n` runs it on the real language files ([Client](Client#translation-checks)); the checks it calls are tested on test tables in `locale.test.ts`, so no trial language sits in `locales/`.

`exports.test.ts` finds dead exports (37.27): a value no other file imports, one that only tests import and its own file does not use, a type nobody uses, a file only tests import. Delete it, or drop the word `export`; `tsc` then says when the file does not use it either. What is there for the tests is in its short list `forTests`; an entry that is no longer needed fails too.

The inventory tests (`animations.test.ts`, `layers.test.ts`, `i18n.test.ts`, `exports.test.ts`, `modules.test.ts`) list the source files with `import.meta.glob`. Vitest's on-disk module cache (`fsModuleCache`, on by default since Vitest 5) would keep an old file list, so a new file went unchecked; `vite.config.ts` turns that cache off (19.124).

`animation inventory` fails on a motion with no `anim:` tag, and on a tag that does not fit its row in [Animations](Animations). It parses the TypeScript and reads whole CSS declarations; `inventoryFaults` is a pure function, and its own tests plant one motion of each kind (37.18). What it sees and what it cannot see: [Animations](Animations#what-the-test-sees). A new motion fails with its file and line, as `components/marks.ts:184: animate has no tag`.

## Every message has its type

`protocol.ts` has one map of the messages the server sends (`ServerMessages`) and one of those the client sends (`ClientMessages`). `Envelope` is a union on `type`, so `env.type === 'saved'` gives `env.data` its type; the one cast is in `net.ts`. `send(type, data)` takes only that type's data. Nothing checks a message at run time; the golden file holds the types to Go (FR-82, FR-83):

1. `TestGolden` (`protocol_test.go`, `mise run test`) fails when a `Type…` constant of `protocol.go` has no line in `golden.jsonl`.
2. `protocol.test.ts` (`mise run frontend`) has the expected line of every type in both maps: the compiler asks for each and checks it, and the test compares it with Go's.

A unit test that needs only a few fields of a server message makes it with `message('welcome', { seat: 0 })` from `src/testing.ts`.

## Every update field is read

The client must read every field the server sends in a game update, or say why not (TS-07, 22.4). Before this check, the engine sent a field and no screen drew it, and nothing failed: Guppy's Eye's revealed hands (19.5), bonus soul counters (19.29), There's Options' top card (19.30). Two tests keep it so:

1. `TestViewFieldsInProtocolTS` (`pkg/server/protocol/view_fields_test.go`, `mise run test`) walks `protocol.Update` by reflection: the view, the events, the prompt, the seats, every struct inside, by their `json` names (`-` skipped; `engine.Msg` is a text, not walked). Next to it, it reads the same path in `frontend/src/protocol.ts`, starting at `interface Update`. Each field Go sends must be declared there. A small reader of its own does that: one member per line, inline object types (`look?: { deck?: number }`), and a type that names one interface of the file (`(CardView | null)[]`).
2. `viewFields.test.ts` (`mise run frontend`) parses `protocol.ts` with the TypeScript compiler and lists every field reachable from `Update`, as `Interface.field` (`Prompt.look.deck` for an inline type). Each must be read in app code under `frontend/src`, or be in its `unread` list with a reason.

A read is the field's name in a property access (`c.copy`, `c?.copy`), an element access with a literal (`c['copy']`) or a destructuring (`{ copy }`). Reads in `protocol.ts`, in tests and in the dev-only fakes (`fakeBridge.ts`, `fakeReplay.ts`) do not count. Writing a field in an object literal is not a read.

The check goes by name, not by type. A common name such as `id`, `kind`, `card` or `amount` counts as read when any object's field of that name is read; `Seat.connected` passes on the lobby's reads alone. So a pass means "the name is read somewhere", not "this field is drawn". It catches a field whose name nothing reads, as most new fields are; a precise check would need the type checker over the whole app.

The `unread` list has two kinds of entries. A field unread on purpose says why: the engine's own bookkeeping (`Turn.entered`), or data that reaches the player another way (`Turn.bonus_attacks_used`: the attacks left are on the player). A gap names its step 19 item (`19.180: …`) and stays until it is fixed; 22.5 drew the eight 22.4 found (19.180 – 19.187), so only fields unread on purpose are left. An entry whose field is gone or now read fails the test, so the list stays current.

Scope: the second test covers the update message only. The first also walks the server's other messages (welcome, games, table, setup and so on, FR-82). Messages the client sends are not walked. A new field in a Go view type fails the Go test until `protocol.ts` has it, then the Vitest check until the app reads it or lists why not.

## Every value from Go is known

The client writes some of Go's values by hand: the numbers of the engine's enums (`IntentKind`, `Purpose`), the names of the protocol (`game_idle`, `aabb`) and the codes in an event's `text` (`stolen`, `bonus soul`). A value that Go added or moved used to fail nothing (FR-79, 37.12). Two tests keep both sides equal:

1. `TestContract` (`contract_test.go`, `mise run test`) reads the values from the Go source and compares them with the tracked `frontend/src/contract.json`. When it says the file is stale, run `mise exec -- go test . -run TestContract -update`, then `mise run frontend`. Never edit the file by hand. This also comes up after `mise run engine-bump`.
2. `contract.test.ts` (`mise run frontend`) finds each value of the file in the client, or in its `unused` list with a reason. An entry the client now has, or Go no longer has, fails too. A gap that waits for a fix names its sub-step there. It also fails when a client table names a number that Go lacks.

The Go test takes the engine from the folder Go builds with, so a linked clone (`mise run engine-link`) works as the module cache does. What the file holds:

* `enums`: the constants of each engine type that a protocol message carries. A new enum in a message comes in by itself.
* `protocol`: every exported constant of `pkg/server/protocol`, except the times. `challenge`: the engine's difficulties and present kinds.
* `fields`: the strings of a stat source's `stat` and `lasts` and of a reward's `kind`.
* `texts`: the codes the engine writes into `Event.Text`, by event kind. The test follows variables, tables and calls inside the engine to find them. `open_texts`: the kinds whose text is also made while the game runs, such as a seat or a counter's name; those values are not in the file.
* `card_kinds`: the kind each printed card type is sent with, `""` for none (37.26). The one table is `pkg/card_db/kind.go`: `cardgen`, the app and the website read it, and `TestKindsMatchTheEngine` (`cmd/cardgen`) compares it with every card of the engine. A new type in the card data fails `TestEveryTypeHasAKind`. The client has no table of types; `cards.test.ts` checks that it draws every kind, and the fake bridge takes the kinds from this file.

How the client is searched: a value with a name in a client table must have the same name and number. A step or a purpose with words of its own must give those words. A string must be in the union of `protocol.ts`, or be compared with the right field in the right file; an event's code must be compared with `text` where that event kind is handled. One place is enough: a code that the history reads and playback does not still passes.

Not checked: counter names (`fear`, `trick`), card names, the types inside the website's stack situations, and the enum copies in `e2e/tests/turn.ts`.

## UI tests

Rules for a new or changed test: [E2E test rules](E2E-test-rules).

Vite serves the frontend with fake Wails bindings (`?fake`, `frontend/src/fakeBridge.ts`). The tests run on the e2e build (ADR 044): `vite build --mode e2e` into `frontend/dist-e2e/`, production React with the test hooks kept, served by `vite preview`. Playwright builds it fresh at each start, so a run never tests a stale bundle. It is not minified and has source maps, so a failure names files and lines. A full run takes about a third less than on the dev server. `E2E_DEV=1 mise run e2e` (or `E2E_DEV=1 npx playwright test …`) runs on the dev server instead, for debugging or React's development checks, which the e2e build skips (`StrictMode`'s double renders among them). It fakes each bound struct where Wails puts it, `window.go.<package>.<Struct>`, e.g. `window.go.assets.Assets` (ADR 030). The fake keeps settings in `localStorage`, so a page reload acts like an app restart.

URL flags, test hooks only: the dev server, Vitest and the e2e build (`__TEST_HOOKS__`, set in `vite.config.ts`). The default build drops their code, and its `no-test-hooks` Vite plugin fails the build if any is left:

* `?fake` — fake Wails bindings.
* `?nosplash` — skip the 5-second fan-game notice. Players always see it (L-01), and any key or mouse button skips it (19.251); `shell.spec.ts` checks both.
* `?firstrun` — start without a nickname, as on the first start; otherwise the fake starts as "Player".
* `?probe=default` — the page is a `--diagnose` probe (ADR 035); `sky.spec.ts` checks that the sky keeps moving there. `frameEvery` (`e2e/tests/frames.ts`) gives a page made-up frame times, so no test of the sky's pace depends on the machine.
* `?anim=off` — start with animations off (until the player changes the setting).
* With `?fake`, `window.fourSouls.drop()` fails the connection as the network would, to test reconnecting.
* With `?fake`, `window.fourSouls.store` is the store: tests read it, and feed it made-up updates with `feed` ([Helpers](#helpers-404)).
* `?screen=cards` — the card gallery: every card in hand and table size. The fake has a card with an image, one whose image fails, and blank ones.
* With `?fake`, `window.fourSouls.testGuide` is a three-step tutorial list (`src/tutorial/testGuide.ts`); `tutorial.spec.ts` shows it with `store.getState().startGuide(testGuide)` ([Client](Client#tutorial-guide)).
* With `?fake`, `window.fourSouls.draws` counts the draws of the table, its cards and the history's rows ([below](#how-often-the-table-draws)).
* `?noaddress` — the fake `Host` sends its address list as `null`, as Go did with no network before 19.248; `bots.spec.ts` checks that the table shows the no-network line and plays with a bot.
* `?realcards` — leave out the fake's hand-made test cards (Isaac's placeholder art, an imageless A Dime!!, The D6 with a missing image, …), so every card is the real one at its real image path. `controls.spec.ts` uses it, so its screenshots, and the wiki picture of the tutorial, show the cards' art (30.8).
* `?textcards` — the fake's hand-made test cards lose their images, so every card is a text card, as in a public clone; `cards.spec.ts` uses it to see Isaac's Russian text in the zoom (29.2). The hand-made cards take their other languages' names and texts from `b2.json`.

The type of `window.fourSouls` is the app's own: `frontend/src/testHooks.ts` builds it, and `e2e/tests/app.ts` declares it for the tests (37.11). So a test reads `window.fourSouls.store.getState()` with no cast, and a field that moves or goes fails the typecheck. Never write a shape of the store, an update or a card by hand; import the type from `frontend/src/protocol.ts`. `window.fourSouls.inGame()` is the store's state with `game` never null; `atTable()` also has `lobby.table`, for the player's own seat. Elsewhere they throw. A page that came back with Rejoin has a game but no table. Code that may run before the game starts reads `store.getState()`.

`mise run frontend` typechecks and lints `e2e/` ([Linters](Linters#ui-tests-typescript-and-eslint)).

Every new screen gets a Playwright test. Find elements the way a player does: by role and visible text (`getByRole('button', { name: 'Save' })`), not by CSS classes.

`e2e/tests/game.ts` has `startGame(browser, names)`: a real game with one page per player, and `expectFits(page)`, which fails when the table scrolls or leaves the window. Tests share one server and its game list, so guests join the host's game by its id (`lobbyGame`, 19.31); player names may repeat. A test that saves and continues a game finds its save by the players' names, so it names them with `repeatNames(names)`: from the second `--repeat-each` repeat on, each name gets the repeat's number, and repeats running at once never see each other's saves (19.152).

Specs import `test` and `expect` from `e2e/tests/fixtures.ts`, not from `@playwright/test`. Its automatic fixture fails a test when any app page logged an animation clash (ADR 012, [Animations](Animations)), or when a window layer on any open page is trapped, or a local z-index joins the window's order (`stackingFaults`, ADR 015, [Layers](Layers)); `fixtures.spec.ts` fails a spec that imports `test` from elsewhere. Types like `Page` still come from `@playwright/test`.

A game opens before turn 1, with the first-player roll (15.43). `startGame` throws it for everyone with `throwFirstRoll`, which only presses Throw and then waits until every page is idle; so a test starts in turn 1 with nobody's action spent. It throws with animations off, then gives each page its speed back: animated, each throw waits for the dice before it and a tie throws again, which took up to 25 s of a 30 s test under a full run (19.120). The speed changes only in the page's store, not in its saved settings. `{ roll: false }` leaves the roll to the test (`first-roll.spec.ts`). A fake update a test sends counts its step from the real one (`game.step + 1`): a page acts once per step, so a step it already acted on would show its buttons disabled.

Every page of `startGame` plays with animations off (TS-10, 22.6): just before Ready it sets each page's speed to "off" with `setSpeed`, in the store only, and the pages stay so after the first-player roll. Many past failures were checks made while an effect still played (19.37, 19.122, 19.132); with no effects the table shows each update at once. `{ animations: true }` keeps each page's own speed instead: its saved setting ("normal" in the fake), or the url's `&anim=` flag (`&anim=fast`). A test that checks a motion, a sound, a flight, a thrown die, a glow, a banner or any other effect passes it; without it the effect never plays and the check would test nothing. That includes every test in `playback.spec.ts`, and the "on" half of a test run both ways (`stats.spec.ts`, `choice.spec.ts`). A test that checks the "off" look still passes `&anim=off` in its url, as before. `games.spec.ts` passes `animations: true`, then sets its own `GAME_SPEED`. The default covers `startGame` only: a page a test opens itself (lobby, menus, settings, the card gallery, a store-fed table) starts at its saved speed, and passes `&anim=off` when it wants none; such tests mostly check the screens and their own motions. A page that reloads in a game also goes back to its saved speed.

Each test sees the same deal on every run (TS-11, ADR 032). The test servers run with `-test_seeds`, and `startGame` sends a seed in the host's `create` options: `testSeed()`, an FNV-1a hash of the test's title path (`test.info().titlePath`: file, describe blocks, title). So a failure comes back on its first rerun, and both browsers get the same deal. The repeat index is not in the hash: `--repeat-each` plays one deal again and again, so it finds timing faults, not deal faults. `{ seed: N }` picks another deal; `{ seed: 0 }` asks for a random one (the server's `crypto/rand` seed). `startGame` logs the seed when it starts (`<title path>: seed N`) and adds it as the test's `seed` annotation; the record header's `setup` names it too, with the dealt characters. Renaming a test changes its deal. An engine change that draws randomness in another order changes every deal at once: a test that then fails assumed its deal, and is fixed like any test fault (CLAUDE.md 5.16).

The options go into the `create` message inside the host page: an init script wraps `WebSocket.prototype.send` and adds them to a message that starts with `{"type":"create"` (`createOptions`, `game.ts`). Before 22.7, Playwright's WebSocket routing added the bans, which sent every message of the host page through the test runner; with a seed in every test, that would have slowed every host page and set it apart from its guests. `startGame` then reads the table's options from the host's store and checks that the server kept the bans and the seed.

A deal can still hold a card that changes what a test sees. `startGame(browser, names, { bans })` leaves cards out of the game (GS-13): it adds `host_bans` to the host's `create` options the same way, since the host screen has no ban list yet. A test that checks a fresh monster's stats passes `bans: statMonsters` (Delirium and Stoney, 14.10); `TestStatMonsterBans` in the engine's `cards` proves that list is complete for the Base Game. Bans from before fixed deals stay with their reasons: they keep a test right when its deal changes.

A test that does not suit its deal fails; it never skips itself (37.11): a skipped test checks nothing, and nobody sees it. So a test checks what it needs from the deal, e.g. `expect(await holds(active, may(Intent.playLoot)), 'the deal has a playable loot card').toBe(true)`. When an engine change moves the deals and it fails, give it another `seed` or a ban with a reason.

Bans are a last resort, not a way to silence a failure. A test bans only the fewest cards it needs, and a comment next to the bans says what each card changes that the test checks. A test never bans a card just because it failed on that card: such a failure may be a real engine or client bug, so find the cause first.

The fake bridge also reads the real card text from `pkg/card_db/data` (no images), so tables show real names, like a public clone does: the Base Game, Requiem, the challenge cards and Four Souls+ (18.37, for Red Candle; a set is only dealt when the host picks it). `cardName` in `e2e/tests/locale.ts` reads the same sets.

`e2e/tests/turn.ts` plays prompts through the UI like a careful player: it answers choices with the first option (picking on the table when it can), picks what to attack, what to buy and a deck attack's slot on the table, where no dialog asks (`tablePicks`, 18.11; a board card before a player; a card counts when nothing covers its middle, by a hit test with no wait, as a trial click waited for the card to stand still and under load gave up on the monster slots for the monster deck, 19.197), clicks the first glowing target when its own card aims with no dialog (15.34, 19.10), discards the first cards, passes when only responding, and attacks when a card forces it before the turn can end. `settle(pages, press, done)` runs it until `done()` holds; `click` and `tap` choose mouse or touch. `done` gets what every page shows (`seen`), and `settle` answers by that same state: only when all pages show one step, and not when the asked page moved on meanwhile, so a dialog the test waits for is not answered before `done` sees it (19.7). It makes each press once. A press that sent nothing fails, and so does an answer the server refused. A `done()` that waits for the active page must also accept a new turn: a card may end the turn (19.8). When no page moves for 30 s (`actionTimeout` in the config), its error lists each page's state, prompt, buttons and dialog.

A test waits for the exact state it needs, not for a sign of it (18.10). After an Attack click, `untilAttackRoll(pages, press, attacker)` runs `settle` until the store shows the attacker's throw prompt for the attack roll, that roll on the stack not yet thrown, the attack aimed at its target, and the throw allowed. Waiting for any Throw button stopped too early when a card rolled first: Bob's Brain rolls when the attack is declared, before the target is picked (19.85). A trigger of the target, such as Pride's, resolves before the first roll goes on the stack (R-ATK-25, 19.151); `settle` answers its prompts on the way, so the wait still holds at the first roll. The check does not need the roll on top. A test that reads the latest move at that throw (Undo) bans Pride: its discard is then the latest move. A new kind of wait gets its own named helper in `turn.ts` the same way. `untilStackWaits(pages)` waits until every page shows a stack item waiting for a response (V-11); a resolving card's question does not count, as its prompt line reads differently for the asked player (19.126).

Text that comes from `en.json` is found with `tr(key)` from `e2e/tests/locale.ts`, not the English words, so the tests also pass with `LOCALE=qps` ([Client](Client#languages)). `tr('history.loot.other', { player: 'Bo', card: 'A Penny!' })` is the whole line. `trRe(key, values)` is a pattern: a value left out matches any text, and a plural line with no `n` matches any of its forms. `lineRe` makes a pattern of a line built of lines (`tr('stack.attack', { line: tr('stack.damage', { n: 2 }) })`), `whole` anchors one, and `anyOf` joins several. Text the server sends is a message too, so `tr(key)` finds it: a refusal is `tr('refuse.loot_your_turn')`, a roll label `tr('event.attack_roll')`. A fake update a test sends gives server text as messages, `{ key: 'ask.yes' }`. Player names stay as given. Card names come from `cardName(ref)`: card_db's name in the tests' language (`b2.json`, as the fake bridge), else English, so `LOCALE=ru mise run screenshots` passes with Russian names (16.7). A ref is the card's id, `id@N` for a later version. Card text follows the tests' language too (29.10): `cardSentence(ref, i)` is the first sentence of effect `i`, `keywordOf(ref, i)` a keyword box's word and text, as `inLanguage` picks them. An ability's words, as the engine sends them in English, are `abilityWords(text, ref)`: the client's own `words.ts` finds them in the same card data, so a test expects what the page shows in each language; `abilityWordsOf(lang, …)` for a page in another language. Never write card or ability text in English in a test. The tests read every language file, as the app does, so `tr` gives `LOCALE`'s line and `trIn(lang, key)` a line in another language, for a page switched to it (`languages.spec.ts`, `settings.spec.ts`). A key shared by two screens is found with the key that screen uses, even where the English is the same: `history.mode_god`, not `host.rollback_god` (12.12). Before a UI change is done, `mise run e2e` passes and so do `LOCALE=qps mise run screenshots` and `LOCALE=ru`.

The rules website has its own spec, `site.spec.ts`: it opens the page `mise run site` built, served by `vite preview` ([Website wasm](Website-wasm#tests)). The site takes its language from the link, and a built page has no `qps`, so the spec reads English lines with `trIn('en', …)`.

Match dialogs and buttons by exact name where a question could contain the same word (`{ name: 'Discard', exact: true }`).

Network play runs against the real Go server: `e2e/playwright.config.ts` starts `pkg/server/cmd/server` next to Vite, one per browser project (Chromium on port 4799, WebKit on 4797; `e2e/tests/ports.ts`), so the two runs never see each other's games. Tests reach theirs with `serverPort()` and `appURL()` (`e2e/tests/server.ts`). The fake `Host` binding (`window.go.host.Host`) points at it (`?server=PORT`), so one page "hosts" and others join it by address. Use separate browser contexts for separate players: each has its own `localStorage`, like a separate app. `E2E_PORT_SHIFT=100` (or 200, 300; 400 meets the unshifted app port) moves every port of the run (`e2e/tests/ports.ts`), so a second checkout can run its tests at the same time.

### Load made on purpose (40.2)

`mise run e2e-stress` shows how a test does on a machine with too much to do. Every page stops now and then: its one thread is kept busy for up to `STALL` ms (default 300), so no timer, frame, server message or question from the test gets through, while motions the browser runs by itself go on. The lengths and pauses come from the test's seed and the repeat's number (`e2e/tests/stall.ts`), so a repeat stops the same way on the next run.

```sh
mise run e2e-stress                              # the specs changed since main, 5 times each, both browsers
SPECS="hand aim" mise run e2e-stress             # these specs
SPECS=. REPEAT=1 mise run e2e-stress             # the whole suite once
SPECS=calm E2E_BROWSERS=webkit STALL=600 mise run e2e-stress
```

A changed helper takes every spec that imports it, which can be the whole suite. Busy processes beside the run are no substitute: 30 of them hardly slowed the browsers on a Mac. The check that the stops are worth something: with them, `calm.spec.ts` as it was before 19.324 fails 2 of 4 times, and as it is now it passes.

### Helpers (40.4)

`helpers.spec.ts` gives each of them a page with a fault.

| Name | File | What it does |
|---|---|---|
| `untilIdle(pages)` | `turn.ts` | waits until every page is ready at one step and plays no effect. `startGame` (unless `roll: false`), `saveEditContinue` and `activePage` end with it |
| `act(page, press)` | `turn.ts` | presses once, waits until an intent went out and the server's answer is drawn. Fails at once when nothing was sent or the server refused |
| `sends(page, press)` | `turn.ts` | presses once, returns the intents the page sent, counted at its socket; `[]` proves that nothing was sent |
| `watchSent(page)` | `turn.ts` | the same for several acts: call it before them, and call what it returns after |
| `drawn(page)` | `turn.ts` | waits two frames: the page has drawn what the last input or update did |
| `outlast(page, ms)` | `turn.ts` | waits `ms` on the page's own clock. A timer the page set before, for less time, has run by then, however slow the page is; so a record read after it proves that nothing came of that timer |
| `follow(pages, what, look)` | `turn.ts` | under `settle` and `untilIdle`: gives `look` every page's state until it returns true; fails when nothing moves. For a loop with answers of its own |
| `feed(pages, change, arg)` | `feed.ts` | `untilIdle`, then a made-up update for each page |
| `record(page, look, arg)` | `feed.ts` | keeps each new value `look` gives, on every change of the store and the page. Returns what reads them |
| `recordEach(page, selector, read, arg)` | `feed.ts` | keeps what `read` gives for each element the selector finds, once for each, in order, as it joins the page. For an effect: what came, how often, with which text, from which place |
| `recordEffects(page)` | `feed.ts` | keeps every effect the playback plays, in order (`effects.ts`) |
| `recordEvents(page)` | `feed.ts` | keeps the game events of every update from now on: proof that a card was played, an attack declared, or what a roll gave |
| `withClock` | `clock.ts` | `startGame(…, { open: withClock })`: the page gets Playwright's clock, so `ownTime` can take its time over later |
| `ownTime(page)` | `clock.ts` | stops the page's time once the table is at rest. From then on timers, frames, Motion, Web Animations and CSS motions move only as the test says; motions that loop keep real time |
| `pass(page, ms)` | `clock.ts` | lets `ms` go by, in frames of 16 ms |
| `playOut(page)` | `clock.ts` | lets time go by until playback is at rest and its marks are gone |

`feed` hands `change` a copy of the update on screen, at the next step and with no events; `change` edits it, in the page. It can return a value, which `feed` returns for the first page. `send`, its third argument, lets the update go before `change` returns, so one feed sends several updates in one task, or watches what the update does:

```ts
await feed(page, (game, amount, send) => {
  game.events = [{ kind: 'gained_cents', player: 0, amount }];
  send();
  game.events = [{ kind: 'died', player: 0 }];
  send();
}, 3);
```

`look` of `record` runs in the page too, and `undefined` is nothing to keep:

```ts
const dice = await record(page, () => document.querySelector('[data-testid="effect-dice"]')?.textContent ?? undefined);
// the act, and a wait for what comes after the die
expect(await dice()).toEqual([…]);
```

An effect is over before a slow test looks, so it is read from a record when playback is at rest (40.6):

```ts
const coins = await recordEach(page, '[data-testid="cents-coin"]', (el) => el.getBoundingClientRect().x);
await feed(page, …);
await untilIdle([page]);
expect(await coins()).toHaveLength(2);
```

A test of where a motion ends, or of what comes at which moment, owns the page's time (40.7, [ADR 056](https://github.com/FourSoulsRepo/four_souls/blob/main/docs/architecture/056-one-clock-for-motion-tests.md)). A page that stops for a while then loses no frame and no sound:

```ts
const [page] = await startGame(browser, ['Ann', 'Bo'], { animations: true, open: withClock });
// boxes of the table at rest are read here
await ownTime(page);
await feed(page, …);
await pass(page, 800);
// the page stands still at 0.8 s: check it, or take a picture
await playOut(page);
```

Time never starts again by itself: `drawn`, `outlast`, `untilIdle` during a motion, and Playwright's own waits for a motion to end all hang or fail after `ownTime`; call `pass` or `playOut` first. It cannot see how the browser itself ends a motion, nor hear real sound. The hook in the app is `window.fourSouls.motion`, which hands Motion its frames.

* `read` runs in the task that adds the element, before a motion moves it: its box is where the motion starts. Where a motion ends or passes is not in it (40.8).
* An element that grows from nothing has no size yet then, so a size of 0 says nothing.
* The wrapper `.effects` stays from one effect to the next. Select what is in it: `thrown-die`, `.effect-fly`, `.effect-popup`.
* A mark in `.effects-trail` (a burst, a turn banner) outlives its effect; `ended` in `playback.spec.ts` waits for both.
* A picture still needs the effect on screen: `shotWhen(locator, name)` waits for it, with `SCREENSHOTS` only.

A few specs still call `receive` themselves: messages that are no update (`presence`, `notice`, `games`), and the rollback in `crash.spec.ts`, which has to come while effects play.

Small ones: `leaveGames` (`menu.ts`: Back on a server's Games list, 19.327), `otherPage`, `nameOf` (`turn.ts`), `box`, `middle` (`boxes.ts`), `listenSounds`, `playedSounds`, `timesPlayed`, `spy`, `anims` (`spy.ts`), `fast` (`server.ts`), `gameId`, `repeatNames` (`game.ts`). Look here before you write one in a spec.

### Named waits (22.8)

A wait that stands for game state reads the store, never a button, a text or a class (TS-08). Whose turn it is, what the stack holds, which prompt waits, whether an attack roll waits for its throw: each is in the page's store (`window.fourSouls.store`), and a button or a glow only follows it. Waiting for "a Throw button shows" stopped at the wrong roll (19.85); waiting for "a target glows" or "a dialog shows" missed a card that asked one more question (19.10, 19.18, 19.21, 19.58). The rule: wait for the state through the store, then assert the DOM. A check of what the screen shows (the thing under test) stays a DOM check.

A check inside a short window runs in the page, not from the test side (19.246). The turn banner shows for 0.75 s after the turn is drawn: `settle`, two checks and a 0.6 s wait from the test left 80 ms on a quiet machine, and a full run's load took it. `watchTurn` in `playback.spec.ts` puts a `MutationObserver` on the page before End turn; on every change it reads the store and the page, notes the banner, and clicks Pass in the same task that draws the turn. The test then reads what it noted. A test that only reads, and does not act in that moment, uses `recordEach` ([Helpers](#helpers-404)).

A box read as a baseline waits until the cards stand still (19.247). Animated, a table drawn anew pops every card in from 60 % (`card-pop`, 0.25 s); the first-player roll's speed "off" does not stop it, and `startGame` returns with about 60 ms of it left on a quiet machine. The strike test read its target's home in that tail, a little small around the same centre, and failed when it compared it later. `startGame` with `animations: true` and `saveEditContinue` now end with `untilCardsStill` (`game.ts`): it waits, in the page, for every card's own animation that ends; a loop is not waited for. A test that draws the table another way (a reload, a store-fed table) calls it before it reads a box.

`seen(page)` reads one snapshot: the step, whose turn, the prompt (kind, purpose, text key), the intents the page may send now, the stack (kind, controller, attack roll, thrown), the attack's target, and `ready` (the latest state, nothing sent for this step, no rollback vote open). A `Check` is a condition on it; `holds(page, check)` tests it now, `until(page, check)` polls until it holds and answers nothing, and `settle(pages, press, done)` answers prompts until `done(all)` holds; `all` is what every page shows, read together. The engine's enums are mirrored at the top of `turn.ts` (`Intent`, `Ask`, `Purpose`, `Item`), in Go's order.

| Name | Kind | Holds when |
|---|---|---|
| `may(Intent.x)` | check | the page is ready and the engine allows that intent: `attack`, `purchase`, `pass`, `endTurn`, `throw`, `playLoot` |
| `asked(Ask.x, purpose?)` | check | the game waits for the page's own player on a prompt of that kind (and purpose) |
| `question(key)` | check | the page's player is asked a choice whose question has that text key (`ask.one_on_top`) |
| `stackHolds(n)` | check | the stack holds n items |
| `turnFree` | check | the stack is empty and the page's player may end the turn |
| `attackRoll` | check | the attacker's attack roll waits for its throw (above) |
| `stackWaits` | check | the stack holds an item and waits for a response (V-11) |
| `canEndTurn(page)` | holds | `may(Intent.endTurn)` |
| `quiet` | check | the stack is empty and the page is ready |
| `untilIdle(pages)` | poll | every page is ready at one step and plays no effect |
| `untilQuestion(pages, press, page, key)` | settle | `question(key)` on that page |
| `untilBack(pages, press, active, turn)` | settle | the active player may end the turn again, or that turn or the game is over (19.8) |
| `untilTurnOrOver(pages, press)` | settle | a page may end its turn (it is returned), or the game is over |
| `expectNextTurn(pages, press, after)` | settle | every page shows a later turn, or the game's end |
| `untilPick(pages, press, page, purpose)` | settle | the page's player is asked to pick: an attack's target, what to buy, a room |
| `untilAttackRoll(pages, press, attacker)` | settle | `attackRoll` on the attacker's page |
| `untilStackWaits(pages)` | poll | `stackWaits` on every page |
| `untilResynced(page)` | poll | the page reconnected and shows the server's answer (19.103) |
| `activePage(pages, press)` | settle | a page may end the turn; then its End turn button is enabled and every page is idle |

`endTurn(page)` reads from the store whether the button glows (nothing allowed but ending the turn or passing), and waits for the button to show the same before it presses it; a glowing button ends the turn at once, any other asks first (V-46).

A spec may add its own small store check next to these, for state only it needs: a challenge's counters, a flipped card in play, a boost for the next roll. A new kind of wait used by more than one spec goes into `turn.ts`.

## How often the table draws

A table drawn twice for one update looks right and costs double, so a test counts the draws (37.19). `Table`, `Card` and the history's rows call `drew` (`frontend/src/draws.ts`) as they draw, and `window.fourSouls.draws` holds the counts in the e2e build. `e2e/tests/draws.spec.ts` sends an update made from the one on screen and checks the exact numbers:

* An update draws the table once. One that changes nothing on a card draws no card; one that changes a player's health draws that character.
* The open History panel draws only its new rows, and every row in a new language.
* A card that is not drawn for new actions still sends the new action when clicked, on the table and in the hand. This is the risk of memoised cards: an old click.

The numbers are of production React. `E2E_DEV=1` runs StrictMode, which draws everything twice, so this file fails there.

When the first test fails with more cards than it expects, some prop of `Card` is a new object on each draw ([Client](Client#drawing)).

## Whole random games

`e2e/tests/games.spec.ts` plays one whole game each for 2, 3 and 4 players, with every card set, by random moves through the UI. It clicks only what a player could: menus, dialogs, glowing targets, Attack, Buy, Pass and End turn. Attacks weigh most, so games move toward a winner; a player mostly passes on others' stack. A game fails when:

* it has no winner after `GAME_TURNS` turns (default 300), or no step for a minute;
* any page logs a console error or warning, or throws;
* the server sends an `error` message or closes a socket;
* a page reloads, which drops its game;
* one round of moves takes over 30 seconds;
* a page grows or slows with the game's length (below, 22.9).

It plays one game of one player and three bots too (23.12, ADR 033): `startGame`'s `bots` option seats a bot of each listed level after the players, through the host's Add bot buttons, so the bots play at their real pace (Decision 13: 0.7 s an answer, 1 to 2 s an action) and the game is slower than one of humans. The random player plays as in the other games; the bots play by themselves. A bot that wins must show its robot in the game end's title. In every game here the table must never pause: nobody leaves, and a bot is never away. Run it alone with `-g "bots"`.

The same table plays 2 vs 2 too (27.6, ADR 040), once per turn order, A A B B and A B A B: the player and a bot against two bots. A whole team must win (R-WIN-07), or all four tie (R-WIN-03), and the game end must name it as `teamEndTitle` does (`teamOver`). Run them alone with `-g "2 vs 2"`; `-g "bots"` now runs all three bot games.

It also plays the Krampus (14.26) and Trick or Treat (14.34) challenges ([Challenges](Challenges)) once each at each difficulty, Normal, Hard and Ultra Hard, for 2 players with every card set. Random play rarely wins one: the timer runs out or the presents are destroyed in a few minutes. The random moves answer the challenges' own dialogs like any other: the forgo and flip questions, the fear pick, the attack-start throws and the trigger order. That is a valid end. The game must reach game over with "Challenge won!" or "Challenge lost" and its reason on both pages; the test logs the result and the timer left. Each test logs its seed when it starts, so a game that never ends still names it.

It is slow, so `mise run e2e` skips it. Run it with `mise run e2e-games` (Chromium only). Every 10 turns a test prints the turn, step, time and each player's souls; at the end, its seed, time, turns, steps and moves. Its deals stay random (ADR 032): finding surprises is its job. Each game draws its own seed, for the deal and for the moves' choices, and logs it. `GAME_SEED=N` repeats both; the game may still go another way, because the moves also depend on what each page shows at that moment. The pages play at the "fast" animation speed: every effect still plays and is claimed, so the clash check holds, at half its time (19.137). `GAME_SPEED=normal` plays at the normal pace.

The host bans the cards the load tool bans by default (`-ban` in `pkg/server/cmd/server_load`): Blue Baby, whose Forever Alone can repeat forever (19.97), and Smelter and Portable Slot Machine, which loop with other cards (19.109). A random player could repeat such a loop and the turn would never end. Keep the list in `games.spec.ts` the same as the load tool's, and drop a ban when its item is fixed.

A failed game leaves what is needed to find the cause. Its match record (the deal and every move) is copied to `.cache/e2e-games/`, since the next run deletes the test servers' folders. Each page gets a screenshot and its store in the test's report; a page that stops answering gives the script stack it is stuck in, through a DevTools session opened with the page (19.12).

The Vite server that Playwright starts watches no files (`FOUR_SOULS_E2E=1`, `frontend/vite.config.ts`). Otherwise a Wails build or an edit elsewhere would reload every test page in the middle of a game.

### Long games stay fast (22.9)

Some bugs showed only after thousands of steps: sounds that kept a media player each (19.135), and a history strip that drew every tile of the game (19.138). So each game measures every page as it plays (`e2e/tests/growth.ts`) and fails a page over a limit. The failure names the page, the value, the limit and the game with its seed, e.g. `Rnd4r0Bob: elements at the end 1850, limit 1700; 4 players finish a game with every card set, seed 856041`. Each test also logs one line per page with its values.

A page is read every 100 steps and at the game's end:

* **Elements**: `document.getElementsByTagName('*').length` at the end, game-over dialog open.
* **Script time per step**: Chromium's own `ScriptDuration` counter (DevTools `Performance.getMetrics`), through the DevTools session each page already opens. Its change over a window, divided by the steps in that window, is the page's script time per step. It counts the page's own tasks: updates, renders, animation frames. It does not count the test's `page.evaluate` reads, so the bot's own polling does not show in it. The early window is steps 200–500, after the deal; the late one is the last third of the game, at least 300 steps. A page has busy stretches of a few hundred steps, up to 3 times the usual cost, that pass again; the last 300 steps alone failed a game that ended in one (19.319). A game too short for two windows apart (under about 800 steps) gets only the early one.
* **Live sounds**: the most one-shots that played at once (`fourSouls.sounds.live()`, 19.135). The test build has no sound files, so it reads 0; `sounds.spec.ts` checks real plays: one read per file, at most 16 at once, none left when they are over (37.20).

Limits, about twice the values measured on 2026-11-17: 15 games over every set, 2–4 players and the challenges, up to 10547 steps; one Mac, Chromium, one game at a time, "fast":

| Measure | Measured | Limit |
|---|---|---|
| Elements at the end | 580–869 | 1700 |
| Script ms a step, early or late | 5.6–12.9 | 25 |
| Growth: late / early | 0.64–1.19 | 2 |
| Live sounds | 0 | 4 |

The growth ratio is the main check for "slows with its length": machine load moves both windows alike, so it holds on a slower or busier machine. The absolute limit is a backstop for a page slow from the start; it depends on the machine, so raise it there rather than chase a slow laptop. 19.138 was a growth of about 5 (12 ms a step early, 60 late) at 4700 elements.

`e2e/tests/growth.spec.ts` checks the check (in `mise run e2e`, Chromium): a plain page whose list grows each step fails both the element and the growth limit; one that stays flat passes.

### Leaving a game gives its memory back (37.20)

The check above plays one game per page and never reads the heap, so it cannot see what a left game keeps. `e2e/tests/memory.spec.ts` (Chromium) plays ten short games in one page, each with a bot up to the end of the first roll, and leaves each through the game menu. After each it collects the garbage and reads the page through DevTools: the heap, the page's nodes, its event listeners, and how many of the left games' views are still alive (`WeakRef`). Game 10 may hold little more than game 3. Because everything unused is collected first, the machine's load changes nothing. A leaked view is only some kB, far less than the compiled code that still grows (0.96 MB from game 3 to 10), so the views are counted, not weighed. It takes about 7 seconds.

### Results so far (2026-10-15)

Measured on one Mac, Chromium. Some runs played three games at once, which makes each game a little slower. Random play makes the spread wide.

| Players | Games | Average | Range | Average turns |
|---|---|---|---|---|
| 2 | 13 | 410 s (6.8 min) | 109–835 s | 37 |
| 3 | 10 | 643 s (10.7 min) | 122–1244 s | 46 |
| 4 | 8 | 878 s (14.6 min) | 307–1547 s | 58 |

So one round of `mise run e2e-games` (one game per player count, one after another) takes about 30 minutes, and longer when a 4-player game drags. Some games stay near a winner for dozens of turns: cards take souls away again. Steps also got slower as a game grew long (about 9 steps per second early in a 4-player game, under 5 after turn 80). The cause was the app: the history strip drew every headline of the game on each update; it now holds the newest 40 (19.138).

### Open items

* **19.12** (`docs/roadmap/19-bugs.md`): in one serial run, 3 of 12 games hung for an hour in `page.keyboard.press('Escape')`, as if a page stopped taking input. Their seeds and records were lost. The cause is unknown: no page reload (the owner confirmed no build ran then), and no endless loop found by reading the code. The spec now catches a hang in 30 seconds and keeps its evidence, but more than 20 games since have not hung again. Next step: run rounds until one hangs, then read its stack and record.
* **19.13**: the look dialog lists one card twice when one update looks at it twice. The server sends the events of its auto-passes in the same update (`after` in `pkg/server/flow.go`), and `lookedAt` in `frontend/src/history/look.ts` keeps every event. React logs a duplicate key, and the spec fails on it. Cause found; not fixed yet.

### Working on it

* Run one setup: `cd e2e && FULL_GAMES=1 npx playwright test games --project chromium -g "4 players"`.
* The bots game alone: `cd e2e && FULL_GAMES=1 npx playwright test games --project chromium -g "bots"`.
* More games: add `--repeat-each N`; `--workers 3` plays three at once. Each repeat hosts under its own names (`Rnd<players>r<repeat><Name>`), so its progress lines stay apart.
* Progress lines start with the host's name, so games played at once stay apart.
* A failed game's record lands in `.cache/e2e-games/`. Replay it in Go with `engine.Replay` or by applying each step's intent to `engine.NewGame`; the header's `setup` (seed, sets, characters) rebuilds the deal.
* A failed test keeps what each of its pages showed in `.cache/e2e-runs/<start>/results/<test>/pages/`: a picture, and a JSON file with the store's screen, connection, step and the visible text (19.316). Playwright's own error context has the first page only.
* Each run has its own folder, `.cache/e2e-runs/<start>/` (`e2e/tests/run.ts`, 40.2): `results/` from Playwright, and the records and saves of each test server. A failed run prints its path. The newest 10 failed runs and 2 passed ones stay; copy a folder out to keep it longer. A trace costs about 40 % more time, so only CI keeps one; here, add `--trace retain-on-failure` to a `npx playwright test` run.
* A Wails build during a run no longer breaks it: e2e Vite watches no files. Before that setting, the owner's build at 11:10 reloaded every test page and failed three games.

## Linux WebKit on a Mac

CI runs WebKit on Linux, which differs from the Mac's: other fonts, and a clicked button takes the focus (19.320, 19.321). To repeat a CI failure, run the browser in Docker and the tests here. Take the image of the Playwright version in `e2e/package.json`:

```sh
docker run -d --rm --init --ipc=host --name pw-linux -p 127.0.0.1:5400:3000 \
  mcr.microsoft.com/playwright:v1.66.0-noble npx -y playwright@1.66.0 run-server --port 3000 --host 0.0.0.0
cd e2e
CI=1 PW_TEST_CONNECT_WS_ENDPOINT=ws://127.0.0.1:5400/ PW_TEST_CONNECT_EXPOSE_NETWORK='<loopback>' \
  mise exec -- npx playwright test --project webkit --workers 1 scale.spec.ts
```

Use one worker: with 2 GB for Docker, two crash the pages. `CI=1` gives a trace of each failure.
