# UC-32: Change the language

**Module:** `frontend`, `internal/settings`
**Status:** Implemented
**Actors:** Player
**Goal:** The app shows its texts in the player's language
**Preconditions:** The app is on the main menu

## Main scenario (happy path)

1. The player opens **Settings** from the main menu.
2. The Language list shows the language in use.
   1. Each language shows in its own name: English, Русский.
3. The player picks a language and presses **Save**.
4. Go writes it into the settings file (`language`).
5. The screens switch to that language at once.
   1. No restart is needed.
6. After a restart, the app starts in the saved language.
7. Cards show their names in that language (16.5).
   1. Text cards, zoom, history, stack, prompts and choices.
   2. The zoom credits the card's translators under it.
8. Cards show their images in that language (16.6).
   1. Only where the private images have that language's file.
9. Cards show their text in that language (29.2).
   1. Text cards, the zoom and its keywords, the website's card picker.
   2. A keyword the card prints alone shows without its text.
10. An ability's words show in that language (29.11).
    1. On the stack, in the history, in the ability and mode dialogs.
    2. In trigger order options and the website's stack.
    3. They are the card's own line in that language.
11. Dates and numbers are written in that language too (37.27).
    1. The saved games, the records, the update's download.
    2. Never in the system's language.

## Alternative scenarios and errors

* **2a. First start:** no language is saved yet.
  * The app takes the OS language, if it is listed.
  * Else English.
* **3a. Russian:** its interface file has every line.
  * Card names are Russian (16.5).
* **5a. A line missing in the language:** the English line shows.
* **6a. A saved language this build lacks:** as on the first start.
* **2b. Test language `qps`:** listed in development builds only.
  * Accented, longer English in `[!! … !!]` (ADR 021).
  * Plain English on screen then means a missed string.
* **7a. A card with no name in the language:** its English name shows.
  * No translators are credited then.
* **8a. A card with no image in the language:** its English image shows.
  * Without the private images: the text card, as before.
* **2c. A language with card names only (16.10):** it is listed too.
  * No interface file is needed; the texts stay English.
  * Cards show their names in it; others stay English.
  * It joins the list once the card data has loaded.
* **9a. A card with no text in the language:** its whole English text shows.
  * Never English and translated lines mixed on one card.
  * Records keep the English text they were saved with.
* **10a. Words the card does not print, or no text in the language:** English.
  * E.g. Book of Belial's "Add 1 to a roll.": the engine's own words.
  * A record's words show translated where its card's text has them.

## Postconditions

* The settings file holds the chosen language.
* Every translated text shows in that language, or English.
