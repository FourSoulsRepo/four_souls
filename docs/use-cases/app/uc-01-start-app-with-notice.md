# UC-01: Start the app with the fan-game notice

**Module:** `pkg/server/legal`, `frontend/src/screens/Splash.tsx`, `frontend/src/screens/MainMenu.tsx`, `frontend/src/components/Sky.tsx`
**Status:** Implemented
**Actors:** Player
**Goal:** The player sees that this is an unofficial fan game, then reaches the main menu
**Preconditions:** The app is installed

## Main scenario (happy path)

1. The player starts the app.
2. The splash screen shows the title and the notice.
3. The notice names the designer and the publisher.
4. The names and "buy it here" are links to official resources.
5. After 5 seconds the main menu opens.
6. The main menu shows app and rules engine versions in the corner.
7. The main menu shows the foursouls.ru banner at the top (15.41).
8. The main menu and the game setup screens drift on a starry sky (15.42).
9. The player clicks Exit, the last menu button; the app closes (15.79).
10. The main menu lists Play, Records, Settings, Update and Exit (15.96, 18.24).
11. The player clicks Play; LAN, Online and Learn to play open under it.
12. The buttons above Play stay put; the ones below slide down.

## Alternative scenarios and errors

* **4a. The player clicks a link:** The system browser opens it; the splash keeps running.
* **2a. The notice fails to load:** The splash shows only the title for 5 seconds.
* **7a. No private images, or the banner fails to load:** The menu shows the text title.
  * The menu shows once the banner has loaded or failed, and the fonts too.
  * A banner slower than 3 seconds gives the text title.
  * The buttons never move after they show (19.49, 19.118).
* **8a. No private images:** The menu screens keep their plain color.
* **8b. Animations off:** The sky stands still.
* **11a. The player clicks Play again, or presses Esc:** The group closes.
* **11b. Learn to play:** Opens the list of tutorials (UC-55).
* **11c. The player comes back from LAN or Online:** The group is still open.
* **5a. The player presses a key or a mouse button:** The next screen opens at once (19.251).
  * The menu, or the nickname screen on the first start.
  * Any mouse button counts: left, right or middle.
  * It opens once; the 5-second timer then does nothing.
  * With no answer to the tutorial offer yet: that offer (UC-55).
* **5b. A click on a link:** Only 4a; the notice stays.
* **5c. A key held from before the notice showed:** Its repeats do not skip.
* **8c. The menu draws slowly, as without a GPU:** The sky stops where it is (37.20).
  * After four seconds in a row under 45 frames a second.
  * It stays still until the app starts again.

## Postconditions

* The main menu is open, or the app closed on Exit.
