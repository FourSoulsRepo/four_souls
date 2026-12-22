# Step 31. Compare with the TS-Four-Souls engine

Goal: learn what another engine's rules and tests know that ours do not.

Ideas: TS-14; related: TS-04, TS-13.

Order: 31.1 first; 31.2 to 31.6 in any order; 31.7 last.

## Owner request (2026-12-22)

1. Source: `github.com/TS-Four-Souls/game`, folder `src/`.
   1. It is the engine behind fouronlinesouls.net.
2. Compare the rules with ours.
3. Compare the tests: find cases they check and we do not.
4. Sub-steps may run in parallel agents in this one session only.
   1. Later sessions go back to one agent at a time (CLAUDE.md 5.21).

## What exists

1. Their repo at commit `035b5608` (2026-11-12).
   1. TypeScript on Bun; license AGPL-3.0.
   2. `src/models/`: engine, effects, card handlers, about 25k lines.
   3. `src/tests/`: 64 files, about 1,360 tests, about 34k lines.
   4. Test folders: `mechanics`, `loadGame`, `treasures`, `monsters`.
   5. Set folders: `GoldBox2`, `FourSoulsPlus2`, `Requiem`.
   6. `rules.md` is a list of their two known bugs.
2. Our rules: `pkg/rules_engine/docs/rules/`, IDs `R-<TOPIC>-<NN>`.
   1. Open rule questions: `open-questions.md` there.
   2. Sources and trust order: `pkg/rules_engine/docs/sources.md`.
3. Our tests: Go card tests and situation files (ADR 034).
   1. Per set: `pkg/rules_engine/cards/<set>/`.
   2. Rule topics: `pkg/rules_engine/testdata/situations/`.

## Rules for this step

1. Read only: their code is AGPL-3.0, ours is MIT.
   1. Never copy their code, test code or text into this repo.
   2. A finding states the behavior in our own words.
   3. Never run their code or install their packages.
2. Their clone: `.cache/ts-four-souls/` at commit `035b5608`.
3. Their behavior is a hint, never a source (CLAUDE.md 5.25).
   1. A finding cites card text, an R-xxx rule or a ruling.
   2. No source: the finding is an owner question.
4. Each of 31.2 to 31.6 writes one report.
   1. File: `.cache/ts-compare/31.N-<area>.md`.
   2. No engine, client or test changes in those sub-steps.
5. Report item format:
   1. Kind: rule difference, missing test, or our bug.
   2. Their file and test name; our file, test or R-xxx.
   3. What each engine does, in one or two lines.
   4. Source, or "Owner question".
6. A suspected bug of ours is checked against our code before it is reported.
7. 31.7 moves the results into the docs.
   1. Our bugs: items in `19-bugs.md` (CLAUDE.md 5.17).
   2. Rule questions: `open-questions.md`.
   3. Missing tests: a list in this file, for the owner to pick.
8. Stop after 31.7 for owner review; port no tests before that.

## Sub-steps

### [x] 31.1 Map

1. Goal: a map from their tests and code to our sets and rule topics.
2. Tasks:
   1. Clone their repo at the pinned commit.
   2. Map each of their test files to our set or R-topic.
   3. Map their engine files to our rule topics.
   4. Note their set names that we do not have.
3. Done when:
   1. `.cache/ts-compare/31.1-map.md` lists every test file.

### [x] 31.2 Core rules

1. Goal: differences in the core rules.
2. Tasks:
   1. Turn, loot, shop, attack, death, stack and priority, setup, win.
   2. Their `game.ts`, `actionHandler.ts`, `stackElement.ts`, `encounters.ts`.
   3. Compare with every R-xxx topic file.
3. Done when:
   1. Every R-topic is covered in `31.2-rules.md`.

### [x] 31.3 Mechanics tests

1. Goal: cases from their generic tests that we do not test.
2. Tasks:
   1. Their `mechanics/`, `loadGame/` and top-level test files.
   2. Copies, ordering, payment, death, targets, rollback, records.
3. Done when:
   1. Every test file has a line in `31.3-mechanics.md`.

### [x] 31.4 Base set card tests

1. Goal: base-game card cases that we do not test.
2. Tasks:
   1. Their `treasures/` and `monsters/` against our `b2` tests.
   2. Card by card; name the card both ways.
3. Done when:
   1. Every test file has a line in `31.4-base.md`.

### [x] 31.5 Expansion card tests

1. Goal: expansion card cases that we do not test.
2. Tasks:
   1. `GoldBox2` against `g2`; `FourSoulsPlus2` against `fsp2`.
   2. `Requiem` against `r`.
3. Done when:
   1. Every test file has a line in `31.5-sets.md`.

### [x] 31.6 Their known bugs

1. Goal: check our engine for the bugs they found in theirs.
2. Tasks:
   1. Their `rules.md`, `knownBugs.test.ts` and slot regression tests.
   2. Check each against our code and tests.
3. Done when:
   1. Every item has a verdict in `31.6-bugs.md`.

### [x] 31.7 Triage

1. Goal: the results in the docs, ready for the owner.
2. Tasks:
   1. Merge the reports; drop duplicates.
   2. File bugs, rule questions and the missing-test list (rule 7).
3. Done when:
   1. The owner has the list of tests to port and the questions.

## Findings (31.7)

Full merged list: `.cache/ts-compare/31.7-triage.md` (not in git).
Probes: `.cache/ts-compare/probe*/` (not in git).

### Bugs filed

1. 19.283 Mega Satan! revealed at setup takes a normal slot.
2. 19.284 A timed copy over a lasting copy ends as the printed card.
3. 19.285 Magic Marker clamps a number instead of refusing.
4. 19.286 Dry Baby and a prevent shield: no order choice.
5. 19.287 Mom's Eye Shadow moves an owed attack.
6. 19.288 An extra loot play or attack gained before the action step is lost.
7. 19.289 Knight's damage on a 1 is not combat damage.
8. 19.290 Boss Rush! never reshuffles the monster discard.
9. 19.291 Crystal Ball and Red Candle count a roll already on the stack.
10. Already logged: 19.271 (a purchase goes on after its buyer dies).

### Questions filed

1. Q-80 to Q-99 in `open-questions.md`.
2. Q-80: Holy Mantle in response to a death (31.5 test vs 31.6 bug).
3. Q-21 got a note: their engine makes only the first purchase free.
4. Already open, seen again: Q-06 (mini-draft), Q-13, Q-15, Q-27, Q-28.
5. Researched from our sources (2026-12-22; owner: "research … or keep them for the future").
   1. Answered: Q-80, Q-82, Q-85, Q-87, Q-88, Q-92, Q-98.
   2. New bugs: 19.297 (Q-80), 19.298 (Q-82), 19.299 (Q-88), 19.300 (Q-98).
   3. Parked: Q-81, Q-83 (repeated number), Q-84, Q-86, Q-89 to Q-91, Q-93 to Q-97, Q-99.

### Missing tests

Each line: case; source. Pick by number.
A bug's own regression tests come with its fix; they are not listed.

#### Rule topics

1. Player and monster lethal at once: the monster dies first; R-ATK-17.
2. A dead active player still refills slots and resolves events; R-SHOP-09.
3. The active player orders the game's own triggers; others can't answer; R-ABIL-15.
4. A destroyed trinket goes to the loot discard; R-ZONE-06.
5. Broken Ankh saves once; a later death that turn kills; R-DEATH-02.
6. A cancelled curse or event goes to the monster discard; R-CARD-15.
7. O. The Fool with an event on the stack discards it; card text, R-CARD-15.
8. Broken Ankh ends the turn during Dark Chest: the event is discarded; R-CARD-15.
9. A cancelled loot goes to the loot discard (Butter Bean on A Dime!!); R-CARD-07.
10. A cancelled roll of a loot leaves the loot in discard; R-CARD-07.
11. An Indomitable card on the cover path (deck attack, Red Key); R-ABIL-23.
12. A covered room loses its static; uncovered it has it again; R-ZONE-10, R-ZONE-11.
13. A bought item leaves the shop before it enters play; R-SHOP-04, R-SHOP-06.
14. Gus: pending helper rolls drop at the attack's end; a stale join next turn; R-ATK-15.
15. Steals and swaps of a trinket (Decoy, Clay copy, Pay To Play); R-MECH-38.
16. A stolen Bum-Bo keeps its counters; R-MECH-38.
17. An eternal item stolen by a card without "non-eternal"; R-ABIL-18.
18. Clay as Jawbone: the steal is no gain; R-MECH-35.
19. Prevented damage: no Swallowed Penny ¢, no Keeper Head loss; R-MECH-46.
20. DC lowered in response to an attack roll (Sumptorium vs Death); R-ATK-11.
21. A character ↷ is no item activation (Shiny Rock, Static Shock); R-CARD-25.
22. A loot's x is read at resolution after a response (Jera, Two of Diamonds, Ace of Diamonds); R-ABIL-17.
23. "Another item" never offers itself (Glass Cannon, The Battery, Abyss); card text.
24. "Attack roll of N on this": not for another monster or a non-attack roll (Chub); card text.

#### Copies

25. Diplopia used twice before either resolves: the later wins; R-MECH-08.
26. Birthright copies Glitch; both gain shop abilities; R-MECH-08.
27. Clay copying Punching Bag can be attacked; R-MECH-08.
28. Diplopia used on another player's turn ends with that turn; card text.
29. Magic Marker's change ends at end of turn; card text.
30. Glitch copying Red Candle in response to a roll; card texts.
31. Glitch copying a "Destroy this" item does nothing; R-ABIL-38.
32. ? Card copying Chaos Card destroys nothing; card texts, FAQ row 3.

#### Base set (`b2`)

33. Dople, Evil Twin, Rage Creep, Gluttony with 3 players: the right side; card text, R-TURN-01.
34. Cursed Mom's Hand: a non-active player's 6 does not end the turn; card text.
35. Cursed Horf, Cursed Psy Horf, Cursed Fatty, holy monsters on a non-active player; card text.
36. Gurdy Jr.: a non-attacking player's activation does nothing; card text.
37. Lucky Foot refused on an attack roll; card text.
38. Blank Card does not copy a trinket; card text.
39. "Each time a player rolls N" treasures: an attack roll of N counts, other values not; R-DICE-06.
40. Spider Mod does not offer the monster being attacked; card text.
41. Chub's heal stops at max HP; R-MECH-40.
42. The Haunt: +1 DC per second damage adds up, capped at 6; card text, R-ATK-18.
43. Mom!, Horf use the modified ATK; card text, R-ATK-13.
44. The Poop: one counter per hit; two shields in a row; card text.
45. Cambion Conception: one 12-damage hit gives one treasure; card text.
46. Guppy's Paw, Host Hat, Mom's Bra, Dry Baby: part of a big hit; a second hit; card text.
47. The Habit, Host Hat: only the first damage each turn; card text.
48. Shadow: not on its owner's death; empty victim; no eternal items; card text.
49. Trinity Shield: others can't play loot; the owner can; ends with the turn; card text.
50. No!: cancels a $ ability; refused for loot and a character ↷; card text.
51. Monster Manual: forced monster dies, no attack left, ends with the turn; R-ATK-03.
52. There's Options: top card hidden on other turns; a third purchase refused; card text.
53. Ambush! revealed outside a deck attack: two deck attacks owed; card text.
54. Belly Button gives +1 loot play; card text.
55. Ehwaz and Void during an attack keep the attacked monster; card text.
56. O. The Fool cancels what is on the stack; card text.
57. XX. Judgement offers only the leaders, both on a tie; card text.
58. Dagaz's curse mode; the curse gone before it resolves; card text, R-ABIL-06.
59. Soul of Guppy with Guppy's Hairball as one of two; card text.
60. V. The Hierophant on a monster; a second hit after the shield; card text.
61. Donation Machine can't give itself; card text.
62. Bum-Bo LV1: +2 only on the first attack roll; card text.
63. The D10: declining it; card text.
64. The Chest destroyed by the death penalty becomes a soul; card text.
65. Small cases: Blank Rune, XVI. The Tower 5-6, II. The High Priestess and Gold Bomb!! on a monster; card text.
66. Small cases: XV. The Devil on the shop, Pills! empty hand, Bloody Penny on a monster death; card text.
67. Small cases: Guppy's Hairball on a 5, Forever Alone deck look, Incubus empty hand, The Bone on a player; card text.
68. Low rows of 31.4 (Eden's Blessing, Starter Deck, Dark Bum, Restock, and others): see the triage file.

#### Gold Box (`g2`)

69. Pills! 3-4 lasts the turn: a second attack has −1 DC too; card text.
70. Credit Card ends with the turn; card text.
71. Gurglings at 1 HP, and DC back after a heal; card text.
72. Steven on a later turn and another player's turn; card text.
73. Curse of Tiny Hands removed: max hand 10 again; R-ABIL-02.
74. Butter Bean on dice rolls and item ↷; a loot with no target refused; card text.
75. More Options: start-of-turn look at the top 2 treasures; card text.
76. Fruitcake streaks are per player and any player; card text.
77. The Lost as a new character (The Clicker): her soul counts and can win; card text, R-WIN-01.

#### Four Souls+ (`fsp2`)

78. Dark Arts: no loot on its owner's death; another player's 6 gives 2¢; card text.
79. Gimpy +2 ATK ends at end of turn; card text.
80. Pills! (v2) 1-2 and 3-4 reroll the chosen items only; card text.
81. Black Rune 3-4 rerolls the chosen item only; card text.
82. Poker Chip across turns; card text.
83. Get Out of Jail Card refuses loot plays too; card text.
84. Holy Chest against one 3-damage hit; card text, R-MECH-15.
85. Krampus: the turn may end with no attack left or when it can't be attacked; card text.
86. Isaac! offers only living players; card text.
87. Mom's Heart!: another player with more souls wins; card text.
88. Headless Horseman: buffs end; next turn its first death is prevented again; card text.
89. Brain ignores a non-attack 6; card text.
90. Dingle 3-4, Globin 1-4, Monstro II 1-3, Spiked Chest 1-2 and 5-6; card text.
91. Game Breaking Bug! on another player's 1; card text.
92. P.H.D. offers no ±1 on an attack roll; card text.
93. Rainbow Baby damage and loot modes; card text.
94. Guppy's Eye leaves play: hands hidden again; R-ABIL-02.
95. Euthanasia works only for its owner; card text.
96. Holy Bony: another player's 6; a dead player not offered; card text.

#### Requiem (`r`)

97. Soul of Pride, Soul of Sloth, Soul of Envy when a non-active player meets it; card text.
98. Soul of Lust counts every player's kills; card text.
99. Social Goals: looted cards are not played; card text.
100. Might For The Meek follows the soul count mid-turn; R-ABIL-02.
101. I Am Error (room) rows 1-2, 3-4 and 6; card text.
102. Blind Rage and Blood Lust duties end when the room leaves; R-ABIL-02.
103. Key Master with a "key" loot rolls 3 times; card text.
104. Restock Machine shop mode; card text.
105. Greed Looms: a purchase keeps the hand; card text.
106. Equality with Magnet: no loop; R-MECH-35, R-ABIL-32.
107. Beggar rows 1-5; card text.
108. The Revenant: its owner dies while it is attacked; card text, R-DEATH-03.
109. Flip flips back on the next death; card text.
110. Sibling Rivalry needs the death "this attack"; card text.
111. Lemegeton used on another player's turn; card text.
112. Berserk counts only your kills; Book of Virtues combat-damage roll; card text.
113. Golden Trinket loses abilities with the gold item; Marbles takes a gold counter; card text.
114. Marbles on a monster or a room; card text.
115. Rib of Greed: hand-size discard, purchases and a ¢ cost still work; card text.
116. The Beast! rolls again when attacked; its kill gives rewards; card text.
117. Mega Satan! lets players be attacked at DC 4; card text.
118. TNT Barrel! 1-4 hurts both; Betrayal! rows 1-5; card text.
119. Charmed Keeper takes 2¢ only on combat damage; card text.
120. The Harbingers' attack duty; card text.
121. Pageant Boy made eternal can't pay "Destroy this"; R-ABIL-07.
122. Blood Puppy LV8 and LV10; card text.
123. Backstabber refuses an equal-souls player; card text.
124. Handicapped Placard: only on your turn; x changes live; card text.
125. Lil Chest 3-6, Alabaster Box 6th counter, Mom's Bottle of Pills, Fetal Haunt; card text.
126. Laser Eye! not on a card put in hand; Spoils of War not on a monster death; card text.
127. The Mirror over two turns; Rag Mega with an empty hand; card text.
128. Empty Vessel after playing the last loot card; card text.
129. Car Battery with nothing to recharge; Eden's Blessing (r) declined; card text.
130. Blessing of Steam, Blood Donation on a later turn; card text.
131. Holy Greedling on a death in another player's action; card text.
132. Low rows of 31.5 (Fortune Teller, Eternal Chest, MOTHER! cap, Hornfel): see the triage file.

### Host options they have and we lack

Not tasks; from 31.2 P-01 to P-17.

1. Souls to win, shop slots, monster slots, shop price.
2. Starting loot, ¢ and treasures.
3. Max hand size, loot plays per turn, death penalty amounts.
4. A round timer; plain co-op with all seats on one team.
5. Character choice: N offered, reroll (our idea GS-01).
6. Mini-draft (R-SETUP-14, Q-06).
7. A 3+ player card toggle (ours: always on, R-CARD-32).
8. Per-card counts for every deck.
9. A resolve cooldown (they have no priority).
10. Cheat options: gains, card removal, dice change, own rollback.
11. Teams of any size, souls pooled (ours: 2 vs 2, R-WIN-05).

### Dropped

1. Suspects that were not bugs: every 31.4 and 31.5 probe passed.
2. Holy Mantle in response to a death: no source; now Q-80.
3. Pity For The Poor: Q-21 is House; noted there.
4. Their implementation bugs (parser, network, serialization): n/a.
