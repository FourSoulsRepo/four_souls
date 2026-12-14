# Step 28. Giving ¢

Goal: a player gives ¢ to another player; the receiver accepts or declines.

Ideas: GS-14; rules R-BARTER-01 to R-BARTER-04, Q-05.

Order: 28.1 to 28.5.

## Owner request (2026-12-14)

1. A player may give ¢ to another player.
2. Social Goals! needs it: "Give at least 6¢ to another player at one time."
3. A detailed-setup option; on by default.

## Owner answers (2026-12-14)

1. Teammates in 2 vs 2 may give each other ¢.
   1. This changes 27's answer 3 and R-WIN-09 for ¢ only.
   2. Loot and items still never pass (R-BARTER-02).
2. The receiver must accept: they are asked first.
3. A player gives only while holding priority.
4. A dead player may give and receive.
5. A new roadmap step, not part of step 27.

## What exists

1. `Game.GiveCents(from, to, n)` in `zones.go`.
   1. Moves the ¢ and emits `EvGaveCents`.
   2. Giving is not gaining (R-MECH-35): no "gain ¢" triggers.
2. Social Goals goal 3 counts one `EvGaveCents` of 6¢ or more.
3. The history already writes `gave_cents` lines.
4. Challenges: R-COOP-06 forbids trading ¢; the option is off there.
5. ADR 005 item 5.5 kept room for bartering.

## Rules for this step

1. Branch: `step-28-give-cents`, from `main`, after step 27 merges.
2. Design: the ADR from 28.1; rules R-BARTER-01 to R-BARTER-04 and the new ones.
3. Sub-steps run in fresh subagents, one at a time (CLAUDE.md 5.21).
4. Expected values in tests come from the R-BARTER rules (CLAUDE.md 5.25).
5. A UI sub-step's report links its screenshots (`make screenshots`).
6. Gates: `make lint test`; client sub-steps also `make frontend e2e`.
7. Every build and test also passes without the private images (CLAUDE.md 6).
8. Records play forever: fields only added; old records replay unchanged.

---

### [x] 28.1 Rules and ADR

1. Goal: the design written (main conversation, CLAUDE.md 5.21.2).
2. Tasks:
   1. New rules after R-BARTER-04, House: offer, accept, priority, dead players.
   2. R-WIN-09: teammates may give ¢; loot and items still not.
   3. Q-05 Resolved again, with a row in "Rulings to revisit".
   4. ADR: offer and answer flow, option, records, bots, client.
   5. ADR 005 item 5.5 and ADR 040 updated to point at it.
3. Open points for the ADR (owner, 2026-12-14: "continue"):
   1. The receiver's question holds the game; the response timer applies.
   2. A timeout or a kicked seat declines; a disconnect pauses (N-08).
   3. No withdrawal: it needs an intent outside the prompt (ADR 041, item 8).
   4. Bots never offer; they accept every offer.
   5. Option name: `no_give_cents`; missing means on.
4. Done when:
   1. Rules and Q-05 written; the ADR Accepted with its `INDEX.md` row.
5. Result (2026-12-14)
   1. R-BARTER-05 to R-BARTER-11 in `docs/rules/win.md`; R-WIN-09 changed.
   2. Q-05 Resolved again, with a row in "Rulings to revisit".
   3. ADR 041 Accepted; ADR 005 and ADR 040 point at it.

### [x] 28.2 Engine and records

1. Goal: the engine plays an offer and its answer (ADR from 28.1).
2. Tasks:
   1. `Setup.GiveCents`; every offer refused when off.
   2. `IntentGive`: `Choice` the receiver, `Amount` n (ADR 041, item 2).
   3. The receiver's `ChooseGift` question: 0 Decline, 1 Accept.
   4. Accept: `GiveCents`; the giver holds priority again.
   5. Decline: event `gift_declined`; nothing else changes.
   6. `Allowed` lists one template per receiver; `CanAct` ignores it.
   7. Records and engine replay; `Clone` and `CloneRules` for new fields.
   8. Situation files: a `give` move; the option in `game`.
   9. Docs: `Situation-payload.md`, wiki `Rules-engine.md`.
3. Done when:
   1. Situation file: Social Goals goal 3 counts an accepted 6¢ gift.
   2. Situation files: 5¢ does not count; a decline does not count.
   3. Refused: no priority, too much ¢, to self, option off, challenge.
   4. A dead player gives and receives.
   5. Teammates in a team game give to each other.
   6. A record with gifts replays with the same checksums.
4. Result (2026-12-14)
   1. `Setup.GiveCents`, kept as `Game.Giving`; off in a challenge.
   2. `IntentGive` with `Intent.Amount`; `ChooseGift`; flow in `gift.go`.
   3. Events `gift_offered`, `gift_declined`; refusal keys `refuse.give.*`.
   4. `Allowed` lists the offers; `CanAct` ignores them.
   5. Situation `give` action, step and Explore move; `setup.game.give_cents`.
   6. `record.Setup.GiveCents`; rules engine 0.5.13.
   7. Situation files in `barter/`, Social Goals and the Krampus challenge.
   8. `gift_test.go`: Allowed and CanAct, kept passes, challenge, replay.
   9. `FuzzAllCards` gives on even seeds.
   10. Client: two `historyKinds` rows wait for 28.4; `protocol.ts` has `amount`.

### [x] 28.3 Server, protocol and bots

1. Goal: clients send offers and answers; the host sets the option.
2. Tasks:
   1. `Options.NoGiveCents` in Go and `protocol.ts`; `GameInfo`.
   2. A challenge always sets `NoGiveCents` (R-COOP-06).
   3. The offer and the answer travel as intents; no new message type.
   4. Response timer and a kicked seat decline (option 0).
   5. Bots: never offer; accept every offer.
   6. Server keys in `server-keys.json` for new errors.
   7. Records: `record.Setup.GiveCents` from `Setup.GiveCents` (28.2).
3. Done when:
   1. Server tests: offer, accept, decline, timeout, option off, challenge.
   2. A bot receives an offer and accepts.
   3. A player with ¢ and nothing else to do is still skipped (N-05).
4. Result (2026-12-14)
   1. `Options.NoGiveCents` (`no_give_cents`) in Go and `protocol.ts`.
   2. `engineSetup` passes `GiveCents: !NoGiveCents`.
   3. `checkChallenge` always sets `NoGiveCents` (R-COOP-06).
   4. `GameInfo` unchanged: it names no other detailed option.
   5. Settings: `HostSetup.NoGiveCents`; `models.ts` mirrors it.
   6. `hostSetup.ts` and the host screen wait for 28.4.
   7. Record header `give_cents` from the engine's `Giving`; ADR 007 item 2.22.
   8. Intents carry `amount`; no new message type; no new server errors.
   9. Bots: `moves` drops offers and keeps only the accept.
   10. `botFallbacks` drop offers; `bot_arena` names `give`.
   11. Tests: `internal/server/gift_test.go`, `internal/bot/gift_test.go`.
   12. Wiki: `Server.md`, `Bots.md`.
   13. Fix: the fast update encoder dropped `amount` from `allowed`.
       1. `server_load` sent offers of 0¢; found by `make test`.

### [x] 28.4 Client

1. Goal: players give ¢ on the table.
2. Tasks:
   1. Host screen: "Players may give ¢" in detailed setup, on by default.
   2. It is off and disabled for a challenge; saved with the host settings.
   3. Table: a "Give ¢" button by your ¢ while you hold priority.
   4. A dialog: pick the player, set the amount, confirm.
   5. The receiver's prompt: amount, giver, Accept and Decline.
   6. The giver sees the wait and the answer.
   7. Animation: coins fly mat to mat; `anim:` tag, row in `Animations.md`.
   8. New window rows in `Layers.md` if they cover others (ADR 015).
   9. History lines for offer, accept, decline.
   10. English and Russian texts; `make i18n`.
   11. Use case "Give ¢ to another player"; row in `docs/use-cases/INDEX.md`.
3. Done when:
   1. e2e: an offer accepted and one declined; the ¢ match.
   2. e2e: the button is hidden with the option off.
   3. Screenshots: host option, dialog, receiver prompt.
4. Result (2026-12-14)
   1. Host: "Giving ¢" in "Turns and undo"; saved; locked off in a challenge.
      1. Not "Players may give ¢": it clashed with the Players field's label.
   2. `Actions.give` lists the offers; they keep End turn idle.
   3. `GiveCents.tsx`: the button under the own coins and its dialog.
   4. The dialog uses the `menu` layer; a `layers.spec.ts` test.
   5. The receiver's question is the plain choice dialog.
   6. Banner for the others: "Answering your offer of 2¢" (`giftOffer`).
   7. `gave_cents` plays `gift-coins`, also for cards that give ¢.
   8. A decline pops "Declined"; history lines for offer and decline.
   9. English and Russian texts, the 28.2 keys too.
   10. UC-53; UC-05 item 19; wiki `Client.md`, `Animations.md`, `Layers.md`.
   11. e2e: `give.spec.ts`; Vitest for actions, prompt, history, lobby, host setup.

### [x] 28.5 Whole games and docs

1. Goal: the feature holds in long games and is documented.
2. Tasks:
   1. `make e2e-games`: random gifts between players in some games.
   2. Wiki: a player page note on giving ¢ (players group).
   3. `docs/ideas.md` GS-14 marked done.
3. Done when:
   1. `make e2e-games` passes with gifts.
   2. Stop for the owner's review of the step.
4. Result (2026-12-14)
   1. `games.spec.ts`: a "give" free move, weight 0.25.
      1. A random receiver and 1¢ to all the giver's ¢.
   2. The receiver's answer was already random: any choice option.
      1. `settle` in `turn.ts` is not used by whole games; left as is.
   3. Each game logs its offers, accepts and declines.
      1. A bot's accept is not a page move; not counted.
   4. Seed 2805: 2p 25 offers (11 accepted, 14 declined).
      1. 3p 67 (36, 31); 4p 92 (42, 50); bots game 8 offers.
      2. Challenges: no offers, as R-COOP-06 wants.
   5. Wiki: new player page `Giving-cents.md`; Home and Sidebar rows.
      1. `Playing-with-bots.md`: bots never offer and accept every offer.
   6. GS-14 marked done; a CHANGELOG line under Unreleased.
   7. `wails generate module`: `models.ts` unchanged.
      1. It only flipped three runtime files to 0755; reverted.
