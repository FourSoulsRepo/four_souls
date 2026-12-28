# UC-50: Build a situation on the website

**Module:** `frontend/src/site`
**Status:** In progress
**Actors:** Player, rules judge, developer
**Goal:** A situation built step by step, without writing JSON
**Preconditions:** A browser with `CompressionStream`; the built site

## Main scenario (happy path)

1. The player clicks "Build a situation" in the site's menu.
2. The wizard opens at its first step: `#/en/build/players`.
   1. Breadcrumbs list all eight steps, in order (ADR 038 item 8).
   2. The current step is marked.
   3. A step is closed until the steps it needs are done.
3. The player picks how many players sit at the table: 2, 3 or 4.
   1. Characters opens in the breadcrumbs.
   2. The address now holds the draft.
4. The player presses Next.
   1. The next step opens at its own address.
   2. The page scrolls to the step's heading.
5. The player presses Back, or the browser's back button.
   1. The step before opens with its answers.
6. The player changes an earlier answer.
   1. Later answers stay in the draft.
   2. E.g. 4 players, then 3: seat 4 stays; 4 again brings it back.
7. On Characters, the player picks a character for each seat.
   1. One seat's card picker is open, under that seat.
   2. It shows `b2` characters: thumbnails, or text cards without images.
   3. A name search narrows the grid.
   4. Another seat's character can't be picked.
   5. After a pick, the next seat without a character opens.
8. The character's starting item joins the seat as an eternal item.
   1. The player may remove it; it stays removed after a reload.
   2. A new character swaps the old one's starting item for its own.
9. Every seat has a character: the later steps open.
10. On Stage, the player picks whose turn it is.
    1. Each seat shows with its character.
    2. Player 1 has the turn unless the player picks another.
11. The player picks the turn's window.
    1. Start phase, loot step, action phase (the default) or end phase.
    2. A short line under each says what it is.
    3. In the action phase: nothing declared, an attack or a purchase.
12. The player sets the loot plays, attacks and purchases left.
    1. Only in the action and end phases; 1 of each by default.
    2. A kept default stays out of the payload.
13. On Players' cards, the player picks whose cards show.
    1. One seat at a time; Player 1 first.
14. The player adds items, loot cards in hand and souls.
    1. Each from the card picker, inline under its list.
    2. Items: treasure cards; hand: loot cards; souls: bosses, bonus souls, Lost Soul.
    3. A card the players already hold is off, unless the set has more copies.
    4. "Remove" takes one card out.
    5. Items also take trinkets (26.13).
15. The player sets cents, damage, and whether the player is dead.
    1. Damage stays below the character's HP unless the player is dead.
    2. The HP counts what the items in play give, as the engine counts it (26.13).
16. The player marks the character or an item as deactivated.
17. The player adds counters.
    1. On the character, an item, a soul or the player.
    2. An optional name, e.g. gold; a count of 1 or more.
18. On Table, the player fills the monster slots, the shop slots and the bonus souls.
    1. Each from the card picker, inline under its list.
    2. At most as a game starts: 2 monsters, 2 shop items, 3 bonus souls.
    3. Monster slots: monsters only, no events.
    4. Shop slots: treasure deck cards; no starting item.
19. The player sets damage on a monster in a slot.
    1. It leaves the monster at least 1 HP.
    2. The HP counts what the cards in play give, as the engine counts it.
20. The player adds counters on a monster in a slot or a bonus soul.
21. The player puts cards on top of the treasure, loot and monster decks.
    1. Top first; Up and Down change the order.
    2. Each deck offers only its own cards.
22. The player adds the next dice rolls, in order, each 1 to 6.
23. On Stack, the player adds the items already on the stack, bottom first.
    1. A dice roll, a loot card, an activated ability, a trigger or an attack roll.
    2. Each has an owner; an attack roll's is the active player.
    3. An ability offers only cards the owner has in play, with that kind of ability.
    4. A trigger may also be a monster's in a slot, for the active player.
    5. A loot card and an ability take choices: option labels, in order.
    6. Higher, Lower and Remove change the stack.
24. The player picks who holds priority, or keeps the rules' default.
    1. The default: the top item's owner, or the active player.
    2. Open action phase, empty stack: only the active player (R-TURN-09).
25. On Goal, the player writes the question and picks the move.
    1. Who acts: the priority holder unless the player picks another.
    2. Play, use an ability, attack, purchase, end the turn or pass.
    3. A card and an ability where the move needs one; then choices.
    4. "Resolve the stack step by step" shows as coming later.
26. The player may say what should happen.
    1. Allowed or refused; a refusal's rule ID.
    2. Checks per player: cents, damage, cards in hand, souls, dead.
    3. The page never fills them from the engine.
27. On Review, the page shows the payload and the engine's short answer.
    1. Run opens the check page with this payload.
    2. Copy link copies a check link; Copy payload the JSON.
    3. Copy constructor link copies this wizard with every answer.

## Alternative scenarios and errors

* **2a. The link holds a draft:** every answer shows as it was.
  * A reload on any step does the same.
* **2b. The link names a step whose needs are not met:** the page says so.
* **2c. The link's draft is cut or broken:** the page says so and starts empty.
* **4a. A step not built yet:** a page says it comes in a later version.
  * Built so far: Players (26.4), Characters (26.5), Stage (26.6), Players' cards (26.7), Table (26.8).
  * Stack, Goal and Review (26.9); the step-by-step ending comes later (26.11).
* **7a. The engine still loads:** the step says the cards are loading.
* **7b. The search matches no card:** the picker says so.
* **7c. A raised count shows a character twice:** that seat says so.
  * The later steps stay closed until it changes.
* **8a. A character with no fixed starting item (Eden):** no item comes in.
* **11a. Another phase than action:** the declaration choices are off.
  * The draft keeps a declaration; the payload leaves it out.
* **11b. No attack or purchase left:** that declaration is off; it says why.
* **12a. Start phase or loot step:** the counts are off; the payload has none.
* **10a. Fewer players than the active seat:** the draft keeps the seat.
  * The payload leaves it out; Stage says it needs an answer.
  * Its breadcrumb says so too; the later steps stay open.
* **14a. Every copy of a card is taken:** its picker card is off and says so.
  * One copy: the note names the player who has it.
* **14b. A raised count shows a card more often than its copies:** the step says which.
  * Its breadcrumb says it needs an answer; the later steps stay open.
* **14c. An item is removed:** its deactivated mark and counters leave the payload.
  * The draft keeps them; the item back brings them back.
  * A counter entry on a removed card says it is left out.
* **15a. A dead player is marked alive again:** damage drops below the HP.
* **15b. An item that gave HP is removed:** damage drops to fit the lower HP.
* **15c. The engine can't count the HP:** the step uses the printed HP and says why.
  * The draft keeps the damage.
* **18a. A list has as many cards as it takes:** its add button is off.
* **18b. A card is already on the table or with a player:** its picker card is off and says where.
  * A raised count over the copies marks each step that has the card.
* **18c. A monster or bonus soul is removed:** its damage and counters leave the payload.
  * The draft keeps them; the card back brings them back.
* **19a. The engine can't count a monster's HP:** the step uses the printed HP and says why.
* **15d. A living player's damage is at or above the HP:** Players' cards says so.
  * E.g. a link from before, or a new character with less HP.
  * Its breadcrumb says it needs an answer.
* **23a. An item lacks its card, or its card or owner is gone:** the item says so.
  * The payload leaves it out; Stack's breadcrumb says it needs an answer.
* **24a. A picked priority seat can't hold priority now:** Stack says so.
  * The payload leaves it out.
* **25a. The move has no kind, or no card where it needs one:** Goal says so.
  * Its breadcrumb says it needs an answer; the payload has no action.
* **27a. The engine can't run the payload:** Review shows the error.
  * A link opens the step the error's field belongs to.
* **2d. The first answer after a broken link:** the note about it goes.
* **7d. The engine does not load:** the page shows why, with Retry.
  * The answers stay; no step says that the cards still load.

## Postconditions

* The address holds every answer; a copied link opens the same draft.
* Nothing was sent to a server.
