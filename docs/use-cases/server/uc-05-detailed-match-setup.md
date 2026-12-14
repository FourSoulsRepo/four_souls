# UC-05: Detailed match setup

**Module:** `internal/server`
**Status:** In progress
**Actors:** Host, players
**Goal:** Characters are banned and picked the way the host chose
**Preconditions:** The host creates a game (UC-03)

## Main scenario (happy path)

1. The host opens "Detailed" and sets the options (GS-10).
2. Options: picking (random or draft), draft size, ban rounds, ban timer, host bans, bonus souls.
3. The server checks them against the card sets and the seats.
4. When the table starts, host-banned characters leave the pool (GS-02).
5. Ban rounds go in snake order: 1-2-3-4, then 4-3-2-1 (GS-04).
6. Everyone sees every ban as it happens.
7. Random picking: each player gets one random character from the pool.
8. Draft: each player sees only their own offers and picks one (GS-01, GS-03).
9. The game starts with the chosen characters.
10. Host bans may name any card of the sets, not only characters (GS-13).
11. No copy of a host-banned card goes into a deck.
12. The match record header lists the host bans.
13. Deck ratios: on unless the host turns them off (UC-20).
14. Rollback: Disabled, Soft or Godmode (ADR 020).
    1. Disabled by default; a short hint says what each mode allows.
    2. Soft: UC-31; Godmode: UC-30.
    3. The host screen remembers the last mode.
15. Each draft offer comes with its starting item; the pick screen is UC-39.
    1. Eden's is empty: she chooses one at the start (R-SETUP-09).
16. Room deck: off by default; the box shows only with Requiem (UC-40).
17. Challenge (ADR 028): the server adds the challenge's card set.
    1. Bonus souls are off, whatever the option says.
    2. Picking, bans, rooms, deck ratios, timer, rollback and random seats still work.
    3. Saves, the seamless restart and the record keep the challenge.
    4. A lost challenge ends the game; the record has no winners.
    5. The host screen picks it in "Game mode" (UC-41); bonus souls hidden.
18. Host screen layout (18.25).
    1. A line separates the simple setup from "Detailed setup".
    2. Characters and seats: picking, characters offered, random seats.
    3. Cards: bonus souls, deck ratios, room deck.
    4. Turns and undo: response timer, rollback.
19. Giving ¢ (ADR 041): a check box "Giving ¢", on by default (UC-53).
    1. In "Turns and undo", above the response timer.
    2. A challenge: off and locked; the server forces it (R-COOP-06).
    3. The host screen remembers it.
    4. Off: the setup line says "no giving ¢".

## Alternative scenarios and errors

* **3a. Options that cannot work:** refused with `bad_setup` and the reason.
* **3b. A host ban of a card outside the sets or of a starting item:** refused with `bad_setup`.
* **3c. Host bans that leave a deck too small to deal:** refused with `bad_setup`.
* **5a. A ban out of turn:** refused with `not_your_turn`.
* **5b. A ban of a card not in the pool:** refused with `bad_card`.
* **5c. The ban timer runs out:** that player makes no ban this round.
* **8a. A pick that is not one of the offers:** refused with `bad_card`.
* **16a. The room deck without rooms in the sets:** the server turns it off.
* **17a. A host ban of a challenge card:** refused with `bad_setup`.

## Postconditions

* Every player has a character; banned characters were never dealt.
* Host-banned cards are in no deck, slot, or hand.
