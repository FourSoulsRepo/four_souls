# Step 29. Russian card texts

Goal: Base Game V2 cards carry their Russian text; the client shows it.

Ideas: LO-10, LO-04, LO-06; decision: ADR 021 item 13.

Order: 29.1 to 29.11; one batch of cards per sub-step.

## Owner request (2026-12-15)

1. Read the Russian text off the cards into the game.
2. Start with Base Game V2, characters first.
3. Go step by step: one card group per sub-step.

## Owner request (2026-12-22)

1. Read the text with the macOS text recognition (Vision).
2. Work on the current branch, `step-30-controls-tutorial`.
3. Run sub-steps in parallel where they can be, in one session.
   1. This replaces CLAUDE.md 5.21 item 1 for this step.

## What exists

1. Every card has `text.ru.name` (16.5); nothing else in Russian.
2. Russian images: `pkg/card_db/images/ru/b2/`, all 287 `b2` cards (18.20).
   1. 600 px WebP; the text reads well (checked on Isaac).
   2. The images are private; the text read from them goes to the public data.
3. The old site (`FourSoulsRepo/foursouls.ru`) has no card texts.
   1. Only `title_ru`, `quote_ru`, `back_title_ru`.
   2. So the images are the only source.
4. `scraper build` keeps every other language's text on a re-scrape.
   1. `keepTranslations` in `tools/scraper/build.go`.
5. The client gets English text only.
   1. `cardinfo.build` sends `en` effects and footnotes.
   2. `inLanguage` in `frontend/src/cards.ts` picks name and image only.
6. Stack and history show an ability's words in English (ADR 021 9.16).

## Rules for reading a card

1. Source: the card's image in `images/ru/b2/`, read by eye.
   1. Convert to PNG in the scratchpad to view it; never commit it.
   2. A draft comes from macOS Vision OCR (`VNRecognizeTextRequest`, `ru-RU`).
   3. The draft is checked against the image, line by line.
   4. OCR mixes case and reads the digit 3 as the letter "З".
2. Fields as in English: `effects`, `footnotes`, `notes`.
   1. One Russian line per English line, same order.
   2. A field the English data lacks stays out (e.g. "Стартовый предмет").
3. Icons: copy the English tokens: `{Tap Effect}`, `{HP}`, `{ATK}`, `{DC}`, `¢`.
   1. The same tokens per line as in English.
4. Letter case: sentence case, not the card's capitals.
   1. Names of cards and characters keep their capital.
5. Text as printed; a suspected typo goes to the sub-step's result for the **Owner**.
6. Edit `pkg/card_db/data/b2.json` by hand; keep its key order and indent.
7. A word that cannot be read: ask the **Owner**; never guess.
8. Keyword boxes: the card prints only the keyword, e.g. "-Вечный-".
   1. The footnote's `title` is that word; its `text` is the keyword's one Russian text (29.13).
9. A note the Russian card does not print stays out.
10. A `\n` stays where the English line has one, e.g. after a cost's colon.
11. `TestTranslatedText` in `pkg/card_db` checks every translated text.
    1. Same count of effects and footnotes; notes as English or none.
    2. Same `{…}` tokens, `¢`, dice faces and digits per line, in any order.
    3. Notes: no digit check (rule 16).
12. A keyword box with printed reminder text (curses): that text is the footnote's `text`.
    1. Without the parentheses.
13. Two keywords in one box ("-Брелок, Гаппи-"): two footnotes, in English order.
14. Bullets before "Выбери одно-" choices stay out; the line follows English.
15. Icons inside a line: the English characters (`↷`, `$`, `❶`–`❻`, `➀`–`➅`).
16. Notes quote a source; the Russian card may cite other numbers.
    1. E.g. Psalm 33:21 for 34:20 (Russian Bible numbering).
17. Text whose meaning differs from English: as printed; listed in the result.
18. An icon printed on the card but missing in English data: a card data bug.
    1. Fixed in English first (19.281, Book of Belial).
19. Batches are read in parallel; each agent writes its own scratchpad file.
    1. A script merges them into `b2.json`, one commit per sub-step.
    2. Each card's text is compared with its own OCR draft; all ≥ 0.93.

## Open questions

1. **Owner**: credit for texts: the five names of 16.5, or others?
2. **Owner**: printed typos: keep as printed, or fix?
3. **Owner**: "ё" where Russian needs it, or "е" as printed?
4. **Owner**: stack and history words in Russian too (29.11), or later?
5. **Owner**: keyword texts (Eternal, Trinket, Curse, Guppy): empty for now.
   1. Proposal: one fixed Russian text per keyword, from the Russian rules.
6. **Owner**: keep the OCR tool in `FourSoulsRepo/tools` (29.12)?
7. Until answered: typos and "е"/"ё" as printed; no credit change.
8. **Owner**: text that differs from English in meaning (lists in 29.3–29.9 results).
   1. Kept as printed; the engine follows the English card.

## Owner answers (2026-12-22)

1. Credit: the five names of 16.5, as before; no change.
2. Printed typos are fixed, not kept.
   1. Odd but correct wording stays as printed.
3. "е" everywhere; no "ё" in card text.
4. Stack and history words in Russian too: 29.11 is planned and done.
5. Keyword texts are translated: Eternal, Trinket, Guppy, Curse (29.13).
6. Keep the OCR tool in `FourSoulsRepo/tools` (29.12).
7. Text that differs from English stays as printed; the game keeps the English rules.
8. 19.282 gets fixed.

---

### [x] 29.1 Characters

1. Goal: the 11 `b2` characters have Russian text.
2. Tasks:
   1. Cards: Blue Baby, Cain, Eden, Eve, Isaac, Judas, Lazarus.
   2. Cards: Lilith, Maggy, Samson, The Forgotten.
   3. Read each by the rules above; write `text.ru`.
   4. Go test in `pkg/card_db`: a translation matches English.
      1. Same count of effects, footnotes and notes.
      2. Same `{…}` tokens and `¢` per line.
      3. Every language but English; every set.
   5. Owner checks the 11 texts against the images.
3. Done when:
   1. The test passes; `make test lint`.
   2. **Owner** approves the texts and the reading rules.
4. Result (2026-12-22)
   1. 11 characters in `text.ru`: effects and the printed notes.
   2. Vision OCR of all 340 `ru/b2` images: 34 s; drafts in the scratchpad.
   3. OCR read Eden's "3" as "З"; the digit check in the test catches it.
   4. Cain and Eden print no note, as in English.
   5. `TestTranslatedText`, `TestTextProblems` in `translation_test.go`.
   6. **Owner** still checks the texts.

### [x] 29.2 Russian card text in the client

1. Goal: a player with Russian selected sees the Russian text.
2. Tasks:
   1. `cardinfo.CardInfo` gets `texts`: effects and footnotes per language.
   2. `inLanguage` picks the text too; English when the card has none.
   3. The whole text falls back, never single lines.
   4. Every place that draws `effects` uses the picked card.
   5. Text cards without images, the zoom, the website card picker.
   6. Records keep English text; no record field changes.
   7. ADR 021 item 13: append the text rows; edit in place.
   8. Use case of card languages (UC-32): the text, in the same change.
   9. Wiki `Translate-cards.md`: the reading rules and the check.
3. Done when:
   1. A text-only build shows Isaac's Russian text with Russian selected.
   2. Vitest and e2e cover it; `make frontend e2e site`.
4. Result:
   1. `cardinfo.CardInfo.texts`: effects and footnotes per language.
      1. Only a language with effects or footnotes; English too.
      2. `effects` and `footnotes` stay English; lists never nil.
   2. `inLanguage` sets `effects` and `footnotes` from `texts`.
      1. Whole fallback to English; a record's card keeps its lines.
   3. The zoom shows a footnote with empty text as its title alone.
   4. Drawn text: `BlankFace` in `Card.tsx`, `CardZoom`, `CardPicker`.
      1. All read store or picker cards that went through `inLanguage`.
   5. Fake bridge: `texts` from `b2.json`; `?textcards` drops test images.
   6. Tests: `internal/cardinfo`, `cards.test.ts`, `cards.spec.ts`, `site.spec.ts`.
   7. Docs: ADR 021 13.14–13.16, UC-32 item 9 and 9a, wiki pages.

### [x] 29.3 Eternal items, soul treasures, bonus souls

1. Goal: 15 more `b2` cards have Russian text.
2. Tasks:
   1. Eternal Treasure (10), Soul Treasure (2), Bonus Soul (3).
3. Done when:
   1. The 29.1 test passes; **Owner** checks the texts.
4. Result (2026-12-22)
   1. 15 cards: 10 eternal items, 2 soul treasures, 3 bonus souls.
   2. Book of Belial: English data lacked ↷; fixed first (19.281).
   3. The Chest: the Russian card adds "и теряет все способности".
   4. Forever Alone, Incubus: printed bullets left out (rule 14).
   5. **Owner** still checks the texts.


### [x] 29.4 Active, paid and one-use treasures

1. Goal: 49 more `b2` cards have Russian text.
2. Tasks:
   1. Active Treasure (37), Paid Treasure (8), One-Use Treasure (4).
3. Done when:
   1. The 29.1 test passes; **Owner** checks the texts.
4. Result (2026-12-22)
   1. 49 cards: 37 active, 8 paid, 4 one-use treasures.
   2. Typos as printed: Placebo "спобность", Guppy's Head "благословление".
   3. Guppy's Paw: odd agreement "до 2 следующего урона, которые".
   4. Mini Mush, The Battery: Russian verse numbers.
   5. **Owner** still checks the texts.


### [x] 29.5 Passive treasures

1. Goal: 54 more `b2` cards have Russian text.
2. Tasks:
   1. Passive Treasure (54).
3. Done when:
   1. The 29.1 test passes; **Owner** checks the texts.
4. Result (2026-12-22)
   1. 54 cards: passive treasures.
   2. Meaning differs: Cheese Grater (no "any" deck), Monstro's Tooth ("не-вечный").
   3. The Blue Map: "Положи их обратно", no "may".
   4. Breakfast, Dry Baby, Sacred Heart: Russian verse numbers.
   5. The Polaroid: another verse, Второзаконие 21:19.
   6. **Owner** still checks the texts.


### [x] 29.6 Loot

1. Goal: 51 more `b2` cards have Russian text.
2. Tasks:
   1. Wildcard (22), Trinket (9), Pill/Rune (6).
   2. Coins (4 kinds), Nickel, Bomb, Battery, Dice Shard/Soul Heart.
   3. Butter Bean, Lost Soul.
3. Done when:
   1. The 29.1 test passes; **Owner** checks the texts.
4. Result (2026-12-22)
   1. 51 cards: wildcards, trinkets, pills, runes, coins, bombs, batteries.
   2. Guppy's Hairball: "-Брелок, Гаппи-" split into two footnotes (rule 13).
   3. Pills! (5-6), X Wheel of Fortune: "Сбрось 4¢" for "Lose 4¢".
   4. Soul Heart, Dagaz: odd agreement "следующую 1 урона".
   5. **Owner** still checks the texts.


### [x] 29.7 Monsters

1. Goal: 50 more `b2` cards have Russian text.
2. Tasks:
   1. Basic Monster (39), Cursed Monster (6), Holy/Charmed Monster (5).
3. Done when:
   1. The 29.1 test passes; **Owner** checks the texts.
4. Result (2026-12-22)
   1. 50 cards: basic, cursed and holy monsters.
   2. Cursed monsters print no curse icon in Russian; the token stays.
   3. Keeper Head: "урон" for "combat damage".
   4. Pooter: Russian verse number.
   5. **Owner** still checks the texts.


### [x] 29.8 Bosses

1. Goal: 35 more `b2` cards have Russian text.
2. Tasks:
   1. Boss (31), Epic Boss (4).
3. Done when:
   1. The 29.1 test passes; **Owner** checks the texts.
4. Result (2026-12-22)
   1. 35 cards: bosses and epic bosses.
   2. Typo as printed: Little Horn "еше".
   3. Mega Fatty, Scolex: "урон" for "combat damage".
   4. The Lamb: "ты можешь выбрать игрока" for "the active player may choose another player".
   5. **Owner** still checks the texts.


### [x] 29.9 Events and curses

1. Goal: the last 22 `b2` cards have Russian text.
2. Tasks:
   1. Good Event (12), Bad Event (5), Curse (5).
3. Done when:
   1. The 29.1 test passes; **Owner** checks the texts.
4. Result (2026-12-22)
   1. 22 cards: good and bad events, curses.
   2. Curses print their reminder text; it is the footnote text (rule 12).
   3. Curse of Greed: "сбрось 4¢" for "lose 4¢".
   4. Devil Deal: printed bullets left out (rule 14).
   5. **Owner** still checks the texts.


### [x] 29.10 Whole set check

1. Goal: every `b2` card has Russian text, checked in the app.
2. Tasks:
   1. Go test: every `b2` card has `text.ru` effects where English has them.
   2. `make screenshots LOCALE=ru` on a text-only build.
   3. Owner reads a sample in the app.
3. Done when:
   1. **Owner** approves step 29.
4. Result (2026-12-22)
   1. `TestRussianBaseGame`: all 287 `b2` cards have Russian effects and keyword boxes.
   2. `TEXT_CARDS=1` leaves out the private images in screenshots: every card shows as text.
   3. The first `LOCALE=ru` run failed 12 tests: they wrote card or ability text in English.
      1. New e2e helpers: `cardSentence`, `keywordOf`, `abilityWords`, `abilityWordsOf`.
      2. They take the text from card data, via the client's own `words.ts`.
      3. Fixed: actions, aim, cards, hover, info, stack, languages, start, table specs.
      4. `start.spec`: a literal "Eden" became `cardName('eden')`.
      5. `cards.spec`: the artist credit is found by its name; Russian adds a translator credit.
   4. Screenshots: `.cache/screenshots/ru/` (not in git).
   5. Gates: lint, test, frontend, e2e (778 passed), `LOCALE=ru TEXT_CARDS=1` screenshots (389 passed).
   6. `LOCALE=qps` screenshots: 4 failed; none from step 29.
      1. God Head dice look, Red Candle die, "Costs 10 cents": fail before 29.2 too.
      2. Menu scroll: hangs only with the real images in `qps`; passes with `TEXT_CARDS=1`.
      3. **Owner**: log them as bugs?
   7. **Owner** approves step 29 (2026-12-22).

### [x] 29.11 Stack and history words

1. Goal: decide whether ability words show in Russian (open question 4).
2. Tasks:
   1. Research where the stack's `{text}` comes from (ADR 021 9.16).
   2. Write the answer and a plan here; no code before the **Owner** agrees.
3. Done when:
   1. **Owner** picks: plan it here, or move it to an idea.
4. Findings (2026-12-22)
   1. The words are `Ability.Text` and `Mode.Text` in the card scripts.
   2. They reach the client as English strings, five ways:
      1. `event.words` `{text}`: an activated item's label; history.
      2. `ask.ability` and `ask.words` `{text}`: choice options.
      3. `StackItem.text` (`usedText`): roll start, one result line, a mode.
      4. `ModeView.text`: the mode dialog.
      5. `CardView.abilities`: the ability dialog.
   3. Engine words are hand-written, not card_db's lines.
      1. Icons as words: "↷: ", "1 HP", "rolls a 2" for ❷.
      2. Case, commas and dropped words differ.
      3. One ability may span lines (Pills) or be part of one (Host Hat).
   4. Compared without icons, punctuation and case: 247 of 256 b2 abilities match.
      1. 5 more are rewordings: likeness ≥ 0.85.
      2. 3 are a later sentence of a line.
   5. Ability words appear in records; records play forever.
      1. So no engine, protocol or record change.
5. Design
   1. The client finds the words in the card's `texts.en`.
   2. It shows the same place of the chosen language's text.
   3. A place: a run of lines, or of one line's pieces.
   4. Pieces: split at line breaks, sentences, a lead-in dash ("Roll-").
   5. Pieces count only where both languages split alike.
   6. A known card is the only card looked in.
   7. Without a card: the same words on any card, if all word them alike.
   8. Written as the engine writes: "↷: ", "HP", digits for die faces.
   9. No place: English, never a guess from another card.
6. Result
   1. `frontend/src/words.ts`: `wordsIn`, `setWordCards`, `abilityWordsIn`.
   2. `say` translates `{text}` of `event.words`, `ask.words`, `ask.ability`.
   3. `abilityWords` in `i18n.ts`: every other place.
   4. Places covered:
      1. History: `stack_resolved` and `cancelled` labels (`history.ts`).
      2. Stack zoom caption (`StackPanel.tsx`, `itemZoom`).
      3. Ability dialog (`ActionMenu.tsx`), card action lines (`actions.ts`).
      4. Mode dialog (`modeLines`, `ChoiceDialog.tsx`).
      5. Trigger order options (`triggerLabel`, `actions.ts`).
      6. Website: stack view, stack and move editors' ability lists.
   5. Checked, no ability words: stack row lines, throw banner, dice labels.
   6. b2 coverage: 377 of 387 shown words find their Russian place.
   7. Still English, no place on the card:
      1. Book of Belial's modes "Add 1 to a roll.", "Subtract 1 from a roll.".
      2. Devil Deal's lingering "When you take that damage, …".
      3. X. Wheel of Fortune: English data prints "3. Loot 3.", so pieces differ.
   8. "N: Nothing happens." is a new client line, `event.nothing_happens`.
   9. Tests: `words.test.ts` (b2.json texts); `languages.spec.ts` (Russian history).
   10. Docs: ADR 021 9.16 and 9.19; UC-32 item 10; wiki `Client.md`.
   11. **Owner**: Russian words keep "HP", "ATK", "DC" as the engine writes them.
   12. **Owner**: X. Wheel of Fortune's English "3." and "4." look like a data typo.
   13. Owner (2026-12-22): "HP", "ATK", "DC" stay as they are.
   14. Owner: X. Wheel of Fortune fixed as printed (19.292); its roll lines now show in Russian.
   15. Owner: words no card prints are translated.
       1. Lines `words.book_of_belial.add`, `.subtract`, `words.devil_deal.search`.
       2. Their English is the engine's words exactly; ADR 021 9.19.10.
       3. Russian in the cards' wording: The Bone "Прибавь 1 к броску", Devil Deal's search.
   16. Owner: history lines keep the language they were shown in.

### [x] 29.12 OCR tool in the tools repo

1. Goal: the Vision OCR draft can be made again by anyone with a Mac.
2. Tasks:
   1. `scraper ocr` or a small Swift tool in `FourSoulsRepo/tools`.
   2. Output: one text file per image, lines with their place and confidence.
   3. Only after the **Owner** answers open question 6.
3. Done when:
   1. It writes the same drafts as the session's script.
4. Result (2026-12-22)
   1. `scraper card-ocr -out <dir> <image|dir>...` in `FourSoulsRepo/tools`.
   2. `-lang`: Vision languages; default `ru-RU,en-US`.
   3. One `<image>.txt` per image: `top left confidence<TAB>text`.
   4. All 340 `ru/b2` drafts equal the session's script, byte for byte.
   5. macOS only; it shares the Swift helper build with `discord-ocr`.

### [x] 29.13 Typos, "е" and keyword texts

1. Goal: the owner's answers 2, 3 and 5 hold in the card data.
2. Tasks:
   1. Fix the printed typos listed in 29.4 and 29.8.
   2. Replace "ё" by "е" in Russian card text and names, every set.
   3. Translate the keyword boxes' texts; one Russian text per keyword.
   4. A test: no "ё" in Russian card data; a keyword's text the same on every card.
3. Done when:
   1. `TestTranslatedText` and the new checks pass.
4. Result (2026-12-22)
   1. Typos fixed: Placebo "способность", Little Horn "еще", Guppy's Head "благословение".
   2. Odd agreement stays (Guppy's Paw, Soul Heart, Dagaz): **Owner**, fix too?
   3. "ё" to "е": 12 `b2` and 4 `fsp2` cards, names too ("Темный", "Черная руна").
   4. Keyword texts, in the cards' own words:
      1. -Вечный-: "Это не может быть уничтожено или положено в сброс."
      2. -Брелок-: "Когда эта добыча разрешается, она становится предметом под твоим контролем."
      3. -Гаппи-: "Первый игрок, контролирующий 2 или более предметов Гаппи, получает Душу Гаппи."
      4. -Проклятие-: as printed on the curses (29.9).
   5. `TestTranslatedWords`: no "ё"; one text per keyword per language.
   6. `TestTranslatedText`: a footnote's text may no longer be empty.
   7. Owner (2026-12-22): the odd agreement stays as printed (item 2).

### [x] 29.14 Challenge cards in Russian

1. Owner request (2026-12-23)
   1. Russian challenge card images into the images repo.
   2. Their text into the game; compare the terms with the interface.
   3. Work on the current branch, `fix-19-301-krampus-magician`.
2. Tasks:
   1. Source: the owner's Russian TTS images, 16 JPG files.
   2. Same format as English: short side 600 px, WebP quality 85.
   3. Images go to `ru/challenge/`, the same names as `en/challenge/`.
   4. Read every card by the rules above; write `text.ru` and the backs'.
   5. Compare the cards' terms with `ru.json`; the **Owner** picks.
3. Done when:
   1. Every `en/challenge/` file has a `ru/challenge/` twin.
   2. Every challenge card and back has Russian name and effects.
4. Result (2026-12-23)
   1. 16 images in `ru/challenge/`, 839 × 600, like English.
   2. 14 cards and 2 backs in `text.ru`; credit the five names of 16.5.
   3. `TestRussianChallenges`: every challenge face has its Russian text.
   4. Texts match their OCR drafts; lower scores are OCR misses only.
   5. Fixed on the print: missing commas.
      1. Before "когда", "чем", after "умирает", "проголосовавший".
      2. "сокровища, или души" without the comma.
   6. Kept as printed, meaning differs from English:
      1. Haunt and Trick: trick counters are "жетоны страха" (owner).
      2. Pilfering Krampus Normal: "активный игрок должен атаковать" for "players must".
      3. Pilfering Krampus comp: "подарка с ¢" without "their".
      4. Haunt comp: "выбирает игрока, сбрось жетон" in one sentence.
   7. Names as printed: "Озорное привидение", unlike b2 "Преследователь".
   8. Interface terms changed to the cards' (owner):
      1. "приспешник" becomes "миньон" (4 lines).
      2. Ultra Hard: "Очень сложная" becomes "Ультрасложная".
   9. Same on cards and interface: подарок, жетон, жетон страха, финальный босс.
   10. Interface keeps "жетон гадости" for trick counters.
