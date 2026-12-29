# UC-55: Play the controls tutorial

**Module:** `frontend/src/tutorial`, `frontend/src/screens`, `bindings/host`, `pkg/server/internal/tutorial`
**Status:** Implemented
**Actors:** Player who knows the table game
**Goal:** The player learns the app's controls in a guided game
**Preconditions:** The app is installed; the player knows the rules

## Main scenario (happy path)

1. The player clicks Play, then Learn to play.
2. The Learn to play screen lists the tutorials.
   1. For now one: "Controls", for players who know the rules.
3. The player clicks Start beside it.
4. The app starts its tutorial server, on this computer only.
5. The game starts at once: Isaac for the player, Judas as a bot.
   1. The bot's seat shows as "Judas", with the robot icon.
6. The table opens with the guide's first step over it.
7. The player reads the step and clicks Finish on the last one.
   1. Text steps end on Next; the bubble points at one place each.
   2. The first-player roll: the player presses Throw (Space).
   3. The turn start: the player presses Pass (Space) until the action phase.
   4. The tour: HP and ATK, ¢, souls, hand, items, what is left.
   5. Then Judas's area, the board, the stack, the history, the game menu.
   6. The turn: the player hovers Little Horn, reads its zoom, moves off.
   7. The player plays A Dime!! by click or drag; Pass until it resolves.
   8. The player clicks 2 Cents!; the reason shows where they clicked.
   9. Buy, Pass, then a click on Breakfast; Attack, Pass, a click on Little Horn.
   10. Throw and Pass until Little Horn dies; the app gives its soul and loot.
   11. The player hovers the filled soul crystal: Little Horn shows.
   12. The player ends the turn: End turn (E), confirmed in its question.
   13. Judas's turn: Pass until he plays Bomb! on the player.
   14. Text steps: Bomb! on the stack; Pass and Wait for my turn; no loot play.
   15. The player clicks Isaac, then Use; the app passes while his ↷ resolves.
   16. The player plays Butter Bean! at Bomb! on the stack; the app passes.
   17. Bomb! is cancelled; the player's HP stays 3.
   18. The last step says what was shown; the player clicks Finish.
   19. The bubble counts the steps: "Step N of 43".
   20. Skip tutorial and Exit stand in a bar in the top-left corner (30.9).
       1. The bubble holds only Next, or Finish on the last step.
   21. While a die rolls on the table, the bubble hides; it comes back after.
       1. In the first-player roll it stays hidden until both dice landed.
   22. A step the app ends alone waits: its Next works once the app is done.
       1. 7.15 and 7.16: the player can do nothing else, so the app passes.
8. The app leaves the game and shows the main menu.
9. The tutorial server stops.

## Alternative scenarios and errors

* **1a. First start:** After the nickname the app offers the tutorial once.
  * "Start the tutorial" starts it, as from step 4.
  * "Not now" opens the main menu.
  * Either answer is kept in the settings; the offer never comes again.
* **1b. A nickname but no answer yet (an older app):** The app starts with the offer.
  * No nickname is asked; the offer's buttons work as in 1a.
* **2a. The player clicks Back or presses Esc:** The main menu opens.
* **4a. The tutorial server fails to start:** Its error shows under the list.
* **4b. It fails from the first-start offer:** The error shows under the offer.
  * The answer is kept; "Not now" opens the main menu.
* **7a. The player clicks Exit on any step:** As steps 8 and 9.
* **7b. The player leaves by the game menu:** As steps 8 and 9.
* **7c. The player clicks Skip tutorial:** The guide shows its last step.
* **7d. A key or click outside the step:** Nothing happens; the step stays.
* **7e. The server ends the game:** As steps 8 and 9.
* **7f. The player presses Enter:** The same as Next or Finish, once it works (37.4).
  * On a step that asks for an action, Enter does nothing.

## Postconditions

* The main menu is open.
* Nothing of the tutorial runs: no server, no connection.
* The tutorial game left no match record and no save.
