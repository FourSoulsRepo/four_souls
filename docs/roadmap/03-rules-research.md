# Step 3. Rules research

Goal: every rules source downloaded by scripts.
Our own Base Game rules text written with stable IDs.

Ideas: R-01 – R-07.

---

### [x] 3.1 Where research data lives

1. Goal: decide storage before downloading.
2. Tasks:
   1. Raw downloads are copyrighted texts.
   2. Download code lives in `FourSoulsRepo/tools` (no download code here).
   3. Downloads go to its git-ignored `.cache/research/<source>/`.
   4. Digests (Reddit, X, Discord) live there too.
   5. Our own rules text is committed in the engine module.
   6. Notes on the sources: `pkg/rules_engine/docs/sources.md`.
3. Done when:
   1. Folders exist and are documented.

### [x] 3.2 Official rules

1. Goal: foursouls.com rules and FAQ, downloaded.
2. Tasks:
   1. Reuse the browser tool (2.1) for Cloudflare.
   2. Save rules pages and FAQ as clean Markdown.
   3. Record the download date and URL per page.
3. Done when:
   1. Rules and FAQ convert without lost sections.
4. Result:
   1. Tools: `scraper rules -site official` (HTML to Markdown).
   2. Overview, Quickstart (3,000 words), Extended Rulebook (18,500 words).
   3. The FAQ page is only a question form; FAQs live in the rulebook.
   4. Summary in `pkg/rules_engine/docs/sources.md`.

### [x] 3.3 Russian translation

1. Goal: foursouls.ru rules, downloaded.
2. Tasks:
   1. Same pipeline as 3.2.
   2. Note sections that differ from the English rules.
3. Done when:
   1. A diff list of differences exists.
4. Result:
   1. Tools: `scraper rules -site ru`.
   2. Differences: `pkg/rules_engine/docs/sources.md`, section S-RU.
   3. Russian adds card rulings in its FAQ; English points to the site.
   4. One rule differs (co-op timer on death); goes to 3.8.

### [x] 3.4 Reddit rulings

1. Goal: rules questions from r/FourSouls.
2. Tasks:
   1. Use Reddit's public JSON endpoints, rate-limited.
   2. Collect posts with the rules-question flair.
   3. Keep question, top answers, author, date, link.
   4. Mark answers by Yuggy (Rules Tzar) as high trust.
3. Done when:
   1. A digest file lists questions with links.
4. Result:
   1. Public JSON is blocked; tools use a logged-in Chrome session.
   2. Flair is "Gameplay Question"; search returns the newest 249.
   3. Covers 2025-09 to 2026-10; top 3 answers each; 0 answers by Yuggy.
   4. Later: search Yuggy's older comments for high-trust rulings.

### [x] 3.5 Twitter / X rulings

1. Goal: rulings by Ed, Yuggy, Kizzycocoa.
2. Tasks:
   1. X blocks plain scraping; use the browser tool, logged in.
   2. Start from known tweet links (R-07).
   3. Search each account for ruling threads.
   4. Keep text, date, link.
3. Done when:
   1. All R-07 tweets are saved with text.
4. Result:
   1. All 9 R-07 tweets saved with their threads; the ruling is marked.
   2. Ed's answers match the re-check in open-questions.md.
   3. Later: the jonzo11 thread holds ~15 more answers by Ed.
   4. Later: search Ed's and Yuggy's accounts for more ruling threads.
5. Yuggy (Rules Tzar), added on the owner's request:
   1. Reddit: 961 r/FourSouls comments with context (2019-03 to 2026-09).
   2. X @YuggyHD: 841 tweets with 659 context tweets (2023-03 to 2026-08).

### [x] 3.6 Discord rulings

1. Goal: knowledge from "Турнирный сервер".
2. Tasks:
   1. Discord's terms forbid automating a user account.
   2. The owner chose to accept that risk for one channel.
   3. Tools read it read-only in the logged-in web app (`scraper discord`).
3. Done when:
   1. The channel is in a digest.
4. Result:
   1. Channel 799658243172335626 of "Турнирный сервер".
   2. 100,050 messages, 2023-01-28 to 2026-10-09 (stopped at the cap).
   3. Russian rules Q&A between players; medium trust.
   4. Later: older history before 2023 if a case needs it.

### [x] 3.7 Our rules text

1. Goal: our Base Game rules inside the engine (R-04).
2. Tasks:
   1. Folder: `pkg/rules_engine/docs/rules/`.
   2. One file per topic: setup, turn, stack, combat, death, shop, win.
   3. Each rule has a stable ID, e.g. `R-COMBAT-03`.
   4. Each rule lists its sources.
   5. Written in our own words.
3. Done when:
   1. Every Base Game mechanic has a rule.
   2. IDs are unique; a test checks this.
4. Result:
   1. 237 rules in 14 topics (SETUP, CARD, ZONE, ABIL, MECH, TURN, PRIO).
   2. Also STACK, DICE, ATK, SHOP, DEATH, WIN, BARTER.
   3. Written from the official Extended Rulebook, checked against S-RU.
   4. `rules_doc_test.go`: ids well formed, unique, gap-free, refs resolve.
   5. Found: no mulligan rule (R-06); bartering of ¢ needs game support.
   6. Found: official variants Mini-draft (2 players) and Eden Only.

### [x] 3.8 Open questions

1. Goal: list what the sources do not settle (R-03).
2. Tasks:
   1. One file of open cases: question, sources, options.
   2. Include mulligan (R-06) and first player (GS-06).
   3. Include each old ruling from R-07 to re-check.
   4. Include team play rules for 2 vs 2 (GS-05).
3. Done when:
   1. **Owner** has resolved or parked each case.
   2. Resolved cases wait for the payload format (4.11).
4. Result:
   1. `pkg/rules_engine/docs/rules/open-questions.md`.
   2. The owner parked all open decisions for later (2026-10-09).
   3. They return when the engine or server needs an answer.

### [x] 3.9 Discord rules corrections

1. Goal: the channel "#правки-дополнения" of "Турнирный сервер" in a digest.
2. Tasks:
   1. Channel 839098621928407040, same server as 3.6.
   2. Each message: a short Russian summary and screenshots of a ruling.
   3. Most of the ruling is only in the screenshots.
   4. `scraper discord -images` downloads each message's attachments.
   5. Attachment links are signed and expire; download in the same run.
   6. OCR turns each screenshot into text in the digest.
   7. Same terms risk as 3.6; the owner accepts it for this channel too.
   8. Add the source to `pkg/rules_engine/docs/sources.md` with its trust.
3. Done when:
   1. Every message is in the digest with its summary and image text.
   2. OCR errors in card names are checked by hand on a sample.
4. Result:
   1. Tools: `scraper discord -images`, then `scraper discord-ocr` (macOS Vision).
   2. 258 messages, 2021-05-06 to 2026-12-15; 190 screenshots, all read.
   3. Yuggy answers in 140 screenshots; source S-DCR, trust high.
   4. Next: 3.10 compares it with our rules; 3.11 makes tests.

### [x] 3.10 Compare S-DCR with our rules

1. Goal: every S-DCR ruling checked against our rules and the engine.
2. Tasks:
   1. Read the digest in date order: the summary and its screenshots.
   2. One row per ruling in `open-questions.md`, section S-DCR.
   3. Row: cards, ruling in our own words, status.
   4. Status "Holds": our rules or the engine agree; name the rule or test.
   5. Status "Differs": they disagree; a new Q-NN for the **Owner**.
   6. Status "Open": nothing in our rules covers it; a new Q-NN.
   7. Status "Not in the game": a set or mode the game lacks.
   8. A later ruling that replaces an earlier one: the old row says so.
   9. No code or test changes in this sub-step.
3. Done when:
   1. Every message of the digest has a row or is noted as not a ruling.
   2. Every "Differs" and "Open" row has a Q-NN.
4. Result:
   1. 178 rows in `open-questions.md`, section S-DCR.
   2. 107 hold, 23 are cards the game lacks, 6 superseded, 6 not rulings.
   3. 30 differ or are open: 22 cases, Q-58 to Q-79, for the **Owner**.
   4. 6 not settled by reading the code: tests in 3.11 decide.
   5. Found a bug: Placebo copying Pandora's Box takes a box from the discard (Q-61).
   6. Rule texts to update if the owner follows Yuggy: R-ATK-03, R-CARD-15, R-CARD-40.
   7. Row 54 supports option (b) of the open Q-57.

### [ ] 3.11 Tests from S-DCR rulings

1. Goal: the settled S-DCR rulings become tests.
2. When: after the **Owner** has decided every Q-NN of 3.10.
3. Tasks:
   1. A situation test per ruling that has none (ADR 034).
   2. The expected value comes from the ruling; name the S-DCR row.
   3. A test that fails is an engine bug: fix it game-wide (5.24).
   4. The row's status names the test.
   5. The owner follows Yuggy on Q-58 to Q-79 (2026-12-15).
   6. Rule texts change with the code: R-ATK-03 (Q-76), R-CARD-15 (Q-78), R-CARD-40 (Q-79).
   7. Q-61's bug is 19.256; fix it under the step 19 rules.
   8. Holds-row tests in five batches, one subagent each, in order (owner, 2026-12-15).
      1. Batch 1: rows 1–33.
      2. Batch 2: rows 35–57.
      3. Batch 3: rows 58–92.
      4. Batch 4: rows 93–133.
      5. Batch 5: rows 138–173.
      6. Each batch is one commit; its rows name their tests.
   9. Rules for a batch row.
      1. Rows with "Holds", "Likely holds" or "Not checked" status.
      2. An existing test that checks the ruling counts; name it in the row.
      3. Otherwise a new situation file, `source` `S-DCR #<row>`.
      4. A cross-set case goes into `cards/testdata/situations/interactions/`.
      5. A rule with no card goes into the rule topic tests (`pkg/rules_engine/testdata/situations/`).
      6. Rows "As row N" name the same test as row N.
      7. Skip a row whose cards are not in the game; its status already says so.
      8. A row with nothing to play out (a word's meaning): "Holds; no test: <reason>".
      9. A test that fails: log a bug in `19-bugs.md` first (step 19 rules).
      10. A small, clear fix: fix it game-wide (5.24) in that batch.
      11. A large or unclear one: stop the batch and report to the main session.
      12. The status becomes `Holds; test <card>/<case>`; a fix makes it **Fixed**.
4. Done when:
   1. Every "Holds" and decided row has a test.
5. Progress (2026-12-15)
   1. Fixed with tests: Q-58, Q-59, Q-60, Q-62, Q-63, Q-64, Q-65, Q-68.
   2. Also Q-69, Q-70, Q-71, Q-72, Q-73, Q-74, Q-77, Q-79.
   3. Source form `S-DCR #<N>` added (ADR 034 item 9.10).
   4. Left: Q-66, Q-67, Q-75, Q-76, Q-78; each changes how the engine works.
      1. Q-75: triggers choose targets as they go on the stack; a new prompt.
      2. Q-66: Glitch as a replacement before start-of-turn triggers.
      3. Q-67: values read on the stack, for every such ability.
      4. Q-76: Monster Manual first among forced attacks; R-ATK-03 changes.
      5. Q-78: events leave their slot as their abilities go on the stack; R-CARD-15 changes.
   5. Left: tests for the "Holds" rows that have none.
   6. Q-61 is bug 19.256.
   7. Then fixed with tests too: Q-66, Q-67, Q-75, Q-76, Q-78 (owner, 2026-12-15).
   8. Every decided case is fixed; Q-61 waits as 19.256.
   9. Q-75 added `Ability.ChooseOnStack`; only Finger! uses it so far.
      1. Other triggers still ask on resolution; R-ABIL-05 says on the stack.
   10. Still left: tests for the "Holds" rows that have none.
   11. Holds-row tests: five batches, planned in task 8 (owner, 2026-12-15).
   12. Batch 1 (rows 1–33) done: 21 rows.
      1. 18 new test files; 11 existing tests named.
      2. No row left without a test; row 33 is tested in part.
      3. Bugs: 19.258 and 19.259 fixed; 19.260 (Boss Rush! order) logged, not fixed.
   13. Batch 2 (rows 35–57) done: 18 rows.
      1. 12 new test files, 2 new Go tests; 4 existing tests named.
      2. Bugs fixed: 19.261, 19.262, 19.263, 19.264.
      3. Row 55: bug 19.265 ("as" uses the stack) logged, not fixed; no test.
      4. Row 50: Joker fixed; triggers wait for 3.12.
   14. Batch 3 (rows 58–92) done: 24 rows.
      1. 13 new test files, 6 new Go tests; rows 62 and 68 name existing tests.
      2. Bugs fixed: 19.266 (a gained -Guppy-), 19.267 (Punching Bag destroyed).
      3. Rows 86 and 91: no test, a word's meaning and public information.
      4. Row 74 differs from the owner's answer in 18.15; no test; waits for the owner.
   15. Batch 4 (rows 93–133) done: 24 rows.
      1. 17 new test files, 2 new Go tests; 9 rows name existing tests.
      2. Bug fixed: 19.268 (a room step window with no trigger).
      3. Rows 124 and 130: no test; the cards are not in the game.
      4. Row 93: Lemegeton's target on the stack waits for 3.12.
   16. Batch 5 (rows 138–173) done: 19 rows.
      1. 14 new test files, 3 new Go tests; 4 rows name existing tests.
      2. Bugs fixed: 19.271 (purchase after death), 19.272 (death steps cancelled).
      3. Also 19.273 (attack cancel targets you), 19.274 (Punching Bag as a room).
      4. Row 151: no Team Up card in the game; Sisters Vis tests the rule.
   17. Left for 3.11 after batch 5 (2026-12-16)
      1. Row 33: Boss Rush! order waits for bug 19.260.
      2. Row 55: "as" abilities wait for bug 19.265.
      3. Row 74: counter kinds wait for bug 19.270.
      4. Rows 50, 93: trigger targets on the stack wait for 3.12.
      5. Rows 6, 26, 34, 52, 65, 67 still say "fix in 3.11".
      6. Their tests exist (items 1–7); the rows don't name them yet.

### [ ] 3.12 Trigger targets chosen on the stack

1. Goal: every triggered ability picks its targets as it goes on the stack (R-ABIL-05).
2. When: after the **Owner** accepts ADR 042 and answers its open questions.
3. Tasks:
   1. Engine: `Ability.OnStack` questions, as ADR 042 decides.
   2. Move the shared helpers first, then single cards (5.24).
   3. Bots answer push questions (`internal/bot`).
   4. Situation and e2e tests follow the new order.
   5. A situation test per moved helper: another player responds to the target.
4. Group A (66, audit 2026-12-15): clear targets; move them.
   1. Haunts: Baby, Daddy, Mama, Fetal Haunt; Cursed Soul (give this away).
   2. Fetal Haunt end of turn: the player on push, the card on resolution.
   3. Damage to a player: Brimstone, Host Hat, Tape Worm, Mulliboom, Charmed Bony.
   4. Also Isaac (monster), Red Ghost, Golden Troll Bomb!.
   5. Damage to a monster or player: Daddy Long Legs (fsp2), Red Candle, Blood Puppy.
   6. Also The Wiz, Pestilence (divided), TNT Barrel.
   7. Items: Charged Baby, The Habit, The Left Hand, Holy Mom's Eye, 9 Volt, The Lost.
   8. Also Hourglass, Game Breaking Bug, Eden's Blessing (room), Golden Trinket.
   9. Also Lemegeton (lingering), Playdough Cookie, Dressing Table!, Mom's Dead Hand.
   10. Souls and kills: Curse of Loss, Death, Satan, Rag Mega, Soulbond, Conjoined Twin.
   11. Players: Greedling, Mom's Eye, Greed!, Mom's Heart, Book of Virtues, Charmed Keeper.
   12. Also `afterRewardsAnotherPlayer` (7 cards), Double Treasure!, Lust For Blood!, Betrayal!.
   13. Also Sisters Vis, Soul of Envy, Soul of Sloth (2), You Don't Scare Me.
   14. Mixed: Dank Globin, Pride, Wizoob, The Lamb (player on push, the rest later).
   15. Monsters and rooms: Spider Mod, Broken Remote, Lodestone.
   16. Shop items: Undefined, Restock.
   17. Modes ("choose one-"): Devil Deal!, Gimpy.
5. Group C (20): the owner's answers in ADR 042 decide.
6. Group B (62) stays: "you may", looks and orders, hand cards, random picks.
7. Done when:
   1. No group A or decided group C trigger asks its target on resolution.
