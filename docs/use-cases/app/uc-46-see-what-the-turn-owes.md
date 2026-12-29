# UC-46: See what the turn owes

**Module:** `frontend/src/prompt.ts`, `frontend/src/components/PlayerArea.tsx`, `frontend/src/components/Board.tsx`, `frontend/src/components/TurnActions.tsx`
**Status:** Implemented
**Actors:** Player, spectator
**Goal:** Everyone sees which attacks a card forces, and who joins the next one
**Preconditions:** The game runs (UC-12); it is Ann's turn

## Main scenario (happy path)

1. Ann plays Monster Manual on Gaper.
2. Gaper gets a dashed red frame for everyone (19.180).
   1. The fight's frame, dashed; solid once the fight starts.
   2. Its zoom says "Must be attacked this turn".
3. Ann's banner says "You must attack: Gaper" under Your turn.
4. Ann attacks Gaper; the frame and the line go.

## Alternative scenarios and errors

* **3a. A count is owed (19.181):** the banner adds the attacks left.
  * Lust for Blood, in records from before 19.241: "You must attack: Bo (1 left)".
  * Envy names no target: "You must attack (1 left)".
* **2a. Attacks on the monster deck are owed (19.182):** the deck gets the frame.
  * Ambush: "You must attack: the monster deck (2 left)".
  * The deck comes first, as the engine asks for it first.
* **2b. Some attacks are only on the monster deck (19.183):** the count says so.
  * Big Spider: "Attacks 2 (1 deck only)".
  * On Ann's seat for everyone; by her loot count for Ann.
* **3b. The marked monster leaves the table:** the frame and the line go.
* **3c. Others' banners:** they see Ann's turn; the marks are for everyone.
* **2c. Someone helps the next attack (19.184, 19.185):** Ann's seat says so.
  * "Next attack: Helped by Bo · Rewards shared with Bo".
  * Every player sees it until the attack starts.
  * Then the attack's stack row names them (UC-14 2s).
* **3d. Ann's attack button (18.35, ADR 037 item 7):** it turns red.
  * Its tooltip adds the banner's line: "Attack (A) · You must attack: Gaper".
  * The same for a player, the monster deck, or any target.
  * Red while the attack is owed, lit or dim; not during the fight.
  * Only on Ann's own button; the others' stay as they are.
* **3e. Pilfering Krampus owes a random minion (18.35, UC-42):** no frame.
  * The banner and the tooltip: "You must attack: a random minion".
* **3f. Boss Rush! owes an attack on one of its bosses (19.241):** both framed.
  * The banner and the tooltip: "You must attack: Monstro or Widow".
  * In one slot the top boss covers the other: only it is named.
  * A boss that died is dropped; with none left, the line goes.
  * Friendly Ball and Lust for Blood! name their one target the same way.
  * The top boss dies first: the boss under it comes up and is named.
* **3g. The attack can't be made now (37.26):** no frame, no line, no red button.
  * A guarded Pilfering Krampus, or Stoney, which can't be attacked.
  * Ann has no attack left, or can't pay for one.
  * She may end the turn; the marks come back once she can attack it.
  * Records from before 37.26 keep the marks they had.

## Postconditions

* Nobody is surprised that Ann cannot end her turn yet.
