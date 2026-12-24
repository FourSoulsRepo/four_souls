# 42. Trigger targets chosen on the stack

* **Status:** Proposed
* **Date:** 2026-12-15
* **Authors:** @HardDie

---

## Context

1. R-ABIL-05: targets follow ↷, $, a trigger, or a loot's first sentence.
   1. Targets are chosen as the ability goes on the stack.
   2. Everything else is decided on resolution.
2. Activated abilities and loots already work so (`Ability.Targets`).
3. Triggered abilities ask on resolution, with an `Ask` effect.
   1. No player can respond to the target (S-DCR #50, #156, #170).
4. Q-75 added `Ability.ChooseOnStack`; only Finger! uses it.
   1. `pushTrigger` asks `Effects[0]` if it is an `Ask`, then skips it.
5. Audit (2026-12-15): 148 triggers ask on resolution.
   1. 66 pick a clear target: group A in roadmap 3.12.
   2. 62 decide on resolution: "you may", looks, orders, hand cards.
   3. 20 are unclear: group C, questions for the owner below.
6. Shared helpers cover many: `DamageAPlayer`, `DamageAnything`.
   1. Also `RechargeAnItem`, `GiveThisAway`, `KillAPlayer`.
   2. These five hold 24 of the 66.
7. Owner (2026-12-15): move every trigger to R-ABIL-05.

## Considered options

1. **Target questions asked on push, answers kept as targets**
   1. Won. Proposed.
   2. Grows `ChooseOnStack`: an ability lists its target questions.
   3. `pushTrigger` asks them; answers become `StackItem.Targets`.
   4. Effects read `c.Targets`, as activated abilities do.
   5. The client already shows the question prompt (Finger!).
2. **`TargetSpec` for triggers, aimed as activated abilities are**
   1. Lost. Activation aims inside the player's own action.
   2. A trigger is pushed by the engine; aiming needs a new waiting state.
3. **Keep asking on resolution**
   1. Lost. The owner chose the rules as written.

## Decision

Use option 1.

1. `Ability.OnStack []Question`: target questions asked on push.
   1. Their answers become the item's targets.
   2. `ChooseOnStack` folds into it; Finger! moves over.
2. A target no longer valid on resolution fizzles that part (R-ABIL-06).
3. "Mixed" asks split: the target on push, the rest on resolution.
   1. E.g. Dank Globin: the player on push, their 2 cards on resolution.
4. The answering player may differ from the controller.
   1. E.g. the roller (Holy Mom's Eye), the killer (Conjoined Twin).
5. A question with no options: the trigger has no target.
   1. It still goes on the stack and fizzles (R-ABIL-40 is for playing only).
6. Helpers in `cardkit` and the set `common.go` files change once.
   1. Every card using them moves at the same time (5.24).
7. Records keep their stored views (ADR 031); old ones still play.
   1. The push question only adds steps to new records.

## Open questions for the owner

1. Is a monster slot a target ("put it in a monster slot")?
   1. The D10, Dogma. Proposed: yes.
2. Is a deck a target ("the top card of a deck")?
   1. The Curse, Cheese Grater, Spelunker Hat, Holy Bony. Proposed: yes.
3. A pick inside a roll result ("4-6: deal 1 damage to a monster")?
   1. R-ABIL-24: a result is a trigger; its target is chosen as it goes on the stack.
   2. Bob's Brain, Curse of the Tower, AAA Battery, Rubber Cement, Abel.
   3. Also Book of Virtues, I Am Error (room), Trick or Treat's death roll.
   4. Proposed: yes.
4. "As"/"would … instead" are replacements, not on the stack (R-ABIL-30).
   1. Glitch, Charmed Monstro. Proposed: stay on resolution.
5. Shadow of War: the dying player picks the item.
   1. Proposed: a target, picked by the dying player on push.
6. Ring of Flies: "steal a loot card from another player at random".
   1. Proposed: the player is a target; the card stays random.

## Consequences

### Positive

1. Players may respond to a trigger's target, as the rules say.
2. One path for targets: activated, loot and triggered abilities.

### Negative and risks

1. 66 to 86 cards change; their situation tests change too.
2. Bots must answer push questions; `pkg/server/internal/bot` changes.
3. More prompts while a stack builds; e2e helpers change.

### Neutral

1. The client prompt exists already; no new screen.
