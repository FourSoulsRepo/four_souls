# UC-10: Change settings

**Module:** `internal/settings`, `bindings/prefs`, `frontend`
**Status:** Implemented
**Actors:** Player
**Goal:** The player's settings are kept across app restarts
**Preconditions:** The app is on the main menu

## Main scenario (happy path)

1. The player opens **Settings** from the main menu.
2. The app shows the saved settings.
   1. Now only the nickname (ST-06).
3. The player types a nickname and presses **Save**.
4. Go trims it and writes the settings file.
   1. File: `settings.json` in the user's config folder, under `FourSouls`.
5. The app shows the stored nickname and "Saved.".
6. After a restart, Settings shows the same nickname.

## Alternative scenarios and errors

* **3a. Bad nickname:** empty after trimming, over 20 characters, or with control characters.
  * The app shows "nickname must be 1–20 characters".
  * The saved settings stay as they were.
* **4a. Missing or broken file:** the app starts with default settings.
* **6a. Back:** **Back** returns to the main menu without saving.
* **3b. Animations (ST-05):** Normal, Fast, Slow or Off.
  * Saved with the nickname; it applies to the next effect.
* **3c. Fullscreen (ST-01):** the window switches when saved.
  * The next start opens in the saved mode.
* **3d. Theme (ST-07):** no choice; the app has one dark theme (15.80).
  * An older settings file's theme is ignored.
* **3e. Game mat (ST-03):** Basement, Cathedral, Halloween or Christmas.
  * A preview shows the mat; the table uses it at once.
  * With the private images, every mat image is a choice (V-24).
  * An image takes the place of the color mat with its name.
  * A missing mat image shows that mat's colors, or Basement.
  * Default: the first mat image; Basement without images.
  * A saved Green felt, a mat before 15.81, gets the default (ST-08).
  * Halloween (14.35): the Basement with pumpkins, bats and cobwebs.
    * Without images: orange and purple colors.
  * Christmas (14.36): the Basement with trees, lights, presents and snow.
    * Without images: a warm middle in snowy blue colors.
* **1a. First start (ST-06):** after the splash, a Welcome screen asks for the nickname.
  * Continue saves it and opens the main menu; it is asked only once.
* **3f. Dice (V-19, 15.64):** the look of the player's dice.
  * Ten looks, grouped as Holy and Unholy; default: Tear.
  * A preview shows the picked look's six faces.
  * The next hello sends it; every screen draws this player's rolls in it.
  * Without the private images there is no dice field; dice stay plain.
* **3g. Ask before ending the turn (V-46):** on by default.
  * Off: End turn ends the turn at once, even with plays left (UC-13, 7e).
* **3h. Language (16.2):** see UC-32.
* **3i. Sound volume (ST-09):** a slider from 0% to 100%, 100% by default.
  * Saved with the other settings; every sound plays at that level at once.
  * 0% mutes every sound (UC-12).
* **3j. Interface scale (ST-10):** a slider from 75% to 200%, 100% by default.
  * Saved with the other settings; the whole window grows or shrinks at once.
  * An older settings file reads as 100%.
  * A small window limits a scale over 100% to what fits (37.5).
    * The limit depends on the window, the players and the board's kind.
    * It follows the window's size; the saved value stays.
    * A note under the slider then says what fits.
* **1b. In a game (ST-11, 18.19):** **Menu**, then **Settings**, opens the form over the table.
  * Fields: fullscreen, End turn question, animations, volume, scale, game mat.
  * No nickname, language or dice there; the main screen keeps them.
  * **Save** applies them at once; the table shows the new mat and scale.
  * **Back** returns to the game menu; the game goes on under it.
* **6b. Esc (19.249):** the same as **Back**: the main menu.
  * Nothing is saved; typed changes are dropped.
  * Also from a text field or a closed dropdown.
  * An open dropdown takes Esc itself and only closes.
  * The in-game form (1b): see 6c.
* **6c. Esc in a game (19.252):** the same as **Back**: the game menu.
  * Nothing is saved; typed changes are dropped.
  * A second Esc closes the game menu; the game goes on.
* **4b. A field of the wrong type (GR-53):** only that setting gets its default.
  * Every other setting in the file is kept.
* **4c. A file that is not JSON (GR-53):** the next save copies it to `settings.json.bad`.
  * Then it writes the new settings.
* **4d. Settings from a newer app (GR-62):** keys this app does not know are kept on save.
  * A downgrade, then an upgrade, keeps the newer settings.
* **4e. Saves at the same time (GR-52):** they run one at a time.
  * None fails; the file is always whole.
  * Every save keeps the changes of the ones before it (37.7).
  * E.g. a server's name saved while the form is open.
* **3k. Animations Off (37.16):** nothing keeps moving on a waiting table.
  * The glows that say "your move" stand still; they stay visible.
  * A die that waits for another player's throw lies still.
* **3l. The system asks for less motion (37.16):** no setting here; the app follows it.
  * It applies at once, at any animation speed.
  * Nothing travels, turns or grows; it fades in and out in place.
  * A flown card shows where it lands; a die shows its result.
  * A shot glows on its source; then the damage shows on the target.
  * Stolen or given cents show as "−N¢" and "+N¢", with no coin.
  * The order, the sounds and the texts are the same.
  * The menu follows it too: the Play group fades.

## Postconditions

* The settings file holds the last saved settings.
* Every setting applies without a restart.
