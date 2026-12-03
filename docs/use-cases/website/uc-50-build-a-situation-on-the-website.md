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

## Alternative scenarios and errors

* **2a. The link holds a draft:** every answer shows as it was.
  * A reload on any step does the same.
* **2b. The link names a step whose needs are not met:** the page says so.
* **2c. The link's draft is cut or broken:** the page says so and starts empty.
* **4a. A step not built yet:** a page says it comes in a later version.
  * Built so far: Players (26.4), Characters (26.5).
* **7a. The engine still loads:** the step says the cards are loading.
* **7b. The search matches no card:** the picker says so.
* **7c. A raised count shows a character twice:** that seat says so.
  * The later steps stay closed until it changes.
* **8a. A character with no fixed starting item (Eden):** no item comes in.

## Postconditions

* The address holds every answer; a copied link opens the same draft.
* Nothing was sent to a server.
