# Step 26. Situation constructor

Goal: build a situation on the website step by step, with card images.

Ideas: LR-11, LR-10.

Order: 26.1 to 26.7, 26.13, 26.8, 26.9, 26.14, 26.10 to 26.12.

## Owner request (2026-12-02)

1. A wizard: players, characters, stage, stack, and so on.
2. A step back keeps what the user entered on later steps.
3. Breadcrumbs on every step.
4. The end: a question about one move, or the stack step by step.
5. English images only, embedded in the `.wasm`.
6. The base set (`b2`) first.

## Owner answers (2026-12-02)

1. The public site shows the images too.
2. Thumbnails embedded in the `.wasm`, not full images.
3. 12.4 moves here (26.10), after the question ending (26.9).
4. Stage: no declaration with 0 left; bonuses from cards not counted (2026-12-03).
   1. To test a bonus, the user sets the count to 1 or more.
5. Stage: counts left go from 0 to 9 (2026-12-03).
6. Players' cards (2026-12-03, after 26.7):
   1. The items picker offers trinkets too.
   2. Souls: only cards with a soul icon, as 26.7 has it.
   3. The damage limit counts HP from items in play.
7. Table: no extra slots for now (R-MECH-31) (2026-12-03).
   1. 26.12 lists it as a later addition.

## Rules for this step

1. Branch: `step-26-situation-constructor`, from `main`.
2. Design: ADR 038; site basics: ADR 026.
3. Sub-steps run in fresh subagents, one at a time (CLAUDE.md 5.21).
4. Every build and test also passes without the private images (CLAUDE.md 6).
5. A UI sub-step's report links its screenshots (`make screenshots`).
6. Gates: `make lint test`, `make site`, `make frontend e2e`.
7. Cards in the constructor: `b2` only until the owner adds a set.

---

### [x] 26.1 Plan and ADR

1. Goal: this file, idea LR-11, ADR 038.
2. Done when:
   1. The ADR is Accepted and its row is in `INDEX.md`.
3. Result (2026-12-02)
   1. ADR 038; ADR 026 items 5, 3.3, 12.3 point to it.
   2. Roadmap row and section 26; idea LR-11; 12.4 moved to 26.10.

### [x] 26.2 Thumbnails in the submodule

1. Goal: English `b2` thumbnails in `thumbs/en/b2/` (ADR 038 item 1).
2. Tasks:
   1. The tools repo writes them from the submodule's `en/b2/`: short side 200 px, `cwebp -q 70`.
   2. A new tools command; no download; commit in the tools repo.
   3. A Go package of their own in the submodule: `thumbs/`, `-tags cardimages`.
   4. The full images' generator skips `thumbs/`; the app binary does not grow.
   5. Commit them to the submodule as its README says.
   6. Wiki `Card-data-tools`: the thumbnails.
3. Done when:
   1. Every `en/b2` image has a thumbnail; a test checks the names match.
   2. `go build -tags cardimages` of the app is not bigger than before.
4. Pushes: the agent pushes nothing.
   1. The submodule's single commit is amended; its push is a force-push.
   2. The owner pushes the tools repo and the submodule.
5. Result (2026-12-02)
   1. Tools: `scraper thumbs -origin b2 -game <dir>`; reads only local images.
   2. 340 thumbnails, 2.5 MB; gzip saves under 0.1 %.
   3. ADR 038 Context 5.2 measured 3.6 MB; the tools' cwebp settings give less.
   4. Submodule: package `thumbs`; the same `go generate` prepares it.
   5. Its `TestNames`: every `en/b2` image has a thumbnail, none extra.
   6. App, `-tags cardimages`: 13 784 706 bytes before and after.
   7. App, `-tags "embed cardimages"`: 76 561 538 before, 76 561 762 after.
   8. The 224 bytes are a longer Go package path; no thumbnail is embedded.
   9. Not pushed: tools repo and submodule (a force-push) wait for the owner.

### [x] 26.3 Images on the site

1. Goal: the site build with `cardimages` serves thumbnails (ADR 038 items 2–5).
2. Tasks:
   1. Wasm `image(path)`; `cards()` gains the image path.
   2. `make site` picks the budget by the tag: 3 MB or 6 MB gzip.
   3. `site.yml` checks out the submodule with `CARD_DB_DEPLOY_KEY`, as `ci.yml` does.
   4. Footer: whether the build has images.
   5. The smoke test reads one thumbnail when the build has them.
   6. Wiki `Website-wasm`: images, budgets.
3. Done when:
   1. A local `cardimages` site build shows a `b2` thumbnail.
   2. A build without the submodule still passes `make site` and `make e2e`.
4. Result (2026-12-02)
   1. `make site TAGS=cardimages`: thumbnails, 6 MB budget; plain `make site`: text cards, 3 MB.
   2. Without images: 9 558 065 bytes raw, 2 329 233 gzip.
   3. With `b2` thumbnails: 12 174 365 raw, 4 903 720 gzip; 287 cards have one.
   4. `cmd/website/images.go` imports only `thumbs`; `noimages.go` without the tag.
   5. card_db's `embed_images.go` has `!js`: no `js/wasm` build has the full images.
   6. `make site` fails if `go list -deps` names the full-image package.
   7. `fourSouls.image(path)`: bytes or `null`; `cards()` gives `image: "b2/<id>.webp"`.
   8. Page: `images.ts` reuses object URLs; footer says whether images are in.
   9. Check view: a thumbnail under the card's name in the event list.
   10. Smoke test reads one thumbnail; e2e checks the footer and, with images, the thumbnail.
   11. `site.yml`: the `card-images` action with `CARD_DB_DEPLOY_KEY`; no key fails the deploy.
   12. Wiki `Website-wasm`: Card images, budgets, deploy; `Build-modes`: the `!js` rule.

### [x] 26.4 Wizard frame

1. Goal: the route, the draft, breadcrumbs, and the Players step (ADR 038 items 6–9).
2. Tasks:
   1. Route `#/<lang>/build/<step>/<data>`; a link from the site's menu.
   2. Draft type; payload built from it, void parts left out.
   3. Breadcrumbs: every step, current marked, closed until its needs are done.
   4. Back and Next buttons; browser back works.
   5. Players step: 2–4.
   6. Vitest: draft encode and decode, payload building, step needs.
   7. e2e: 4 players, back to 3, forward to 4: seat 4 is kept.
   8. Use case: build a situation on the website.
3. Done when:
   1. A reload on any step keeps every answer.
4. Result (2026-12-02)
   1. Route `#/<lang>/build/<step>/<data>`; menu link "Build a situation".
   2. `draft.ts`: `Draft` with `players` and `seats`; every field optional.
   3. `readDraft` keeps known fields only; later steps add fields safely.
   4. `<data>`: the draft JSON, deflate-raw, base64url; empty draft, no data.
   5. `buildPayload`: `sets` `b2`; one player per seat within the count.
   6. `BuildView.tsx`: breadcrumbs of all eight steps, Back, Next.
   7. Back and Next push history entries; an answer replaces the address.
   8. Closed steps are no links; Next is off while the next is closed.
   9. Players step: 2, 3 or 4; other steps show a placeholder (`Later`).
   10. Vitest `draft.test.ts`; route tests; e2e in `site.spec.ts`.
   11. Screenshots `screen-site-build`, `screen-site-build-phone`.
   12. UC-50 (In progress); wiki `Website-wasm`: Situation constructor.

### [x] 26.5 Characters and the card picker

1. Goal: one character per seat, picked from thumbnails (ADR 038 item 10).
2. Tasks:
   1. Card picker: type filter, name search, thumbnail or text card.
   2. Characters step: one per seat; no character twice.
   3. Its starting item goes in as an eternal item; the user may remove it.
3. Done when:
   1. A 3-player draft with three characters builds a valid payload.
4. Result (2026-12-03)
   1. `cards()` gives a character's `startingItem`, from the engine (`website.Card`).
   2. Its Go test takes the expected items from card_db's `related`.
   3. `CardPicker.tsx`: type filter, name search, thumbnail or text card; inline.
   4. `picker.ts`: `constructorSets` only, the step's types, front faces.
   5. Characters step: one picker open at a time, under its seat.
   6. Another seat's character is disabled; a twice-shown one blocks the step.
   7. Draft: `items` and `eternal` per seat; old links decode as before.
   8. `setCharacter` adds the starting item as eternal; `removeItem` takes it out.
   9. Later steps open once each seat within the count has a character.
   10. e2e: 3 characters; `fourSouls.check` accepts the payload with their items.
   11. e2e: a removed starting item stays out after a reload; both builds pass.
   12. Screenshots `screen-site-build-characters`, `-phone`.
   13. UC-50 steps 7–9; wiki `Website-wasm`; ADR 038 item 3.5.

### [x] 26.6 Stage

1. Goal: the active player and the turn's window.
2. Tasks:
   1. Active player.
   2. `phase`: start, loot, action, end.
   3. `declared`: none, attack, purchase.
   4. Loot plays, attacks and purchases left.
   5. Attack duties: only when the owner asks; not in the first version.
3. Done when:
   1. Each window's payload matches the wiki `Situation-payload` Windows table.
4. Result (2026-12-03)
   1. Draft: `active`, `phase`, `declared`, `lootPlays`, `attacks`, `purchases`; old links decode.
   2. Every answer has the payload's default; Stage is done with Characters.
   3. A declaration only in the action phase, with one of its kind left.
   4. Counts 0–9, only in the action and end phases; a kept 1 is left out.
   5. An active seat beyond the count: in the draft, not the payload.
   6. Stage then says it needs an answer; its breadcrumb too (ADR 038 item 9.5).
   7. Each window has a line from the wiki Windows table.
   8. Vitest: round trip, the Windows rows, void answers, the active seat.
   9. e2e: each window's payload; `fourSouls.check` answers as the rules say.
   10. e2e: back, forward and a reload keep every answer.
   11. Not counted: bonus attacks from cards (Champion Belt); 0 left offers no declaration.
   12. Screenshots `screen-site-build-stage`, `-phone`.
   13. UC-50 steps 10–12; wiki `Website-wasm`.

### [x] 26.7 Players' cards

1. Goal: what each player has.
2. Tasks:
   1. Items, hand, souls, from the picker.
   2. Cents, damage, dead.
   3. Deactivated cards, counters on cards.
3. Done when:
   1. Each field's payload matches wiki `Situation-payload` Fields.
4. Result (2026-12-03)
   1. Draft per seat: `hand`, `souls`, `cents`, `damage`, `dead`, `deactivated`, `counters`.
   2. Old links decode as before; seats beyond the count keep everything.
   3. One seat at a time, picked above it; a picker inline per zone.
   4. Items: treasure types; hand: loot types; souls: bosses, bonus souls, Lost Soul.
   5. `cards()` gives `copies` (`website.Card`); its Go test reads card_db's `copies`.
   6. A card in one place only, unless its set has more copies.
   7. A raised count over the copies: the step and its breadcrumb say so.
   8. Damage below the printed HP; up to it when dead (R-DEATH-01, R-DEATH-18).
   9. Cents 0–99; counters 1–99, on the character, an item, a soul or the player.
   10. A removed item's deactivated mark and counters leave the payload, not the draft.
   11. Vitest: round trip, each field, removals, copies; picker zone types.
   12. e2e: each field's payload; `fourSouls.check` accepts it with an `expect`.
   13. Screenshots `screen-site-build-cards`, `-phone`.
   14. UC-50 steps 13–17; wiki `Website-wasm`; ADR 038 item 3.6.

### [x] 26.8 Table

1. Goal: the cards no player controls.
2. Tasks:
   1. Monster slots, shop slots, rooms, bonus souls.
   2. Damage and counters on slot cards.
   3. Deck tops, top first; dice rolls.
3. Done when:
   1. Each field's payload matches wiki `Situation-payload` Fields.
4. Result (2026-12-03)
   1. Draft: `monsters`, `shop`, `bonusSouls`, `monsterDamage`, `tableCounters`, `decks`, `rolls`; old links decode.
   2. Slots as a game starts: 2 monsters, 2 shop items, 3 bonus souls (R-SETUP-03, 04, 06).
   3. No rooms: `b2` has none; no expanded slots (R-MECH-31).
   4. Monster slots: monster deck cards with a stat block; events are off (R-CARD-09).
   5. `cards()` gives `deck` (`website.Card`): the engine's deck, none for a starting item.
   6. Wasm `monsterHP(payload)`: each monster slot card's max HP; ADR 038 items 3.8, 3.9.
   7. Its Go test: Red Champions ("Monsters have +1{HP}") raises Fly to 2.
   8. Damage up to one below that HP; printed HP on an engine error, the hint says why.
   9. Counters on a monster or a bonus soul; a shop item takes none.
   10. Deck tops: treasure, loot, monster; top first, Up, Down, Remove; that deck's cards only.
   11. Rolls: an ordered list, each 1–6.
   12. Copies: `cardCounts` counts the seats and the table; each step marks its own cards.
   13. Vitest: round trip, each field, slot limits, removals, damage fit, decks, rolls, copies.
   14. e2e: each field's payload; `fourSouls.check` accepts it with `expect.monsters`, `counters`, `decks`.
   15. Screenshots `screen-site-build-table`, `-phone`.
   16. UC-50 steps 18–22; wiki `Website-wasm`.
   17. First `make e2e`: 21 app tests hung while the laptop slept; evidence `.cache/e2e-evidence/26.8-1/`.
   18. The rerun under `caffeinate -i`: 696 passed, 0 failed.

### [x] 26.9 Stack, goal, review

1. Goal: the stack and the question ending (ADR 038 items 8, 11, 12).
2. Tasks:
   1. Stack items, bottom first: loot, ability, trigger, dice roll, attack roll.
   2. Priority holder.
   3. Goal: question; the action, its choices, an optional `expect`.
   4. Review: payload, copy link, copy payload, run.
   5. Run opens the check view; an engine error links to its step.
   6. A live seat's damage at or above its HP marks Players' cards (26.13 left it).
3. Done when:
   1. A situation built from scratch gets the same answer as a test file.
   2. Pick one simple `b2` test file; rebuild it in the wizard in e2e.
4. Result (2026-12-03)
   1. Draft: `stack`, `priority`, `goal`; old links decode as before.
   2. `cards()` gives `abilities`: kind and text, in the engine's order (ADR 038 item 3.10).
   3. Its Go test takes the kinds from b2.json's card text; the smoke test reads Lucky Foot's.
   4. Stack: roll, loot card, activation, trigger, attack roll; owner; Higher, Lower, Remove.
   5. An ability offers only the owner's cards in play with that kind (`stackCardsOf`).
   6. An attack roll's owner is the active player; a trigger may be a slot monster's.
   7. An item it can't use stays in the draft, out of the payload; Stack is marked.
   8. Priority: the rules' default or a seat; open action phase, empty stack: the active one.
   9. Choices: free option labels, a hint, a datalist of the draft's labels.
   10. Goal: title, who acts (the priority holder by default), the move, card, ability, choices.
   11. Expect, optional: allowed, a refusal's rule, after checks of five fields.
   12. Step by step shows as coming later (26.11).
   13. Review: payload, the engine's short answer, Run, Copy link, payload, constructor link.
   14. An engine error links to its step: `errorStep.ts`, one map, a test of real messages.
   15. Task 6: a living seat's damage at or above `hp()` marks Players' cards (`damageOver`).
   16. HP calls get the table alone (`tablePayloadOnly`).
   17. `BuildView.tsx` split: one file per step, `buildParts.tsx`, `buildUtil.ts`.
   18. Done-when: e2e rebuilds `b2` `interactions/lucky-foot-bomb.json` by clicks.
       1. Setup and action equal the file's; the wizard leaves the default `active` out.
       2. `fourSouls.check`: same `allowed`, `rule` and events; both match their expect.
   19. Vitest `stack.test.ts`, `errorStep.test.ts`; e2e stack, priority, goal, review, damage mark.
   20. Screenshots `screen-site-build-stack`, `-goal`, `-review` and `-phone`.
   21. UC-50 steps 23–27; wiki `Website-wasm`; ADR 038 items 3.10, 12.3.
   22. Gates: `make lint test`, `make site` passed.
   23. Two full e2e runs failed on the strike test (webkit); logged and fixed as 19.247.
   24. Then `caffeinate -i make frontend e2e` with 26.9 in the tree: exit 0, 710 passed.

### [x] 26.10 Step-by-step stack (was 12.4)

1. Goal: users learn how the stack resolves (LR-10).
2. Tasks:
   1. Wasm function: resolve one step, return the new state.
   2. Each step shows what happened and why, with rule links.
   3. User may add a response between steps.
   4. Step back to the previous state.
   5. Route `#/<lang>/stack/<data>` (ADR 026 item 6.4).
3. Done when:
   1. A three-event stack resolves step by step and back.
   2. Use case: solve a stack step by step.
4. Design of the step state: an ADR sub-step first, in the main conversation.
   1. Done in 26.14: ADR 039.
5. Result (2026-12-03)
   1. `engine.Explore(payload, moves, sets)`: `explore.go`; no rule changes, no engine version bump.
   2. Moves: resolve, pass, throw, choose, a play or activate response; at most 100.
   3. Steps and moves share one label lookup (`answerIntent` in `situation.go`).
   4. Go tests `cards/b2/explore_test.go`: the three-item stack, a response, a refusal, a throw, errors.
   5. `website.Stack`: the moves with rules, the judge's table cut for the page.
   6. Event-kind-to-rule map `eventRules`; `TestEventRulesExist` reads the rules text.
   7. Wasm `fourSouls.stack(data)`; the smoke test calls it.
   8. Page `#/<lang>/stack/<data>`: `StackView.tsx`, `stackLink.ts`; a seed is added once.
   9. Add a response: the Goal step's editor, now `MoveEditor.tsx`.
   10. A move the engine can't make shows why and stays out of the link (ADR 039 item 6.8).
   11. No data: a button opens the site's stacked example (ADR 039 item 6.9).
   12. Vitest `stackLink.test.ts`, route and `stackOf` tests; e2e: three items, back, reload, response, refusal, phone.
   13. Screenshots `screen-site-stack`, `-response`, `-phone`.
   14. UC-51; wiki `Website-wasm`, `Situation-payload`, `Rules-engine`; ADR 039 items 4.7, 4.8, 6.8, 6.9.

### [ ] 26.11 Goal: step by step

1. Goal: the wizard's second ending opens 26.10's view.
2. Tasks:
   1. Goal step offers "resolve the stack step by step" when the stack has items.
   2. It opens `#/<lang>/stack/<data>`.
3. Done when:
   1. e2e: a wizard-built stack of two items resolves step by step.

### [ ] 26.12 Report

1. Goal: what the step built, and what is left for other sets.
2. Tasks:
   1. Size of `site.wasm.gz` with and without images.
   2. Fields of the payload the wizard can't set yet.
3. Done when:
   1. The report is in this file; stop for the owner's review.

### [x] 26.13 Players' cards: trinkets and HP from items

1. Goal: owner answers 6.1 and 6.3 on 26.7.
2. Tasks:
   1. The items picker offers `b2`'s Trinket Cards.
   2. The damage limit uses the player's HP with items in play.
   3. The engine gives that HP; the page never copies card effects.
   4. A wasm function or a field of an existing one; ADR 038 item appended.
3. Done when:
   1. A trinket item builds a payload the engine accepts.
   2. An HP item raises the damage limit; e2e checks it, the source named.
4. Result (2026-12-03)
   1. Engine setup takes any card in `items`; a trinket needs no change.
   2. Items picker: treasure types and `Trinket Card` (`trinketType`, R-ABIL-19).
   3. Wasm `hp(payload)`: each seat's max HP, by `Game.PlayerHP` with damage left out.
   4. Its Go test: Isaac (HP 2) with Breakfast and Dinner ("+1{HP}" each) has 4.
   5. ADR 038 item 3.7; wiki `Website-wasm`; the smoke test calls it.
   6. The page asks it when the payload changes; the call is synchronous, no debounce.
   7. On an engine error: printed HP, and the hint says why.
   8. A change that lowers a seat's HP lowers its damage to fit (`fitDamage`), as `setDead`.
      1. Only with the engine's HP; on an error the draft keeps the damage.
   9. e2e: Bloody Penny (trinket) and Breakfast; `fourSouls.check` accepts the payload.
   10. e2e: Breakfast raises Isaac's limit from 1 to 2; removed, the damage drops to 1.
   11. Screenshot `screen-site-build-cards-hp`; UC-50 items 14.5, 15.2, 15b, 15c.

### [x] 26.14 Step-by-step stack: ADR

1. Goal: the design 26.10 needs, written in the main conversation (CLAUDE.md 5.21.2).
2. Done when:
   1. ADR 039 is Accepted and its row is in `INDEX.md`.
3. Result (2026-12-03)
   1. ADR 039: the payload plus moves, replayed; `engine.Explore`; wasm `stack(data)`.
   2. Moves: `resolve`, `pass`, `throw`, `choose`, a `play` or `activate` response.
   3. Why: an event-kind-to-rule map in `internal/website`.
   4. ADR 026 item 2.7 points to it.
