# 41. Giving ¢

* **Status:** Accepted
* **Date:** 2026-12-14
* **Authors:** @HardDie

---

## Context

1. The official rules allow bartering ¢ (R-BARTER-01 to R-BARTER-04).
   1. "At any time; both sides must agree."
   2. Q-05 parked it on 2026-10-09; ADR 005 kept room for it.
2. Social Goals! goal 3: "Give at least 6¢ to another player at one time."
   1. Only card effects give ¢ today; the goal is nearly impossible.
3. Owner answers (2026-12-14), step 28:
   1. A player gives only while holding priority.
   2. The receiver must accept first.
   3. Teammates may give each other ¢; dead players may give and receive.
   4. A detailed-setup option, on by default.
   5. Rules: R-BARTER-05 to R-BARTER-11; R-WIN-09 changed.
4. What exists:
   1. `Game.GiveCents(from, to, n)` moves ¢ and emits `EvGaveCents`.
   2. A question to one player: `Choice` with a `ChoicePurpose`.
   3. The response timer answers a question with its first option.
   4. A kicked seat answers the same way (N-08).
   5. `CanAct` lets the server skip a player who can only pass (N-05).
   6. Bots pick from `Allowed`.
   7. Challenges forbid trading ¢ (R-COOP-06).

## Considered options

1. **An offer intent; the receiver answers a `Choice`**
   1. Won.
   2. Uses the existing question, timer, record and rollback paths.
2. **A gift with no answer**
   1. Lost. The owner wants the receiver to agree (R-BARTER-01).
3. **Offers at any time, even without priority**
   1. Lost. The owner chose priority only.
   2. It would need intents outside the prompt, a new path everywhere.
4. **A server-only feature, outside the engine**
   1. Lost. Records, rollback and Social Goals need it in the engine.

## Decision

Use option 1.

1. Setup
   1. Engine: `Setup.GiveCents bool`; false refuses every offer.
   2. Protocol: `Options.NoGiveCents` (`no_give_cents`); missing means on.
   3. The server sets `GiveCents: !o.NoGiveCents`.
   4. A challenge always sets `NoGiveCents` (R-COOP-06).
   5. Records keep the setup flag; old records have it off and no offers.
   6. Saved host settings keep the option.
2. Offer
   1. New `IntentGive`, appended after `IntentThrow`.
   2. `Choice` is the receiver's seat; new `Intent.Amount` is n.
   3. Allowed only at a `PromptPriority` of the giver (R-BARTER-06).
   4. Refused: option off, to self, n < 1, n above the giver's ¢.
   5. Each refusal cites its R-BARTER rule and has player words.
   6. Event `gift_offered`: giver, receiver, n.
3. Answer
   1. The offer opens a `Choice`, new purpose `ChooseGift`.
   2. Asked of the receiver, alive or dead (R-BARTER-09).
   3. Options in order: 0 Decline, 1 Accept.
   4. So the timer and a kicked seat decline, with no server change.
   5. Accept: `GiveCents(giver, receiver, n)`; `EvGaveCents` as today.
   6. Decline: event `gift_declined`; nothing else changes.
   7. Then the giver holds priority again (R-BARTER-08).
   8. The passes in a row are kept: an offer puts nothing on the stack.
   9. Triggers from the gift go on the stack as usual (R-PRIO-03).
   10. Nothing else can happen while the question is open.
       1. So the giver's ¢ cannot change before the answer.
4. `Allowed` and auto-skip
   1. `Allowed` lists one template per other player.
      1. `IntentGive` with that seat and `Amount` = the giver's ¢.
      2. Send any `Amount` from 1 to it.
   2. `CanAct` ignores `IntentGive`.
      1. Else every player with ¢ would stop each priority window.
      2. So a skipped player cannot give in that window.
   3. The response timer never offers for a player.
5. Bots
   1. A bot never offers.
   2. A bot accepts every offer.
6. Situations and the website
   1. A `give` move names the receiver seat and the amount.
   2. The receiver answers it with a `choose` move.
   3. Situation files set the option in `game`; off when missing.
7. Client
   1. Detailed setup: "Players may give ¢", on by default.
      1. Off and disabled for a challenge.
   2. A "Give ¢" button by your ¢ when `Allowed` has a give.
   3. A dialog: the player, the amount, confirm.
   4. The receiver's prompt: giver, amount, Accept, Decline.
   5. The giver sees the wait; then the answer.
   6. Coins fly from mat to mat on an accept (ADR 012, an `anim:` tag).
   7. History lines for the offer, the accept and the decline.
8. No withdrawal
   1. The giver cannot take an offer back.
   2. The receiver answers at once or the timer declines.
   3. A withdrawal would need an intent outside the prompt.

## Consequences

### Positive

1. Social Goals goal 3 can be completed in play.
2. Records, replays, rollback and the timer work with no special case.
3. Every R-BARTER-0x rule has a test place in situation files.

### Negative and risks

1. Without a response timer, an absent receiver holds up the game.
   1. As with any question; the pause and kick vote cover it (N-08).
2. A giver may offer again after a decline and annoy the receiver.
   1. Not limited for now; revisit after play tests.
3. A player the server skips cannot give in that window.
   1. They give in their own action phase, which always stops for them.
4. Bots ignore bartering; a human cannot buy a bot's help.

### Neutral

1. Promises stay in voice or chat; nothing enforces them (R-BARTER-04).
2. Loot and items never pass (R-BARTER-02).
