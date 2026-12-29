# UC-53: Give ¢ to another player

**Module:** `rules_engine/gift.go` (engine repo), `frontend/src/components/GiveCents.tsx`
**Status:** Implemented
**Actors:** Giver, receiver
**Goal:** The receiver gets the ¢ the giver offered, only if they accept
**Preconditions:** The game runs (UC-12); giving ¢ is on; Ann holds priority with ¢

## Main scenario (happy path)

1. A "Give ¢" button shows under Ann's coins (R-BARTER-06).
2. Ann presses it; the Give ¢ dialog opens.
   1. It lists every other player; the first is picked.
   2. The amount starts at 1¢; − and + change it, 1 to all her ¢.
3. Ann picks Bo, sets 2¢ and presses "Give 2¢ to Bo".
4. The history says "You offer 2¢ to Bo" (R-BARTER-05).
5. Bo is asked "Ann offers you 2¢. Accept?" (R-BARTER-07).
   1. His buttons: decline and accept.
   2. The others' banner: "Waiting for Bo", "Answering Ann's offer of 2¢".
   3. Ann's says "Answering your offer of 2¢".
6. Bo accepts.
7. Coins fly from Ann's coins to Bo's; "−2¢" and "+2¢" rise.
8. Both counters count: Ann 2¢ less, Bo 2¢ more.
9. The history says "Ann gives 2¢ to Bo".
10. Ann holds priority again; nothing went on the stack (R-BARTER-08).

## Alternative scenarios and errors

* **6a. Bo declines:** "Declined" rises over Bo; nothing moves.
  * The history says "Bo declines Ann's 2¢".
* **6b. The response timer runs out:** the offer is declined (ADR 041, 3.4).
* **1a. Giving is off:** the host unticked "Giving ¢".
  * No button shows; the setup line says "no giving ¢".
* **1b. A challenge:** the host box is off and locked (R-COOP-06).
* **1c. Ann has no ¢, or does not hold priority:** no button shows.
* **1d. The server skips Ann's priority (N-05):** she gives on her own turn.
* **3a. Esc, Cancel or a click outside:** the dialog closes; nothing is sent.
* **3b. Teammates in 2 vs 2 or a dead player:** they give and receive too (R-BARTER-09).

## Postconditions

* The ¢ moved only with the receiver's consent.
* Social Goals! goal 3 counts an accepted gift of 6¢ or more.
