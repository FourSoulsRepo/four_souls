# E2E test rules

Rules for writing and changing the Playwright tests in `e2e/`. How the suite is built and run is in [Frontend tests](Frontend-tests#ui-tests); why these rules exist, with every case found, is in [step 40](https://github.com/FourSoulsRepo/four_souls/blob/main/docs/roadmap/40-e2e-stability.md).

A test must give the same answer on an idle machine and on one where every page stalls for a second. It fails only when the app is wrong, and it does fail then.

**Lint** marks a rule a linter can check; step 40.15 adds those checks. The helpers named here are described in [Frontend tests](Frontend-tests#helpers-404).

## Before you write one

1. **Pick the cheapest layer that can see the fault.**

   | What you check | Where |
   |---|---|
   | A game rule | an engine test |
   | A server timer, limit or refusal | a Go server test |
   | Data to data: event to effect, effect to sound, retry delays, the order of playback | Vitest, with fake timers |
   | What a player sees, clicks or hears, and how two players' pages agree | e2e |

   Vitest runs without a DOM here: layout, focus, hit tests and animation are always e2e.
2. **One real path is enough.** When Vitest or Go covers the cases, e2e proves once that the real thing is connected.
3. **Animations are off** unless the test is about a motion or a sound. Then turn them on just before the act and off after it (`setSpeed`), not for the whole game.
4. **Set the state up; do not play up to it.** A needed card, monster or turn comes from the seed or an edited save, and the test asserts that it is there. Never wait for a bot's turn in a test that is not about bots.

## Acting

5. **Every act has a result, and you wait for it on the page that acted.** A click that returned proves nothing. Wait for the state it causes before the next act or the next page. For an intent, `act(page, press)` presses once and waits for the server's answer.
6. **Press once.** Never press again because nothing happened: a button that needs two clicks is an app bug (19.316). No acting inside `toPass` or `expect.poll`. `act`, `settle` and `playLoot` press once, and fail when the press sent nothing. (Lint)
7. **Never click by position in a list other tests change**, such as games and saves. Find the row by its id and send the event to the button, as `startGame` does for Join. The same goes for a button below such a list: it moves too (`leaveGames`). One test of the lobby itself keeps the real click. (Lint)
8. **Real input where the input is the subject.** Hand, aim, hover and window tests use the real mouse. `dispatchEvent` and `force` need a reason in a comment. (Lint)

## Waiting

9. **No sleeps.** `waitForTimeout` is only for `shot()`. (Lint)
10. **Wait for the state, not for a sign of it.** Game state is read from the store with the named waits of `turn.ts`; then the DOM is asserted.
11. **A wait must be false before the act.** If it is already true, it waits for nothing: after `drop()`, "no dialog shows" is true at once. First wait for proof that the break happened, then for the recovery (`markGame`, then `untilResynced`).
12. **Assert with something that retries.** Use `await expect(locator).toHaveCount(0)`, not `expect(await locator.count()).toBe(0)`. Several values that belong together come from one `evaluate` inside `expect.poll`. (Lint)
13. **Feed a made-up update with `feed(pages, change)`** (`e2e/tests/feed.ts`). It first waits until the pages are at rest at one step (`untilIdle`); else a late real update replaces the made-up one. It sends the update as the server would, typed, at the next step. Never call `receive` with an update, and never `setState({ game })`. (Lint)

## Time and motion

14. **What ends by itself is recorded in the page.** An effect, a glow, a note or a zoom may be over before the test looks: Playwright looks again only every 0.5 to 1 s. Start `record(page, look)` or `recordEach(page, selector, read)` before the act, and read it once playback is at rest (`untilIdle`): what came, in what order, how often, with which text, from which place. That nothing came is read from the record too. (Lint)
15. **Check order, not duration.** "The hit comes before the death", not "the death comes within 500 ms".
16. **No upper limit on real time.** A lower limit is allowed, measured in the page from the moment the timer starts. For an animation that is `document.timeline.currentTime`, not `performance.now()` (19.324).
17. **To look at the middle of a motion, stop it there.** Pause the animation when it is added and set its `currentTime`. Never "after n frames", never the first or last frame you happened to see. A test of a whole motion, or of several in a row, owns the page's time instead (`ownTime`, `pass`, `playOut`): then the last frame is always there.
18. **A box is read when its element stands still**, after its animations that end have ended (`untilCardsStill`). Boxes that are compared are read in one `evaluate`. (Lint, in part)
19. **Never race an app timer.** Shorten or stop it with a test hook, a server flag or the page clock, and let a unit test hold the real value.

## Proving that nothing happened

20. **"Nothing happened" needs proof that it could have.** Wait for a later event that shows the moment has passed, then read a record of the whole time (`record`, `watchSent`). When a timer of the app would have done it, `outlast(page, ms)` is that event. First show that the same input does something where it should.
21. **"Nothing was sent" counts what was sent**, at the socket: `expect(await sends(page, press)).toEqual([])`, or `watchSent(page)` before several acts. The store's `sent` goes back to empty after a refusal.
22. **"It cannot be clicked" is a hit test**, not a click that times out. (Lint)

## Keeping it honest

23. **The test does what its title says, and asserts each part.** No `if`, early `return` or `.catch` around an act or a check. Assert the condition instead. `recordEvents` shows that a card was played or an attack declared. (Lint)
24. **See it fail.** Break the app on purpose, watch the test fail, undo it. Name the planted fault in the commit or the roadmap entry.
25. **Expected values come from the card text, a rule or a ruling**, with the source in a comment (CLAUDE.md 5.25).
26. **Check what a player sees**: roles, names, text. A CSS class or a store field is for waiting, or when the look itself is the subject.

## Limits and isolation

27. **A time limit is a guard against hanging.** It lives in `playwright.config.ts`. Do not set one by hand at or below the config's: a shorter one is a check of speed. (Lint) `settle` and the other waits of `turn.ts` give up only when no page moves for as long as one action may take, and say what each page shows.
28. **Never raise a limit to fix a failed check.** Name the state the test missed.
29. **Expect other tests to run at the same moment**, and a second copy of your own. Games and saves are found by id, or by names from `repeatNames`. A port, folder or process of its own is unique for each worker; a started process is checked to be alive, and its log is kept.
30. **A test over 10 s on a calm machine needs a reason** in a comment.

## Before the commit

1. `mise run e2e-stress`: the changed specs in both browsers, repeated, with pages that stop now and then ([Load made on purpose](Frontend-tests#load-made-on-purpose-402)).
2. Look at the time of the changed tests ([Test timings](Test-timings#e2e-teststsv)).
3. The full gate stays as it is.

## When a test fails

1. Look at the evidence first: the run prints its folder (CLAUDE.md 5.19). Read the match record and the pages' state before you run it again.
2. "It passed on rerun" and "the machine was busy" are not causes. Load only makes a race easier to lose. Name the race, or leave the entry open with what to look at next time.
3. The same card or the same check twice is a bug in the app or the engine until shown otherwise. 19.171 was taken for a flake three times; the engine was wrong.
4. Fix every place with the same mechanism. 19.14 was fixed in one helper, and the same lost click came back as 19.280 in another.
5. No retries.
